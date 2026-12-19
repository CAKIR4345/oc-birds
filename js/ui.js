(function () {
  'use strict';

  var OCBirds = (window.OCBirds = window.OCBirds || {});

  var FONT_FAMILY = "'Press Start 2P', 'Courier New', monospace";

  var layoutState = {
    viewWidth: 480,
    viewHeight: 640,
    charCards: [],
    playBtn: null,
    replayBtn: null,
    charSelectBtn: null
  };

  function getCharacters() {
    if (OCBirds.Player && typeof OCBirds.Player.getCharacters === 'function') {
      return OCBirds.Player.getCharacters() || [];
    }
    if (OCBirds.CONFIG && Array.isArray(OCBirds.CONFIG.CHARACTERS)) {
      return OCBirds.CONFIG.CHARACTERS;
    }
    return [];
  }

  function getGroundY(viewHeight) {
    var gh = (OCBirds.CONFIG && OCBirds.CONFIG.GROUND_HEIGHT) || 96;
    return viewHeight - gh;
  }

  function setPixelFont(ctx, sizePx) {
    ctx.font = 'bold ' + Math.round(sizePx) + 'px ' + FONT_FAMILY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }

  function drawPixelText(ctx, text, x, y, sizePx, fillColor, strokeColor, strokeWidth, shadowOffset) {
    var px = Math.round(x);
    var py = Math.round(y);
    var sw = strokeWidth || 4;
    var sh = shadowOffset || 0;

    ctx.save();
    setPixelFont(ctx, sizePx);
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 2;

    if (sh > 0) {
      ctx.fillStyle = 'rgba(18, 12, 10, 0.55)';
      ctx.fillText(text, px + sh, py + sh);
    }

    if (strokeColor && sw > 0) {
      ctx.lineWidth = sw * 2;
      ctx.strokeStyle = strokeColor;
      ctx.strokeText(text, px, py);
    }

    ctx.fillStyle = fillColor;
    ctx.fillText(text, px, py);
    ctx.restore();
  }

  function drawPixelPanel(ctx, x, y, w, h, opts) {
    var rx = Math.round(x);
    var ry = Math.round(y);
    var rw = Math.round(w);
    var rh = Math.round(h);
    var border = (opts && opts.border) || 4;
    var shadow = (opts && typeof opts.shadow === 'number') ? opts.shadow : 6;
    var fill = (opts && opts.fill) || '#ded895';
    var borderColor = (opts && opts.borderColor) || '#2b1d12';
    var hiColor = (opts && opts.highlight) || '#f6f1c7';
    var loColor = (opts && opts.lowlight) || '#b5ab68';

    ctx.save();

    // Drop shadow
    if (shadow > 0) {
      ctx.fillStyle = 'rgba(20, 14, 10, 0.42)';
      ctx.fillRect(rx + shadow, ry + shadow, rw, rh);
    }

    // Outer border (stepped pixel corners: leave 2px corners cut for retro feel)
    ctx.fillStyle = borderColor;
    ctx.fillRect(rx + 2, ry, rw - 4, rh);
    ctx.fillRect(rx, ry + 2, rw, rh - 4);

    // Main fill
    ctx.fillStyle = fill;
    ctx.fillRect(rx + border, ry + border, rw - border * 2, rh - border * 2);

    // Inner top & left highlight
    ctx.fillStyle = hiColor;
    ctx.fillRect(rx + border, ry + border, rw - border * 2, 4);
    ctx.fillRect(rx + border, ry + border, 4, rh - border * 2);

    // Inner bottom & right bevel
    ctx.fillStyle = loColor;
    ctx.fillRect(rx + border, ry + rh - border - 4, rw - border * 2, 4);
    ctx.fillRect(rx + rw - border - 4, ry + border, 4, rh - border * 2);

    ctx.restore();
  }

  function drawPixelButton(ctx, rect, label, opts) {
    if (!rect) return;
    var rx = Math.round(rect.x);
    var ry = Math.round(rect.y);
    var rw = Math.round(rect.w);
    var rh = Math.round(rect.h);
    var fill = (opts && opts.fill) || '#59c135';
    var highlight = (opts && opts.highlight) || '#9cdb43';
    var lowlight = (opts && opts.lowlight) || '#248232';
    var borderColor = (opts && opts.borderColor) || '#1c120b';
    var textColor = (opts && opts.textColor) || '#ffffff';
    var fontSize = (opts && opts.fontSize) || 16;

    drawPixelPanel(ctx, rx, ry, rw, rh, {
      border: 4,
      shadow: 5,
      fill: fill,
      highlight: highlight,
      lowlight: lowlight,
      borderColor: borderColor
    });

    // Subtle pixel shine dot in top-left corner
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rx + 8, ry + 8, 4, 4);

    drawPixelText(
      ctx,
      label,
      rx + rw / 2,
      ry + rh / 2 + 1,
      fontSize,
      textColor,
      '#1c120b',
      2.5,
      2
    );
  }

  function computeLayout(viewWidth, viewHeight) {
    var chars = getCharacters();
    var count = chars.length;
    var cx = Math.round(viewWidth / 2);
    var groundY = getGroundY(viewHeight);
    var isNarrow = viewWidth < 540;

    layoutState.viewWidth = viewWidth;
    layoutState.viewHeight = viewHeight;
    layoutState.charCards = [];

    // MENU character cards layout
    if (count > 0) {
      if (isNarrow) {
        // 2-row grid: 3 on top, remaining (2) centered on bottom
        var topCount = Math.min(3, count);
        var botCount = Math.max(0, count - topCount);
        var gapX = 10;
        var gapY = 12;
        var maxRowW = Math.min(viewWidth - 28, 340);
        var cardW = Math.floor((maxRowW - gapX * (topCount - 1)) / topCount);
        cardW = Math.max(88, Math.min(108, cardW));
        var cardH = 104;
        var avatarR = 27;
        var startY = 158;

        var row1TotalW = topCount * cardW + (topCount - 1) * gapX;
        var row1StartX = Math.round(cx - row1TotalW / 2);
        for (var i = 0; i < topCount; i++) {
          var x1 = row1StartX + i * (cardW + gapX);
          layoutState.charCards.push({
            id: chars[i].id,
            name: chars[i].name,
            x: x1,
            y: startY,
            w: cardW,
            h: cardH,
            avatarCx: Math.round(x1 + cardW / 2),
            avatarCy: Math.round(startY + 42),
            avatarR: avatarR
          });
        }

        if (botCount > 0) {
          var row2TotalW = botCount * cardW + (botCount - 1) * (gapX + 4);
          var row2StartX = Math.round(cx - row2TotalW / 2);
          var row2Y = startY + cardH + gapY;
          for (var j = 0; j < botCount; j++) {
            var idx = topCount + j;
            var x2 = row2StartX + j * (cardW + gapX + 4);
            layoutState.charCards.push({
              id: chars[idx].id,
              name: chars[idx].name,
              x: x2,
              y: row2Y,
              w: cardW,
              h: cardH,
              avatarCx: Math.round(x2 + cardW / 2),
              avatarCy: Math.round(row2Y + 42),
              avatarR: avatarR
            });
          }
        }
      } else {
        // Single centered row of 5 cards for tablet/desktop
        var gapDesktop = 14;
        var usableW = Math.min(viewWidth - 48, 660);
        var dCardW = Math.floor((usableW - gapDesktop * (count - 1)) / count);
        dCardW = Math.max(92, Math.min(120, dCardW));
        var dCardH = 132;
        var dAvatarR = Math.min(34, Math.floor(dCardW * 0.31));
        var totalW = count * dCardW + (count - 1) * gapDesktop;
        var startX = Math.round(cx - totalW / 2);
        var rowY = 204;

        for (var k = 0; k < count; k++) {
          var kx = startX + k * (dCardW + gapDesktop);
          layoutState.charCards.push({
            id: chars[k].id,
            name: chars[k].name,
            x: kx,
            y: rowY,
            w: dCardW,
            h: dCardH,
            avatarCx: Math.round(kx + dCardW / 2),
            avatarCy: Math.round(rowY + 52),
            avatarR: dAvatarR
          });
        }
      }
    }

    // MENU "OYNA" button
    var playW = isNarrow ? Math.min(220, viewWidth - 48) : 244;
    var playH = 58;
    var playY = isNarrow ? 412 : 390;
    if (playY + playH > groundY - 20) {
      playY = groundY - playH - 20;
    }
    layoutState.playBtn = {
      x: Math.round(cx - playW / 2),
      y: Math.round(playY),
      w: playW,
      h: playH
    };

    // GAMEOVER buttons
    if (viewWidth < 560) {
      var stackW = Math.min(286, viewWidth - 36);
      var stackH = 50;
      var btn1Y = 344;
      var btn2Y = btn1Y + stackH + 14;
      layoutState.replayBtn = {
        x: Math.round(cx - stackW / 2),
        y: btn1Y,
        w: stackW,
        h: stackH
      };
      layoutState.charSelectBtn = {
        x: Math.round(cx - stackW / 2),
        y: btn2Y,
        w: stackW,
        h: stackH
      };
    } else {
      var sideW = 248;
      var sideH = 54;
      var sideGap = 18;
      var pairW = sideW * 2 + sideGap;
      var pairStartX = Math.round(cx - pairW / 2);
      var sideY = 358;
      layoutState.replayBtn = {
        x: pairStartX,
        y: sideY,
        w: sideW,
        h: sideH
      };
      layoutState.charSelectBtn = {
        x: pairStartX + sideW + sideGap,
        y: sideY,
        w: sideW,
        h: sideH
      };
    }
  }

  function pointInRect(px, py, rect) {
    if (!rect) return false;
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }

  function drawTitleBanner(ctx, viewWidth, elapsedSec) {
    var title = (OCBirds.CONFIG && OCBirds.CONFIG.TITLE) || 'OÇ BIRDS';
    var cx = Math.round(viewWidth / 2);
    var isNarrow = viewWidth < 540;
    var bob = Math.round(Math.sin(elapsedSec * 3.2) * 4);
    var titleY = (isNarrow ? 74 : 98) + bob;
    var fontSize = isNarrow ? (viewWidth < 400 ? 28 : 34) : 44;

    // Backing shadow layer for extra arcade depth
    drawPixelText(ctx, title, cx, titleY + 5, fontSize, '#b54d14', '#1c120b', 5, 0);
    // Main warm gold title
    drawPixelText(ctx, title, cx, titleY, fontSize, '#ffd94a', '#1c120b', 4.5, 0);
    // Subtle top cream highlight pass
    ctx.save();
    setPixelFont(ctx, fontSize);
    ctx.fillStyle = '#fff6c2';
    ctx.beginPath();
    ctx.rect(0, titleY - fontSize * 0.65, viewWidth, fontSize * 0.42);
    ctx.clip();
    ctx.fillText(title, cx, titleY);
    ctx.restore();
  }

  function drawMenu(ctx, viewWidth, viewHeight, stateData) {
    var elapsedSec = (stateData && stateData.elapsedSec) || 0;
    var selectedId = stateData && stateData.selectedCharId;
    var cx = Math.round(viewWidth / 2);
    var isNarrow = viewWidth < 540;

    drawTitleBanner(ctx, viewWidth, elapsedSec);

    // Character picker prompt
    var subY = isNarrow ? 132 : 172;
    drawPixelText(
      ctx,
      'KARAKTER SEÇ',
      cx,
      subY,
      isNarrow ? 12 : 14,
      '#ffffff',
      '#1c120b',
      3,
      2
    );

    // Draw character cards
    var pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 6.0);
    var cards = layoutState.charCards;
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var isSelected = card.id === selectedId;

      if (isSelected) {
        // Outer glowing gold aura
        ctx.save();
        ctx.fillStyle = 'rgba(255, 217, 74, ' + (0.28 + pulse * 0.28).toFixed(3) + ')';
        ctx.fillRect(card.x - 5, card.y - 5, card.w + 10, card.h + 10);
        ctx.restore();

        drawPixelPanel(ctx, card.x, card.y, card.w, card.h, {
          border: 4,
          shadow: 5,
          fill: '#fff1b8',
          highlight: '#ffffff',
          lowlight: '#e0a938',
          borderColor: '#f5b800'
        });

        // Crisp dark inner pixel outline so gold frame pops on bright sky
        ctx.save();
        ctx.strokeStyle = '#1c120b';
        ctx.lineWidth = 2;
        ctx.strokeRect(card.x - 1, card.y - 1, card.w + 2, card.h + 2);
        ctx.restore();
      } else {
        drawPixelPanel(ctx, card.x, card.y, card.w, card.h, {
          border: 3,
          shadow: 4,
          fill: 'rgba(240, 234, 200, 0.92)',
          highlight: '#ffffff',
          lowlight: '#b8ae7a',
          borderColor: '#2b1d12'
        });
      }

      // Draw circular face avatar via Player.drawAvatar
      if (OCBirds.Player && typeof OCBirds.Player.drawAvatar === 'function') {
        OCBirds.Player.drawAvatar(ctx, card.id, card.avatarCx, card.avatarCy, card.avatarR, isSelected);
      } else {
        ctx.save();
        ctx.fillStyle = '#d4c88c';
        ctx.beginPath();
        ctx.arc(card.avatarCx, card.avatarCy, card.avatarR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Character name label underneath avatar
      var labelY = card.y + card.h - (isNarrow ? 17 : 22);
      drawPixelText(
        ctx,
        card.name,
        card.avatarCx,
        labelY,
        isNarrow ? 10 : 12,
        isSelected ? '#a34800' : '#2b1d12',
        isSelected ? '#fff6c2' : null,
        isSelected ? 1.5 : 0,
        0
      );
    }

    // Chunky retro pixel "OYNA" button
    drawPixelButton(ctx, layoutState.playBtn, 'OYNA', {
      fill: '#59c135',
      highlight: '#9cdb43',
      lowlight: '#248232',
      fontSize: isNarrow ? 18 : 20
    });
  }

  function drawScoreHUD(ctx, viewWidth, score) {
    var cx = Math.round(viewWidth / 2);
    var scoreText = String(typeof score === 'number' ? score : 0);
    drawPixelText(ctx, scoreText, cx, 56, 36, '#ffffff', '#18120c', 5, 4);
  }

  function drawReady(ctx, viewWidth, viewHeight, stateData) {
    var elapsedSec = (stateData && stateData.elapsedSec) || 0;
    var score = (stateData && typeof stateData.score === 'number') ? stateData.score : 0;
    var cx = Math.round(viewWidth / 2);
    var isNarrow = viewWidth < 460;

    // Big pixel score "0" at top-center
    drawScoreHUD(ctx, viewWidth, score);

    // "HAZIR OL!" banner
    var bob = Math.round(Math.sin(elapsedSec * 4.0) * 3);
    drawPixelText(
      ctx,
      'HAZIR OL!',
      cx,
      152 + bob,
      isNarrow ? 24 : 30,
      '#ffd94a',
      '#1c120b',
      4.5,
      4
    );

    // Concise tap/Space hint pill below the bobbing bird
    var hintY = 398;
    var boxW = Math.min(viewWidth - 28, isNarrow ? 332 : 410);
    var boxH = 54;
    var boxX = Math.round(cx - boxW / 2);
    var boxY = Math.round(hintY - boxH / 2);

    ctx.save();
    ctx.globalAlpha = 0.86 + 0.14 * Math.sin(elapsedSec * 4.5);
    drawPixelPanel(ctx, boxX, boxY, boxW, boxH, {
      border: 3,
      shadow: 4,
      fill: '#23323d',
      highlight: '#455f73',
      lowlight: '#131d24',
      borderColor: '#120d0a'
    });

    drawPixelText(
      ctx,
      'Zıplamak için Space veya Dokun',
      cx,
      hintY + 1,
      isNarrow ? 9 : 11,
      '#ffffff',
      '#120d0a',
      2,
      0
    );
    ctx.restore();
  }

  function drawGameOver(ctx, viewWidth, viewHeight, stateData) {
    var elapsedSec = (stateData && stateData.elapsedSec) || 0;
    var score = (stateData && typeof stateData.score === 'number') ? stateData.score : 0;
    var bestScore = (stateData && typeof stateData.bestScore === 'number') ? stateData.bestScore : 0;
    var isNewBest = Boolean(stateData && stateData.isNewBest);
    var cx = Math.round(viewWidth / 2);
    var isNarrow = viewWidth < 460;

    // Retro pixel "OYUN BİTTİ" header
    drawPixelText(
      ctx,
      'OYUN BİTTİ',
      cx,
      98,
      isNarrow ? 24 : 32,
      '#ff7b3b',
      '#1c120b',
      4.5,
      4
    );

    // Classic tan/cream retro pixel score card box (ONLY SKOR + BEST + optional YENİ! tag)
    var cardW = Math.min(316, viewWidth - 36);
    var cardH = 166;
    var cardX = Math.round(cx - cardW / 2);
    var cardY = 148;

    drawPixelPanel(ctx, cardX, cardY, cardW, cardH, {
      border: 4,
      shadow: 6,
      fill: '#ded895',
      highlight: '#f7f2c8',
      lowlight: '#b5ab68',
      borderColor: '#3a2618'
    });

    // Subtle pixel divider line inside card
    ctx.fillStyle = '#c4ba78';
    ctx.fillRect(cardX + 20, cardY + 84, cardW - 40, 3);
    ctx.fillStyle = '#f2ecc0';
    ctx.fillRect(cardX + 20, cardY + 87, cardW - 40, 2);

    // SKOR row
    drawPixelText(ctx, 'SKOR', cx, cardY + 28, 12, '#a35224', null, 0, 0);
    drawPixelText(ctx, String(score), cx, cardY + 60, 26, '#ffffff', '#2b1d12', 3.5, 2);

    // BEST row
    drawPixelText(ctx, 'BEST', cx, cardY + 108, 12, '#a35224', null, 0, 0);
    drawPixelText(ctx, String(bestScore), cx, cardY + 140, 26, '#ffffff', '#2b1d12', 3.5, 2);

    // Blinking red/gold "YENİ!" pixel tag ONLY when a new record was beaten this run
    if (isNewBest) {
      var blinkOn = Math.floor(elapsedSec * 4) % 2 === 0;
      var tagW = 64;
      var tagH = 22;
      var tagX = Math.round(cx + 46);
      var tagY = cardY + 97;

      // Ensure tag stays inside card right border
      if (tagX + tagW > cardX + cardW - 12) {
        tagX = cardX + cardW - tagW - 12;
      }

      ctx.save();
      ctx.fillStyle = '#1c120b';
      ctx.fillRect(tagX - 2, tagY - 2, tagW + 4, tagH + 4);
      ctx.fillStyle = blinkOn ? '#e53935' : '#f59e0b';
      ctx.fillRect(tagX, tagY, tagW, tagH);
      drawPixelText(
        ctx,
        'YENİ!',
        tagX + tagW / 2,
        tagY + tagH / 2 + 1,
        9,
        blinkOn ? '#fff6c2' : '#ffffff',
        '#1c120b',
        1.5,
        0
      );
      ctx.restore();
    }

    // Two chunky pixel buttons below the card
    drawPixelButton(ctx, layoutState.replayBtn, 'TEKRAR OYNA', {
      fill: '#59c135',
      highlight: '#9cdb43',
      lowlight: '#248232',
      fontSize: isNarrow ? 13 : 14
    });

    drawPixelButton(ctx, layoutState.charSelectBtn, 'KARAKTER DEĞİŞTİR', {
      fill: '#e88b28',
      highlight: '#ffc857',
      lowlight: '#b55614',
      fontSize: isNarrow ? 11 : 11
    });
  }

  var UI = {
    init: function () {
      computeLayout(layoutState.viewWidth, layoutState.viewHeight);
    },

    draw: function (ctx, viewWidth, viewHeight, stateData) {
      if (!ctx) return;
      computeLayout(viewWidth, viewHeight);

      var state = (stateData && stateData.state) || 'MENU';

      ctx.save();
      ctx.imageSmoothingEnabled = false;

      if (state === 'MENU') {
        drawMenu(ctx, viewWidth, viewHeight, stateData);
      } else if (state === 'READY') {
        drawReady(ctx, viewWidth, viewHeight, stateData);
      } else if (state === 'PLAYING' || state === 'DYING') {
        drawScoreHUD(ctx, viewWidth, stateData ? stateData.score : 0);
      } else if (state === 'GAMEOVER') {
        drawGameOver(ctx, viewWidth, viewHeight, stateData);
      }

      ctx.restore();
    },

    handlePointer: function (logicalX, logicalY, state, callbacks) {
      var cb = callbacks || {};

      if (state === 'MENU') {
        // Check character cards
        for (var i = 0; i < layoutState.charCards.length; i++) {
          var card = layoutState.charCards[i];
          if (pointInRect(logicalX, logicalY, card)) {
            if (typeof cb.onSelectChar === 'function') {
              cb.onSelectChar(card.id);
            }
            return true;
          }
        }
        // Check OYNA button
        if (pointInRect(logicalX, logicalY, layoutState.playBtn)) {
          if (typeof cb.onStartGame === 'function') {
            cb.onStartGame();
          }
          return true;
        }
        return false;
      }

      if (state === 'GAMEOVER') {
        if (pointInRect(logicalX, logicalY, layoutState.replayBtn)) {
          if (typeof cb.onReplay === 'function') {
            cb.onReplay();
          }
          return true;
        }
        if (pointInRect(logicalX, logicalY, layoutState.charSelectBtn)) {
          if (typeof cb.onOpenCharSelect === 'function') {
            cb.onOpenCharSelect();
          }
          return true;
        }
        return false;
      }

      return false;
    }
  };

  OCBirds.UI = UI;
})();
