// Clockwork Atelier — the shell.
// One job: boot the canvas, run the fixed-step loop, read the keyboard and mouse, route
// physics events into the rule sheet, play the queued sounds, and freeze the four staged
// screenshot scenes.

import { W, H, PHYS, PLUNGER } from './config.js';
import { TABLE } from './table.js';
import { createBall, createFlippers, updateFlipper, stepBall, startRide } from './physics.js';
import * as Rules from './rules.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageScene } from './scenes.js';

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;

const renderer = createRenderer(canvas);
const audio = createAudio();
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const autoPlay = params.get('auto') === '1';

const game = Rules.createGameState();
const ball = createBall(PLUNGER.x, PLUNGER.restY - 6);
ball.visible = true;
const flippers = createFlippers(TABLE);
const world = { table: TABLE, flippers, time: 0, bumperCooldown: {}, spinnerCooldown: -1 };
const input = { left: false, right: false };

let accumulator = 0;
let lastFrame = performance.now() / 1000;
let frozen = false;
let nudgeDirection = 1;
let autoHold = 0;
let autoPulse = 0;
let rampCooldown = 0;
let autoDone = false;
let autoStartedAt = 0;

const diag = {
  score: 0,
  ball: 1,
  phase: 'attract',
  drains: 0,
  events: 0,
  maxSpeed: 0,
  errors: 0,
  lanes: 0,
  ramps: 0,
  targets: 0,
};

window.addEventListener('error', (event) => {
  diag.errors += 1;
  console.error('CLOCKWORK ERROR', event.message);
});

function teeBall() {
  ball.ride = null;
  ball.x = PLUNGER.x;
  ball.y = PLUNGER.restY - 6;
  ball.vx = 0;
  ball.vy = 0;
  ball.trail = [];
  ball.visible = true;
  ball.still = 0;
}

function startNewGame() {
  Rules.startGame(game);
  teeBall();
  game.plunger.charge = 0;
  game.plunger.charging = false;
}

function launchBall() {
  if (game.phase !== 'ready') return;
  const charge = Math.max(0.2, game.plunger.charge);
  const speed = PLUNGER.minLaunch + (PLUNGER.maxLaunch - PLUNGER.minLaunch) * charge;
  Rules.beginPlay(game);
  game.plunger.charge = 0;
  game.plunger.charging = false;
  startRide(ball, {
    kind: 'launch',
    key: 'launch',
    path: TABLE.launch.path,
    length: TABLE.launch.length,
    speed,
    eject: TABLE.launch.eject,
  });
}

function onEvent(event) {
  diag.events += 1;
  switch (event.type) {
    case 'bumper':
      Rules.bumpBumper(game, event.id);
      break;
    case 'sling':
      Rules.hitSling(game);
      game.flash.bumpers[event.id] = 1;
      break;
    case 'target':
      Rules.dropTarget(game, event.id);
      diag.targets += 1;
      break;
    case 'spinner':
      Rules.spinSpinner(game);
      break;
    case 'lane':
      Rules.rollLane(game, event.index);
      diag.lanes += 1;
      break;
    case 'ride-end':
      if (event.ride.kind === 'ramp') {
        Rules.completeRamp(game, event.ride.key);
        diag.ramps += 1;
      }
      break;
    case 'drain':
      if (game.phase === 'play') {
        diag.drains += 1;
        diag.lastDrain = { x: Math.round(event.x), y: Math.round(event.y) };
        const result = Rules.loseBall(game);
        if (result === 'saved' || result === 'next') teeBall();
        if (result === 'over') ball.visible = false;
      }
      break;
    default:
      break;
  }
  if (game.sounds.length > 0) {
    for (const id of game.sounds) audio.play(id);
    game.sounds.length = 0;
  }
}

/** A shot into a ramp mouth is captured and ridden; the rule sheet scores it at the top. */
function checkRampCapture(dt) {
  rampCooldown = Math.max(0, rampCooldown - dt);
  if (game.phase !== 'play' || ball.ride || rampCooldown > 0) return;
  for (const key of ['left', 'right']) {
    const ramp = TABLE.ramps[key];
    const dx = ball.x - ramp.mouth.x;
    const dy = ball.y - ramp.mouth.y;
    if (dx * dx + dy * dy < ramp.mouth.r * ramp.mouth.r && ball.vy < -190) {
      startRide(ball, {
        kind: 'ramp',
        key,
        path: ramp.path,
        length: ramp.length,
        speed: 720,
        eject: ramp.eject,
      });
      game.flash.ramps[key] = 0.6;
      rampCooldown = 0.9;
      audio.play('ramp');
      return;
    }
  }
}

function nudge() {
  if (game.phase !== 'play') return;
  nudgeDirection *= -1;
  ball.vx += PHYS.nudgeX * nudgeDirection;
  ball.vy += PHYS.nudgeY;
  game.flash.drain = 0;
  audio.play('nudge');
}

function onKey(code, down) {
  switch (code) {
    case 'Enter':
      if (down && (game.phase === 'attract' || game.phase === 'gameover')) startNewGame();
      break;
    case 'Space':
      if (down) {
        if (game.phase === 'ready') {
          game.plunger.charging = true;
          game.plunger.charge = 0;
        }
      } else if (game.plunger.charging) {
        launchBall();
      }
      break;
    case 'ArrowLeft':
    case 'KeyA':
      if (down && !input.left) audio.play('flipper');
      input.left = down;
      break;
    case 'ArrowRight':
    case 'KeyL':
      if (down && !input.right) audio.play('flipper');
      input.right = down;
      break;
    case 'KeyN':
      if (down) nudge();
      break;
    case 'KeyP':
      if (down && (game.phase === 'play' || game.phase === 'ready')) game.paused = !game.paused;
      break;
    case 'KeyR':
      if (down && game.phase === 'gameover') startNewGame();
      break;
    case 'KeyM':
      if (down) audio.toggleMute();
      break;
    default:
      break;
  }
}

window.addEventListener('keydown', (event) => {
  audio.unlock();
  if (['Space', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(event.code)) event.preventDefault();
  if (event.repeat) return;
  onKey(event.code, true);
});
window.addEventListener('keyup', (event) => {
  onKey(event.code, false);
});

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * W;
  if (x < W / 2) input.left = true;
  else input.right = true;
  if (game.phase === 'attract') startNewGame();
});
window.addEventListener('pointerup', () => {
  input.left = false;
  input.right = false;
});
window.addEventListener('blur', () => {
  input.left = false;
  input.right = false;
});

/** A simple autopilot for the ?auto=1 soak test: it launches, then chases the ball. */
function autopilot(dt) {
  if (game.phase === 'attract') {
    startNewGame();
    return;
  }
  if (game.phase === 'gameover') {
    autoHold += dt;
    if (autoHold > 1) {
      autoHold = 0;
      startNewGame();
    }
    return;
  }
  if (game.phase === 'ready') {
    game.plunger.charging = true;
    game.plunger.charge = Math.min(1, game.plunger.charge + dt / PLUNGER.chargeSeconds);
    autoHold += dt;
    if (autoHold > 0.45) {
      autoHold = 0;
      launchBall();
    }
    return;
  }
  if (game.phase === 'play') {
    const onLeft = ball.x < 640;
    const nearBat = ball.y > 520 && ball.y < 640 && ball.vy > -60;
    // A short pulse on the bat the ball is falling toward, then let it drop again.
    input.left = nearBat && onLeft && ball.x > 300 && autoPulse % 0.36 < 0.16;
    input.right = nearBat && !onLeft && ball.x < 980 && autoPulse % 0.36 < 0.16;
  }
}

function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  let dt = Math.min(0.1, Math.max(0, now - lastFrame));
  lastFrame = now;

  if (!frozen) {
    if (game.paused) dt = 0;
    if (autoPlay) {
      autoPulse += dt;
      autopilot(dt);
    }
    if (game.plunger.charging) {
      game.plunger.charge = Math.min(1, game.plunger.charge + dt / PLUNGER.chargeSeconds);
    }
    if (dt > 0) {
      accumulator += dt;
      let steps = 0;
      while (accumulator >= PHYS.dt && steps < 60) {
        accumulator -= PHYS.dt;
        steps += 1;
        world.time += PHYS.dt;
        updateFlipper(flippers.left, input.left, PHYS.dt);
        updateFlipper(flippers.right, input.right, PHYS.dt);
        if (game.phase === 'play') {
          stepBall(ball, world, PHYS.dt, onEvent);
          checkRampCapture(PHYS.dt);
        }
      }
      if (steps >= 60) accumulator = 0;
      Rules.updateRules(game, dt);
    }

    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > diag.maxSpeed) diag.maxSpeed = speed;
    if (game.phase === 'play' && !ball.ride && speed > 240) {
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 9) ball.trail.shift();
    } else if (ball.trail.length > 0) {
      ball.trail.shift();
    }

    if (autoPlay) {
      diag.score = game.score;
      diag.ball = game.ball;
      diag.phase = game.phase;
      window.__diag = { ...diag, highScore: game.highScore, multiplier: game.multiplier };
      if (autoStartedAt === 0) autoStartedAt = now;
      if (now - autoStartedAt > 60 && !autoDone) {
        autoDone = true;
        const summary = { ...diag, highScore: game.highScore };
        console.log(`AUTO 60s ${JSON.stringify(summary)}`);
        if (summary.score <= 0) console.error('AUTO FAIL: no score');
        if (summary.events <= 0) console.error('AUTO FAIL: no physics events');
        if (summary.errors > 0) console.error('AUTO FAIL: console errors');
        console.log('AUTO OK');
      }
    }
  }

  renderer.draw(game, ball, flippers, now);
}

if (shotName) {
  const staged = stageScene(shotName, game, ball, flippers);
  if (staged) {
    frozen = true;
    game.highScore = 1502300;
    window.__scene = shotName;
  }
}

if (!shotName && !autoPlay) {
  game.phase = 'attract';
}

window.__game = game;
window.__ball = ball;
console.log(`CLOCKWORK ATELIER ready — scene=${shotName ?? 'play'} auto=${autoPlay}`);
requestAnimationFrame(frame);
