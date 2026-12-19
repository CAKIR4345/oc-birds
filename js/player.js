(function () {
  'use strict';

  var OCBirds = (window.OCBirds = window.OCBirds || {});

  var DEFAULT_CONFIG = {
    GROUND_HEIGHT: 96,
    GRAVITY: 1450,
    JUMP_VELOCITY: -445,
    MAX_FALL_SPEED: 680,
    BIRD_RADIUS: 20,
    VISUAL_RADIUS: 23,
    STORAGE_KEYS: {
      BEST_SCORE: 'ocbirds_best_score',
      SELECTED_CHAR: 'ocbirds_selected_char'
    },
    CHARACTERS: [
      { id: 'furo',  name: 'Furo',  src: 'furo.JPEG',  crop: { cx: 0.50, cy: 0.44, scale: 0.62 } },
      { id: 'baki',  name: 'Baki',  src: 'baki.jpeg',  crop: { cx: 0.47, cy: 0.45, scale: 0.94 } },
      { id: 'halit', name: 'Halit', src: 'halit.jpeg', crop: { cx: 0.46, cy: 0.47, scale: 0.92 } },
      { id: 'memo',  name: 'Memo',  src: 'memo.png',   crop: { cx: 0.48, cy: 0.55, scale: 0.78 } },
      { id: 'eren',  name: 'Eren',  src: 'eren.jpeg',  crop: { cx: 0.50, cy: 0.21, scale: 0.38 } }
    ]
  };

  var AVATAR_CANVAS_SIZE = 128;

  var initialized = false;
  var avatarCanvases = {};
  var settledCount = 0;
  var totalCharacters = 0;

  var selectedCharId = 'furo';

  var state = {
    x: 120,
    y: 240,
    baseY: 240,
    vy: 0,
    angle: 0,
    alive: true,
    wingPhase: 0,
    flapBoost: 0,
    spinSpeed: 0
  };

  var puffs = [];

  function getConfig() {
    return OCBirds.CONFIG || DEFAULT_CONFIG;
  }

  function getCharsList() {
    var cfg = getConfig();
    return (cfg && Array.isArray(cfg.CHARACTERS) && cfg.CHARACTERS.length > 0)
      ? cfg.CHARACTERS
      : DEFAULT_CONFIG.CHARACTERS;
  }

  function clamp(val, min, max) {
    return val < min ? min : (val > max ? max : val);
  }

  function findCharacter(charId) {
    var list = getCharsList();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === charId) {
        return list[i];
      }
    }
    return null;
  }

  function readSavedCharId() {
    var cfg = getConfig();
    var key = (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.SELECTED_CHAR) || 'ocbirds_selected_char';
    try {
      return window.localStorage ? window.localStorage.getItem(key) : null;
    } catch (e) {
      return null;
    }
  }

  function writeSavedCharId(charId) {
    var cfg = getConfig();
    var key = (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.SELECTED_CHAR) || 'ocbirds_selected_char';
    try {
      if (window.localStorage) {
        window.localStorage.setItem(key, charId);
      }
    } catch (e) {
      // Ignore storage errors (private mode / quota)
    }
  }

  function buildCroppedAvatar(img, crop) {
    var canvas = document.createElement('canvas');
    canvas.width = AVATAR_CANVAS_SIZE;
    canvas.height = AVATAR_CANVAS_SIZE;
    var cctx = canvas.getContext('2d');
    if (!cctx) {
      return canvas;
    }

    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    if (!w || !h) {
      return canvas;
    }

    var cx = crop && typeof crop.cx === 'number' ? crop.cx : 0.5;
    var cy = crop && typeof crop.cy === 'number' ? crop.cy : 0.5;
    var scale = crop && typeof crop.scale === 'number' ? crop.scale : 0.8;

    var side = scale * Math.min(w, h);
    var sx = clamp(cx * w - side / 2, 0, Math.max(0, w - side));
    var sy = clamp(cy * h - side / 2, 0, Math.max(0, h - side));

    var half = AVATAR_CANVAS_SIZE / 2;

    cctx.save();
    cctx.beginPath();
    cctx.arc(half, half, half, 0, Math.PI * 2);
    cctx.closePath();
    cctx.clip();

    cctx.imageSmoothingEnabled = true;
    try {
      cctx.imageSmoothingQuality = 'high';
    } catch (e) {}

    cctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_CANVAS_SIZE, AVATAR_CANVAS_SIZE);
    cctx.restore();

    return canvas;
  }

  function preloadCharacter(charObj) {
    var img = new Image();
    img.onload = function () {
      try {
        avatarCanvases[charObj.id] = buildCroppedAvatar(img, charObj.crop);
      } catch (e) {
        avatarCanvases[charObj.id] = null;
      }
      settledCount++;
    };
    img.onerror = function () {
      avatarCanvases[charObj.id] = null;
      settledCount++;
    };
    img.src = encodeURI(charObj.src);
  }

  function init() {
    if (initialized) {
      return;
    }
    initialized = true;

    var list = getCharsList();
    totalCharacters = list.length;
    settledCount = 0;

    var saved = readSavedCharId();
    if (saved && findCharacter(saved)) {
      selectedCharId = saved;
    } else if (findCharacter('furo')) {
      selectedCharId = 'furo';
    } else if (list.length > 0) {
      selectedCharId = list[0].id;
    }

    for (var i = 0; i < list.length; i++) {
      preloadCharacter(list[i]);
    }
  }

  function isReady() {
    return initialized && totalCharacters > 0 && settledCount >= totalCharacters;
  }

  function getCharacters() {
    return getCharsList();
  }

  function getCharacter() {
    return findCharacter(selectedCharId) || getCharsList()[0];
  }

  function setCharacter(charId) {
    var found = findCharacter(charId);
    if (!found) {
      return false;
    }
    selectedCharId = found.id;
    writeSavedCharId(found.id);
    return true;
  }

  function computeAnchor(viewWidth, viewHeight) {
    var cfg = getConfig();
    var groundH = typeof cfg.GROUND_HEIGHT === 'number' ? cfg.GROUND_HEIGHT : DEFAULT_CONFIG.GROUND_HEIGHT;
    return {
      x: Math.round(Math.min(145, Math.max(92, viewWidth * 0.26))),
      y: Math.round((viewHeight - groundH) * 0.46)
    };
  }

  function reset(viewWidth, viewHeight) {
    var anchor = computeAnchor(viewWidth, viewHeight);
    state.x = anchor.x;
    state.y = anchor.y;
    state.baseY = anchor.y;
    state.vy = 0;
    state.angle = 0;
    state.alive = true;
    state.wingPhase = 0;
    state.flapBoost = 0;
    state.spinSpeed = 0;
    puffs = [];
  }

  function updatePuffs(dt) {
    for (var i = puffs.length - 1; i >= 0; i--) {
      var p = puffs[i];
      p.life -= dt;
      if (p.life <= 0) {
        puffs.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 45 * dt;
    }
  }

  function spawnFlapPuffs() {
    var count = 5;
    for (var i = 0; i < count; i++) {
      var angle = Math.PI * 0.72 + (Math.random() - 0.5) * 0.75;
      var speed = 42 + Math.random() * 58;
      puffs.push({
        x: state.x - 14 + (Math.random() - 0.5) * 8,
        y: state.y + 6 + (Math.random() - 0.5) * 8,
        vx: Math.cos(angle) * speed - 30,
        vy: Math.sin(angle) * speed + 10,
        size: Math.random() < 0.5 ? 4 : 6,
        life: 0.24 + Math.random() * 0.16,
        maxLife: 0.40,
        gold: i === 0
      });
    }
    if (puffs.length > 24) {
      puffs.splice(0, puffs.length - 24);
    }
  }

  function updateIdle(dt, elapsedSec, viewWidth, viewHeight) {
    var safeDt = Math.min(Math.max(dt || 0, 0), 0.05);
    if (typeof viewWidth === 'number' && typeof viewHeight === 'number') {
      var anchor = computeAnchor(viewWidth, viewHeight);
      state.x = anchor.x;
      state.baseY = anchor.y;
    }
    var t = typeof elapsedSec === 'number' ? elapsedSec : 0;
    state.y = state.baseY + Math.sin(t * 4.2) * 7;
    state.vy = 0;
    state.angle = Math.sin(t * 4.2 - 0.5) * 0.08;
    state.alive = true;
    state.wingPhase += safeDt * 9.5;
    updatePuffs(safeDt);
  }

  function flap() {
    var cfg = getConfig();
    var jumpVel = typeof cfg.JUMP_VELOCITY === 'number' ? cfg.JUMP_VELOCITY : DEFAULT_CONFIG.JUMP_VELOCITY;
    state.vy = jumpVel;
    state.angle = -0.42;
    state.flapBoost = 1.0;
    state.wingPhase = 0.25;
    spawnFlapPuffs();
  }

  function kill() {
    if (!state.alive) {
      return;
    }
    state.alive = false;
    state.spinSpeed = 8.8;
    state.flapBoost = 0;
  }

  function update(dt, viewHeight) {
    var safeDt = Math.min(Math.max(dt || 0, 0), 0.05);
    var cfg = getConfig();
    var gravity = typeof cfg.GRAVITY === 'number' ? cfg.GRAVITY : DEFAULT_CONFIG.GRAVITY;
    var maxFall = typeof cfg.MAX_FALL_SPEED === 'number' ? cfg.MAX_FALL_SPEED : DEFAULT_CONFIG.MAX_FALL_SPEED;
    var radius = typeof cfg.BIRD_RADIUS === 'number' ? cfg.BIRD_RADIUS : DEFAULT_CONFIG.BIRD_RADIUS;
    var groundH = typeof cfg.GROUND_HEIGHT === 'number' ? cfg.GROUND_HEIGHT : DEFAULT_CONFIG.GROUND_HEIGHT;

    updatePuffs(safeDt);

    state.vy += gravity * safeDt;
    if (state.vy > maxFall) {
      state.vy = maxFall;
    }

    state.y += state.vy * safeDt;

    // Top ceiling clamp
    if (state.y < radius) {
      state.y = radius;
      if (state.vy < 0) {
        state.vy = 0;
      }
    }

    // Ground contact check
    var groundY = viewHeight - groundH;
    var hitGround = false;
    if (state.y + radius >= groundY) {
      state.y = groundY - radius;
      state.vy = 0;
      hitGround = true;
    }

    if (state.alive) {
      // Smooth pitch transition: -0.42 rad rising -> +1.35 rad diving
      var targetAngle;
      if (state.vy < 70) {
        targetAngle = -0.42;
      } else {
        var fallRatio = clamp((state.vy - 70) / Math.max(1, maxFall - 70), 0, 1);
        targetAngle = -0.42 + fallRatio * (1.35 - (-0.42));
      }
      var lerpRate = state.vy < 70 ? 14 : 7.5;
      state.angle += (targetAngle - state.angle) * Math.min(1, safeDt * lerpRate);

      // Wing animation: rapid burst on flap, relaxed glide when diving
      if (state.flapBoost > 0) {
        state.flapBoost = Math.max(0, state.flapBoost - safeDt * 3.6);
      }
      var wingSpeed = state.flapBoost > 0 ? (18 + state.flapBoost * 16) : (state.vy > 260 ? 5 : 10);
      state.wingPhase += safeDt * wingSpeed;
    } else if (!hitGround) {
      // Comical death tumble/spin until hitting ground
      state.angle += state.spinSpeed * safeDt;
    }

    return { hitGround: hitGround };
  }

  function getState() {
    var cfg = getConfig();
    return {
      x: state.x,
      y: state.y,
      vy: state.vy,
      radius: typeof cfg.BIRD_RADIUS === 'number' ? cfg.BIRD_RADIUS : DEFAULT_CONFIG.BIRD_RADIUS,
      visualRadius: typeof cfg.VISUAL_RADIUS === 'number' ? cfg.VISUAL_RADIUS : DEFAULT_CONFIG.VISUAL_RADIUS,
      angle: state.angle,
      alive: state.alive,
      charId: selectedCharId
    };
  }

  function drawPixelRing(ctx, cx, cy, radius, outerColor, innerColor, highlightColor) {
    var px = Math.max(2, Math.round(radius * 0.11));
    var steps = Math.max(24, Math.round((2 * Math.PI * radius) / (px * 0.72)));
    var outerR = radius + px * 0.55;
    var innerR = radius - px * 0.15;

    // Outer dark stepped pixel ring
    ctx.fillStyle = outerColor;
    for (var i = 0; i < steps; i++) {
      var a = (i / steps) * Math.PI * 2;
      var ox = Math.round((cx + Math.cos(a) * outerR) / px) * px - Math.floor(px / 2);
      var oy = Math.round((cy + Math.sin(a) * outerR) / px) * px - Math.floor(px / 2);
      ctx.fillRect(ox, oy, px, px);
    }

    // Inner accent stepped pixel ring
    for (var j = 0; j < steps; j++) {
      var a2 = (j / steps) * Math.PI * 2;
      var isTopLeft = a2 > Math.PI * 0.95 && a2 < Math.PI * 1.65;
      ctx.fillStyle = (highlightColor && isTopLeft) ? highlightColor : innerColor;
      var ix = Math.round((cx + Math.cos(a2) * innerR) / px) * px - Math.floor(px / 2);
      var iy = Math.round((cy + Math.sin(a2) * innerR) / px) * px - Math.floor(px / 2);
      ctx.fillRect(ix, iy, px, px);
    }
  }

  function drawFaceCircle(ctx, charId, cx, cy, radius) {
    var avatar = avatarCanvases[charId];
    var d = radius * 2;

    if (avatar) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      try {
        ctx.imageSmoothingQuality = 'high';
      } catch (e) {}
      ctx.drawImage(avatar, cx - radius, cy - radius, d, d);
      ctx.restore();
    } else {
      // Clean fallback badge while image is loading
      var ch = findCharacter(charId);
      var label = ch && ch.name ? ch.name.charAt(0).toUpperCase() : '?';
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = '#3a4f7a';
      ctx.fill();
      ctx.fillStyle = '#fff5cc';
      ctx.font = 'bold ' + Math.round(radius * 0.95) + 'px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy + 1);
      ctx.restore();
    }
  }

  function drawPixelWing(ctx, radius, flapWave, isBackWing) {
    // 8-bit stepped pixel wing attached to the side of the character
    var p = 3; // pixel block size
    ctx.save();

    if (isBackWing) {
      ctx.translate(-radius * 0.45, -radius * 0.15);
      ctx.rotate(-0.45 + flapWave * 0.55);
      ctx.scale(0.82, 0.82);
    } else {
      ctx.translate(-radius * 0.62, radius * 0.08);
      ctx.rotate(-0.18 + flapWave * 0.72);
    }

    // Dark pixel outline
    ctx.fillStyle = '#1b1410';
    ctx.fillRect(-5 * p, -2 * p, 6 * p, 4 * p);
    ctx.fillRect(-6 * p, -1 * p, 2 * p, 3 * p);
    ctx.fillRect(-4 * p, 2 * p, 4 * p, 1 * p);

    // Cream/white wing fill
    ctx.fillStyle = isBackWing ? '#dcd3b8' : '#fff7df';
    ctx.fillRect(-4 * p, -1 * p, 4 * p, 2 * p);
    ctx.fillRect(-5 * p, 0, 2 * p, 1 * p);

    // Warm gold feather accent
    ctx.fillStyle = isBackWing ? '#c9972c' : '#f4c430';
    ctx.fillRect(-3 * p, 1 * p, 3 * p, 1 * p);
    ctx.fillRect(-5 * p, -1 * p, 1 * p, 1 * p);

    ctx.restore();
  }

  function drawPuffs(ctx) {
    if (puffs.length === 0) return;
    ctx.save();
    for (var i = 0; i < puffs.length; i++) {
      var p = puffs[i];
      var alpha = clamp(p.life / p.maxLife, 0, 1) * 0.75;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.gold ? '#ffe47a' : '#fffaf0';
      var s = p.size;
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
    }
    ctx.restore();
  }

  function draw(ctx) {
    if (!ctx) return;
    var cfg = getConfig();
    var r = typeof cfg.VISUAL_RADIUS === 'number' ? cfg.VISUAL_RADIUS : DEFAULT_CONFIG.VISUAL_RADIUS;
    var flapWave = state.alive ? Math.sin(state.wingPhase) : -0.35;

    drawPuffs(ctx);

    ctx.save();
    ctx.translate(state.x, state.y);
    ctx.rotate(state.angle);

    // Subtle back wing for depth
    drawPixelWing(ctx, r, -flapWave * 0.6, true);

    // Crisp circular face badge
    drawFaceCircle(ctx, selectedCharId, 0, 0, r);

    // 8-bit dark + gold stepped pixel border ring
    drawPixelRing(ctx, 0, 0, r, '#1b1410', '#f4c430', '#fff2a6');

    // Foreground flapping 8-bit pixel wing
    drawPixelWing(ctx, r, flapWave, false);

    ctx.restore();
  }

  function drawAvatar(ctx, charId, cx, cy, radius, isSelected) {
    if (!ctx) return;

    ctx.save();

    if (isSelected) {
      // Subtle golden pixel aura behind selected avatar
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 215, 74, 0.28)';
      ctx.fill();
    }

    drawFaceCircle(ctx, charId, cx, cy, radius);

    if (isSelected) {
      drawPixelRing(ctx, cx, cy, radius, '#1b1410', '#ffd43b', '#fff5b8');
      // Corner pixel sparkles for selected frame
      var sp = Math.max(2, Math.round(radius * 0.12));
      var off = Math.round(radius * 0.86);
      ctx.fillStyle = '#fff5b8';
      ctx.fillRect(Math.round(cx - off - sp / 2), Math.round(cy - off - sp / 2), sp, sp);
      ctx.fillRect(Math.round(cx + off - sp / 2), Math.round(cy - off - sp / 2), sp, sp);
      ctx.fillRect(Math.round(cx - off - sp / 2), Math.round(cy + off - sp / 2), sp, sp);
      ctx.fillRect(Math.round(cx + off - sp / 2), Math.round(cy + off - sp / 2), sp, sp);
    } else {
      drawPixelRing(ctx, cx, cy, radius, '#1b1410', '#9aa5b1', '#d8dee9');
    }

    ctx.restore();
  }

  OCBirds.Player = {
    init: init,
    isReady: isReady,
    getCharacters: getCharacters,
    getCharacter: getCharacter,
    setCharacter: setCharacter,
    reset: reset,
    updateIdle: updateIdle,
    flap: flap,
    kill: kill,
    update: update,
    getState: getState,
    draw: draw,
    drawAvatar: drawAvatar
  };
})();
