// Clockwork Atelier — the table's geometry: the arched cabinet, brass rails, lanes, ramps,
// drop targets, bumpers, slingshots, plunger and every engraved marking.
// One job: where things are. Physics reads the walls; the renderer reads the rails and labels.

import { FLIPPER, PLUNGER } from './config.js';

/**
 * Sample a Catmull-Rom spline through `points` into a polyline. The arch, the ramp returns
 * and the lower cabinet curves are all built from this so the drawing and the collision walls
 * are the same curve.
 */
export function catmullRom(points, samplesPerSpan = 12) {
  const pts = points.map((p) => ({ x: p.x, y: p.y }));
  const out = [{ x: pts[0].x, y: pts[0].y }];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    for (let s = 1; s <= samplesPerSpan; s += 1) {
      const t = s / samplesPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  return out;
}

/** One collision segment. Radius is the rail's half-thickness, so the ball meets the brass it sees. */
function seg(ax, ay, bx, by, opts = {}) {
  return {
    ax,
    ay,
    bx,
    by,
    radius: opts.radius ?? 4,
    restitution: opts.restitution ?? 0.55,
    friction: opts.friction ?? 0.014,
    kick: opts.kick ?? 0,
    kind: opts.kind ?? 'wall',
    id: opts.id ?? '',
    live: true,
  };
}

/** A polyline of collision segments, one per span. */
function rail(points, opts = {}) {
  const out = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    out.push(seg(points[i].x, points[i].y, points[i + 1].x, points[i + 1].y, opts));
  }
  return out;
}

// The arched top of the playfield, left shoulder to the launch mouth at the upper right.
const ARCH_POINTS = [
  { x: 64, y: 252 },
  { x: 140, y: 198 },
  { x: 250, y: 160 },
  { x: 390, y: 134 },
  { x: 520, y: 116 },
  { x: 640, y: 108 },
  { x: 760, y: 116 },
  { x: 880, y: 132 },
  { x: 962, y: 146 },
  { x: 1012, y: 156 },
];

// Two curved ramps: the mouth the ball is captured in, the wireform it rides, the eject at the top.
const RAMP_LEFT_PATH = [
  { x: 422, y: 524 },
  { x: 358, y: 486 },
  { x: 296, y: 438 },
  { x: 246, y: 378 },
  { x: 210, y: 314 },
  { x: 196, y: 250 },
  { x: 212, y: 196 },
  { x: 258, y: 158 },
  { x: 320, y: 142 },
  { x: 390, y: 146 },
  { x: 444, y: 162 },
];
const RAMP_RIGHT_PATH = [
  { x: 858, y: 524 },
  { x: 922, y: 486 },
  { x: 984, y: 438 },
  { x: 1034, y: 378 },
  { x: 1070, y: 314 },
  { x: 1084, y: 250 },
  { x: 1068, y: 196 },
  { x: 1022, y: 158 },
  { x: 960, y: 142 },
  { x: 890, y: 146 },
  { x: 836, y: 162 },
];

// The launch orbit: up the shooter lane, over the right shoulder, dropped onto the top lanes.
const LAUNCH_PATH = [
  { x: PLUNGER.x, y: PLUNGER.restY },
  { x: PLUNGER.x, y: 520 },
  { x: PLUNGER.x, y: 380 },
  { x: PLUNGER.x, y: 262 },
  { x: 1174, y: 200 },
  { x: 1152, y: 164 },
  { x: 1112, y: 140 },
  { x: 1060, y: 128 },
  { x: 1004, y: 132 },
  { x: 962, y: 148 },
  { x: 905, y: 164 },
  { x: 858, y: 172 },
  { x: 818, y: 178 },
  { x: 790, y: 182 },
];

const archPts = catmullRom(ARCH_POINTS, 14);

const LANE_DIVIDERS = [470, 538, 606, 674, 742, 810];
const LANES = [
  { letter: 'C', x0: 470, x1: 538, y: 216 },
  { letter: 'L', x0: 538, x1: 606, y: 216 },
  { letter: 'O', x0: 606, x1: 674, y: 216 },
  { letter: 'C', x0: 674, x1: 742, y: 216 },
  { letter: 'K', x0: 742, x1: 810, y: 216 },
];

const BUMPERS = [
  { x: 640, y: 348, r: 30, label: 'I' },
  { x: 556, y: 420, r: 30, label: 'II' },
  { x: 724, y: 420, r: 30, label: 'III' },
];

const SLINGS = [
  {
    side: 'left',
    a: { x: 150, y: 486 },
    b: { x: 150, y: 586 },
    c: { x: 300, y: 584 },
    face: { ax: 300, ay: 584, bx: 150, by: 486 },
    kick: 520,
  },
  {
    side: 'right',
    a: { x: 1062, y: 486 },
    b: { x: 1062, y: 586 },
    c: { x: 912, y: 584 },
    face: { ax: 912, ay: 584, bx: 1062, by: 486 },
    kick: 520,
  },
];

const TARGETS = [206, 252, 298, 344].map((y, i) => ({
  id: i,
  x: 420,
  y,
  halfHeight: 14,
  radius: 9,
  down: false,
}));

export const TABLE = {
  arch: archPts,
  /** Drawn brass borders: the same polylines the walls come from, at rail width. */
  rails: [
    { points: archPts, width: 9, tone: 'brass' },
    { points: [{ x: 64, y: 252 }, { x: 64, y: 660 }], width: 9, tone: 'brass' },
    { points: [{ x: 1148, y: 252 }, { x: 1148, y: 660 }], width: 9, tone: 'brass' },
    { points: catmullRom(RAMP_LEFT_PATH, 10), width: 6, tone: 'wire', pair: 9 },
    { points: catmullRom(RAMP_RIGHT_PATH, 10), width: 6, tone: 'wire', pair: 9 },
    { points: catmullRom(LAUNCH_PATH, 8), width: 6, tone: 'wire', pair: 9 },
    { points: [{ x: 1206, y: 660 }, { x: 1206, y: 168 }], width: 8, tone: 'brass' },
    { points: [{ x: 300, y: 584 }, { x: 500, y: 594 }], width: 7, tone: 'wire' },
    { points: [{ x: 912, y: 584 }, { x: 780, y: 594 }], width: 7, tone: 'wire' },
  ],

  walls: [
    // The arch itself.
    ...rail(archPts, { radius: 5, kind: 'arch' }),
    // Playfield side walls, straight down to the trough.
    seg(64, 252, 64, 660, { radius: 5, kind: 'left-wall' }),
    seg(1148, 252, 1148, 660, { radius: 5, kind: 'right-wall' }),
    // The upper-right mouth: the launch chute's inner rail, closing the cabinet to stray balls.
    seg(1012, 156, 1094, 196, { radius: 4, kind: 'launch-mouth' }),
    seg(1094, 196, 1148, 252, { radius: 4, kind: 'launch-mouth' }),
    // Shooter lane: inner wall is the playfield's right wall; the outer is the cabinet edge.
    seg(1206, 168, 1206, 660, { radius: 5, kind: 'lane-outer' }),
    // The shooter lane's floor, so a ball teed up waits on the plunger instead of the trough.
    seg(1148, 660, 1206, 660, { radius: 4, kind: 'lane-floor' }),
    // Top lane dividers.
    ...LANE_DIVIDERS.map((x, i) => seg(x, 144, x, 230, { radius: 4, kind: 'lane-divider', id: `divider-${i}` })),
    // Slingshot bodies: the two short sides bounce, the long face kicks.
    ...SLINGS.flatMap((s) => [
      seg(s.a.x, s.a.y, s.b.x, s.b.y, { radius: 5, kind: 'sling-body', restitution: 0.45 }),
      seg(s.b.x, s.b.y, s.c.x, s.c.y, { radius: 5, kind: 'sling-body', restitution: 0.45 }),
      seg(s.face.ax, s.face.ay, s.face.bx, s.face.by, {
        radius: 6,
        kind: 'sling-face',
        restitution: 0.5,
        kick: s.kick,
        id: `sling-${s.side}`,
      }),
    ]),
    // Inlane guides: from each slingshot's lower corner down to the flipper's heel, so a
    // ball coming down the inlane rolls onto the bat instead of slipping past it.
    seg(300, 584, 500, 594, { radius: 4, kind: 'inlane-guide', restitution: 0.3 }),
    seg(912, 584, 780, 594, { radius: 4, kind: 'inlane-guide', restitution: 0.3 }),
    // A pair of brass posts frames the shot into each ramp mouth.
    seg(470, 452, 470, 452, { radius: 9, kind: 'post', id: 'post-left' }),
    seg(810, 452, 810, 452, { radius: 9, kind: 'post', id: 'post-right' }),
  ],

  bumpers: BUMPERS,
  slings: SLINGS,
  targets: TARGETS,
  targetBankX: 420,
  lanes: LANES,
  laneDividers: LANE_DIVIDERS,

  ramps: {
    left: {
      key: 'left',
      name: 'ESCAPEMENT LOOP',
      short: 'ESCAPEMENT',
      path: catmullRom(RAMP_LEFT_PATH, 12),
      mouth: { x: 424, y: 520, r: 33 },
      insert: { x: 330, y: 468, angle: -0.78 },
      eject: { x: 432, y: 186, vx: 30, vy: 150 },
      length: 0,
    },
    right: {
      key: 'right',
      name: 'MAINSPRING RUN',
      short: 'MAINSPRING',
      path: catmullRom(RAMP_RIGHT_PATH, 12),
      mouth: { x: 856, y: 520, r: 33 },
      insert: { x: 950, y: 468, angle: 0.78 },
      eject: { x: 780, y: 200, vx: -300, vy: 260 },
      length: 0,
    },
  },

  launch: {
    path: catmullRom(LAUNCH_PATH, 10),
    eject: { x: 776, y: 186, vx: -22, vy: 80 },
    gateY: 250,
  },

  posts: [
    { x: 470, y: 452, r: 9 },
    { x: 810, y: 452, r: 9 },
  ],
  spinner: { x: 880, y: 320, w: 118, h: 46, cx: 880, cy: 320 },
  plunger: { x: PLUNGER.x, restY: PLUNGER.restY, topY: 214, width: 58 },
  drain: { y: 656 },

  flippers: {
    left: { pivot: FLIPPER.leftPivot, rest: FLIPPER.leftRest, active: FLIPPER.leftActive, side: 'left' },
    right: {
      pivot: FLIPPER.rightPivot,
      rest: Math.PI - FLIPPER.leftRest,
      active: Math.PI - FLIPPER.leftActive,
      side: 'right',
    },
  },

  labels: [
    { text: 'ESCAPEMENT LOOP', x: 322, y: 414, angle: -0.62, size: 13, spacing: 2.4, tone: 'ivory' },
    { text: 'MAINSPRING RUN', x: 958, y: 414, angle: 0.62, size: 13, spacing: 2.4, tone: 'ivory' },
    { text: 'SPINNER', x: 880, y: 372, angle: 0, size: 11, spacing: 3.4, tone: 'ivoryDim' },
    { text: 'OUT', x: 150, y: 618, angle: -0.12, size: 13, spacing: 3, tone: 'ember' },
    { text: 'OUT', x: 1062, y: 618, angle: 0.12, size: 13, spacing: 3, tone: 'ember' },
    { text: 'DRAIN', x: 640, y: 648, angle: 0, size: 12, spacing: 6, tone: 'ivoryDim' },
  ],
};

// Cache the arc length of each ramp so a ride moves at a constant speed.
for (const ramp of Object.values(TABLE.ramps)) {
  let len = 0;
  for (let i = 1; i < ramp.path.length; i += 1) {
    len += Math.hypot(ramp.path[i].x - ramp.path[i - 1].x, ramp.path[i].y - ramp.path[i - 1].y);
  }
  ramp.length = len;
}
let launchLen = 0;
for (let i = 1; i < TABLE.launch.path.length; i += 1) {
  launchLen += Math.hypot(TABLE.launch.path[i].x - TABLE.launch.path[i - 1].x, TABLE.launch.path[i].y - TABLE.launch.path[i - 1].y);
}
TABLE.launch.length = launchLen;

/** Point at fraction t along a sampled polyline, plus its direction. */
export function pointAlong(path, t) {
  const clamped = Math.max(0, Math.min(1, t));
  const total = path.length - 1;
  const pos = clamped * total;
  const i = Math.min(total - 1, Math.floor(pos));
  const f = pos - i;
  const a = path[i];
  const b = path[i + 1];
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    dx: b.x - a.x,
    dy: b.y - a.y,
  };
}

/** The distance from a point to a segment, and the closest point on it. */
export function closestOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  let t = len2 === 0 ? 0 : ((px - ax) * abx + (py - ay) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return { x: cx, y: cy, t, dist: Math.hypot(px - cx, py - cy) };
}
