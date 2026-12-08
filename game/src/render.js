// Clockwork Atelier — everything the player sees.
// One job: paint the static playfield once (art-deco fans, guilloché, brass rails, engraved
// markings), then each frame the live layer — ball, flippers, lamps, targets, callouts and the
// backbox — from the game state the rules keep.

import { W, H, BACKBOX_H, PALETTE, FLIPPER } from './config.js';
import { TABLE, pointAlong } from './table.js';
import { bannerFor, formatScore } from './rules.js';

const SERIF = "'Palatino Linotype','Book Antiqua',Palatino,Georgia,'Times New Roman',serif";
const MONO = "'Courier New',Courier,monospace";

/** A hairline arch drawn just inside the brass border. */
const archPtsInner = TABLE.arch.map((p) => ({
  x: p.x + (p.x < 640 ? 11 : -11),
  y: p.y + 19,
}));

const SEGMENT_MAP = {
  0: 'abcdef',
  1: 'bc',
  2: 'abged',
  3: 'abgcd',
  4: 'fgbc',
  5: 'afgcd',
  6: 'afgedc',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
};

/** Rounded-rectangle path. */
function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

/** A brass bar: dark seat, gradient body, bright top edge. Used for every rail on the table. */
function brassStroke(ctx, points, width, alpha = 1) {
  if (points.length < 2) return;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // A soft cast shadow under the brass gives the rail height.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 9;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 5;
  trace();
  ctx.strokeStyle = `rgba(20,14,4,${0.55 * alpha})`;
  ctx.lineWidth = width + 5;
  ctx.stroke();
  ctx.restore();
  const gradient = ctx.createLinearGradient(0, 90, 0, 700);
  gradient.addColorStop(0, `rgba(244,226,171,${alpha})`);
  gradient.addColorStop(0.35, `rgba(201,164,90,${alpha})`);
  gradient.addColorStop(0.7, `rgba(122,92,40,${alpha})`);
  gradient.addColorStop(1, `rgba(201,164,90,${alpha})`);
  trace();
  ctx.strokeStyle = gradient;
  ctx.lineWidth = width;
  ctx.stroke();
  trace();
  ctx.strokeStyle = `rgba(255,246,214,${0.5 * alpha})`;
  ctx.lineWidth = Math.max(1, width * 0.22);
  ctx.stroke();
}

/** Letter-spaced text; canvas letterSpacing is uneven across browsers, so place glyphs by hand. */
function spaced(ctx, text, x, y, spacing, align = 'left') {
  const chars = Array.from(text);
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursor, y);
    cursor += widths[i] + spacing;
  }
  return total;
}

/** Engraving: a dark cut under the glyphs and a lit lip above them. */
function engraved(ctx, text, x, y, { size = 12, spacing = 3, color = PALETTE.brass, align = 'center', weight = '400' } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${SERIF}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  spaced(ctx, text, x, y + 1.6, spacing, align);
  ctx.fillStyle = color;
  spaced(ctx, text, x, y, spacing, align);
  ctx.restore();
}

/** One art-deco fan: wedges and ribs radiating from a hub. */
function fan(ctx, cx, cy, radius, from, to, ribs, color, alpha) {
  ctx.save();
  ctx.translate(cx, cy);
  const step = (to - from) / ribs;
  for (let i = 0; i < ribs; i += 1) {
    const a0 = from + step * i;
    const a1 = a0 + step;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, a0, a1);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha * (i % 2 === 0 ? 1 : 0.42);
    ctx.fill();
  }
  ctx.globalAlpha = alpha * 1.5;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  for (let i = 0; i <= ribs; i += 1) {
    const a = from + step * i;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * radius * 0.12, Math.sin(a) * radius * 0.12);
    ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
    ctx.stroke();
  }
  ctx.restore();
}

/** A gear: teeth, rim, hub and spokes — the table's recurring ornament. */
function gear(ctx, cx, cy, radius, teeth, options = {}) {
  const { fill = 'rgba(201,164,90,0.06)', stroke = 'rgba(201,164,90,0.22)', lineWidth = 2, spokes = 6, hub = 0.28 } = options;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  const inner = radius * 0.86;
  for (let i = 0; i < teeth * 2; i += 1) {
    const a = (Math.PI * i) / teeth;
    const r = i % 2 === 0 ? radius : inner;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius * hub, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < spokes; i += 1) {
    const a = (Math.PI * 2 * i) / spokes;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * radius * hub, Math.sin(a) * radius * hub);
    ctx.lineTo(Math.cos(a) * radius * 0.72, Math.sin(a) * radius * 0.72);
    ctx.stroke();
  }
  ctx.restore();
}

/** A guilloché rosette: nested wavy rings, the engraved engine-turned ground of the playfield. */
function guilloche(ctx, cx, cy, maxRadius, rings, amplitude = 2.6) {
  ctx.save();
  ctx.translate(cx, cy);
  for (let r = 18; r < maxRadius; r += (maxRadius - 18) / rings) {
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.04; a += 0.055) {
      const wobble = Math.sin(a * 24 + r * 0.22) * amplitude;
      const x = Math.cos(a) * (r + wobble);
      const y = Math.sin(a) * (r + wobble);
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = `rgba(201,164,90,${0.05 + 0.03 * Math.sin(r * 0.5)})`;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  ctx.restore();
}

/** The playfield's outline: arched top, straight cabinet sides, flat trough. */
function playfieldPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(TABLE.arch[0].x, TABLE.arch[0].y);
  for (let i = 1; i < TABLE.arch.length; i += 1) ctx.lineTo(TABLE.arch[i].x, TABLE.arch[i].y);
  ctx.lineTo(1148, 252);
  ctx.lineTo(1148, 660);
  ctx.lineTo(64, 660);
  ctx.lineTo(64, 252);
  ctx.closePath();
}

/** A stopped atelier clock, engraved into the playfield's upper right. */
function clockFace(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8,26,28,0.55)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,164,90,0.42)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r - 9, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(201,164,90,0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (let i = 0; i < 60; i += 1) {
    const a = (i * Math.PI) / 30;
    const inner = i % 5 === 0 ? r - 19 : r - 14;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * (r - 10), Math.sin(a) * (r - 10));
    ctx.strokeStyle = `rgba(201,164,90,${i % 5 === 0 ? 0.55 : 0.22})`;
    ctx.lineWidth = i % 5 === 0 ? 2 : 1;
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(-Math.PI * 0.84) * r * 0.5, Math.sin(-Math.PI * 0.84) * r * 0.5);
  ctx.strokeStyle = 'rgba(244,226,171,0.75)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(-Math.PI * 0.13) * r * 0.72, Math.sin(-Math.PI * 0.13) * r * 0.72);
  ctx.strokeStyle = 'rgba(244,226,171,0.6)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(244,226,171,0.9)';
  ctx.fill();
  ctx.restore();
}

/** One seven-segment digit, drawn as tapered bars so it reads like a scoreboard, not a font. */
function sevenSegDigit(ctx, digit, x, y, w, h, litColor, ghostColor) {
  const t = w * 0.17;
  const on = SEGMENT_MAP[digit] ?? '';
  const bars = {
    a: [x + t * 0.75, y, x + w - t * 0.75, y],
    b: [x + w, y + t * 0.7, x + w, y + h / 2 - t * 0.35],
    c: [x + w, y + h / 2 + t * 0.35, x + w, y + h - t * 0.7],
    d: [x + t * 0.75, y + h, x + w - t * 0.75, y + h],
    e: [x, y + h / 2 + t * 0.35, x, y + h - t * 0.7],
    f: [x, y + t * 0.7, x, y + h / 2 - t * 0.35],
    g: [x + t * 0.75, y + h / 2, x + w - t * 0.75, y + h / 2],
  };
  for (const key of Object.keys(bars)) {
    const [x1, y1, x2, y2] = bars[key];
    const horizontal = Math.abs(y2 - y1) < 0.001;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = horizontal ? 0 : (y2 - y1) / len;
    const ny = horizontal ? 1 : -(x2 - x1) / len;
    const half = t / 2;
    poly(ctx, [
      [x1 - nx * half, y1 - ny * half],
      [x1 + nx * half, y1 + ny * half],
      [x2 + nx * half, y2 + ny * half],
      [x2 - nx * half, y2 - ny * half],
    ]);
    ctx.fillStyle = on.includes(key) ? litColor : ghostColor;
    ctx.fill();
  }
}

/** The whole score, right-aligned at `right`, with comma glyphs. */
function sevenSegScore(ctx, value, right, top, digitW, digitH, litColor, ghostColor) {
  const text = formatScore(value);
  const gap = digitW * 0.18;
  const glyphs = Array.from(text);
  const widths = glyphs.map((c) => (c === ',' ? digitW * 0.32 : digitW));
  const total = widths.reduce((a, b) => a + b, 0) + gap * (glyphs.length - 1);
  let cursor = right - total;
  for (let i = 0; i < glyphs.length; i += 1) {
    if (glyphs[i] === ',') {
      ctx.fillStyle = litColor;
      poly(ctx, [
        [cursor + digitW * 0.1, top + digitH],
        [cursor + digitW * 0.24, top + digitH],
        [cursor + digitW * 0.16, top + digitH + digitH * 0.11],
        [cursor + digitW * 0.04, top + digitH + digitH * 0.11],
      ]);
      ctx.fill();
    } else {
      sevenSegDigit(ctx, Number(glyphs[i]), cursor, top, digitW, digitH, litColor, ghostColor);
    }
    cursor += widths[i] + gap;
  }
  return total;
}

/** An arrow insert: the shape that says "shoot here". */
function arrowInsert(ctx, x, y, angle, scale, lit) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const s = scale;
  ctx.beginPath();
  ctx.moveTo(0, -34 * s);
  ctx.lineTo(17 * s, -6 * s);
  ctx.lineTo(7 * s, -6 * s);
  ctx.lineTo(7 * s, 30 * s);
  ctx.lineTo(-7 * s, 30 * s);
  ctx.lineTo(-7 * s, -6 * s);
  ctx.lineTo(-17 * s, -6 * s);
  ctx.closePath();
  if (lit) {
    ctx.shadowColor = 'rgba(255,150,60,0.85)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = 'rgba(255,150,60,0.92)';
  } else {
    ctx.fillStyle = 'rgba(24,52,52,0.9)';
  }
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = lit ? 'rgba(255,226,180,0.95)' : 'rgba(201,164,90,0.55)';
  ctx.stroke();
  if (lit) {
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(0, -26 * s);
    ctx.lineTo(0, 22 * s);
    ctx.strokeStyle = 'rgba(255,240,210,0.8)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const art = document.createElement('canvas');
  art.width = W;
  art.height = H;
  const actx = art.getContext('2d');
  let spinAngle = 0;
  let lastTime = 0;

  // ---------------------------------------------------------------- static playfield art

  function drawBackdrop() {
    const g = actx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#02090b');
    g.addColorStop(0.45, '#071a1d');
    g.addColorStop(1, '#020a0c');
    actx.fillStyle = g;
    actx.fillRect(0, 0, W, H);

    // Cabinet flanks: engine-turned brass strips either side of the playfield.
    for (const [x0, x1] of [[0, 64], [1206, W]]) {
      const edge = actx.createLinearGradient(x0, 0, x1, 0);
      edge.addColorStop(0, '#0d2629');
      edge.addColorStop(0.5, '#16383a');
      edge.addColorStop(1, '#0a2124');
      actx.fillStyle = edge;
      actx.fillRect(x0, BACKBOX_H, x1 - x0, H - BACKBOX_H);
      actx.save();
      actx.beginPath();
      actx.rect(x0, BACKBOX_H, x1 - x0, H - BACKBOX_H);
      actx.clip();
      actx.strokeStyle = 'rgba(201,164,90,0.16)';
      actx.lineWidth = 1;
      for (let y = 100; y < H; y += 9) {
        actx.beginPath();
        actx.moveTo(x0, y);
        actx.lineTo(x1, y + 26);
        actx.stroke();
      }
      actx.restore();
    }
  }

  function drawPlayfield() {
    actx.save();
    playfieldPath(actx);
    actx.clip();

    const field = actx.createLinearGradient(0, 100, 0, 660);
    field.addColorStop(0, '#124345');
    field.addColorStop(0.42, '#0c3033');
    field.addColorStop(1, '#061c1f');
    actx.fillStyle = field;
    actx.fillRect(0, 90, W, 580);

    // Warm light pooled behind the gear bumpers.
    const glow = actx.createRadialGradient(640, 372, 30, 640, 372, 430);
    glow.addColorStop(0, 'rgba(255,138,60,0.13)');
    glow.addColorStop(0.55, 'rgba(255,138,60,0.045)');
    glow.addColorStop(1, 'rgba(255,138,60,0)');
    actx.fillStyle = glow;
    actx.fillRect(0, 90, W, 580);

    // Sunburst in the arch.
    actx.save();
    actx.translate(640, 112);
    for (let i = 0; i < 46; i += 1) {
      const a = Math.PI * (0.08 + (0.84 * i) / 45);
      actx.beginPath();
      actx.moveTo(0, 0);
      actx.arc(0, 0, 620, a, a + Math.PI / 52);
      actx.closePath();
      actx.fillStyle = i % 2 === 0 ? 'rgba(201,164,90,0.05)' : 'rgba(201,164,90,0.018)';
      actx.fill();
    }
    actx.restore();

    guilloche(actx, 640, 352, 330, 22, 2.4);
    guilloche(actx, 264, 250, 128, 10, 1.6);
    guilloche(actx, 1004, 236, 112, 9, 1.5);

    gear(actx, 640, 352, 136, 28, { fill: 'rgba(201,164,90,0.05)', stroke: 'rgba(201,164,90,0.2)', spokes: 8, hub: 0.3 });
    gear(actx, 640, 352, 92, 20, { fill: 'rgba(201,164,90,0.035)', stroke: 'rgba(201,164,90,0.14)', spokes: 6, hub: 0.34 });
    gear(actx, 150, 548, 62, 14, { fill: 'rgba(201,164,90,0.05)', stroke: 'rgba(201,164,90,0.16)', spokes: 5 });
    gear(actx, 1128, 548, 62, 14, { fill: 'rgba(201,164,90,0.05)', stroke: 'rgba(201,164,90,0.16)', spokes: 5 });
    gear(actx, 336, 268, 92, 18, { fill: 'rgba(201,164,90,0.045)', stroke: 'rgba(201,164,90,0.14)', spokes: 6 });

    // A train of three gears in the upper-left corner, and the atelier clock in the upper right.
    gear(actx, 148, 208, 44, 12, { fill: 'rgba(201,164,90,0.06)', stroke: 'rgba(201,164,90,0.2)', spokes: 4 });
    gear(actx, 214, 168, 30, 9, { fill: 'rgba(201,164,90,0.05)', stroke: 'rgba(201,164,90,0.18)', spokes: 3 });
    gear(actx, 196, 252, 22, 8, { fill: 'rgba(201,164,90,0.04)', stroke: 'rgba(201,164,90,0.16)', spokes: 3 });
    clockFace(actx, 1010, 230, 68);

    // Deco pinstripes: a hairline following the arch, and two uprights framing the field.
    actx.save();
    actx.beginPath();
    for (let i = 0; i < archPtsInner.length; i += 1) {
      const p = archPtsInner[i];
      if (i === 0) actx.moveTo(p.x, p.y);
      else actx.lineTo(p.x, p.y);
    }
    actx.strokeStyle = 'rgba(245,235,211,0.14)';
    actx.lineWidth = 1.5;
    actx.stroke();
    actx.restore();

    // Art-deco fans at the cabinet's lower corners and over the arch.
    fan(actx, 64, 656, 168, -Math.PI / 2, 0, 14, 'rgba(201,164,90,0.5)', 0.1);
    fan(actx, 1148, 656, 168, Math.PI, Math.PI * 1.5, 14, 'rgba(201,164,90,0.5)', 0.1);
    fan(actx, 640, 108, 210, Math.PI * 0.16, Math.PI * 0.84, 22, 'rgba(201,164,90,0.5)', 0.07);

    // Printed-in registration marks and a hairline grid, very faint.
    actx.strokeStyle = 'rgba(180,220,214,0.025)';
    actx.lineWidth = 1;
    for (let y = 120; y < 656; y += 6) {
      actx.beginPath();
      actx.moveTo(64, y);
      actx.lineTo(1148, y);
      actx.stroke();
    }
    actx.restore();
  }

  function drawInsertsBase() {
    // Unlit lamp bases: the dark seat each lamp lights up from.
    actx.save();
    for (const lane of TABLE.lanes) {
      const cx = (lane.x0 + lane.x1) / 2;
      actx.beginPath();
      actx.arc(cx, 198, 21, 0, Math.PI * 2);
      actx.fillStyle = 'rgba(6,20,22,0.9)';
      actx.fill();
      actx.strokeStyle = 'rgba(201,164,90,0.55)';
      actx.lineWidth = 2;
      actx.stroke();
      actx.beginPath();
      actx.arc(cx, 198, 16, 0, Math.PI * 2);
      actx.strokeStyle = 'rgba(201,164,90,0.25)';
      actx.lineWidth = 1;
      actx.stroke();
    }
    for (const ramp of Object.values(TABLE.ramps)) {
      actx.save();
      actx.translate(ramp.insert.x, ramp.insert.y);
      actx.rotate(ramp.insert.angle);
      actx.beginPath();
      actx.moveTo(0, -38);
      actx.lineTo(20, -8);
      actx.lineTo(8, -8);
      actx.lineTo(8, 34);
      actx.lineTo(-8, 34);
      actx.lineTo(-8, -8);
      actx.lineTo(-20, -8);
      actx.closePath();
      actx.fillStyle = 'rgba(5,17,19,0.85)';
      actx.fill();
      actx.strokeStyle = 'rgba(201,164,90,0.5)';
      actx.lineWidth = 2;
      actx.stroke();
      actx.restore();
    }
    // The drop bank's frame.
    actx.save();
    actx.translate(TABLE.targetBankX, 275);
    roundRect(actx, -30, -100, 60, 200, 14);
    actx.fillStyle = 'rgba(4,16,18,0.55)';
    actx.fill();
    actx.strokeStyle = 'rgba(201,164,90,0.35)';
    actx.lineWidth = 1.5;
    actx.stroke();
    actx.restore();
  }

  function drawApron() {
    actx.save();
    // The apron plate.
    actx.beginPath();
    actx.moveTo(64, 660);
    actx.lineTo(1148, 660);
    actx.lineTo(1216, 720);
    actx.lineTo(0, 720);
    actx.closePath();
    const g = actx.createLinearGradient(0, 656, 0, 720);
    g.addColorStop(0, '#123a3c');
    g.addColorStop(0.35, '#0a2629');
    g.addColorStop(1, '#041214');
    actx.fillStyle = g;
    actx.fill();
    actx.strokeStyle = 'rgba(201,164,90,0.75)';
    actx.lineWidth = 3;
    actx.stroke();

    // Gear teeth along the apron's leading edge.
    actx.beginPath();
    for (let x = 88; x <= 1124; x += 26) {
      actx.moveTo(x, 660);
      actx.lineTo(x + 8, 648);
      actx.lineTo(x + 16, 660);
    }
    actx.strokeStyle = 'rgba(201,164,90,0.35)';
    actx.lineWidth = 1.6;
    actx.stroke();

    // Drain throat.
    actx.beginPath();
    actx.moveTo(556, 656);
    actx.lineTo(724, 656);
    actx.lineTo(700, 690);
    actx.lineTo(580, 690);
    actx.closePath();
    actx.fillStyle = 'rgba(0,0,0,0.72)';
    actx.fill();
    actx.strokeStyle = 'rgba(201,164,90,0.55)';
    actx.lineWidth = 2;
    actx.stroke();

    // Outlane mouths.
    for (const x of [150, 1062]) {
      actx.beginPath();
      actx.ellipse(x, 668, 34, 12, 0, 0, Math.PI * 2);
      actx.fillStyle = 'rgba(0,0,0,0.6)';
      actx.fill();
      actx.strokeStyle = 'rgba(201,164,90,0.4)';
      actx.lineWidth = 1.5;
      actx.stroke();
    }

    engraved(actx, 'CLOCKWORK ATELIER', 640, 700, { size: 15, spacing: 6, color: 'rgba(244,226,171,0.92)' });
    actx.font = `400 10px ${MONO}`;
    actx.fillStyle = 'rgba(179,163,132,0.9)';
    actx.textAlign = 'center';
    spaced(actx, 'SPACE LAUNCH   ·   ← → FLIP   ·   N NUDGE   ·   P PAUSE', 640, 714, 1.4, 'center');
    actx.restore();
  }

  function drawPlungerLane() {
    actx.save();
    // Shooter lane floor.
    const g = actx.createLinearGradient(1148, 0, 1206, 0);
    g.addColorStop(0, '#0a2225');
    g.addColorStop(0.45, '#154044');
    g.addColorStop(1, '#071a1d');
    actx.fillStyle = g;
    actx.fillRect(1148, 200, 58, 460);
    actx.strokeStyle = 'rgba(201,164,90,0.5)';
    actx.lineWidth = 2;
    actx.beginPath();
    actx.moveTo(1148, 200);
    actx.lineTo(1148, 660);
    actx.stroke();
    actx.beginPath();
    actx.moveTo(1206, 168);
    actx.lineTo(1206, 660);
    actx.stroke();

    // Tick marks for the plunger's pull.
    for (let i = 0; i <= 10; i += 1) {
      const y = 596 - i * 12;
      actx.beginPath();
      actx.moveTo(1206, y);
      actx.lineTo(i % 5 === 0 ? 1190 : 1198, y);
      actx.strokeStyle = 'rgba(201,164,90,0.35)';
      actx.lineWidth = i % 5 === 0 ? 2 : 1;
      actx.stroke();
    }
    actx.restore();
  }

  function drawStaticLabels() {
    for (const label of TABLE.labels) {
      actx.save();
      actx.translate(label.x, label.y);
      actx.rotate(label.angle);
      const color = label.tone === 'brass' ? 'rgba(201,164,90,0.85)' : label.tone === 'ember' ? 'rgba(255,138,60,0.85)' : 'rgba(245,235,211,0.62)';
      engraved(actx, label.text, 0, 0, { size: label.size, spacing: label.spacing, color });
      actx.restore();
    }
    // Lane letters engraved on the arch's face, above the rollovers.
    for (let i = 0; i < TABLE.lanes.length; i += 1) {
      const lane = TABLE.lanes[i];
      const cx = (lane.x0 + lane.x1) / 2;
      engraved(actx, lane.letter, cx, 160, { size: 22, spacing: 0, color: 'rgba(201,164,90,0.5)' });
    }
    engraved(actx, 'ATELIER  Nº 7', 640, 470, { size: 10, spacing: 5, color: 'rgba(201,164,90,0.4)' });
    engraved(actx, 'PAT. 1908', 1012, 214, { size: 9, spacing: 4, color: 'rgba(201,164,90,0.45)' });
  }

  function drawStaticRails() {
    for (const rail of TABLE.rails) {
      if (rail.pair) {
        // Two parallel rails: a ramp reads as a channel the ball rides, not a decorative arc.
        const left = [];
        const right = [];
        for (let i = 0; i < rail.points.length; i += 1) {
          const prev = rail.points[Math.max(0, i - 1)];
          const next = rail.points[Math.min(rail.points.length - 1, i + 1)];
          const dx = next.x - prev.x;
          const dy = next.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = (-dy / len) * rail.pair * 0.5;
          const ny = (dx / len) * rail.pair * 0.5;
          left.push({ x: rail.points[i].x + nx, y: rail.points[i].y + ny });
          right.push({ x: rail.points[i].x - nx, y: rail.points[i].y - ny });
        }
        // Dark channel floor between the rails.
        actx.save();
        actx.beginPath();
        actx.moveTo(left[0].x, left[0].y);
        for (let i = 1; i < left.length; i += 1) actx.lineTo(left[i].x, left[i].y);
        for (let i = right.length - 1; i >= 0; i -= 1) actx.lineTo(right[i].x, right[i].y);
        actx.closePath();
        actx.fillStyle = 'rgba(2,10,12,0.5)';
        actx.fill();
        actx.restore();
        brassStroke(actx, left, rail.width, 0.95);
        brassStroke(actx, right, rail.width, 0.95);
      } else {
        brassStroke(actx, rail.points, rail.width, rail.tone === 'wire' ? 0.92 : 1);
      }
    }
    // Rail shoes and rivets.
    actx.save();
    const rivets = [
      [64, 300], [64, 420], [64, 540], [1148, 300], [1148, 420], [1148, 540],
      [214, 170], [420, 132], [640, 108], [860, 130], [1000, 150],
    ];
    for (const [x, y] of rivets) {
      actx.beginPath();
      actx.arc(x, y, 3.1, 0, Math.PI * 2);
      actx.fillStyle = 'rgba(201,164,90,0.75)';
      actx.fill();
      actx.strokeStyle = 'rgba(40,28,8,0.85)';
      actx.lineWidth = 1;
      actx.stroke();
      actx.beginPath();
      actx.arc(x, y, 1.2, 0, Math.PI * 2);
      actx.fillStyle = 'rgba(40,28,8,0.8)';
      actx.fill();
    }
    actx.restore();

    // Brass posts with black rubber rings: the table's two mid-field bumpers.
    for (const post of TABLE.posts) {
      actx.save();
      actx.translate(post.x, post.y);
      actx.beginPath();
      actx.ellipse(3, 5, post.r + 5, post.r + 3, 0, 0, Math.PI * 2);
      actx.fillStyle = 'rgba(0,0,0,0.5)';
      actx.fill();
      actx.beginPath();
      actx.arc(0, 0, post.r + 4, 0, Math.PI * 2);
      actx.fillStyle = '#1a1c18';
      actx.fill();
      actx.beginPath();
      actx.arc(0, 0, post.r, 0, Math.PI * 2);
      const pg = actx.createRadialGradient(-3, -4, 1, 0, 0, post.r);
      pg.addColorStop(0, '#f4e2ab');
      pg.addColorStop(0.6, '#a5813c');
      pg.addColorStop(1, '#4a3512');
      actx.fillStyle = pg;
      actx.fill();
      actx.strokeStyle = 'rgba(20,12,2,0.85)';
      actx.lineWidth = 1.5;
      actx.stroke();
      actx.restore();
    }

    // Ramp mouth brass lips.
    for (const ramp of Object.values(TABLE.ramps)) {
      actx.save();
      actx.translate(ramp.mouth.x, ramp.mouth.y);
      actx.rotate(ramp.key === 'left' ? -0.5 : 0.5);
      roundRect(actx, -34, -9, 68, 18, 9);
      const g = actx.createLinearGradient(0, -9, 0, 9);
      g.addColorStop(0, '#f4e2ab');
      g.addColorStop(0.5, '#a5813c');
      g.addColorStop(1, '#4a3512');
      actx.fillStyle = g;
      actx.fill();
      actx.strokeStyle = 'rgba(20,12,2,0.8)';
      actx.lineWidth = 1.5;
      actx.stroke();
      actx.restore();
    }
  }

  function paintStatic() {
    drawBackdrop();
    drawPlayfield();
    drawPlungerLane();
    drawInsertsBase();
    drawApron();
    drawStaticLabels();
    drawStaticRails();
    // Glass: a soft diagonal sheen and a vignette so the table sits under glass.
    actx.save();
    playfieldPath(actx);
    actx.clip();
    const sheen = actx.createLinearGradient(64, 92, 700, 700);
    sheen.addColorStop(0, 'rgba(214,244,240,0.055)');
    sheen.addColorStop(0.35, 'rgba(214,244,240,0.012)');
    sheen.addColorStop(0.5, 'rgba(214,244,240,0)');
    actx.fillStyle = sheen;
    actx.fillRect(0, 90, W, 640);
    actx.restore();
  }

  paintStatic();

  // ---------------------------------------------------------------- live lamps and pieces

  function drawLamps(game, time) {
    const pulse = 0.72 + Math.sin(time * 9) * 0.28;

    // Top rollovers.
    for (let i = 0; i < TABLE.lanes.length; i += 1) {
      const lane = TABLE.lanes[i];
      const cx = (lane.x0 + lane.x1) / 2;
      const lit = game.letters[i];
      const flash = game.flash.lanes[i] ?? 0;
      ctx.save();
      if (lit) {
        ctx.shadowColor = 'rgba(255,150,60,0.9)';
        ctx.shadowBlur = 16 + flash * 20;
      }
      ctx.beginPath();
      ctx.arc(cx, 198, 19, 0, Math.PI * 2);
      ctx.fillStyle = lit ? `rgba(255,148,58,${0.82 + 0.18 * pulse})` : 'rgba(26,44,44,0.95)';
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = lit ? 'rgba(255,230,190,0.95)' : 'rgba(201,164,90,0.5)';
      ctx.stroke();
      ctx.font = `600 22px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = lit ? '#20120a' : 'rgba(201,164,90,0.6)';
      ctx.fillText(lane.letter, cx, 200);
      ctx.restore();
    }

    // Ramp inserts: always showing the shot, blazing after a make.
    for (const ramp of Object.values(TABLE.ramps)) {
      const flash = game.flash.ramps[ramp.key] ?? 0;
      arrowInsert(ctx, ramp.insert.x, ramp.insert.y, ramp.insert.angle, 1, true);
      if (flash > 0) {
        ctx.save();
        ctx.globalAlpha = flash * 0.6;
        ctx.beginPath();
        ctx.arc(ramp.insert.x, ramp.insert.y, 40 + (1 - flash) * 26, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,220,170,0.9)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Pop bumpers: a gear skirt, a domed cap, a lamp ring and a clock hand at the hub.
    for (const bumper of TABLE.bumpers) {
      const flash = game.flash.bumpers[bumper.label] ?? 0;
      const r = bumper.r;
      ctx.save();
      ctx.translate(bumper.x, bumper.y);
      // Cast shadow onto the playfield.
      ctx.beginPath();
      ctx.ellipse(6, 9, r + 7, r + 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fill();
      // Gear skirt.
      ctx.beginPath();
      for (let i = 0; i < 24; i += 1) {
        const a = (Math.PI * 2 * i) / 24;
        const rr = i % 2 === 0 ? r + 7 : r + 2;
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const skirt = ctx.createRadialGradient(-6, -8, 3, 0, 0, r + 8);
      skirt.addColorStop(0, '#e6cc8c');
      skirt.addColorStop(0.62, '#8a6628');
      skirt.addColorStop(1, '#33240c');
      ctx.fillStyle = skirt;
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,6,0,0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Domed cap.
      ctx.beginPath();
      ctx.arc(0, 0, r - 2, 0, Math.PI * 2);
      const dome = ctx.createRadialGradient(-r * 0.36, -r * 0.42, 2, 0, 0, r);
      if (flash > 0.02) {
        dome.addColorStop(0, '#fff8e4');
        dome.addColorStop(0.52, `rgba(255,${150 + flash * 60},${88 + flash * 60},1)`);
        dome.addColorStop(1, '#8c3a10');
      } else {
        dome.addColorStop(0, '#fffdf4');
        dome.addColorStop(0.5, '#f0e3c4');
        dome.addColorStop(1, '#8f7748');
      }
      ctx.fillStyle = dome;
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,40,12,0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Lamp ring.
      ctx.beginPath();
      ctx.arc(0, 0, r - 11, 0, Math.PI * 2);
      ctx.strokeStyle = flash > 0.02 ? 'rgba(255,232,184,1)' : 'rgba(255,150,60,0.4)';
      ctx.lineWidth = 4;
      if (flash > 0.02) {
        ctx.shadowColor = 'rgba(255,150,60,0.95)';
        ctx.shadowBlur = 24 * flash;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      // Hub: a little clock face.
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2);
      ctx.fillStyle = flash > 0.02 ? '#ffe0b0' : '#f8efdb';
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,64,22,0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.lineTo(0, -r * 0.3);
      ctx.moveTo(0, 2);
      ctx.lineTo(r * 0.22, r * 0.12);
      ctx.strokeStyle = '#6b4f1f';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 2, 2, 0, Math.PI * 2);
      ctx.fillStyle = '#6b4f1f';
      ctx.fill();
      // Specular highlight.
      ctx.beginPath();
      ctx.ellipse(-r * 0.36, -r * 0.44, r * 0.28, r * 0.15, -0.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fill();
      // Pop ring.
      if (flash > 0.05) {
        ctx.beginPath();
        ctx.arc(0, 0, r + 8 + (1 - flash) * 22, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,214,160,${flash * 0.75})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
      // The bumper's value, stencilled under it.
      ctx.save();
      ctx.font = `600 10px ${MONO}`;
      ctx.fillStyle = flash > 0.1 ? 'rgba(255,210,160,0.95)' : 'rgba(201,164,90,0.55)';
      ctx.textAlign = 'center';
      ctx.fillText('500', bumper.x, bumper.y + r + 20);
      ctx.restore();
    }

    // Slingshots: a brass wedge with a taut rubber face that blazes when it kicks.
    for (const sling of TABLE.slings) {
      const flash = game.flash.bumpers[`sling-${sling.side}`] ?? 0;
      ctx.save();
      // Cast shadow.
      ctx.beginPath();
      ctx.moveTo(sling.a.x + 5, sling.a.y + 7);
      ctx.lineTo(sling.b.x + 5, sling.b.y + 7);
      ctx.lineTo(sling.c.x + 5, sling.c.y + 7);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fill();
      // Wedge body.
      ctx.beginPath();
      ctx.moveTo(sling.a.x, sling.a.y);
      ctx.lineTo(sling.b.x, sling.b.y);
      ctx.lineTo(sling.c.x, sling.c.y);
      ctx.closePath();
      const body = ctx.createLinearGradient(sling.a.x, sling.a.y, sling.c.x, sling.c.y);
      body.addColorStop(0, '#9a7834');
      body.addColorStop(0.45, '#5c4419');
      body.addColorStop(1, '#241806');
      ctx.fillStyle = body;
      ctx.fill();
      ctx.strokeStyle = 'rgba(244,226,171,0.85)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Screws at the wedge's corners.
      for (const pt of [sling.a, sling.b, sling.c]) {
        ctx.beginPath();
        ctx.arc(pt.x + (pt === sling.a ? 6 : 0), pt.y + (pt === sling.a ? 7 : 0), 3.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(244,226,171,0.8)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(30,20,6,0.9)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      const fx = (sling.face.ax + sling.face.bx) / 2;
      const fy = (sling.face.ay + sling.face.by) / 2;
      // Rubber band: a shadowed bar with a bright inner cord.
      ctx.beginPath();
      ctx.moveTo(sling.face.ax, sling.face.ay);
      ctx.lineTo(sling.face.bx, sling.face.by);
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sling.face.ax, sling.face.ay);
      ctx.lineTo(sling.face.bx, sling.face.by);
      ctx.strokeStyle = flash > 0.02 ? 'rgba(255,158,74,1)' : 'rgba(238,228,202,0.95)';
      ctx.lineWidth = 9;
      if (flash > 0.02) {
        ctx.shadowColor = 'rgba(255,150,60,0.95)';
        ctx.shadowBlur = 24 * flash;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.moveTo(sling.face.ax, sling.face.ay);
      ctx.lineTo(sling.face.bx, sling.face.by);
      ctx.strokeStyle = flash > 0.02 ? 'rgba(255,230,190,1)' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Value plate.
      roundRect(ctx, fx - 17, fy - 8, 34, 16, 5);
      ctx.fillStyle = 'rgba(4,16,18,0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(201,164,90,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = `600 10px ${MONO}`;
      ctx.fillStyle = flash > 0.02 ? '#ffe0b0' : 'rgba(201,164,90,0.9)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('150', fx, fy + 1);
      ctx.restore();
    }

    // Drop targets: brass-housed paddles standing proud of the playfield.
    for (const target of TABLE.targets) {
      const down = game.targets[target.id];
      const flash = game.flash.targets;
      const w = 32;
      const h = 40;
      ctx.save();
      ctx.translate(target.x, target.y);
      if (down) {
        roundRect(ctx, -w / 2, -h / 2, w, h, 5);
        ctx.fillStyle = 'rgba(1,8,9,0.94)';
        ctx.fill();
        roundRect(ctx, -w / 2 + 4, -h / 2 + 5, w - 8, h - 10, 4);
        ctx.fillStyle = 'rgba(28,46,44,0.9)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(201,164,90,0.45)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        // Shadow cast down-right.
        roundRect(ctx, -w / 2 + 6, -h / 2 + 8, w, h, 6);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fill();
        // Brass housing.
        roundRect(ctx, -w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 7);
        const housing = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
        housing.addColorStop(0, '#f4e2ab');
        housing.addColorStop(0.5, '#a5813c');
        housing.addColorStop(1, '#4a3512');
        ctx.fillStyle = housing;
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,12,2,0.9)';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Ivory face.
        roundRect(ctx, -w / 2, -h / 2, w, h, 4);
        const face = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
        face.addColorStop(0, '#c9b78c');
        face.addColorStop(0.28, '#fff9e8');
        face.addColorStop(1, '#d8c8a2');
        ctx.fillStyle = face;
        ctx.fill();
        ctx.strokeStyle = 'rgba(60,44,16,0.8)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Two chevrons, the drop target's classic facing.
        ctx.beginPath();
        ctx.moveTo(-11, -2);
        ctx.lineTo(0, -11);
        ctx.lineTo(11, -2);
        ctx.moveTo(-11, 14);
        ctx.lineTo(0, 5);
        ctx.lineTo(11, 14);
        ctx.strokeStyle = 'rgba(140,102,40,0.95)';
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.stroke();
        // Hinge pin.
        ctx.beginPath();
        ctx.arc(0, h / 2 + 3, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#e2cd94';
        ctx.fill();
        ctx.strokeStyle = '#33240c';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (flash > 0.05) {
          ctx.beginPath();
          ctx.arc(0, 0, 26 + (1 - flash) * 14, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255,190,120,${flash * 0.55})`;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    // The bank's caption.
    ctx.save();
    ctx.font = `400 9px ${MONO}`;
    ctx.fillStyle = 'rgba(201,164,90,0.75)';
    ctx.textAlign = 'center';
    spaced(ctx, 'DROP TARGETS', TABLE.targetBankX, 166, 1.9, 'center');
    ctx.fillStyle = 'rgba(201,164,90,0.55)';
    spaced(ctx, '750 EACH', TABLE.targetBankX, 388, 1.8, 'center');
    ctx.restore();

    // GEARWORKS lettering lights with the mode.
    const gearLit = game.gearworks > 0 || game.targets.every(Boolean);
    ctx.save();
    ctx.font = `600 17px ${SERIF}`;
    if (gearLit) {
      ctx.shadowColor = 'rgba(255,150,60,0.9)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = 'rgba(255,196,120,0.98)';
    } else {
      ctx.fillStyle = 'rgba(201,164,90,0.55)';
    }
    ctx.textAlign = 'center';
    spaced(ctx, 'GEARWORKS', 640, 486, 7, 'center');
    ctx.restore();

    // Spinner: a brass gate with a weighted vane turning on its axle.
    const spin = TABLE.spinner;
    ctx.save();
    ctx.translate(spin.cx, spin.cy);
    // Gate posts.
    for (const sx of [-spin.w / 2, spin.w / 2]) {
      ctx.beginPath();
      ctx.arc(sx, 0, 7, 0, Math.PI * 2);
      const post = ctx.createRadialGradient(sx - 2, -2, 1, sx, 0, 7);
      post.addColorStop(0, '#f4e2ab');
      post.addColorStop(1, '#6b4f1f');
      ctx.fillStyle = post;
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,12,2,0.9)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // Axle shadow line.
    ctx.beginPath();
    ctx.moveTo(-spin.w / 2, 4);
    ctx.lineTo(spin.w / 2, 4);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Vane.
    ctx.rotate(spinAngle);
    ctx.beginPath();
    ctx.moveTo(-46, -10);
    ctx.lineTo(46, -4);
    ctx.lineTo(46, 4);
    ctx.lineTo(-46, 10);
    ctx.closePath();
    const vane = ctx.createLinearGradient(0, -10, 0, 10);
    vane.addColorStop(0, 'rgba(255,226,180,0.98)');
    vane.addColorStop(0.5, 'rgba(255,150,70,0.95)');
    vane.addColorStop(1, 'rgba(150,70,24,0.95)');
    ctx.fillStyle = vane;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,22,6,0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#f4e2ab';
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,22,6,0.9)';
    ctx.stroke();
    ctx.restore();
    // Spinner lamp.
    ctx.beginPath();
    ctx.arc(spin.cx, spin.cy - spin.h / 2 - 12, 6, 0, Math.PI * 2);
    ctx.fillStyle = game.flash.spinner > 0.05 ? 'rgba(255,170,90,1)' : 'rgba(255,150,60,0.35)';
    if (game.flash.spinner > 0.05) {
      ctx.shadowColor = 'rgba(255,150,60,0.9)';
      ctx.shadowBlur = 18;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function drawBall(ball, game) {
    if (!ball.visible) return;
    ctx.save();
    // Trail: the last few positions, thinning out.
    for (let i = 0; i < ball.trail.length; i += 1) {
      const t = ball.trail[i];
      const k = (i + 1) / (ball.trail.length + 1);
      ctx.beginPath();
      ctx.arc(t.x, t.y, ball.r * (0.35 + 0.5 * k), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,236,200,${0.05 + 0.16 * k})`;
      ctx.fill();
    }
    // A warm halo keeps the steel readable even over a lit insert.
    const halo = ctx.createRadialGradient(ball.x, ball.y, ball.r * 0.5, ball.x, ball.y, ball.r + 9);
    halo.addColorStop(0, 'rgba(255,242,214,0.4)');
    halo.addColorStop(1, 'rgba(255,242,214,0)');
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r + 9, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();
    // Shadow on the playfield.
    ctx.beginPath();
    ctx.ellipse(ball.x + 6, ball.y + 9, ball.r * 1.15, ball.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fill();
    // Steel ball.
    const g = ctx.createRadialGradient(ball.x - 4, ball.y - 5, 1, ball.x, ball.y, ball.r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.32, '#f7f2e6');
    g.addColorStop(0.72, '#c9c2ae');
    g.addColorStop(1, '#7d7566');
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(12,16,14,0.95)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Specular.
    ctx.beginPath();
    ctx.arc(ball.x - 3.4, ball.y - 4, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
    ctx.restore();
  }

  function drawFlippers(flippers, game) {
    for (const key of ['left', 'right']) {
      const f = flippers[key];
      const dirX = Math.cos(f.angle);
      const dirY = Math.sin(f.angle);
      const nx = -dirY;
      const ny = dirX;
      const tipX = f.pivot.x + dirX * FLIPPER.length;
      const tipY = f.pivot.y + dirY * FLIPPER.length;
      const midX = f.pivot.x + dirX * FLIPPER.length * 0.58;
      const midY = f.pivot.y + dirY * FLIPPER.length * 0.58;
      ctx.save();
      ctx.lineCap = 'round';
      // Shadow.
      ctx.beginPath();
      ctx.moveTo(f.pivot.x + 5, f.pivot.y + 9);
      ctx.lineTo(tipX + 5, tipY + 9);
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 30;
      ctx.stroke();
      // Outline: two strokes, wide at the base, narrow at the tip, make a tapered bat.
      ctx.beginPath();
      ctx.moveTo(f.pivot.x, f.pivot.y);
      ctx.lineTo(midX, midY);
      ctx.strokeStyle = 'rgba(8,12,10,0.95)';
      ctx.lineWidth = 32;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(f.pivot.x, f.pivot.y);
      ctx.lineTo(tipX, tipY);
      ctx.strokeStyle = 'rgba(8,12,10,0.95)';
      ctx.lineWidth = 21;
      ctx.stroke();
      // Enamel body.
      const g = ctx.createLinearGradient(f.pivot.x - nx * 15, f.pivot.y - ny * 15, f.pivot.x + nx * 15, f.pivot.y + ny * 15);
      g.addColorStop(0, '#fffdf5');
      g.addColorStop(0.45, '#f6eed8');
      g.addColorStop(1, '#b79a5c');
      ctx.beginPath();
      ctx.moveTo(f.pivot.x, f.pivot.y);
      ctx.lineTo(midX, midY);
      ctx.strokeStyle = g;
      ctx.lineWidth = 30;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(f.pivot.x, f.pivot.y);
      ctx.lineTo(tipX, tipY);
      ctx.strokeStyle = g;
      ctx.lineWidth = 18;
      ctx.stroke();
      // A red enamel flash at the tip.
      ctx.beginPath();
      ctx.arc(tipX, tipY, 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(207,74,60,0.9)';
      ctx.fill();
      // Black rubber along the striking edge, and a brass spine under it.
      ctx.beginPath();
      ctx.moveTo(f.pivot.x - nx * 12, f.pivot.y - ny * 12);
      ctx.lineTo(tipX - nx * 7, tipY - ny * 7);
      ctx.strokeStyle = 'rgba(16,16,14,0.98)';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(f.pivot.x + nx * 10, f.pivot.y + ny * 10);
      ctx.lineTo(tipX + nx * 5, tipY + ny * 5);
      ctx.strokeStyle = 'rgba(201,164,90,0.85)';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Pivot boss.
      ctx.beginPath();
      ctx.arc(f.pivot.x, f.pivot.y, 12, 0, Math.PI * 2);
      const boss = ctx.createRadialGradient(f.pivot.x - 3, f.pivot.y - 4, 1, f.pivot.x, f.pivot.y, 12);
      boss.addColorStop(0, '#f8ecc8');
      boss.addColorStop(1, '#6b4f1f');
      ctx.fillStyle = boss;
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,20,6,0.95)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(f.pivot.x, f.pivot.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(30,20,6,0.85)';
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlunger(game, ball) {
    const charge = game.plunger.charge;
    const pull = charge * 30;
    ctx.save();
    // Shooter rod and spring.
    ctx.strokeStyle = 'rgba(220,206,170,0.9)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(TABLE.plunger.x, 664);
    ctx.lineTo(TABLE.plunger.x, 648 + pull);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i <= 7; i += 1) {
      const y = 640 + pull - i * 6;
      ctx.moveTo(TABLE.plunger.x - 13, y);
      ctx.lineTo(TABLE.plunger.x + 13, y + 3);
    }
    ctx.strokeStyle = `rgba(201,164,90,${0.5 + charge * 0.5})`;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Charge bar on the lane wall.
    if (charge > 0.01) {
      ctx.fillStyle = 'rgba(255,150,60,0.85)';
      ctx.fillRect(1196, 656 - charge * 150, 6, charge * 150);
    }
    ctx.restore();
  }

  function drawCallouts(game) {
    const callout = game.callouts[0];
    if (!callout) return;
    const life = 1 - callout.age / callout.life;
    const alpha = Math.min(1, Math.max(0, life * 1.6));
    const rise = (1 - life) * 6;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(640, 116 - rise);
    const width = Math.min(620, Math.max(320, callout.text.length * 15 + 96));
    roundRect(ctx, -width / 2, -23, width, 46, 12);
    const g = ctx.createLinearGradient(0, -23, 0, 23);
    g.addColorStop(0, 'rgba(6,26,28,0.95)');
    g.addColorStop(1, 'rgba(3,14,16,0.97)');
    ctx.fillStyle = g;
    ctx.fill();
    const tone = callout.tone === 'ember' ? 'rgba(255,150,60,0.95)' : callout.tone === 'green' ? 'rgba(143,214,168,0.95)' : 'rgba(201,164,90,0.95)';
    ctx.strokeStyle = tone;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowColor = tone;
    ctx.shadowBlur = 16;
    ctx.font = `600 23px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = callout.tone === 'ember' ? '#ffd9a0' : callout.tone === 'green' ? '#d8f5e4' : '#f4e2ab';
    spaced(ctx, callout.text, 0, -6, 2, 'center');
    ctx.shadowBlur = 0;
    if (callout.sub) {
      ctx.font = `400 9px ${MONO}`;
      ctx.fillStyle = 'rgba(245,235,211,0.8)';
      spaced(ctx, callout.sub, 0, 13, 2.4, 'center');
    }
    ctx.restore();
  }

  function drawBanner(game, time) {
    const banner = bannerFor(game);
    if (!banner) return;
    const pulse = 0.6 + 0.4 * Math.sin(time * 7);
    ctx.save();
    ctx.translate(640, 114);
    const width = 430;
    roundRect(ctx, -width / 2, -18, width, 36, 18);
    const g = ctx.createLinearGradient(0, -17, 0, 17);
    if (banner.tone === 'ember') {
      g.addColorStop(0, 'rgba(60,20,6,0.95)');
      g.addColorStop(1, 'rgba(26,8,2,0.95)');
    } else {
      g.addColorStop(0, 'rgba(52,38,12,0.95)');
      g.addColorStop(1, 'rgba(22,15,4,0.95)');
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = banner.tone === 'ember' ? `rgba(255,150,60,${0.5 + pulse * 0.5})` : `rgba(244,226,171,${0.5 + pulse * 0.5})`;
    ctx.lineWidth = 2;
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.font = `600 17px ${SERIF}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = banner.tone === 'ember' ? '#ffd9a0' : '#f4e2ab';
    spaced(ctx, banner.text, -width / 2 + 20, 1, 2.6, 'left');
    ctx.font = `600 13px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(245,235,211,0.9)';
    ctx.fillText(banner.sub, width / 2 - 18, 2);
    ctx.restore();
  }

  function drawBackbox(game, time) {
    ctx.save();
    // Cabinet body.
    const g = ctx.createLinearGradient(0, 0, 0, BACKBOX_H);
    g.addColorStop(0, '#0d2b2d');
    g.addColorStop(0.55, '#081f21');
    g.addColorStop(1, '#041315');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, BACKBOX_H);
    // Brass bezel and hairline rules.
    ctx.strokeStyle = 'rgba(201,164,90,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, BACKBOX_H - 1.5);
    ctx.lineTo(W, BACKBOX_H - 1.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(201,164,90,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, BACKBOX_H - 7);
    ctx.lineTo(W, BACKBOX_H - 7);
    ctx.stroke();

    // Marquee.
    ctx.save();
    ctx.font = `400 11px ${SERIF}`;
    ctx.fillStyle = 'rgba(201,164,90,0.85)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    spaced(ctx, 'CLOCKWORK', 34, 22, 7.5, 'left');
    ctx.font = `600 30px ${SERIF}`;
    ctx.fillStyle = '#f4e2ab';
    ctx.shadowColor = 'rgba(255,190,110,0.45)';
    ctx.shadowBlur = 12;
    spaced(ctx, 'ATELIER', 32, 55, 5, 'left');
    ctx.shadowBlur = 0;
    ctx.font = `400 9px ${MONO}`;
    ctx.fillStyle = 'rgba(179,163,132,0.85)';
    spaced(ctx, 'A BRASS & ENAMEL TABLE', 34, 78, 2.2, 'left');
    ctx.restore();

    // Score bezel.
    roundRect(ctx, 330, 8, 556, 76, 8);
    ctx.fillStyle = 'rgba(2,10,11,0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(201,164,90,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = `400 9px ${MONO}`;
    ctx.fillStyle = 'rgba(201,164,90,0.9)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    spaced(ctx, 'SCORE', 348, 19, 3.4, 'left');
    sevenSegScore(ctx, game.score, 868, 30, 47, 44, '#ffa552', 'rgba(255,165,82,0.08)');

    // Right block: ball, multiplier, high score.
    ctx.font = `400 9px ${MONO}`;
    ctx.fillStyle = 'rgba(201,164,90,0.9)';
    spaced(ctx, 'BALL', 906, 20, 3, 'left');
    for (let i = 0; i < game.ballsTotal && i < 5; i += 1) {
      ctx.beginPath();
      ctx.arc(960 + i * 15, 20, 5.4, 0, Math.PI * 2);
      const active = i < game.ball;
      ctx.fillStyle = active ? 'rgba(255,150,60,0.95)' : 'rgba(50,44,30,0.9)';
      if (active) {
        ctx.shadowColor = 'rgba(255,150,60,0.9)';
        ctx.shadowBlur = 10;
      }
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(201,164,90,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.font = `600 15px ${MONO}`;
    ctx.fillStyle = '#f4e2ab';
    ctx.textAlign = 'left';
    ctx.fillText(String(game.ball), 960 + Math.min(4, game.ballsTotal) * 15 + 10, 25);

    ctx.font = `400 9px ${MONO}`;
    ctx.fillStyle = 'rgba(201,164,90,0.9)';
    spaced(ctx, 'MULTIPLIER', 906, 48, 2.4, 'left');
    ctx.font = `600 22px ${SERIF}`;
    ctx.fillStyle = game.multiplier > 1 ? '#ffb347' : '#8f7c53';
    ctx.shadowColor = 'rgba(255,150,60,0.6)';
    ctx.shadowBlur = game.multiplier > 1 ? 12 : 0;
    ctx.fillText(`×${game.multiplier}`, 1010, 55);
    ctx.shadowBlur = 0;

    ctx.font = `400 9px ${MONO}`;
    ctx.fillStyle = 'rgba(201,164,90,0.9)';
    spaced(ctx, 'HIGH SCORE', 1100, 20, 2.4, 'left');
    ctx.font = `600 15px ${MONO}`;
    ctx.fillStyle = 'rgba(245,235,211,0.92)';
    ctx.fillText(formatScore(game.highScore), 1100, 40);

    // Mode / ball-save status line.
    ctx.font = `400 9px ${MONO}`;
    ctx.textAlign = 'left';
    if (game.ballSave > 0) {
      const k = game.ballSave / 8;
      ctx.fillStyle = 'rgba(143,214,168,0.95)';
      spaced(ctx, `BALL SAVE ${game.ballSave.toFixed(1)}s`, 906, 72, 1.8, 'left');
      ctx.fillStyle = 'rgba(143,214,168,0.28)';
      ctx.fillRect(906, 80, 150, 3);
      ctx.fillStyle = 'rgba(143,214,168,0.95)';
      ctx.fillRect(906, 80, 150 * k, 3);
    } else if (game.mainspring > 0) {
      ctx.fillStyle = 'rgba(255,179,71,0.95)';
      spaced(ctx, `MAINSPRING ${Math.ceil(game.mainspring)}s`, 906, 72, 1.8, 'left');
    } else if (game.gearworks > 0) {
      ctx.fillStyle = 'rgba(255,120,60,0.95)';
      spaced(ctx, `GEARWORKS ${Math.ceil(game.gearworks)}s`, 906, 72, 1.8, 'left');
    } else {
      ctx.fillStyle = 'rgba(143,214,168,0.75)';
      spaced(ctx, game.phase === 'play' ? 'IN PLAY' : game.phase === 'attract' ? 'ATTRACT' : 'READY', 906, 72, 2.4, 'left');
    }
    ctx.restore();
  }

  function drawOverlay(game, time) {
    if (game.phase === 'attract') {
      ctx.save();
      ctx.fillStyle = 'rgba(2,10,11,0.55)';
      ctx.fillRect(0, BACKBOX_H, W, H - BACKBOX_H);
      ctx.translate(640, 386);
      roundRect(ctx, -340, -128, 680, 256, 16);
      const g = ctx.createLinearGradient(0, -128, 0, 128);
      g.addColorStop(0, 'rgba(8,32,34,0.97)');
      g.addColorStop(1, 'rgba(3,14,16,0.98)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(201,164,90,0.9)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      roundRect(ctx, -328, -116, 656, 232, 12);
      ctx.strokeStyle = 'rgba(201,164,90,0.3)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `400 12px ${SERIF}`;
      ctx.fillStyle = 'rgba(201,164,90,0.95)';
      spaced(ctx, 'A CLOCKWORK PINBALL TABLE', 0, -88, 5, 'center');
      ctx.font = `600 52px ${SERIF}`;
      ctx.fillStyle = '#f4e2ab';
      ctx.shadowColor = 'rgba(255,180,90,0.6)';
      ctx.shadowBlur = 22;
      spaced(ctx, 'CLOCKWORK', 0, -40, 3, 'center');
      spaced(ctx, 'ATELIER', 0, 12, 7, 'center');
      ctx.shadowBlur = 0;
      ctx.font = `400 12px ${MONO}`;
      ctx.fillStyle = 'rgba(245,235,211,0.85)';
      spaced(ctx, 'ENTER START   ·   SPACE PLUNGE   ·   ← → FLIP   ·   N NUDGE   ·   P PAUSE', 0, 66, 1.2, 'center');
      const blink = 0.55 + 0.45 * Math.sin(time * 4);
      ctx.globalAlpha = blink;
      ctx.font = `600 15px ${MONO}`;
      ctx.fillStyle = '#ffb347';
      spaced(ctx, 'PRESS ENTER', 0, 100, 4, 'center');
      ctx.restore();
      return;
    }
    if (game.phase === 'gameover') {
      ctx.save();
      ctx.fillStyle = 'rgba(2,10,11,0.55)';
      ctx.fillRect(0, BACKBOX_H, W, H - BACKBOX_H);
      ctx.translate(640, 400);
      roundRect(ctx, -300, -104, 600, 208, 16);
      ctx.fillStyle = 'rgba(4,18,20,0.97)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(201,164,90,0.9)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 38px ${SERIF}`;
      ctx.fillStyle = '#f4e2ab';
      spaced(ctx, 'GAME OVER', 0, -46, 6, 'center');
      ctx.font = `600 26px ${MONO}`;
      ctx.fillStyle = '#ffb347';
      ctx.fillText(formatScore(game.score), 0, 6);
      ctx.font = `400 11px ${MONO}`;
      ctx.fillStyle = 'rgba(245,235,211,0.8)';
      spaced(ctx, 'PRESS R TO PLAY AGAIN', 0, 60, 3, 'center');
      ctx.restore();
      return;
    }
    if (game.paused) {
      ctx.save();
      ctx.fillStyle = 'rgba(2,10,11,0.5)';
      ctx.fillRect(0, BACKBOX_H, W, H - BACKBOX_H);
      ctx.translate(640, 380);
      roundRect(ctx, -130, -32, 260, 64, 12);
      ctx.fillStyle = 'rgba(4,18,20,0.96)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(201,164,90,0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = `600 22px ${SERIF}`;
      ctx.fillStyle = '#f4e2ab';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      spaced(ctx, 'PAUSED', 0, 0, 5, 'center');
      ctx.restore();
    }
  }

  function drawVignette() {
    ctx.save();
    const g = ctx.createRadialGradient(640, 400, 240, 640, 400, 760);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, BACKBOX_H, W, H - BACKBOX_H);
    ctx.restore();
  }

  return {
    /** Paint one frame from the live state. */
    draw(game, ball, flippers, time) {
      const dt = Math.min(0.05, Math.max(0, time - lastTime));
      lastTime = time;
      spinAngle += (3.4 + game.flash.spinner * 26) * dt;

      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(art, 0, 0);
      drawLamps(game, time);
      drawPlunger(game, ball);
      drawBall(ball, game);
      drawFlippers(flippers, game);
      if (game.callouts.length > 0) drawCallouts(game);
      else drawBanner(game, time);
      drawVignette();
      drawOverlay(game, time);
      drawBackbox(game, time);
    },
    /** Where a ball is drawn along a rail, for the shell's staged scenes. */
    pointAlong,
  };
}
