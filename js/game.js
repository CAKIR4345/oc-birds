(function () {
  'use strict';

  var OCBirds = (window.OCBirds = window.OCBirds || {});

  var canvas = null;
  var ctx = null;

  var viewWidth = 480;
  var viewHeight = 640;
  var dpr = 1;

  var state = 'MENU'; // 'MENU' | 'READY' | 'PLAYING' | 'DYING' | 'GAMEOVER'
  var score = 0;
  var bestScore = 0;
  var isNewBest = false;
  var elapsedSec = 0;

  var FLASH_DURATION = 0.14;
  var GAMEOVER_COOLDOWN_DURATION = 0.40;
  var flashTimer = 0;
  var gameOverCooldown = 0;
  var deathHandled = false;

  var lastFrameTime = 0;
  var rafId = null;
  var lastTouchTime = 0;
  var bootstrapped = false;

  function clamp(val, min, max) {
    return val < min ? min : (val > max ? max : val);
  }

  function getConfig() {
    return OCBirds.CONFIG || {
      LOGICAL_HEIGHT: 640,
      MIN_LOGICAL_WIDTH: 360,
      MAX_LOGICAL_WIDTH: 1140,
      GROUND_HEIGHT: 96,
      BASE_SPEED: 180,
      STORAGE_KEYS: {
        BEST_SCORE: 'ocbirds_best_score',
        SELECTED_CHAR: 'ocbirds_selected_char'
      }
    };
  }

  function loadBestScore() {
    var cfg = getConfig();
    var key = (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.BEST_SCORE) || 'ocbirds_best_score';
    try {
      var raw = window.localStorage.getItem(key);
      var parsed = parseInt(raw, 10);
      if (!isNaN(parsed) && parsed > 0) {
        return parsed;
      }
    } catch (e) {
      // Ignore storage errors (e.g. private browsing)
    }
    return 0;
  }

  function saveBestScore(val) {
    var cfg = getConfig();
    var key = (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.BEST_SCORE) || 'ocbirds_best_score';
    try {
      window.localStorage.setItem(key, String(val));
    } catch (e) {
      // Ignore storage errors
    }
  }

  function unlockAudio() {
    if (OCBirds.Audio && typeof OCBirds.Audio.unlock === 'function') {
      OCBirds.Audio.unlock();
    }
  }

  function resizeCanvas() {
    if (!canvas) return;
    var cfg = getConfig();
    var winW = Math.max(1, window.innerWidth || 480);
    var winH = Math.max(1, window.innerHeight || 640);

    viewHeight = cfg.LOGICAL_HEIGHT || 640;
    viewWidth = clamp(
      Math.round(viewHeight * (winW / winH)),
      cfg.MIN_LOGICAL_WIDTH || 360,
      cfg.MAX_LOGICAL_WIDTH || 1140
    );
    dpr = Math.min(2, window.devicePixelRatio || 1);

    canvas.width = Math.round(viewWidth * dpr);
    canvas.height = Math.round(viewHeight * dpr);

    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
    }

    if (OCBirds.Background && typeof OCBirds.Background.resize === 'function') {
      OCBirds.Background.resize(viewWidth, viewHeight);
    }

    if ((state === 'MENU' || state === 'READY') && OCBirds.Player && typeof OCBirds.Player.reset === 'function') {
      OCBirds.Player.reset(viewWidth, viewHeight);
    }
  }

  function enterMenu() {
    if (OCBirds.Audio && typeof OCBirds.Audio.stopAll === 'function') {
      OCBirds.Audio.stopAll();
    }
    state = 'MENU';
    score = 0;
    isNewBest = false;
    flashTimer = 0;
    gameOverCooldown = 0;
    deathHandled = false;
    if (OCBirds.Obstacles && typeof OCBirds.Obstacles.reset === 'function') {
      OCBirds.Obstacles.reset(viewWidth, viewHeight);
    }
    if (OCBirds.Player && typeof OCBirds.Player.reset === 'function') {
      OCBirds.Player.reset(viewWidth, viewHeight);
    }
  }

  function enterReady() {
    if (OCBirds.Audio && typeof OCBirds.Audio.stopAll === 'function') {
      OCBirds.Audio.stopAll();
    }
    state = 'READY';
    score = 0;
    isNewBest = false;
    flashTimer = 0;
    gameOverCooldown = 0;
    deathHandled = false;
    if (OCBirds.Obstacles && typeof OCBirds.Obstacles.reset === 'function') {
      OCBirds.Obstacles.reset(viewWidth, viewHeight);
    }
    if (OCBirds.Player && typeof OCBirds.Player.reset === 'function') {
      OCBirds.Player.reset(viewWidth, viewHeight);
    }
  }

  function triggerFlap() {
    if (OCBirds.Player && typeof OCBirds.Player.flap === 'function') {
      OCBirds.Player.flap();
    }
    if (OCBirds.Audio && typeof OCBirds.Audio.playJump === 'function') {
      OCBirds.Audio.playJump();
    }
  }

  function handleDeath(alreadyOnGround) {
    if (deathHandled) return;
    deathHandled = true;

    flashTimer = FLASH_DURATION;

    if (OCBirds.Player && typeof OCBirds.Player.kill === 'function') {
      OCBirds.Player.kill();
    }
    if (OCBirds.Audio && typeof OCBirds.Audio.playDeath === 'function') {
      OCBirds.Audio.playDeath();
    }

    if (score > bestScore) {
      bestScore = score;
      isNewBest = true;
      saveBestScore(bestScore);
    } else {
      isNewBest = false;
    }

    if (alreadyOnGround) {
      state = 'GAMEOVER';
      gameOverCooldown = GAMEOVER_COOLDOWN_DURATION;
    } else {
      state = 'DYING';
    }
  }

  function cycleCharacter(delta) {
    if (!OCBirds.Player || typeof OCBirds.Player.getCharacters !== 'function') return;
    var chars = OCBirds.Player.getCharacters();
    if (!chars || chars.length === 0) return;

    var current = OCBirds.Player.getCharacter ? OCBirds.Player.getCharacter() : null;
    var idx = 0;
    if (current) {
      for (var i = 0; i < chars.length; i++) {
        if (chars[i].id === current.id) {
          idx = i;
          break;
        }
      }
    }
    var nextIdx = (idx + delta + chars.length) % chars.length;
    if (typeof OCBirds.Player.setCharacter === 'function') {
      OCBirds.Player.setCharacter(chars[nextIdx].id);
    }
  }

  function selectCharacterByIndex(index) {
    if (!OCBirds.Player || typeof OCBirds.Player.getCharacters !== 'function') return;
    var chars = OCBirds.Player.getCharacters();
    if (!chars || index < 0 || index >= chars.length) return;
    if (typeof OCBirds.Player.setCharacter === 'function') {
      OCBirds.Player.setCharacter(chars[index].id);
    }
  }

  function getUICallbacks() {
    return {
      onSelectChar: function (charId) {
        if (OCBirds.Player && typeof OCBirds.Player.setCharacter === 'function') {
          OCBirds.Player.setCharacter(charId);
        }
      },
      onStartGame: function () {
        enterReady();
      },
      onReplay: function () {
        enterReady();
      },
      onOpenCharSelect: function () {
        enterMenu();
      }
    };
  }

  function clientToLogical(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var rw = rect.width || 1;
    var rh = rect.height || 1;
    return {
      x: ((clientX - rect.left) / rw) * viewWidth,
      y: ((clientY - rect.top) / rh) * viewHeight
    };
  }

  function handlePointerAction(clientX, clientY) {
    unlockAudio();
    var pos = clientToLogical(clientX, clientY);

    if (state === 'MENU') {
      if (OCBirds.UI && typeof OCBirds.UI.handlePointer === 'function') {
        OCBirds.UI.handlePointer(pos.x, pos.y, 'MENU', getUICallbacks());
      }
      return;
    }

    if (state === 'READY') {
      state = 'PLAYING';
      triggerFlap();
      return;
    }

    if (state === 'PLAYING') {
      triggerFlap();
      return;
    }

    if (state === 'GAMEOVER') {
      if (gameOverCooldown > 0) return;
      if (OCBirds.UI && typeof OCBirds.UI.handlePointer === 'function') {
        OCBirds.UI.handlePointer(pos.x, pos.y, 'GAMEOVER', getUICallbacks());
      }
    }
  }

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.cancelable) e.preventDefault();
    handlePointerAction(e.clientX, e.clientY);
  }

  function onTouchStart(e) {
    lastTouchTime = Date.now();
    if (e.cancelable) e.preventDefault();
    if (e.touches && e.touches.length > 0) {
      handlePointerAction(e.touches[0].clientX, e.touches[0].clientY);
    }
  }

  function onMouseDown(e) {
    if (e.button !== 0) return;
    if (Date.now() - lastTouchTime < 500) return;
    handlePointerAction(e.clientX, e.clientY);
  }

  function onKeyDown(e) {
    if (e.repeat) return;

    var code = e.code || '';
    var key = e.key || '';

    var isSpace = code === 'Space' || key === ' ';
    var isUp = code === 'ArrowUp' || code === 'KeyW' || key === 'w' || key === 'W';
    var isEnter = code === 'Enter' || key === 'Enter';
    var isLeft = code === 'ArrowLeft' || code === 'KeyA';
    var isRight = code === 'ArrowRight' || code === 'KeyD';
    var isEsc = code === 'Escape' || key === 'Escape';

    if (isSpace || isUp || isEnter || isLeft || isRight || code === 'ArrowDown') {
      e.preventDefault();
    }

    unlockAudio();

    if (state === 'MENU') {
      if (code === 'Digit1' || key === '1') { selectCharacterByIndex(0); return; }
      if (code === 'Digit2' || key === '2') { selectCharacterByIndex(1); return; }
      if (code === 'Digit3' || key === '3') { selectCharacterByIndex(2); return; }
      if (code === 'Digit4' || key === '4') { selectCharacterByIndex(3); return; }
      if (code === 'Digit5' || key === '5') { selectCharacterByIndex(4); return; }
      if (isLeft) { cycleCharacter(-1); return; }
      if (isRight) { cycleCharacter(1); return; }
      if (isSpace || isEnter) { enterReady(); return; }
      return;
    }

    if (state === 'READY') {
      if (isSpace || isUp) {
        state = 'PLAYING';
        triggerFlap();
      }
      return;
    }

    if (state === 'PLAYING') {
      if (isSpace || isUp) {
        triggerFlap();
      }
      return;
    }

    if (state === 'GAMEOVER') {
      if (gameOverCooldown > 0) return;
      if (isSpace || isEnter) {
        enterReady();
      } else if (isEsc) {
        enterMenu();
      }
    }
  }

  function update(dt) {
    var cfg = getConfig();
    var baseSpeed = cfg.BASE_SPEED || 180;

    elapsedSec += dt;

    if (flashTimer > 0) {
      flashTimer = Math.max(0, flashTimer - dt);
    }

    if (state === 'MENU') {
      if (OCBirds.Background && typeof OCBirds.Background.update === 'function') {
        OCBirds.Background.update(dt, baseSpeed * 0.45, true);
      }
      if (OCBirds.Player && typeof OCBirds.Player.updateIdle === 'function') {
        OCBirds.Player.updateIdle(dt, elapsedSec, viewWidth, viewHeight);
      }
      return;
    }

    if (state === 'READY') {
      if (OCBirds.Background && typeof OCBirds.Background.update === 'function') {
        OCBirds.Background.update(dt, baseSpeed, true);
      }
      if (OCBirds.Player && typeof OCBirds.Player.updateIdle === 'function') {
        OCBirds.Player.updateIdle(dt, elapsedSec, viewWidth, viewHeight);
      }
      return;
    }

    if (state === 'PLAYING') {
      var playerRes = (OCBirds.Player && typeof OCBirds.Player.update === 'function')
        ? OCBirds.Player.update(dt, viewHeight)
        : { hitGround: false };
      var playerState = (OCBirds.Player && typeof OCBirds.Player.getState === 'function')
        ? OCBirds.Player.getState()
        : null;

      var obsRes = (OCBirds.Obstacles && typeof OCBirds.Obstacles.update === 'function')
        ? OCBirds.Obstacles.update(dt, viewWidth, viewHeight, score, playerState)
        : { collided: false, pointsGained: 0, bonusType: null, currentSpeed: baseSpeed };

      var currentSpeed = (obsRes && typeof obsRes.currentSpeed === 'number')
        ? obsRes.currentSpeed
        : ((OCBirds.Obstacles && typeof OCBirds.Obstacles.getCurrentSpeed === 'function')
          ? OCBirds.Obstacles.getCurrentSpeed(score)
          : baseSpeed);

      if (OCBirds.Background && typeof OCBirds.Background.update === 'function') {
        OCBirds.Background.update(dt, currentSpeed, true);
      }

      if (obsRes && obsRes.pointsGained > 0) {
        score += obsRes.pointsGained;
      }

      var hitGround = Boolean(playerRes && playerRes.hitGround);
      var hitObstacle = Boolean(obsRes && obsRes.collided);

      if (hitObstacle || hitGround) {
        handleDeath(hitGround);
      }
      return;
    }

    if (state === 'DYING') {
      if (OCBirds.Background && typeof OCBirds.Background.update === 'function') {
        OCBirds.Background.update(dt, 0, false);
      }
      if (OCBirds.Obstacles && typeof OCBirds.Obstacles.updateEffectsOnly === 'function') {
        OCBirds.Obstacles.updateEffectsOnly(dt);
      }
      var dyingRes = (OCBirds.Player && typeof OCBirds.Player.update === 'function')
        ? OCBirds.Player.update(dt, viewHeight)
        : { hitGround: true };
      if (dyingRes && dyingRes.hitGround) {
        state = 'GAMEOVER';
        gameOverCooldown = GAMEOVER_COOLDOWN_DURATION;
      }
      return;
    }

    if (state === 'GAMEOVER') {
      if (OCBirds.Background && typeof OCBirds.Background.update === 'function') {
        OCBirds.Background.update(dt, 0, false);
      }
      if (OCBirds.Obstacles && typeof OCBirds.Obstacles.updateEffectsOnly === 'function') {
        OCBirds.Obstacles.updateEffectsOnly(dt);
      }
      if (gameOverCooldown > 0) {
        gameOverCooldown = Math.max(0, gameOverCooldown - dt);
      }
    }
  }

  function render() {
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // 1. Sky & Istanbul skyline behind obstacles
    if (OCBirds.Background && typeof OCBirds.Background.drawSkyAndCity === 'function') {
      OCBirds.Background.drawSkyAndCity(ctx, viewWidth, viewHeight);
    } else {
      ctx.fillStyle = '#70c5ce';
      ctx.fillRect(0, 0, viewWidth, viewHeight);
    }

    // 2. Obstacles & bonuses
    if (state !== 'MENU' && OCBirds.Obstacles && typeof OCBirds.Obstacles.draw === 'function') {
      OCBirds.Obstacles.draw(ctx, viewWidth, viewHeight);
    }

    // 3. Foreground ground in front of obstacle bases
    if (OCBirds.Background && typeof OCBirds.Background.drawGround === 'function') {
      OCBirds.Background.drawGround(ctx, viewWidth, viewHeight);
    }

    // 4. Player character
    if (state !== 'MENU' && OCBirds.Player && typeof OCBirds.Player.draw === 'function') {
      OCBirds.Player.draw(ctx);
    }

    // 5. Retro 8-bit UI
    if (OCBirds.UI && typeof OCBirds.UI.draw === 'function') {
      var activeChar = (OCBirds.Player && typeof OCBirds.Player.getCharacter === 'function')
        ? OCBirds.Player.getCharacter()
        : null;
      OCBirds.UI.draw(ctx, viewWidth, viewHeight, {
        state: state,
        score: score,
        bestScore: bestScore,
        isNewBest: isNewBest,
        elapsedSec: elapsedSec,
        selectedCharId: activeChar ? activeChar.id : null
      });
    }

    // 6. 140ms white screen flash on collision
    if (flashTimer > 0) {
      var alpha = clamp((flashTimer / FLASH_DURATION) * 0.85, 0, 0.85);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, ' + alpha.toFixed(3) + ')';
      ctx.fillRect(0, 0, viewWidth, viewHeight);
      ctx.restore();
    }
  }

  function loop(now) {
    if (!lastFrameTime) {
      lastFrameTime = now;
    }
    var dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    update(dt);
    render();

    rafId = window.requestAnimationFrame(loop);
  }

  function bindEvents() {
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', resizeCanvas);
    window.addEventListener('keydown', onKeyDown, { passive: false });

    if (window.PointerEvent) {
      canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    } else {
      canvas.addEventListener('touchstart', onTouchStart, { passive: false });
      canvas.addEventListener('mousedown', onMouseDown);
    }
  }

  function init() {
    if (bootstrapped) return;
    canvas = document.getElementById('gameCanvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    if (!ctx) return;

    bootstrapped = true;
    bestScore = loadBestScore();

    if (OCBirds.Audio && typeof OCBirds.Audio.init === 'function') {
      OCBirds.Audio.init();
    }
    if (OCBirds.Player && typeof OCBirds.Player.init === 'function') {
      OCBirds.Player.init();
    }
    if (OCBirds.UI && typeof OCBirds.UI.init === 'function') {
      OCBirds.UI.init();
    }

    resizeCanvas();

    if (OCBirds.Background && typeof OCBirds.Background.init === 'function') {
      OCBirds.Background.init(viewWidth, viewHeight);
    }
    if (OCBirds.Obstacles && typeof OCBirds.Obstacles.reset === 'function') {
      OCBirds.Obstacles.reset(viewWidth, viewHeight);
    }
    if (OCBirds.Player && typeof OCBirds.Player.reset === 'function') {
      OCBirds.Player.reset(viewWidth, viewHeight);
    }

    bindEvents();

    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(loop);
  }

  OCBirds.getDebugState = function () {
    var activeChar = (OCBirds.Player && typeof OCBirds.Player.getCharacter === 'function')
      ? OCBirds.Player.getCharacter()
      : null;
    var chars = (OCBirds.Player && typeof OCBirds.Player.getCharacters === 'function')
      ? (OCBirds.Player.getCharacters() || [])
      : [];
    return {
      state: state,
      score: score,
      bestScore: bestScore,
      selectedChar: activeChar ? activeChar.id : null,
      charNames: chars.map(function (c) { return c.name; }),
      viewWidth: viewWidth,
      viewHeight: viewHeight
    };
  };

  OCBirds.Game = {
    init: init,
    enterMenu: enterMenu,
    enterReady: enterReady,
    getState: function () { return state; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
