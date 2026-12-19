(function (global) {
    'use strict';

    var OCBirds = global.OCBirds = global.OCBirds || {};

    var DEFAULT_CONFIG = {
        LOGICAL_HEIGHT: 640,
        GROUND_HEIGHT: 96,
        PIPE_WIDTH: 68,
        PIPE_SPACING: 245,
        BASE_SPEED: 180,
        MAX_SPEED: 275,
        SPEED_PER_SCORE: 2.2,
        BASE_GAP: 164,
        MIN_GAP: 136,
        GAP_SHRINK_PER_SCORE: 0.55,
        BONUS_POINTS: { simit: 2, cay: 3 }
    };

    function getConfig() {
        var cfg = OCBirds.CONFIG;
        if (!cfg) {
            return DEFAULT_CONFIG;
        }
        return {
            LOGICAL_HEIGHT: cfg.LOGICAL_HEIGHT || DEFAULT_CONFIG.LOGICAL_HEIGHT,
            GROUND_HEIGHT: cfg.GROUND_HEIGHT != null ? cfg.GROUND_HEIGHT : DEFAULT_CONFIG.GROUND_HEIGHT,
            PIPE_WIDTH: cfg.PIPE_WIDTH || DEFAULT_CONFIG.PIPE_WIDTH,
            PIPE_SPACING: cfg.PIPE_SPACING || DEFAULT_CONFIG.PIPE_SPACING,
            BASE_SPEED: cfg.BASE_SPEED || DEFAULT_CONFIG.BASE_SPEED,
            MAX_SPEED: cfg.MAX_SPEED || DEFAULT_CONFIG.MAX_SPEED,
            SPEED_PER_SCORE: cfg.SPEED_PER_SCORE != null ? cfg.SPEED_PER_SCORE : DEFAULT_CONFIG.SPEED_PER_SCORE,
            BASE_GAP: cfg.BASE_GAP || DEFAULT_CONFIG.BASE_GAP,
            MIN_GAP: cfg.MIN_GAP || DEFAULT_CONFIG.MIN_GAP,
            GAP_SHRINK_PER_SCORE: cfg.GAP_SHRINK_PER_SCORE != null ? cfg.GAP_SHRINK_PER_SCORE : DEFAULT_CONFIG.GAP_SHRINK_PER_SCORE,
            BONUS_POINTS: cfg.BONUS_POINTS || DEFAULT_CONFIG.BONUS_POINTS
        };
    }

    var STYLES = ['vapur_bacasi', 'simit_cay', 'iett_metrobus'];
    var IETT_SIGNS = ['SÖĞÜTLÜÇEŞME', 'ZİNCİRLİKUYU', 'AVCILAR', 'AKBİL BAS!'];

    // Pixel-snapped rect helper
    function px(ctx, x, y, w, h, color) {
        if (w <= 0 || h <= 0) return;
        if (color) ctx.fillStyle = color;
        ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
    }

    var state = {
        pipes: [],
        bonuses: [],
        particles: [],
        popups: [],
        smokePuffs: [],
        animTime: 0,
        lastStyle: null,
        sameStyleCount: 0,
        lastGapY: null
    };

    function reset(viewWidth, viewHeight) {
        state.pipes = [];
        state.bonuses = [];
        state.particles = [];
        state.popups = [];
        state.smokePuffs = [];
        state.animTime = 0;
        state.lastStyle = null;
        state.sameStyleCount = 0;
        state.lastGapY = null;
    }

    function getCurrentSpeed(score) {
        var cfg = getConfig();
        var s = Math.max(0, score || 0);
        return Math.min(cfg.MAX_SPEED, cfg.BASE_SPEED + s * cfg.SPEED_PER_SCORE);
    }

    function pickStyle() {
        var chosen = STYLES[Math.floor(Math.random() * STYLES.length)];
        if (chosen === state.lastStyle && state.sameStyleCount >= 2) {
            var idx = STYLES.indexOf(chosen);
            chosen = STYLES[(idx + 1 + Math.floor(Math.random() * 2)) % STYLES.length];
        }
        if (chosen === state.lastStyle) {
            state.sameStyleCount++;
        } else {
            state.lastStyle = chosen;
            state.sameStyleCount = 1;
        }
        return chosen;
    }

    function spawnObstaclePair(spawnX, viewHeight, gap, cfg) {
        var groundY = viewHeight - cfg.GROUND_HEIGHT;
        var minCenter = 110 + gap * 0.5;
        var maxCenter = groundY - 110 - gap * 0.5;
        if (maxCenter < minCenter) {
            var mid = (groundY) * 0.5;
            minCenter = mid;
            maxCenter = mid;
        }

        var gapCenterY;
        if (state.lastGapY != null && maxCenter > minCenter) {
            // Keep vertical transition lively yet always fair
            var maxDelta = 155;
            var lo = Math.max(minCenter, state.lastGapY - maxDelta);
            var hi = Math.min(maxCenter, state.lastGapY + maxDelta);
            gapCenterY = lo + Math.random() * (hi - lo);
        } else {
            gapCenterY = minCenter + Math.random() * (maxCenter - minCenter);
        }
        gapCenterY = Math.round(gapCenterY);
        state.lastGapY = gapCenterY;

        var style = pickStyle();
        var signText = IETT_SIGNS[Math.floor(Math.random() * IETT_SIGNS.length)];

        var pipe = {
            x: spawnX,
            width: cfg.PIPE_WIDTH,
            gapCenterY: gapCenterY,
            gapHeight: gap,
            topHeight: Math.round(gapCenterY - gap * 0.5),
            bottomY: Math.round(gapCenterY + gap * 0.5),
            style: style,
            signText: signText,
            passed: false,
            smokeTimer: Math.random() * 0.5
        };
        state.pipes.push(pipe);

        // ~55% chance to spawn a collectible bonus ('simit' or 'cay') inside/near the safe flight path
        if (Math.random() < 0.55) {
            var isCay = Math.random() < 0.42;
            var bonusType = isCay ? 'cay' : 'simit';
            // Either centered inside the gap or slightly ahead in the corridor between pipes
            var inCorridor = Math.random() < 0.45;
            var bx = inCorridor
                ? spawnX + cfg.PIPE_WIDTH + (cfg.PIPE_SPACING - cfg.PIPE_WIDTH) * 0.5
                : spawnX + cfg.PIPE_WIDTH * 0.5;
            var maxOffset = Math.max(8, gap * 0.22);
            var by = gapCenterY + (Math.random() * 2 - 1) * maxOffset;
            by = Math.max(70, Math.min(groundY - 70, Math.round(by)));

            state.bonuses.push({
                x: bx,
                baseY: by,
                y: by,
                type: bonusType,
                radius: 18,
                phase: Math.random() * Math.PI * 2,
                collected: false
            });
        }
    }

    // Circle vs AABB collision test
    function circleIntersectsRect(cx, cy, radius, rx, ry, rw, rh) {
        var closestX = Math.max(rx, Math.min(cx, rx + rw));
        var closestY = Math.max(ry, Math.min(cy, ry + rh));
        var dx = cx - closestX;
        var dy = cy - closestY;
        return (dx * dx + dy * dy) < (radius * radius);
    }

    function spawnPickupEffects(x, y, type, points) {
        var colors = type === 'cay'
            ? ['#e53935', '#ff7043', '#ffe082', '#ffffff']
            : ['#d4892a', '#f2b84b', '#fff3c4', '#ffffff'];

        for (var i = 0; i < 14; i++) {
            var angle = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.4;
            var spd = 55 + Math.random() * 105;
            state.particles.push({
                x: x,
                y: y,
                vx: Math.cos(angle) * spd,
                vy: Math.sin(angle) * spd - 30,
                size: (i % 3 === 0) ? 6 : 4,
                color: colors[i % colors.length],
                age: 0,
                maxAge: 0.45 + Math.random() * 0.3
            });
        }

        state.popups.push({
            x: x,
            y: y - 10,
            vy: -54,
            text: type === 'cay' ? ('+' + points + ' ÇAY!') : ('+' + points + ' SİMİT!'),
            color: type === 'cay' ? '#ff6f61' : '#ffd54f',
            age: 0,
            maxAge: 0.95
        });
    }

    function updateParticlesAndPopups(dt) {
        var i;
        for (i = state.particles.length - 1; i >= 0; i--) {
            var p = state.particles[i];
            p.age += dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 240 * dt; // pixel crumb gravity
            if (p.age >= p.maxAge) {
                state.particles.splice(i, 1);
            }
        }

        for (i = state.popups.length - 1; i >= 0; i--) {
            var pop = state.popups[i];
            pop.age += dt;
            pop.y += pop.vy * dt;
            pop.vy *= 0.96;
            if (pop.age >= pop.maxAge) {
                state.popups.splice(i, 1);
            }
        }

        for (i = state.smokePuffs.length - 1; i >= 0; i--) {
            var sm = state.smokePuffs[i];
            sm.age += dt;
            sm.x += sm.vx * dt;
            sm.y += sm.vy * dt;
            if (sm.age >= sm.maxAge) {
                state.smokePuffs.splice(i, 1);
            }
        }
    }

    function updateEffectsOnly(dt) {
        var safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
        state.animTime += safeDt;
        updateParticlesAndPopups(safeDt);
    }

    function update(dt, viewWidth, viewHeight, score, playerState) {
        var safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
        var cfg = getConfig();
        var w = viewWidth || 480;
        var h = viewHeight || cfg.LOGICAL_HEIGHT;
        var groundY = h - cfg.GROUND_HEIGHT;

        var speed = getCurrentSpeed(score);
        var gap = Math.max(cfg.MIN_GAP, cfg.BASE_GAP - (score || 0) * cfg.GAP_SHRINK_PER_SCORE);

        state.animTime += safeDt;

        // Spawn initial obstacle at viewWidth + 120, then every PIPE_SPACING pixels
        if (state.pipes.length === 0) {
            spawnObstaclePair(w + 120, h, gap, cfg);
        } else {
            var rightmost = state.pipes[state.pipes.length - 1];
            if (rightmost.x <= w + 120 - cfg.PIPE_SPACING) {
                spawnObstaclePair(rightmost.x + cfg.PIPE_SPACING, h, gap, cfg);
            }
        }

        var collided = false;
        var pointsGained = 0;
        var bonusType = null;

        var pxPlayer = playerState ? playerState.x : 0;
        var pyPlayer = playerState ? playerState.y : 0;
        var pRadius = playerState ? (playerState.radius || 16) : 16;

        // Update pipes
        for (var i = state.pipes.length - 1; i >= 0; i--) {
            var pipe = state.pipes[i];
            pipe.x -= speed * safeDt;

            // Emit subtle pixel smoke puffs for vapur_bacasi obstacles
            if (pipe.style === 'vapur_bacasi') {
                pipe.smokeTimer += safeDt;
                if (pipe.smokeTimer >= 0.48) {
                    pipe.smokeTimer = 0;
                    state.smokePuffs.push({
                        x: pipe.x + pipe.width * 0.5 + (Math.random() - 0.5) * 14,
                        y: pipe.bottomY - 2,
                        vx: -speed * 0.25 - 12,
                        vy: -26 - Math.random() * 14,
                        size: 8,
                        age: 0,
                        maxAge: 0.9
                    });
                }
            }

            // Score +1 when obstacle center crosses playerState.x
            if (!pipe.passed && playerState && (pipe.x + pipe.width * 0.5) < pxPlayer) {
                pipe.passed = true;
                pointsGained += 1;
            }

            // Fair Circle-vs-AABB collision test (uniform PIPE_WIDTH = 68 with 2px cap forgiveness)
            if (playerState && !collided) {
                var hitX = pipe.x;
                var hitW = pipe.width;
                // Top pillar (with 2px forgiveness at the very bottom cap edge)
                if (circleIntersectsRect(pxPlayer, pyPlayer, pRadius, hitX, -200, hitW, pipe.topHeight + 200 - 2)) {
                    collided = true;
                }
                // Bottom pillar (with 2px forgiveness at the very top cap edge)
                if (!collided && circleIntersectsRect(pxPlayer, pyPlayer, pRadius, hitX, pipe.bottomY + 2, hitW, groundY - pipe.bottomY + 20)) {
                    collided = true;
                }
            }

            // Remove offscreen pipes
            if (pipe.x + pipe.width < -60) {
                state.pipes.splice(i, 1);
            }
        }

        // Update collectible bonuses
        for (var b = state.bonuses.length - 1; b >= 0; b--) {
            var bonus = state.bonuses[b];
            bonus.x -= speed * safeDt;
            bonus.phase += safeDt * 4.5;
            bonus.y = bonus.baseY + Math.sin(bonus.phase) * 7;

            if (!bonus.collected && playerState) {
                var dx = pxPlayer - bonus.x;
                var dy = pyPlayer - bonus.y;
                var pickupDist = pRadius + bonus.radius;
                if (dx * dx + dy * dy <= pickupDist * pickupDist) {
                    bonus.collected = true;
                    var pts = bonus.type === 'cay'
                        ? (cfg.BONUS_POINTS.cay || 3)
                        : (cfg.BONUS_POINTS.simit || 2);
                    pointsGained += pts;
                    bonusType = bonus.type;
                    spawnPickupEffects(bonus.x, bonus.y, bonus.type, pts);
                    state.bonuses.splice(b, 1);
                    continue;
                }
            }

            if (bonus.x < -50) {
                state.bonuses.splice(b, 1);
            }
        }

        // Update particles, popups, and smoke puffs
        updateParticlesAndPopups(safeDt);

        return {
            collided: collided,
            pointsGained: pointsGained,
            bonusType: bonusType,
            currentSpeed: speed
        };
    }

    // ---- 8-Bit Pixel Art Obstacle Renderers ----

    // Style 1: Sehir Hatlari Ferry Smokestack (Vapur Bacasi)
    function drawVapurBacasiPillar(ctx, x, y, w, h, isTop) {
        if (h <= 0) return;
        var capH = Math.min(24, h);
        var capOverhang = 4;
        var bodyY = isTop ? y : y + capH;
        var bodyH = Math.max(0, h - capH);
        var capY = isTop ? (y + h - capH) : y;

        // Shaft body (yellow & black Sehir Hatlari maritime stripes)
        if (bodyH > 0) {
            px(ctx, x, bodyY, w, bodyH, '#f5c531');
            // Sunlit left highlight & shaded right edge
            px(ctx, x + 4, bodyY, 8, bodyH, '#ffe169');
            px(ctx, x + w - 12, bodyY, 10, bodyH, '#d49d19');

            // Horizontal black maritime bands every 48px
            var stripeStart = isTop ? (capY - 26) : (bodyY + 14);
            var step = isTop ? -44 : 44;
            for (var sy = stripeStart; isTop ? (sy > y - 16) : (sy < bodyY + bodyH); sy += step) {
                var bandY = Math.max(bodyY, sy);
                var bandBottom = Math.min(bodyY + bodyH, sy + 14);
                if (bandBottom > bandY) {
                    px(ctx, x + 2, bandY, w - 4, bandBottom - bandY, '#232830');
                    px(ctx, x + 6, bandY, 6, bandBottom - bandY, '#3c4552');
                }
            }

            // Crisp dark pixel border on shaft
            px(ctx, x, bodyY, 3, bodyH, '#1c1f26');
            px(ctx, x + w - 3, bodyY, 3, bodyH, '#1c1f26');

            // Pixel maritime anchor emblem centered near cap if enough height
            if (bodyH >= 52) {
                var ax = Math.floor(x + w * 0.5);
                var ay = isTop ? (capY - 34) : (bodyY + 24);
                // Emblem badge
                px(ctx, ax - 12, ay - 12, 24, 24, '#1f4e79');
                px(ctx, ax - 10, ay - 10, 20, 20, '#f8f9fa');
                // Pixel anchor
                px(ctx, ax - 2, ay - 8, 4, 15, '#1f4e79'); // vertical shank
                px(ctx, ax - 6, ay - 5, 12, 3, '#1f4e79'); // stock crossbar
                px(ctx, ax - 8, ay + 3, 16, 3, '#1f4e79'); // fluke base
                px(ctx, ax - 8, ay, 3, 4, '#1f4e79');      // left tip
                px(ctx, ax + 5, ay, 3, 4, '#1f4e79');      // right tip
            }
        }

        // Bolted dark-steel funnel cap rim
        var cx = x - capOverhang;
        var cw = w + capOverhang * 2;
        px(ctx, cx, capY, cw, capH, '#2c3440');
        px(ctx, cx + 3, capY + 3, cw - 6, capH - 6, '#3d4756');
        px(ctx, cx + 6, capY + 3, 10, capH - 6, '#58667a');
        px(ctx, cx + cw - 14, capY + 3, 10, capH - 6, '#232933');

        // Brass/steel pixel rivets on cap
        for (var rx = cx + 8; rx < cx + cw - 8; rx += 14) {
            px(ctx, rx, capY + Math.floor(capH * 0.5) - 2, 4, 4, '#cfd8dc');
        }
        // Dark crisp outer outline around cap
        px(ctx, cx, capY, cw, 3, '#14171d');
        px(ctx, cx, capY + capH - 3, cw, 3, '#14171d');
        px(ctx, cx, capY, 3, capH, '#14171d');
        px(ctx, cx + cw - 3, capY, 3, capH, '#14171d');
    }

    // Style 2: Stacked Sesame Simit Column + Steaming Ince Belli Cay Bardagi Cap
    function drawSimitCayPillar(ctx, x, y, w, h, isTop) {
        if (h <= 0) return;
        var capH = Math.min(28, h);
        var bodyY = isTop ? y : y + capH;
        var bodyH = Math.max(0, h - capH);
        var capY = isTop ? (y + h - capH) : y;

        // Stacked crispy sesame pixel simit rings forming the column
        if (bodyH > 0) {
            var ringH = 22;
            var startY = isTop ? (capY - ringH) : bodyY;
            var dir = isTop ? -ringH : ringH;

            // Subtle dark column backing so gaps between rings look solid
            px(ctx, x + 6, bodyY, w - 12, bodyH, '#7d4418');

            for (var ry = startY; isTop ? (ry > y - ringH) : (ry < bodyY + bodyH); ry += dir) {
                var drawY = Math.max(bodyY, ry);
                var drawBottom = Math.min(bodyY + bodyH, ry + ringH);
                var segH = drawBottom - drawY;
                if (segH <= 2) continue;

                // Dark crust outline
                px(ctx, x, drawY, w, segH, '#5c2e0e');
                if (segH > 6) {
                    // Golden baked simit crust
                    px(ctx, x + 3, drawY + 2, w - 6, segH - 4, '#d4842a');
                    // Top warm crust highlight
                    px(ctx, x + 6, drawY + 3, w - 16, 4, '#f0aa46');
                    // Shaded underside
                    px(ctx, x + 3, drawBottom - 5, w - 6, 3, '#a65e1a');
                    // Inner braided shadow crease
                    px(ctx, x + 16, drawY + Math.floor(segH * 0.5) - 2, w - 32, 4, '#8c4914');

                    // Crispy cream sesame seed pixels
                    px(ctx, x + 9, drawY + 5, 3, 2, '#fff4cc');
                    px(ctx, x + 22, drawY + 4, 3, 2, '#fff4cc');
                    px(ctx, x + 38, drawY + 5, 3, 2, '#fff4cc');
                    px(ctx, x + 52, drawY + 4, 3, 2, '#fff4cc');
                    px(ctx, x + 14, drawY + 12, 3, 2, '#fff4cc');
                    px(ctx, x + 46, drawY + 12, 3, 2, '#fff4cc');
                }
            }
        }

        // Saucer + Ince Belli Turkish Tea Glass Cap
        var saucerOverhang = 4;
        var sx = x - saucerOverhang;
        var sw = w + saucerOverhang * 2;
        var saucerH = 10;
        var saucerY = isTop ? (capY + 2) : (capY + capH - saucerH);

        // Classic red-and-white Turkish tea saucer
        px(ctx, sx, saucerY, sw, saucerH, '#262630');
        px(ctx, sx + 2, saucerY + 2, sw - 4, saucerH - 4, '#ffffff');
        px(ctx, sx + 6, saucerY + 4, sw - 12, 3, '#d92626'); // iconic red rim stripe

        // Ince belli cay bardagi perched on the saucer (within capH)
        var gx = Math.floor(x + w * 0.5);
        var glassTop = isTop ? (saucerY + saucerH) : capY;
        var glassH = Math.max(12, capH - saucerH);

        // Tulip glass outline & ruby-red Turkish tea (transparent waist)
        var upperH = Math.max(4, Math.floor(glassH * 0.36));
        var waistH = Math.max(3, Math.floor(glassH * 0.24));
        var bellyH = Math.max(4, glassH - upperH - waistH);
        // Dark outer silhouette
        px(ctx, gx - 11, glassTop, 22, upperH, '#262630');
        px(ctx, gx - 9, glassTop + upperH, 18, waistH, '#262630');
        px(ctx, gx - 11, glassTop + upperH + waistH, 22, bellyH, '#262630');
        // Glass rim / interior
        px(ctx, gx - 9, glassTop + 2, 18, upperH - 2, '#d9f2f7');
        px(ctx, gx - 7, glassTop + upperH, 14, waistH, '#b81d18');
        px(ctx, gx - 9, glassTop + upperH + waistH, 18, Math.max(2, bellyH - 2), '#b81d18');
        // Glowing ruby-red tea fill & highlight
        px(ctx, gx - 8, glassTop + Math.min(4, upperH), 16, Math.max(2, upperH - 4), '#b81d18');
        px(ctx, gx - 6, glassTop + upperH + 1, 4, Math.max(3, waistH + bellyH - 4), '#e6392e');
        px(ctx, gx - 7, glassTop + 3, 3, 3, '#ffffff'); // glass specular glint

        // Tiny rising pixel steam above bottom pillar's tea glass
        if (!isTop) {
            var steamShift = Math.floor(state.animTime * 6) % 4;
            px(ctx, gx - 4, glassTop - 6 - steamShift, 3, 4, 'rgba(255,255,255,0.75)');
            px(ctx, gx + 3, glassTop - 10 + (steamShift % 3), 3, 4, 'rgba(255,255,255,0.65)');
        }
    }

    // Style 3: IETT / Metrobus Pole with Route Sign & Yellow Akbil Validator Cap
    function drawIettMetrobusPillar(ctx, x, y, w, h, isTop, signText) {
        if (h <= 0) return;
        var capH = Math.min(26, h);
        var capOverhang = 4;
        var bodyY = isTop ? y : y + capH;
        var bodyH = Math.max(0, h - capH);
        var capY = isTop ? (y + h - capH) : y;

        // Shaft: Iconic orange & blue IETT / Metrobus striped column
        if (bodyH > 0) {
            px(ctx, x, bodyY, w, bodyH, '#1d63b8'); // IETT blue base
            px(ctx, x + 4, bodyY, 8, bodyH, '#3b82d6'); // left highlight
            px(ctx, x + w - 12, bodyY, 10, bodyH, '#134685'); // right shade

            // Vertical orange Metrobus racing stripe down center
            px(ctx, x + 16, bodyY, 12, bodyH, '#f26b1d');
            px(ctx, x + 18, bodyY, 4, bodyH, '#ff914d');
            px(ctx, x + w - 28, bodyY, 12, bodyH, '#f26b1d');

            // Crisp dark border
            px(ctx, x, bodyY, 3, bodyH, '#1a202c');
            px(ctx, x + w - 3, bodyY, 3, bodyH, '#1a202c');

            // Crisp pixel route sign plaque if shaft is tall enough
            if (bodyH >= 48) {
                var plaqueH = 26;
                var plaqueY = isTop ? (capY - plaqueH - 10) : (bodyY + 12);
                px(ctx, x + 2, plaqueY, w - 4, plaqueH, '#1a202c');
                px(ctx, x + 4, plaqueY + 2, w - 8, plaqueH - 4, '#ffffff');
                // Top orange IETT header bar on sign
                px(ctx, x + 4, plaqueY + 2, w - 8, 7, '#f26b1d');

                // Route text scaled cleanly inside sign width
                ctx.save();
                ctx.fillStyle = '#1a202c';
                ctx.font = 'bold 8px monospace';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                var label = signText || 'METROBÜS';
                ctx.fillText(label, Math.floor(x + w * 0.5), Math.floor(plaqueY + 16), w - 10);
                ctx.restore();
            }
        }

        // Yellow Pixel Akbil / Istanbulkart Validator Cap
        var cx = x - capOverhang;
        var cw = w + capOverhang * 2;
        px(ctx, cx, capY, cw, capH, '#1a202c');
        px(ctx, cx + 3, capY + 3, cw - 6, capH - 6, '#f5c518'); // classic Akbil yellow
        px(ctx, cx + 5, capY + 3, 10, capH - 6, '#ffe169');    // highlight
        px(ctx, cx + cw - 12, capY + 3, 9, capH - 6, '#d49d0d');

        // Blue card reader pad in center of Akbil cap
        var padW = 24;
        var padH = Math.max(8, capH - 12);
        px(ctx, cx + Math.floor((cw - padW) * 0.5), capY + Math.floor((capH - padH) * 0.5), padW, padH, '#1d63b8');
        px(ctx, cx + Math.floor((cw - padW) * 0.5) + 4, capY + Math.floor((capH - padH) * 0.5) + 2, padW - 8, padH - 4, '#54a0ff');

        // Blinking green/red validator LED pixel
        var ledOn = (Math.floor(state.animTime * 4) % 2) === 0;
        px(ctx, cx + 10, capY + Math.floor(capH * 0.5) - 2, 5, 5, ledOn ? '#2ecc71' : '#27ae60');
        px(ctx, cx + cw - 15, capY + Math.floor(capH * 0.5) - 2, 5, 5, '#e74c3c');
    }

    function drawObstaclePair(ctx, pipe, groundY) {
        var x = Math.floor(pipe.x);
        var w = pipe.width;
        var topH = Math.max(0, pipe.topHeight);
        var botY = pipe.bottomY;
        var botH = Math.max(0, groundY - botY);

        if (pipe.style === 'vapur_bacasi') {
            drawVapurBacasiPillar(ctx, x, 0, w, topH, true);
            drawVapurBacasiPillar(ctx, x, botY, w, botH, false);
        } else if (pipe.style === 'simit_cay') {
            drawSimitCayPillar(ctx, x, 0, w, topH, true);
            drawSimitCayPillar(ctx, x, botY, w, botH, false);
        } else {
            drawIettMetrobusPillar(ctx, x, 0, w, topH, true, pipe.signText);
            drawIettMetrobusPillar(ctx, x, botY, w, botH, false, pipe.signText);
        }
    }

    // ---- Collectible Bonuses Renderers ----

    function drawSimitBonus(ctx, bx, by, phase) {
        var x = Math.floor(bx);
        var y = Math.floor(by);

        // Outer dark pixel ring (drawn as 4 sides so center hole is truly transparent!)
        px(ctx, x - 10, y - 14, 20, 9, '#5c2e0e'); // top arc
        px(ctx, x - 10, y + 5, 20, 9, '#5c2e0e');  // bottom arc
        px(ctx, x - 14, y - 10, 9, 20, '#5c2e0e'); // left arc
        px(ctx, x + 5, y - 10, 9, 20, '#5c2e0e');  // right arc

        // Golden baked ring
        px(ctx, x - 8, y - 12, 16, 6, '#e0912d');  // top
        px(ctx, x - 8, y + 6, 16, 6, '#e0912d');   // bottom
        px(ctx, x - 12, y - 8, 6, 16, '#e0912d');  // left
        px(ctx, x + 6, y - 8, 6, 16, '#e0912d');   // right

        // Top sunlit crust highlight
        px(ctx, x - 7, y - 10, 12, 3, '#f7be59');
        px(ctx, x - 10, y - 6, 3, 8, '#f7be59');

        // Sesame seed pixels
        px(ctx, x - 7, y - 10, 3, 2, '#fff7d6');
        px(ctx, x + 4, y - 9, 3, 2, '#fff7d6');
        px(ctx, x + 8, y - 2, 2, 3, '#fff7d6');
        px(ctx, x - 10, y + 2, 2, 3, '#fff7d6');
        px(ctx, x - 2, y + 8, 3, 2, '#fff7d6');

        // Twinkling pixel sparkle
        if (Math.floor(phase * 2) % 2 === 0) {
            px(ctx, x + 12, y - 14, 2, 6, '#ffffff');
            px(ctx, x + 10, y - 12, 6, 2, '#ffffff');
        }
    }

    function drawCayBonus(ctx, bx, by, phase) {
        var x = Math.floor(bx);
        var y = Math.floor(by);

        // Saucer at bottom
        px(ctx, x - 13, y + 8, 26, 6, '#262630');
        px(ctx, x - 11, y + 10, 22, 3, '#ffffff');
        px(ctx, x - 9, y + 11, 18, 2, '#d92626');

        // Tulip ince belli tea glass (3-tier silhouette so waist is transparent)
        px(ctx, x - 9, y - 11, 18, 9, '#262630');  // upper rim
        px(ctx, x - 7, y - 2, 14, 4, '#262630');   // narrow waist
        px(ctx, x - 9, y + 2, 18, 7, '#262630');   // lower belly

        px(ctx, x - 7, y - 9, 14, 5, '#e0f7fa');   // clear top glass
        // Ruby-red tea inside
        px(ctx, x - 7, y - 4, 14, 2, '#c62828');
        px(ctx, x - 5, y - 2, 10, 4, '#c62828');
        px(ctx, x - 7, y + 2, 14, 5, '#c62828');
        px(ctx, x - 4, y - 3, 3, 9, '#ef5350');    // ruby glow
        // Specular highlight
        px(ctx, x - 5, y - 8, 2, 3, '#ffffff');

        // Rising steam pixels
        var st = Math.floor(phase * 3) % 4;
        px(ctx, x - 3, y - 16 - st, 2, 4, '#ffffff');
        px(ctx, x + 2, y - 19 + (st % 2), 2, 4, '#ffffff');
    }

    function draw(ctx, viewWidth, viewHeight) {
        var cfg = getConfig();
        var h = viewHeight || cfg.LOGICAL_HEIGHT;
        var groundY = h - cfg.GROUND_HEIGHT;

        ctx.save();
        ctx.imageSmoothingEnabled = false;

        // 1. Draw smoke puffs behind/near smokestacks
        for (var s = 0; s < state.smokePuffs.length; s++) {
            var sm = state.smokePuffs[s];
            var alpha = Math.max(0, 1 - sm.age / sm.maxAge);
            var sz = Math.floor(sm.size + sm.age * 4);
            ctx.fillStyle = 'rgba(240, 246, 250, ' + (alpha * 0.7).toFixed(2) + ')';
            ctx.fillRect(Math.floor(sm.x - sz * 0.5), Math.floor(sm.y - sz * 0.5), sz, sz);
        }

        // 2. Draw all obstacle pairs
        for (var i = 0; i < state.pipes.length; i++) {
            drawObstaclePair(ctx, state.pipes[i], groundY);
        }

        // 3. Draw collectible bobbing bonuses
        for (var b = 0; b < state.bonuses.length; b++) {
            var bonus = state.bonuses[b];
            if (bonus.type === 'cay') {
                drawCayBonus(ctx, bonus.x, bonus.y, bonus.phase);
            } else {
                drawSimitBonus(ctx, bonus.x, bonus.y, bonus.phase);
            }
        }

        // 4. Draw celebratory pixel crumb/sparkle particles
        for (var p = 0; p < state.particles.length; p++) {
            var pt = state.particles[p];
            var pAlpha = Math.max(0, 1 - pt.age / pt.maxAge);
            ctx.globalAlpha = pAlpha;
            px(ctx, pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size, pt.color);
        }
        ctx.globalAlpha = 1;

        // 5. Draw floating pixel popup text ('+2 SİMİT!' / '+3 ÇAY!')
        for (var f = 0; f < state.popups.length; f++) {
            var pop = state.popups[f];
            var fAlpha = Math.max(0, 1 - pop.age / pop.maxAge);
            ctx.save();
            ctx.globalAlpha = fAlpha;
            ctx.font = 'bold 16px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            var tx = Math.floor(pop.x);
            var ty = Math.floor(pop.y);
            // Crisp 8-bit dark pixel outline
            ctx.fillStyle = '#1c1f26';
            ctx.fillText(pop.text, tx - 2, ty);
            ctx.fillText(pop.text, tx + 2, ty);
            ctx.fillText(pop.text, tx, ty - 2);
            ctx.fillText(pop.text, tx, ty + 2);
            ctx.fillStyle = pop.color;
            ctx.fillText(pop.text, tx, ty);
            ctx.restore();
        }

        ctx.restore();
    }

    OCBirds.Obstacles = {
        reset: reset,
        getCurrentSpeed: getCurrentSpeed,
        update: update,
        updateEffectsOnly: updateEffectsOnly,
        draw: draw
    };
})(window);
