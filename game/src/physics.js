// Clockwork Atelier — the ball and the things it hits.
// One job: integrate the ball, resolve it against segments, circles, capsules and flippers,
// and report what it touched. It never decides what a hit is worth; it emits events.

import { PHYS, FLIPPER, DRAIN_Y } from './config.js';
import { closestOnSegment, pointAlong } from './table.js';

export function createBall(x, y) {
  return { x, y, vx: 0, vy: 0, r: PHYS.ballRadius, trail: [], speed: 0, still: 0, ride: null, prevY: y };
}

export function createFlippers(table) {
  return {
    left: { side: 'left', pivot: table.flippers.left.pivot, rest: table.flippers.left.rest, active: table.flippers.left.active, angle: table.flippers.left.rest, omega: 0, up: false },
    right: { side: 'right', pivot: table.flippers.right.pivot, rest: table.flippers.right.rest, active: table.flippers.right.active, angle: table.flippers.right.rest, omega: 0, up: false },
  };
}

/** Swing a flipper toward its target at the snap rate; 60 ms from rest to full travel. */
export function updateFlipper(flipper, up, dt) {
  const target = up ? flipper.active : flipper.rest;
  const travel = Math.abs(flipper.active - flipper.rest);
  const rate = travel / FLIPPER.snapSeconds;
  const diff = target - flipper.angle;
  const previous = flipper.angle;
  if (Math.abs(diff) <= rate * dt) flipper.angle = target;
  else flipper.angle += Math.sign(diff) * rate * dt;
  flipper.omega = dt > 0 ? (flipper.angle - previous) / dt : 0;
  flipper.up = up;
}

export function flipperTip(flipper) {
  return {
    x: flipper.pivot.x + Math.cos(flipper.angle) * FLIPPER.length,
    y: flipper.pivot.y + Math.sin(flipper.angle) * FLIPPER.length,
  };
}

/** Put the ball on a rail: a ramp wireform or the launch orbit. It rides, it does not simulate. */
export function startRide(ball, { kind, path, length, speed, eject, key }) {
  ball.ride = { kind, path, length, speed, eject, key, t: 0 };
  ball.vx = 0;
  ball.vy = 0;
}

function advanceRide(ball, dt, emit) {
  const ride = ball.ride;
  ride.t += (ride.speed * dt) / ride.length;
  const at = pointAlong(ride.path, Math.min(1, ride.t));
  ball.x = at.x;
  ball.y = at.y;
  const dir = Math.hypot(at.dx, at.dy) || 1;
  ball.vx = (at.dx / dir) * ride.speed;
  ball.vy = (at.dy / dir) * ride.speed;
  if (ride.t >= 1) {
    ball.ride = null;
    ball.x = ride.eject.x;
    ball.y = ride.eject.y;
    ball.vx = ride.eject.vx;
    ball.vy = ride.eject.vy;
    emit({ type: 'ride-end', ride });
  }
}

function capSpeed(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > PHYS.maxSpeed) {
    const k = PHYS.maxSpeed / speed;
    ball.vx *= k;
    ball.vy *= k;
  }
  ball.speed = Math.min(speed, PHYS.maxSpeed);
}

/** Circle against one segment: positional correction, reflection, friction and any kick. */
function hitSegment(ball, wall, emit, dt) {
  const near = closestOnSegment(ball.x, ball.y, wall.ax, wall.ay, wall.bx, wall.by);
  const minDist = ball.r + wall.radius;
  if (near.dist >= minDist) return false;
  let nx = 0;
  let ny = 0;
  if (near.dist > 0.0001) {
    nx = (ball.x - near.x) / near.dist;
    ny = (ball.y - near.y) / near.dist;
  } else {
    const dx = wall.bx - wall.ax;
    const dy = wall.by - wall.ay;
    const len = Math.hypot(dx, dy) || 1;
    nx = -dy / len;
    ny = dx / len;
  }
  ball.x += nx * (minDist - near.dist);
  ball.y += ny * (minDist - near.dist);

  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    const restitution = wall.restitution ?? PHYS.wallRestitution;
    const friction = wall.friction ?? PHYS.wallFriction;
    const tx = -ny;
    const ty = nx;
    const vt = ball.vx * tx + ball.vy * ty;
    const bounced = -vn * restitution;
    const rolled = vt * Math.max(0, 1 - friction * dt);
    ball.vx = nx * bounced + tx * rolled;
    ball.vy = ny * bounced + ty * rolled;
    if (wall.kick > 0) {
      ball.vx += nx * wall.kick;
      ball.vy += ny * wall.kick;
    }
    if (wall.kind === 'sling-face') {
      emit({ type: 'sling', id: wall.id, x: near.x, y: near.y, speed: -vn });
    } else if (wall.kind === 'post') {
      emit({ type: 'post', x: near.x, y: near.y, speed: -vn });
    } else if (wall.kind === 'inlane-guide') {
      // The inlane is a chute, not a shelf: it keeps feeding the ball toward the bat.
      const dx = wall.bx - wall.ax;
      const dy = wall.by - wall.ay;
      const len = Math.hypot(dx, dy) || 1;
      const fx = dx / len;
      const fy = dy / len;
      if (ball.vx * fx + ball.vy * fy < 430) {
        ball.vx += fx * 620 * dt;
        ball.vy += fy * 620 * dt;
      }
    }
  }
  return true;
}

/** Circle against a bumper: bounce hard, shove away, and count the hit on a short cooldown. */
function hitBumper(ball, bumper, state, emit) {
  const dx = ball.x - bumper.x;
  const dy = ball.y - bumper.y;
  const dist = Math.hypot(dx, dy);
  const minDist = ball.r + bumper.r;
  if (dist >= minDist || dist === 0) return;
  const nx = dx / dist;
  const ny = dy / dist;
  ball.x = bumper.x + nx * minDist;
  ball.y = bumper.y + ny * minDist;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + PHYS.bumperRestitution) * vn * nx;
    ball.vy -= (1 + PHYS.bumperRestitution) * vn * ny;
  }
  ball.vx += nx * PHYS.bumperKick;
  ball.vy += ny * PHYS.bumperKick;
  const last = state.bumperCooldown[bumper.label] ?? -1;
  if (state.time - last > 0.11) {
    state.bumperCooldown[bumper.label] = state.time;
    emit({ type: 'bumper', id: bumper.label, x: bumper.x, y: bumper.y });
  }
}

/** Circle against a drop target's capsule. */
function hitTarget(ball, target, emit) {
  if (target.down) return;
  const near = closestOnSegment(ball.x, ball.y, target.x, target.y - target.halfHeight, target.x, target.y + target.halfHeight);
  const minDist = ball.r + target.radius;
  if (near.dist >= minDist) return;
  let nx = (ball.x - near.x) / (near.dist || 1);
  let ny = (ball.y - near.y) / (near.dist || 1);
  if (near.dist === 0) {
    nx = 1;
    ny = 0;
  }
  ball.x += nx * (minDist - near.dist);
  ball.y += ny * (minDist - near.dist);
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + PHYS.targetRestitution) * vn * nx;
    ball.vy -= (1 + PHYS.targetRestitution) * vn * ny;
    // A drop target swallows most of the hit; the ball drops off it, slow.
    ball.vx *= 0.86;
    ball.vy *= 0.86;
  }
  emit({ type: 'target', id: target.id, x: target.x, y: target.y });
}

/** Circle against the flipper capsule, with the snap of the swinging bat handed to the ball. */
function hitFlipper(ball, flipper) {
  const tip = flipperTip(flipper);
  const near = closestOnSegment(ball.x, ball.y, flipper.pivot.x, flipper.pivot.y, tip.x, tip.y);
  const minDist = ball.r + FLIPPER.radius;
  if (near.dist >= minDist) return;
  let nx = 0;
  let ny = 0;
  if (near.dist > 0.0001) {
    nx = (ball.x - near.x) / near.dist;
    ny = (ball.y - near.y) / near.dist;
  } else {
    nx = 0;
    ny = -1;
  }
  ball.x += nx * (minDist - near.dist);
  ball.y += ny * (minDist - near.dist);

  const rx = near.x - flipper.pivot.x;
  const ry = near.y - flipper.pivot.y;
  const surfaceX = -flipper.omega * ry;
  const surfaceY = flipper.omega * rx;
  const relX = ball.vx - surfaceX;
  const relY = ball.vy - surfaceY;
  const vn = relX * nx + relY * ny;
  if (vn < 0) {
    const e = PHYS.flipperRestitution;
    const outX = relX - (1 + e) * vn * nx;
    const outY = relY - (1 + e) * vn * ny;
    // The bat's own sweep pushes the ball; that is what makes a snap shot feel like a shot.
    const sweep = surfaceX * nx + surfaceY * ny;
    const shove = sweep < 0 ? -sweep * PHYS.flipperBoost : 0;
    ball.vx = outX + surfaceX + nx * shove;
    ball.vy = outY + surfaceY + ny * shove;
  }
}

/**
 * Advance the ball one fixed step. `world` holds the table, the flippers and the per-step
 * cooldowns; every hit is reported through `emit`.
 */
export function stepBall(ball, world, dt, emit) {
  if (ball.ride) {
    advanceRide(ball, dt, emit);
    ball.prevY = ball.y;
    return;
  }
  const prevY = ball.y;
  ball.prevY = prevY;

  ball.vy += PHYS.gravity * dt;
  const drag = Math.max(0, 1 - PHYS.drag * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  for (let pass = 0; pass < PHYS.iterations; pass += 1) {
    for (const wall of world.table.walls) hitSegment(ball, wall, emit, dt);
    for (const bumper of world.table.bumpers) hitBumper(ball, bumper, world, emit);
    for (const target of world.table.targets) hitTarget(ball, target, emit);
    hitFlipper(ball, world.flippers.left);
    hitFlipper(ball, world.flippers.right);
  }

  // The spinner: a vane in a lane, spun by a ball crossing it fast enough.
  const spin = world.table.spinner;
  if (
    Math.abs(ball.x - spin.x) < spin.w / 2 &&
    Math.abs(ball.y - spin.y) < spin.h / 2 &&
    Math.abs(ball.vx) > 130 &&
    world.time - (world.spinnerCooldown ?? -1) > 0.16
  ) {
    world.spinnerCooldown = world.time;
    emit({ type: 'spinner', x: spin.x, y: spin.y, speed: Math.abs(ball.vx) });
  }

  // Top rollover lanes: counted only on the way down through the switch line.
  if (ball.vy > 0) {
    for (let i = 0; i < world.table.lanes.length; i += 1) {
      const lane = world.table.lanes[i];
      if (ball.x > lane.x0 + 6 && ball.x < lane.x1 - 6 && prevY < lane.y && ball.y >= lane.y) {
        emit({ type: 'lane', index: i, x: ball.x, y: lane.y });
      }
    }
  }

  capSpeed(ball);

  // A ball that has come to rest somewhere it should not have is given a nudge of air.
  if (Math.hypot(ball.vx, ball.vy) < 14) {
    ball.still += dt;
    if (ball.still > 2.2) {
      ball.still = 0;
      ball.vx += (world.time % 2 < 1 ? 1 : -1) * 190;
      ball.vy -= 210;
    }
  } else {
    ball.still = 0;
  }

  if (ball.y - ball.r > DRAIN_Y || ball.x < 46 || ball.x > 1224 || ball.y < 78) {
    emit({ type: 'drain', x: ball.x, y: ball.y });
  }
}
