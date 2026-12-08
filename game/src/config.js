// Clockwork Atelier — palette, frame dimensions and every tuning constant the table uses.
// One job: numbers and colours. No drawing, no physics, no rules.

export const W = 1280;
export const H = 720;

/** The backbox strip across the top of the frame; the playfield starts under it. */
export const BACKBOX_H = 92;
/** The arched playfield's peak, just under the backbox. */
export const ARCH_PEAK_Y = 106;
/** Below this line a ball is in the drain trough. */
export const DRAIN_Y = 656;

export const PALETTE = Object.freeze({
  ink: '#061619',
  inkDeep: '#030e10',
  inkLift: '#0b292c',
  felt: '#0a2629',
  feltLight: '#123f41',
  feltDeep: '#061c1f',
  brass: '#c9a45a',
  brassLight: '#f4e2ab',
  brassMid: '#a5813c',
  brassDark: '#6b4f1f',
  brassShadow: '#33240c',
  copper: '#b9663a',
  copperDark: '#7d3f20',
  ember: '#ff8a3c',
  emberHot: '#ffd9a0',
  emberDeep: '#c2481a',
  ivory: '#f5ebd3',
  enamel: '#e4d6b6',
  ivoryDim: '#b3a384',
  lampOff: '#3d3220',
  lampOn: '#ffb347',
  lampPale: '#ffe3ac',
  green: '#8fd6a8',
  red: '#cf4a3c',
  glassSheen: 'rgba(210,240,236,0.045)',
});

export const PHYS = Object.freeze({
  /** Playfield gravity, px/s². Heavy enough that the ball falls with intent. */
  gravity: 1500,
  ballRadius: 9,
  maxSpeed: 1900,
  wallRestitution: 0.55,
  /** Fraction of tangential speed a rail takes per second of contact. */
  wallFriction: 0.16,
  bumperRestitution: 0.75,
  bumperKick: 430,
  slingKick: 520,
  targetRestitution: 0.3,
  flipperRestitution: 0.34,
  /** How much of the flipper's surface speed is handed to the ball. */
  flipperBoost: 1.12,
  /** Fixed simulation step; 240 Hz keeps a 1900 px/s ball under its own radius per step. */
  dt: 1 / 240,
  /** Two passes over every wall each step so a corner cannot swallow the ball. */
  iterations: 2,
  /** Air/rolling drag per second. */
  drag: 0.05,
  nudgeX: 140,
  nudgeY: -95,
});

export const FLIPPER = Object.freeze({
  length: 116,
  radius: 10,
  leftPivot: Object.freeze({ x: 500, y: 594 }),
  rightPivot: Object.freeze({ x: 780, y: 594 }),
  /** Canvas radians: positive y is down, so the left flipper rests down-right. */
  leftRest: 0.42,
  leftActive: -0.62,
  /** 60 ms of travel: a snap, not a glide. */
  snapSeconds: 0.06,
});

export const PLUNGER = Object.freeze({
  x: 1177,
  restY: 636,
  chargeSeconds: 1.05,
  minLaunch: 1260,
  maxLaunch: 1720,
});

export const SCORE = Object.freeze({
  bumper: 500,
  sling: 150,
  dropTarget: 750,
  bankComplete: 7500,
  ramp: 2500,
  spinner: 250,
  lanesComplete: 5000,
  bonusPerBumper: 1000,
  extraBallAt: 750000,
});

export const MODES = Object.freeze({
  mainspringSeconds: 20,
  mainspringMultiplier: 2,
  gearworksSeconds: 15,
  gearworksSpinnerMultiplier: 3,
  ballSaveSeconds: 8,
  maxMultiplier: 9,
});

export const BALLS_PER_GAME = 3;

/** The letters the top rollover lanes spell, left to right. */
export const CLOCK_LETTERS = Object.freeze(['C', 'L', 'O', 'C', 'K']);
