(function () {
  'use strict';

  window.OCBirds = window.OCBirds || {};

  window.OCBirds.CONFIG = {
    TITLE: 'OÇ BIRDS',
    LOGICAL_HEIGHT: 640,
    MIN_LOGICAL_WIDTH: 360,
    MAX_LOGICAL_WIDTH: 1140,
    GROUND_HEIGHT: 96,
    GRAVITY: 1450,
    JUMP_VELOCITY: -445,
    MAX_FALL_SPEED: 680,
    BIRD_RADIUS: 20,
    VISUAL_RADIUS: 23,
    PIPE_WIDTH: 68,
    PIPE_SPACING: 245,
    BASE_SPEED: 180,
    MAX_SPEED: 275,
    SPEED_PER_SCORE: 2.2,
    BASE_GAP: 164,
    MIN_GAP: 136,
    GAP_SHRINK_PER_SCORE: 0.55,
    BONUS_POINTS: {
      simit: 2,
      cay: 3
    },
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
    ],
    SOUNDS: {
      JUMPS: [
        'zıplama 1.mp4',
        'zıplama 2.mp4',
        'zıplama 3.mp4',
        'zıplama 4.mp4'
      ],
      DEATH: 'ölüm sesi.ogg'
    }
  };
})();
