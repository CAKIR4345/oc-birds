(function () {
  'use strict';

  var OCBirds = (window.OCBirds = window.OCBirds || {});

  var DEFAULT_SOUNDS = {
    JUMPS: [
      'zıplama 1.mp4',
      'zıplama 2.mp4',
      'zıplama 3.mp4',
      'zıplama 4.mp4'
    ],
    DEATH: 'ölüm sesi.ogg'
  };

  var initialized = false;
  var useWebAudio = false;
  var audioCtx = null;

  var jumpSources = [];
  var deathSource = '';

  // Decoded Web Audio buffers & raw ArrayBuffers awaiting decode
  var jumpBuffers = [];
  var jumpRawBuffers = [];
  var jumpDecoding = [];
  var deathBuffer = null;
  var deathRawBuffer = null;
  var deathDecoding = false;

  // Detached HTMLMediaElement fallbacks
  var jumpElements = [];
  var deathElement = null;

  // Currently playing handles (so we can cut/stop immediately)
  var activeJumpNode = null;
  var activeJumpEl = null;
  var activeDeathNode = null;
  var activeDeathEl = null;

  var lastJumpIndex = -1;

  function getSoundConfig() {
    var cfg = OCBirds.CONFIG && OCBirds.CONFIG.SOUNDS;
    return {
      JUMPS: (cfg && Array.isArray(cfg.JUMPS) && cfg.JUMPS.length > 0) ? cfg.JUMPS : DEFAULT_SOUNDS.JUMPS,
      DEATH: (cfg && typeof cfg.DEATH === 'string' && cfg.DEATH) ? cfg.DEATH : DEFAULT_SOUNDS.DEATH
    };
  }

  function isHttpProtocol() {
    try {
      var proto = window.location && window.location.protocol;
      return proto === 'http:' || proto === 'https:';
    } catch (e) {
      return false;
    }
  }

  function getAudioContextCtor() {
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function ensureAudioContext() {
    if (!useWebAudio) {
      return null;
    }
    if (audioCtx) {
      return audioCtx;
    }
    var Ctor = getAudioContextCtor();
    if (!Ctor) {
      useWebAudio = false;
      return null;
    }
    try {
      audioCtx = new Ctor();
    } catch (e) {
      audioCtx = null;
    }
    return audioCtx;
  }

  function createMediaFallback(src) {
    var isVideo = /\.mp4(\?.*)?$/i.test(src);
    var el;
    try {
      el = document.createElement(isVideo ? 'video' : 'audio');
      el.preload = 'auto';
      el.muted = false;
      if (isVideo) {
        el.playsInline = true;
        el.setAttribute('playsinline', '');
        el.setAttribute('webkit-playsinline', '');
      }
      el.src = encodeURI(src);
      el.load();
    } catch (e) {
      el = null;
    }
    return el;
  }

  function decodeBuffer(ctx, rawArrayBuffer, onSuccess, onError) {
    if (!ctx || !rawArrayBuffer) {
      if (onError) onError();
      return;
    }
    var copy;
    try {
      copy = rawArrayBuffer.slice(0);
    } catch (e) {
      copy = rawArrayBuffer;
    }

    var settled = false;
    function doneOk(decoded) {
      if (settled) return;
      settled = true;
      if (onSuccess) onSuccess(decoded);
    }
    function doneErr() {
      if (settled) return;
      settled = true;
      if (onError) onError();
    }

    try {
      var maybePromise = ctx.decodeAudioData(copy, doneOk, doneErr);
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(doneOk, doneErr);
      }
    } catch (e) {
      doneErr();
    }
  }

  function tryDecodeJump(index) {
    if (!useWebAudio || jumpBuffers[index] || jumpDecoding[index] || !jumpRawBuffers[index]) {
      return;
    }
    var ctx = ensureAudioContext();
    if (!ctx) {
      return;
    }
    jumpDecoding[index] = true;
    decodeBuffer(
      ctx,
      jumpRawBuffers[index],
      function (decoded) {
        jumpBuffers[index] = decoded;
        jumpRawBuffers[index] = null;
        jumpDecoding[index] = false;
      },
      function () {
        // Fallback HTMLMediaElement will be used automatically for this clip
        jumpRawBuffers[index] = null;
        jumpDecoding[index] = false;
      }
    );
  }

  function tryDecodeDeath() {
    if (!useWebAudio || deathBuffer || deathDecoding || !deathRawBuffer) {
      return;
    }
    var ctx = ensureAudioContext();
    if (!ctx) {
      return;
    }
    deathDecoding = true;
    decodeBuffer(
      ctx,
      deathRawBuffer,
      function (decoded) {
        deathBuffer = decoded;
        deathRawBuffer = null;
        deathDecoding = false;
      },
      function () {
        // Fallback HTMLMediaElement will be used automatically for death clip
        deathRawBuffer = null;
        deathDecoding = false;
      }
    );
  }

  function fetchJumpClip(src, index) {
    if (typeof window.fetch !== 'function') {
      return;
    }
    try {
      window.fetch(encodeURI(src))
        .then(function (res) {
          if (!res || !res.ok) {
            throw new Error('HTTP ' + (res ? res.status : 'error'));
          }
          return res.arrayBuffer();
        })
        .then(function (arrayBuf) {
          jumpRawBuffers[index] = arrayBuf;
          tryDecodeJump(index);
        })
        .catch(function () {
          // Silently rely on HTMLMediaElement fallback
        });
    } catch (e) {
      // Silently rely on HTMLMediaElement fallback
    }
  }

  function fetchDeathClip(src) {
    if (typeof window.fetch !== 'function') {
      return;
    }
    try {
      window.fetch(encodeURI(src))
        .then(function (res) {
          if (!res || !res.ok) {
            throw new Error('HTTP ' + (res ? res.status : 'error'));
          }
          return res.arrayBuffer();
        })
        .then(function (arrayBuf) {
          deathRawBuffer = arrayBuf;
          tryDecodeDeath();
        })
        .catch(function () {
          // Silently rely on HTMLMediaElement fallback
        });
    } catch (e) {
      // Silently rely on HTMLMediaElement fallback
    }
  }

  function stopNode(node) {
    if (!node) return;
    try {
      node.onended = null;
      node.stop(0);
    } catch (e) {}
    try {
      node.disconnect();
    } catch (e) {}
  }

  function stopMediaEl(el) {
    if (!el) return;
    try {
      el.pause();
    } catch (e) {}
    try {
      el.currentTime = 0;
    } catch (e) {}
  }

  function stopActiveJump() {
    if (activeJumpNode) {
      stopNode(activeJumpNode);
      activeJumpNode = null;
    }
    if (activeJumpEl) {
      stopMediaEl(activeJumpEl);
      activeJumpEl = null;
    }
  }

  function stopActiveDeath() {
    if (activeDeathNode) {
      stopNode(activeDeathNode);
      activeDeathNode = null;
    }
    if (activeDeathEl) {
      stopMediaEl(activeDeathEl);
      activeDeathEl = null;
    }
  }

  function playBufferNode(buffer, onAssign, onClear) {
    var ctx = ensureAudioContext();
    if (!ctx || !buffer) {
      return false;
    }
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        var resumePromise = ctx.resume();
        if (resumePromise && typeof resumePromise.catch === 'function') {
          resumePromise.catch(function () {});
        }
      }
      var source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      onAssign(source);
      source.onended = function () {
        onClear(source);
        try {
          source.disconnect();
        } catch (e) {}
      };
      source.start(0);
      return true;
    } catch (e) {
      return false;
    }
  }

  function playFallbackEl(el, onAssign) {
    if (!el) return false;
    try {
      el.pause();
    } catch (e) {}
    try {
      el.currentTime = 0;
    } catch (e) {}
    onAssign(el);
    try {
      var playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(function () {});
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function pickJumpIndex() {
    var count = jumpSources.length;
    if (count <= 0) return -1;
    if (count === 1) return 0;

    var idx = Math.floor(Math.random() * count);
    if (idx === lastJumpIndex) {
      idx = (idx + 1 + Math.floor(Math.random() * (count - 1))) % count;
    }
    lastJumpIndex = idx;
    return idx;
  }

  function init() {
    if (initialized) {
      return;
    }
    initialized = true;

    try {
      var sounds = getSoundConfig();
      jumpSources = sounds.JUMPS.slice();
      deathSource = sounds.DEATH;

      useWebAudio = isHttpProtocol() && !!getAudioContextCtor() && typeof window.fetch === 'function';

      jumpBuffers = new Array(jumpSources.length);
      jumpRawBuffers = new Array(jumpSources.length);
      jumpDecoding = new Array(jumpSources.length);
      jumpElements = new Array(jumpSources.length);

      for (var i = 0; i < jumpSources.length; i++) {
        jumpBuffers[i] = null;
        jumpRawBuffers[i] = null;
        jumpDecoding[i] = false;
        jumpElements[i] = createMediaFallback(jumpSources[i]);
      }
      deathElement = createMediaFallback(deathSource);

      if (useWebAudio) {
        ensureAudioContext();
        for (var j = 0; j < jumpSources.length; j++) {
          fetchJumpClip(jumpSources[j], j);
        }
        fetchDeathClip(deathSource);
      }
    } catch (e) {
      // Never throw from init()
    }
  }

  function unlock() {
    if (!initialized) {
      init();
    }
    try {
      if (useWebAudio) {
        var ctx = ensureAudioContext();
        if (ctx) {
          if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            var p = ctx.resume();
            if (p && typeof p.catch === 'function') {
              p.catch(function () {});
            }
          }
          for (var i = 0; i < jumpSources.length; i++) {
            tryDecodeJump(i);
          }
          tryDecodeDeath();
        }
      }
    } catch (e) {
      // Never throw from unlock()
    }
  }

  function playJump() {
    if (!initialized) {
      init();
    }
    stopActiveJump();

    var idx = pickJumpIndex();
    if (idx < 0) return;

    if (useWebAudio && jumpBuffers[idx]) {
      var played = playBufferNode(
        jumpBuffers[idx],
        function (node) { activeJumpNode = node; },
        function (node) {
          if (activeJumpNode === node) {
            activeJumpNode = null;
          }
        }
      );
      if (played) {
        return;
      }
    }

    playFallbackEl(jumpElements[idx], function (el) {
      activeJumpEl = el;
    });
  }

  function playDeath() {
    if (!initialized) {
      init();
    }
    stopActiveJump();
    stopActiveDeath();

    if (useWebAudio && deathBuffer) {
      var played = playBufferNode(
        deathBuffer,
        function (node) { activeDeathNode = node; },
        function (node) {
          if (activeDeathNode === node) {
            activeDeathNode = null;
          }
        }
      );
      if (played) {
        return;
      }
    }

    playFallbackEl(deathElement, function (el) {
      activeDeathEl = el;
    });
  }

  function stopAll() {
    stopActiveJump();
    stopActiveDeath();
  }

  OCBirds.Audio = {
    init: init,
    unlock: unlock,
    playJump: playJump,
    playDeath: playDeath,
    stopAll: stopAll
  };
})();
