/*
 * Neon Runner — configuration.
 * Every tunable number lives here; the other files only read from it.
 */
(function (NR) {
  'use strict';

  const PX = 4; // one "art pixel" is drawn as PX × PX screen pixels

  // Vertical layout of the scene, in art pixels from the top (270 rows total).
  const ROWS = {
    skyline: 40,   // distant city silhouettes start here
    stadium: 76,   // stadium roof line
    track: 168,    // top metal border of the track
    ground: 192,   // the line wheels and obstacles stand on
    basement: 204, // industrial basement starts here
  };

  NR.CONFIG = {
    WIDTH: 1920,
    HEIGHT: 1080,
    PX,
    ART_W: 480,
    ART_H: 270,
    ROWS,
    GROUND_Y: ROWS.ground * PX,

    DEFAULT_TEXT: 'STREAM STARTING',

    BASE_SPEED: 640, // world scroll in screen px per second (×speed parameter)

    // Scroll factor of each layer relative to the track.
    PARALLAX: { skyline: 0.03, stadium: 0.12, track: 1, basement: 1.3 },

    // Car placement and collision box (screen px, relative to the sprite's left edge).
    CAR: { x: 240, hitLeft: 24, hitRight: 264, hitHeight: 140 },

    // Jumps are defined in space, not time: "height" px high and "length" px long.
    // Gravity and take-off speed are derived from the scroll speed, so the arc
    // looks identical at any ?speed= value.  "boost" adds a second mid-air jump.
    // Ordered from smallest to biggest: the AI takes the first one that fits.
    JUMPS: [
      { name: 'hop', height: 180, length: 630, boost: 0 },
      { name: 'jump', height: 235, length: 660, boost: 0 },
      { name: 'flip', height: 235, length: 660, boost: 60 },
    ],

    // How much air the AI insists on: px above the obstacle, and spare px of
    // jump length shared between the approach and the landing side.
    SAFETY: { clearance: 24, slack: 48 },

    // Obstacle spacing (px of track).
    SPAWN: { first: 2300, rest: 140, extraMin: 100, extraMax: 1000 },

    TITLE: { centerY: 178, maxWidth: 1480 },
  };
})((window.NeonRunner = window.NeonRunner || {}));
