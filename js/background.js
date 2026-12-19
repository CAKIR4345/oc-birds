(function (global) {
    'use strict';

    var OCBirds = global.OCBirds = global.OCBirds || {};

    function getConfig() {
        return OCBirds.CONFIG || {
            LOGICAL_HEIGHT: 640,
            GROUND_HEIGHT: 96
        };
    }

    // Pixel-snapped rectangle helper for crisp 8-bit retro look
    function px(ctx, x, y, w, h, color) {
        if (color) {
            ctx.fillStyle = color;
        }
        ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
    }

    var state = {
        viewWidth: 480,
        viewHeight: 640,
        groundOffset: 0,
        cityOffset: 0,
        farHillOffset: 0,
        waterOffset: 0,
        kizKulesiOffset: 0,
        ambientTime: 0,
        clouds: [],
        seagulls: [],
        ferry: {
            x: 120,
            dir: 1,
            speed: 26,
            smokeTimer: 0,
            smokes: []
        }
    };

    var CITY_TILE_WIDTH = 760;
    var KIZ_TILE_WIDTH = 920;

    function initEntities(viewWidth, viewHeight) {
        var w = Math.max(360, viewWidth || 480);
        var h = Math.max(400, viewHeight || 640);

        state.clouds = [
            { x: 40, y: 54, scale: 1.0, speed: 8 },
            { x: w * 0.34, y: 92, scale: 0.8, speed: 6 },
            { x: w * 0.68, y: 46, scale: 1.15, speed: 10 },
            { x: w * 0.92, y: 112, scale: 0.75, speed: 7 },
            { x: w * 1.25, y: 68, scale: 0.95, speed: 9 }
        ];

        state.seagulls = [
            { x: w * 0.22, y: 128, speed: 24, phase: 0.0, scale: 1 },
            { x: w * 0.56, y: 94, speed: 30, phase: 2.1, scale: 1 },
            { x: w * 0.84, y: 152, speed: 20, phase: 4.3, scale: 0.85 },
            { x: w * 1.12, y: 110, speed: 27, phase: 1.2, scale: 1 }
        ];

        state.ferry = {
            x: Math.floor(w * 0.28),
            dir: 1,
            speed: 24,
            smokeTimer: 0,
            smokes: []
        };
    }

    function init(viewWidth, viewHeight) {
        state.viewWidth = viewWidth || 480;
        state.viewHeight = viewHeight || getConfig().LOGICAL_HEIGHT || 640;
        state.groundOffset = 0;
        state.cityOffset = 0;
        state.farHillOffset = 0;
        state.waterOffset = 0;
        state.kizKulesiOffset = 0;
        state.ambientTime = 0;
        initEntities(state.viewWidth, state.viewHeight);
    }

    function resize(viewWidth, viewHeight) {
        state.viewWidth = viewWidth || state.viewWidth;
        state.viewHeight = viewHeight || state.viewHeight;
        if (state.clouds.length === 0) {
            initEntities(state.viewWidth, state.viewHeight);
        }
    }

    function update(dt, scrollSpeed, isScrolling) {
        var safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
        var speed = scrollSpeed || 0;
        var w = Math.max(360, state.viewWidth);

        state.ambientTime += safeDt;

        // Scroll ground and city parallax only when actively scrolling
        if (isScrolling) {
            state.groundOffset = (state.groundOffset + speed * safeDt) % 64;
            state.cityOffset = (state.cityOffset + speed * 0.16 * safeDt) % CITY_TILE_WIDTH;
            state.farHillOffset = (state.farHillOffset + speed * 0.08 * safeDt) % CITY_TILE_WIDTH;
            state.waterOffset = (state.waterOffset + speed * 0.32 * safeDt) % 64;
            state.kizKulesiOffset = (state.kizKulesiOffset + speed * 0.24 * safeDt) % KIZ_TILE_WIDTH;
        }

        // Gentle ambient cloud drift
        var cloudBoost = isScrolling ? speed * 0.04 : 0;
        for (var i = 0; i < state.clouds.length; i++) {
            var c = state.clouds[i];
            c.x -= (c.speed + cloudBoost) * safeDt;
            if (c.x < -140) {
                c.x = w + 80 + (i * 37) % 120;
            }
        }

        // Flapping pixel seagulls (martilar)
        for (var g = 0; g < state.seagulls.length; g++) {
            var gull = state.seagulls[g];
            gull.phase += safeDt * 7.5;
            gull.x -= (gull.speed + (isScrolling ? speed * 0.05 : 0)) * safeDt;
            if (gull.x < -40) {
                gull.x = w + 30 + (g * 61) % 140;
                gull.y = 74 + ((g * 43 + Math.floor(state.ambientTime * 11)) % 110);
            }
        }

        // Animated Sehir Hatlari ferry chugging across the Bosphorus
        var ferry = state.ferry;
        var ferryWorldDrift = isScrolling ? speed * 0.12 : 0;
        ferry.x += (ferry.dir * ferry.speed - ferryWorldDrift * 0.25) * safeDt;
        if (ferry.x > w + 110) {
            ferry.x = -120;
        } else if (ferry.x < -140) {
            ferry.x = w + 90;
        }

        // Ferry pixel smoke rings
        ferry.smokeTimer += safeDt;
        if (ferry.smokeTimer >= 0.42) {
            ferry.smokeTimer = 0;
            ferry.smokes.push({
                x: ferry.x + (ferry.dir > 0 ? 44 : 36),
                y: 0, // relative to ferry funnel top
                age: 0,
                maxAge: 1.8
            });
        }
        for (var s = ferry.smokes.length - 1; s >= 0; s--) {
            var sm = ferry.smokes[s];
            sm.age += safeDt;
            sm.x -= (10 + (isScrolling ? speed * 0.08 : 0)) * safeDt;
            sm.y -= 14 * safeDt;
            if (sm.age >= sm.maxAge) {
                ferry.smokes.splice(s, 1);
            }
        }
    }

    // ---- Sky, Sun, Clouds, Seagulls ----

    function drawSky(ctx, viewWidth, waterY) {
        // Classic Flappy Bird daytime sky #70c5ce with crisp retro horizontal bands
        px(ctx, 0, 0, viewWidth, waterY, '#70c5ce');

        // Upper zenith slightly deeper cyan-blue bands
        px(ctx, 0, 0, viewWidth, 44, '#5eb8c6');
        px(ctx, 0, 44, viewWidth, 28, '#67bfc9');

        // Lower horizon warm pastel glow bands
        var horizonStart = Math.max(120, waterY - 120);
        px(ctx, 0, horizonStart, viewWidth, 36, '#84d1d6');
        px(ctx, 0, horizonStart + 36, viewWidth, 36, '#a0dfe0');
        px(ctx, 0, horizonStart + 72, viewWidth, waterY - (horizonStart + 72), '#c5ece6');

        // Crisp 8-bit pixel sun with stepped concentric glow in upper right
        var sunX = Math.floor(viewWidth * 0.78);
        var sunY = 74;
        // Outer glow
        px(ctx, sunX - 36, sunY - 24, 72, 48, 'rgba(255, 248, 200, 0.22)');
        px(ctx, sunX - 28, sunY - 32, 56, 64, 'rgba(255, 248, 200, 0.22)');
        // Mid glow
        px(ctx, sunX - 24, sunY - 16, 48, 32, 'rgba(255, 244, 178, 0.42)');
        px(ctx, sunX - 16, sunY - 24, 32, 48, 'rgba(255, 244, 178, 0.42)');
        // Pixel sun core
        px(ctx, sunX - 16, sunY - 12, 32, 24, '#fff29c');
        px(ctx, sunX - 12, sunY - 16, 24, 32, '#fff29c');
        px(ctx, sunX - 10, sunY - 10, 20, 20, '#fffbe0');
    }

    function drawPixelCloud(ctx, x, y, scale) {
        var s = Math.max(2, Math.round(4 * scale));
        var cx = Math.floor(x);
        var cy = Math.floor(y);

        // Shadow underside
        px(ctx, cx + s, cy + s * 4, s * 16, s * 2, '#d8eef0');
        px(ctx, cx + s * 2, cy + s * 5, s * 14, s, '#c3e2e6');

        // Main fluffy stepped body
        px(ctx, cx, cy + s * 2, s * 18, s * 3, '#f7fcfc');
        px(ctx, cx + s * 2, cy + s, s * 13, s * 2, '#ffffff');
        px(ctx, cx + s * 4, cy, s * 6, s * 2, '#ffffff');
        px(ctx, cx + s * 11, cy + s * 0.5, s * 4, s * 2, '#ffffff');

        // Bright top highlight pixels
        px(ctx, cx + s * 5, cy, s * 4, s, '#ffffff');
        px(ctx, cx + s, cy + s * 2, s * 3, s, '#ffffff');
    }

    function drawSeagull(ctx, gull) {
        var x = Math.floor(gull.x);
        var y = Math.floor(gull.y + Math.sin(gull.phase * 0.5) * 4);
        var p = gull.scale < 0.9 ? 2 : 3;
        var frame = Math.floor(gull.phase) % 4;

        // Body
        px(ctx, x, y, p * 3, p, '#ffffff');
        px(ctx, x - p, y, p, p, '#f4a236'); // beak pointing left
        px(ctx, x + p * 3, y, p, p, '#cfd8dc'); // tail tip

        // Flapping wings (8-bit stepped pixels)
        if (frame === 0) {
            // Wings up
            px(ctx, x + p, y - p, p, p, '#e3edf2');
            px(ctx, x + p * 2, y - p * 2, p * 2, p, '#ffffff');
            px(ctx, x + p * 3, y - p * 2, p, p, '#546e7a');
        } else if (frame === 1 || frame === 3) {
            // Wings level
            px(ctx, x + p, y - p, p * 2, p, '#ffffff');
            px(ctx, x + p * 2, y - p, p, p, '#607d8b');
        } else {
            // Wings down
            px(ctx, x + p, y + p, p, p, '#cfd8dc');
            px(ctx, x + p * 2, y + p * 2, p * 2, p, '#ffffff');
            px(ctx, x + p * 3, y + p * 2, p, p, '#546e7a');
        }
    }

    // ---- Istanbul Skyline Landmarks (Seamless Repeating Tile) ----

    function drawFarHills(ctx, startX, baseY) {
        // Soft distant Anatolian / European hills silhouette
        var blocks = [
            [0, 34, 96],
            [70, 52, 130],
            [180, 42, 110],
            [270, 60, 145],
            [390, 38, 120],
            [490, 56, 150],
            [620, 44, 150]
        ];
        for (var i = 0; i < blocks.length; i++) {
            var bx = startX + blocks[i][0];
            var bh = blocks[i][1];
            var bw = blocks[i][2];
            px(ctx, bx, baseY - bh, bw, bh, '#89c4ba');
            px(ctx, bx + 12, baseY - bh - 8, bw - 24, 8, '#89c4ba');
            px(ctx, bx + 28, baseY - bh - 14, bw - 56, 6, '#96cec4');
        }
    }

    function drawBogazKoprusu(ctx, x, baseY) {
        // Iconic Bosphorus Suspension Bridge (15 Temmuz Sehitler Koprusu)
        var tower1X = x + 36;
        var tower2X = x + 216;
        var deckY = baseY - 38;
        var towerTopY = baseY - 118;

        // Bridge deck (roadway)
        px(ctx, x - 10, deckY, 276, 6, '#5c6b78');
        px(ctx, x - 10, deckY, 276, 2, '#9eb0bd');

        // Towers (2 iconic H-shaped steel towers)
        var towers = [tower1X, tower2X];
        for (var t = 0; t < towers.length; t++) {
            var tx = towers[t];
            // Left and right legs
            px(ctx, tx, towerTopY, 6, baseY - towerTopY, '#6e7e8c');
            px(ctx, tx + 14, towerTopY, 6, baseY - towerTopY, '#5b6a78');
            // Highlight edge
            px(ctx, tx, towerTopY, 2, baseY - towerTopY, '#a6b7c4');
            // Cross beams
            px(ctx, tx + 6, towerTopY + 6, 8, 5, '#7e8f9e');
            px(ctx, tx + 6, towerTopY + 32, 8, 5, '#7e8f9e');
            px(ctx, tx + 6, towerTopY + 58, 8, 5, '#7e8f9e');
            // Red aviation beacon pixel at top
            px(ctx, tx + 2, towerTopY - 4, 2, 4, '#e5534b');
            px(ctx, tx + 16, towerTopY - 4, 2, 4, '#e5534b');
        }

        // Pixelated catenary main suspension cables & vertical hanger lines
        var spanStart = tower1X + 18;
        var spanEnd = tower2X + 2;
        var spanW = spanEnd - spanStart;
        var step = 6;
        for (var cx = spanStart; cx <= spanEnd; cx += step) {
            var u = (cx - spanStart) / spanW; // 0..1
            var sag = 4 * u * (1 - u); // 0 at towers, 1 at center
            var cy = Math.floor(towerTopY + 4 + sag * (deckY - towerTopY - 10));
            px(ctx, cx, cy, step, 3, '#4c5b69');
            // Vertical hanger cable every 12px
            if ((cx - spanStart) % 12 === 0 && cy + 3 < deckY) {
                px(ctx, cx + 2, cy + 3, 2, deckY - (cy + 3), '#889aa8');
            }
        }

        // Side approach cables
        for (var sx = 0; sx < 44; sx += 4) {
            var sy = Math.floor(towerTopY + 8 + (sx / 44) * (deckY - towerTopY - 8));
            px(ctx, tower1X - sx, sy, 4, 2, '#5a6a78');
            px(ctx, tower2X + 20 + sx, sy, 4, 2, '#5a6a78');
        }
    }

    function drawGalataKulesi(ctx, x, baseY) {
        // Iconic Galata Tower on the Beyoglu ridge
        var tx = x;
        var towerW = 36;
        var bodyTopY = baseY - 118;

        // Hillside foundation
        px(ctx, tx - 14, baseY - 36, 64, 36, '#6d9b7d');
        px(ctx, tx - 6, baseY - 44, 48, 8, '#7aad8b');

        // Cylindrical stone shaft
        px(ctx, tx, bodyTopY, towerW, 82, '#c8b28e');
        px(ctx, tx, bodyTopY, 8, 82, '#dfd0b4'); // sunlit left side
        px(ctx, tx + towerW - 8, bodyTopY, 8, 82, '#a7906c'); // shaded right side

        // Stone horizontal bands
        px(ctx, tx, bodyTopY + 24, towerW, 3, '#96805e');
        px(ctx, tx, bodyTopY + 52, towerW, 3, '#96805e');

        // Arched observation windows & balcony ring
        px(ctx, tx - 4, bodyTopY - 4, towerW + 8, 6, '#8f7958');
        px(ctx, tx - 2, bodyTopY - 6, towerW + 4, 2, '#e3d5ba');
        for (var w = 0; w < 3; w++) {
            px(ctx, tx + 5 + w * 10, bodyTopY + 6, 6, 10, '#3a4654');
            px(ctx, tx + 6 + w * 10, bodyTopY + 4, 4, 2, '#3a4654');
        }
        // Lower tiny windows
        px(ctx, tx + 14, bodyTopY + 34, 6, 8, '#4a5562');
        px(ctx, tx + 14, bodyTopY + 60, 6, 8, '#4a5562');

        // Conical pixel roof (stepped slate roof)
        var roofBaseY = bodyTopY - 6;
        px(ctx, tx - 2, roofBaseY - 8, towerW + 4, 8, '#4c5e70');
        px(ctx, tx + 2, roofBaseY - 16, towerW - 4, 8, '#586c80');
        px(ctx, tx + 6, roofBaseY - 24, towerW - 12, 8, '#4c5e70');
        px(ctx, tx + 10, roofBaseY - 32, towerW - 20, 8, '#586c80');
        px(ctx, tx + 14, roofBaseY - 38, towerW - 28, 6, '#445566');
        // Golden finial spire
        px(ctx, tx + 16, roofBaseY - 50, 4, 12, '#e8c451');
        px(ctx, tx + 14, roofBaseY - 44, 8, 3, '#e8c451');
    }

    function drawAyasofyaSultanahmet(ctx, x, baseY) {
        // Grand Ottoman/Byzantine domes & 4 slim pixel minarets
        var mx = x;

        // Base courtyard / stone walls
        px(ctx, mx + 12, baseY - 44, 136, 44, '#d9b991');
        px(ctx, mx + 12, baseY - 44, 136, 6, '#c49f74');
        px(ctx, mx + 24, baseY - 58, 112, 16, '#e2c59f');

        // Side half-domes
        px(ctx, mx + 26, baseY - 72, 28, 14, '#7d93a1');
        px(ctx, mx + 30, baseY - 78, 20, 6, '#90a6b5');
        px(ctx, mx + 106, baseY - 72, 28, 14, '#7d93a1');
        px(ctx, mx + 110, baseY - 78, 20, 6, '#90a6b5');

        // Main grand central dome (stepped 8-bit pixel dome)
        px(ctx, mx + 44, baseY - 84, 72, 26, '#708694');
        px(ctx, mx + 50, baseY - 94, 60, 10, '#8299a8');
        px(ctx, mx + 58, baseY - 102, 44, 8, '#95acb9');
        px(ctx, mx + 68, baseY - 108, 24, 6, '#a5bcc9');
        // Golden alem (crescent finial) on central dome
        px(ctx, mx + 78, baseY - 118, 4, 10, '#f0cc54');

        // Row of arched dome windows
        for (var dw = 0; dw < 7; dw++) {
            px(ctx, mx + 50 + dw * 9, baseY - 68, 5, 7, '#424e59');
        }
        // Lower facade arches
        for (var aw = 0; aw < 6; aw++) {
            px(ctx, mx + 24 + aw * 20, baseY - 30, 10, 14, '#8d6e52');
            px(ctx, mx + 26 + aw * 20, baseY - 28, 6, 12, '#4a3d33');
        }

        // 4 Slim pixel minarets (2 outer tall, 2 inner)
        var minarets = [
            { ox: 4, h: 124 },
            { ox: 26, h: 112 },
            { ox: 128, h: 112 },
            { ox: 150, h: 124 }
        ];
        for (var m = 0; m < minarets.length; m++) {
            var minX = mx + minarets[m].ox;
            var minH = minarets[m].h;
            var minTop = baseY - minH;
            // Shaft
            px(ctx, minX, minTop + 18, 8, minH - 18, '#e8dbc5');
            px(ctx, minX + 6, minTop + 18, 2, minH - 18, '#bfa98a');
            // Serefe (balconies)
            px(ctx, minX - 2, minTop + 34, 12, 4, '#c7b08f');
            px(ctx, minX - 2, minTop + 62, 12, 4, '#c7b08f');
            // Pointed lead cone spire
            px(ctx, minX, minTop + 10, 8, 8, '#5d707e');
            px(ctx, minX + 2, minTop + 4, 4, 6, '#6e8391');
            px(ctx, minX + 3, minTop - 4, 2, 8, '#f0cc54');
        }
    }

    function drawHillsideHouses(ctx, x, baseY) {
        // Colorful historic Balat/Uskudar pixel houses + cypress trees
        var houses = [
            { ox: 0, w: 28, h: 36, body: '#e59866', roof: '#a94a38' },
            { ox: 26, w: 26, h: 46, body: '#f2d388', roof: '#b5563c' },
            { ox: 50, w: 30, h: 32, body: '#85b8cb', roof: '#99483b' },
            { ox: 78, w: 24, h: 42, body: '#e28f83', roof: '#8f3f36' },
            { ox: 100, w: 28, h: 34, body: '#d9c5a0', roof: '#a64d3a' }
        ];

        // Green hill backdrop
        px(ctx, x - 8, baseY - 52, 144, 52, '#629972');
        px(ctx, x + 8, baseY - 62, 108, 12, '#72ab82');

        // Pixel cypress trees
        var trees = [x + 12, x + 64, x + 116];
        for (var t = 0; t < trees.length; t++) {
            var tx = trees[t];
            px(ctx, tx, baseY - 76, 8, 24, '#36694a');
            px(ctx, tx + 2, baseY - 84, 4, 8, '#36694a');
            px(ctx, tx, baseY - 74, 3, 18, '#46825c');
        }

        // Draw houses
        for (var i = 0; i < houses.length; i++) {
            var hs = houses[i];
            var hx = x + hs.ox;
            var hy = baseY - hs.h;
            // Wall
            px(ctx, hx, hy, hs.w, hs.h, hs.body);
            px(ctx, hx + hs.w - 4, hy, 4, hs.h, 'rgba(0,0,0,0.14)');
            // Sloped pixel roof
            px(ctx, hx - 2, hy - 6, hs.w + 4, 6, hs.roof);
            px(ctx, hx + 2, hy - 10, hs.w - 4, 4, hs.roof);
            // Tiny pixel windows
            px(ctx, hx + 5, hy + 7, 5, 6, '#3a4b5c');
            px(ctx, hx + hs.w - 11, hy + 7, 5, 6, '#3a4b5c');
            if (hs.h >= 38) {
                px(ctx, hx + 5, hy + 20, 5, 6, '#3a4b5c');
                px(ctx, hx + hs.w - 11, hy + 20, 5, 6, '#3a4b5c');
            }
        }
    }

    // ---- Bosphorus Water, Kiz Kulesi, Sehir Hatlari Ferry ----

    function drawKizKulesi(ctx, x, waterY) {
        // Maiden's Tower on its rocky islet in the Bosphorus
        var ix = Math.floor(x);
        var iy = Math.floor(waterY + 20);

        // Water foam around islet
        px(ctx, ix - 42, iy + 6, 84, 4, '#d9f7fa');

        // Rocky islet base
        px(ctx, ix - 36, iy, 72, 8, '#7c878e');
        px(ctx, ix - 30, iy - 4, 60, 6, '#98a3aa');

        // White outer fortress wall
        px(ctx, ix - 24, iy - 16, 48, 12, '#f4efe6');
        px(ctx, ix - 24, iy - 16, 48, 3, '#d6cbb8');
        // Tiny red roof wings
        px(ctx, ix - 22, iy - 20, 14, 4, '#c75243');
        px(ctx, ix + 8, iy - 20, 14, 4, '#c75243');

        // Central square-cylindrical tower
        px(ctx, ix - 10, iy - 40, 20, 24, '#f7f1e1');
        px(ctx, ix + 5, iy - 40, 5, 24, '#d9cdb8');
        // Windows
        px(ctx, ix - 3, iy - 33, 4, 5, '#3b4c5c');
        px(ctx, ix - 3, iy - 23, 4, 5, '#3b4c5c');
        // Balcony
        px(ctx, ix - 12, iy - 42, 24, 3, '#8b775c');
        // Upper lantern cupola
        px(ctx, ix - 6, iy - 50, 12, 8, '#fff7e6');
        px(ctx, ix - 3, iy - 48, 6, 4, '#546e7a');
        // Conical dark-red / copper roof & finial
        px(ctx, ix - 8, iy - 54, 16, 4, '#5a7870');
        px(ctx, ix - 5, iy - 58, 10, 4, '#6a8a81');
        px(ctx, ix - 2, iy - 62, 4, 4, '#5a7870');
        px(ctx, ix - 1, iy - 68, 2, 6, '#f2cc55');
    }

    function drawSehirHatlariFerry(ctx, waterY) {
        var ferry = state.ferry;
        var bob = Math.round(Math.sin(state.ambientTime * 4.2) * 1.5);
        var fx = Math.floor(ferry.x);
        var fy = Math.floor(waterY + 34 + bob);

        // Smoke rings rising from funnel
        for (var i = 0; i < ferry.smokes.length; i++) {
            var sm = ferry.smokes[i];
            var alpha = Math.max(0, 1 - sm.age / sm.maxAge);
            var size = sm.age < 0.6 ? 6 : (sm.age < 1.2 ? 8 : 10);
            ctx.fillStyle = 'rgba(245, 250, 252, ' + (alpha * 0.78).toFixed(2) + ')';
            ctx.fillRect(Math.floor(sm.x), Math.floor(fy - 34 + sm.y), size, size - 2);
        }

        // White foamy wake behind ferry
        var wakePhase = Math.floor(state.ambientTime * 8) % 2;
        px(ctx, fx - 18 - wakePhase * 4, fy + 10, 18, 3, '#d6f5f9');
        px(ctx, fx - 30 - wakePhase * 4, fy + 12, 10, 2, '#b0ebf2');

        // Classic Sehir Hatlari Ferry Hull (white with dark blue waterline & red keel)
        px(ctx, fx, fy + 2, 84, 10, '#ffffff');
        px(ctx, fx - 4, fy + 2, 4, 6, '#ffffff'); // stern
        px(ctx, fx + 84, fy + 2, 6, 6, '#ffffff'); // bow
        px(ctx, fx + 2, fy + 10, 82, 3, '#1f4e79'); // blue stripe
        px(ctx, fx + 4, fy + 13, 78, 2, '#c0392b'); // red waterline

        // Lower cabin deck with pixel windows
        px(ctx, fx + 8, fy - 8, 66, 10, '#f4f7f9');
        px(ctx, fx + 8, fy - 10, 66, 2, '#d5dee4');
        for (var w = 0; w < 8; w++) {
            px(ctx, fx + 12 + w * 8, fy - 6, 5, 5, '#3b6a8a');
        }

        // Upper bridge & open deck
        px(ctx, fx + 20, fy - 18, 42, 8, '#ffffff');
        px(ctx, fx + 48, fy - 16, 12, 5, '#2b4d66'); // captain bridge glass
        px(ctx, fx + 24, fy - 16, 20, 4, '#4e7e9e');

        // Iconic Yellow-and-Black Sehir Hatlari Smokestack (Baca)
        px(ctx, fx + 34, fy - 32, 12, 14, '#f5c531');
        px(ctx, fx + 34, fy - 32, 12, 4, '#24292e'); // black top rim
        px(ctx, fx + 34, fy - 24, 12, 3, '#24292e'); // black stripe
        px(ctx, fx + 36, fy - 28, 3, 10, '#ffe066'); // sunlit highlight

        // Tiny Turkish flag at stern
        px(ctx, fx + 2, fy - 14, 2, 16, '#607d8b');
        px(ctx, fx - 8, fy - 14, 10, 7, '#e30a17');
        px(ctx, fx - 4, fy - 12, 3, 3, '#ffffff');
    }

    function drawBosphorusWater(ctx, viewWidth, waterY, waterH) {
        // Multi-band turquoise-blue Istanbul Bogazi water
        px(ctx, 0, waterY, viewWidth, waterH, '#2596be');
        px(ctx, 0, waterY, viewWidth, 4, '#4fc3d9'); // distant shore shimmer
        px(ctx, 0, waterY + Math.floor(waterH * 0.38), viewWidth, Math.ceil(waterH * 0.62), '#1c7ea6');
        px(ctx, 0, waterY + Math.floor(waterH * 0.72), viewWidth, Math.ceil(waterH * 0.28), '#15678c');

        // Animated pixel wave highlights
        var waveShift = Math.floor(state.waterOffset + state.ambientTime * 16) % 64;
        for (var wy = waterY + 8; wy < waterY + waterH - 6; wy += 12) {
            var rowParity = ((wy - waterY) / 12) % 2;
            var start = -waveShift - (rowParity * 32);
            for (var wx = start; wx < viewWidth + 64; wx += 64) {
                px(ctx, wx + 8, wy, 18, 2, '#6fd8e8');
                px(ctx, wx + 38, wy + 4, 12, 2, '#4dbcd4');
            }
        }
    }

    // ---- Public Render Methods ----

    function drawSkyAndCity(ctx, viewWidth, viewHeight) {
        var cfg = getConfig();
        var w = viewWidth || state.viewWidth;
        var h = viewHeight || state.viewHeight;
        var groundH = cfg.GROUND_HEIGHT || 96;
        var groundY = h - groundH;
        var waterH = 66;
        var waterY = groundY - waterH;

        ctx.save();
        ctx.imageSmoothingEnabled = false;

        // 1. Daytime 8-bit sky & sun
        drawSky(ctx, w, waterY);

        // 2. Fluffy pixel clouds
        for (var c = 0; c < state.clouds.length; c++) {
            var cloud = state.clouds[c];
            drawPixelCloud(ctx, cloud.x, cloud.y, cloud.scale);
        }

        // 3. Flapping pixel seagulls (martilar)
        for (var g = 0; g < state.seagulls.length; g++) {
            drawSeagull(ctx, state.seagulls[g]);
        }

        // 4. Far distant hills parallax
        var farOff = ((Math.floor(state.farHillOffset) % CITY_TILE_WIDTH) + CITY_TILE_WIDTH) % CITY_TILE_WIDTH;
        for (var fx = -farOff; fx < w + CITY_TILE_WIDTH; fx += CITY_TILE_WIDTH) {
            drawFarHills(ctx, fx, waterY);
        }

        // 5. Seamless repeating Istanbul skyline landmarks
        var cityOff = ((Math.floor(state.cityOffset) % CITY_TILE_WIDTH) + CITY_TILE_WIDTH) % CITY_TILE_WIDTH;
        for (var cx = -cityOff; cx < w + CITY_TILE_WIDTH; cx += CITY_TILE_WIDTH) {
            // Bogaz Koprusu (x: 0..260)
            drawBogazKoprusu(ctx, cx + 10, waterY);
            // Hillside Houses 1 (x: 278..406)
            drawHillsideHouses(ctx, cx + 278, waterY);
            // Galata Kulesi (x: 428..470)
            drawGalataKulesi(ctx, cx + 430, waterY);
            // Ayasofya / Sultanahmet (x: 500..664)
            drawAyasofyaSultanahmet(ctx, cx + 506, waterY);
            // Small waterfront trees/houses connecting back to tile end (x: 676..760)
            px(ctx, cx + 676, waterY - 26, 84, 26, '#629972');
            px(ctx, cx + 688, waterY - 38, 22, 38, '#e8c488');
            px(ctx, cx + 686, waterY - 42, 26, 4, '#a64d3a');
            px(ctx, cx + 718, waterY - 32, 24, 32, '#85b8cb');
            px(ctx, cx + 716, waterY - 36, 28, 4, '#99483b');
        }

        // 6. Bosphorus sparkling turquoise water strip
        drawBosphorusWater(ctx, w, waterY, waterH);

        // 7. Kiz Kulesi (Maiden's Tower) on rocky islet
        var kizOff = ((Math.floor(state.kizKulesiOffset) % KIZ_TILE_WIDTH) + KIZ_TILE_WIDTH) % KIZ_TILE_WIDTH;
        for (var kx = 220 - kizOff; kx < w + 120; kx += KIZ_TILE_WIDTH) {
            if (kx > -100 && kx < w + 100) {
                drawKizKulesi(ctx, kx, waterY);
            }
        }

        // 8. Animated Sehir Hatlari Ferry chugging across the Bosphorus
        drawSehirHatlariFerry(ctx, waterY);

        ctx.restore();
    }

    function drawGround(ctx, viewWidth, viewHeight) {
        var cfg = getConfig();
        var w = viewWidth || state.viewWidth;
        var h = viewHeight || state.viewHeight;
        var groundH = cfg.GROUND_HEIGHT || 96;
        var groundY = h - groundH;

        ctx.save();
        ctx.imageSmoothingEnabled = false;

        // Top crisp dark pixel border (seaside promenade lip)
        px(ctx, 0, groundY, w, 4, '#2b2b36');
        // Bright sunlit curb highlight
        px(ctx, 0, groundY + 4, w, 3, '#a8f0d8');

        // Coastal green/turquoise trim strip (classic Flappy Bird scrolling diagonal pattern)
        var trimY = groundY + 7;
        var trimH = 16;
        px(ctx, 0, trimY, w, trimH, '#48b896');

        var scroll = Math.floor(state.groundOffset) % 32;
        for (var sx = -scroll - 32; sx < w + 32; sx += 32) {
            // Stepped 8-bit diagonal chevron stripe
            px(ctx, sx, trimY, 12, 4, '#72d9b8');
            px(ctx, sx + 4, trimY + 4, 12, 4, '#72d9b8');
            px(ctx, sx + 8, trimY + 8, 12, 4, '#72d9b8');
            px(ctx, sx + 12, trimY + 12, 12, 4, '#72d9b8');
            // Deeper coastal shadow chevron
            px(ctx, sx + 16, trimY, 6, 4, '#2f8f72');
            px(ctx, sx + 20, trimY + 4, 6, 4, '#2f8f72');
            px(ctx, sx + 24, trimY + 8, 6, 4, '#2f8f72');
            px(ctx, sx + 28, trimY + 12, 6, 4, '#2f8f72');
        }

        // Divider curb shadow between coastal strip & promenade cobblestones
        px(ctx, 0, trimY + trimH, w, 3, '#2b2b36');
        px(ctx, 0, trimY + trimH + 3, w, 3, '#b8a968');

        // Istanbul seaside promenade (sahil kordonu) warm cobblestone paving
        var paveY = trimY + trimH + 6;
        var paveH = h - paveY;
        px(ctx, 0, paveY, w, paveH, '#ded495');

        // Scrolling cobblestone tile pattern
        var tileScroll = Math.floor(state.groundOffset) % 64;
        var rowH = 16;
        for (var ry = 0; ry * rowH < paveH; ry++) {
            var yPos = paveY + ry * rowH;
            var offsetShift = (ry % 2) * 16;
            // Subtle horizontal mortar line
            px(ctx, 0, yPos + rowH - 2, w, 2, '#c5b978');

            for (var tx = -tileScroll - 64 + offsetShift; tx < w + 64; tx += 32) {
                // Alternating cobblestone shading
                var shade = ((Math.floor((tx + tileScroll) / 32) + ry) & 1) === 0;
                if (shade) {
                    px(ctx, tx + 2, yPos + 2, 26, rowH - 6, '#e7dfa6');
                } else {
                    px(ctx, tx + 2, yPos + 2, 26, rowH - 6, '#d6cb89');
                }
                // Vertical mortar joint
                px(ctx, tx, yPos, 2, rowH, '#c5b978');
                // Pixel highlight fleck
                px(ctx, tx + 4, yPos + 3, 6, 2, '#f2ebc0');
            }
        }

        ctx.restore();
    }

    OCBirds.Background = {
        init: init,
        resize: resize,
        update: update,
        drawSkyAndCity: drawSkyAndCity,
        drawGround: drawGround
    };
})(window);
