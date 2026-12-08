// Clockwork Atelier — staged screenshots.
// One job: deterministic states for the four scenes, built from the game's own live state and
// posed so the game's own renderer paints them. Nothing here draws; it only sets values.

import { TABLE, pointAlong } from './table.js';

export const SCENES = ['cover', 'ramp', 'targets', 'lanes'];

function resetSceneState(game, ball, flippers) {
  game.phase = 'play';
  game.paused = false;
  game.ballsTotal = 3;
  game.highScore = 1502300;
  game.ballSave = 0;
  game.mainspring = 0;
  game.gearworks = 0;
  game.targetsResetIn = 0;
  game.lettersHeld = 0;
  game.archPulse = 0;
  game.callouts.length = 0;
  game.letters = [false, false, false, false, false];
  game.targets = [false, false, false, false];
  game.flash = { bumpers: {}, lanes: {}, spinner: 0, targets: 0, ramps: { left: 0, right: 0 }, drain: 0, launch: 0 };
  game.bumpersHit = 0;
  game.spinnerSpins = 0;
  game.rampsMade = 0;
  game.lastBonus = 0;
  ball.ride = null;
  ball.trail = [];
  ball.visible = true;
  ball.vx = 0;
  ball.vy = 0;
  ball.still = 0;
  flippers.left.angle = flippers.left.rest;
  flippers.left.omega = 0;
  flippers.left.up = false;
  flippers.right.angle = flippers.right.rest;
  flippers.right.omega = 0;
  flippers.right.up = false;
}

function pose(game, text, sub, tone, age) {
  game.callouts.unshift({ text, sub, tone, life: 6, age });
}

/**
 * Stage `name` on the live game. The shell freezes the simulation afterwards, so every value
 * here is exactly what a screenshot will show.
 */
export function stageScene(name, game, ball, flippers) {
  resetSceneState(game, ball, flippers);

  if (name === 'cover') {
    game.score = 1284750;
    game.ball = 2;
    game.multiplier = 4;
    game.mainspring = 14.2;
    game.archPulse = 0.85;
    game.bumpersHit = 11;
    game.spinnerSpins = 6;
    game.rampsMade = 3;
    game.letters = [true, true, false, true, false];
    game.flash = { bumpers: { I: 0.55, II: 0.2, III: 0 }, lanes: {}, spinner: 0.35, targets: 0, ramps: { left: 0.35, right: 0 }, drain: 0, launch: 0 };
    ball.x = 566;
    ball.y = 300;
    ball.vx = 400;
    ball.vy = -110;
    ball.trail = [
      { x: 500, y: 322 },
      { x: 518, y: 315 },
      { x: 536, y: 308 },
      { x: 551, y: 304 },
    ];
    flippers.left.angle = flippers.left.rest - 0.18;
    flippers.right.angle = flippers.right.active;
    flippers.right.up = true;
    return true;
  }

  if (name === 'ramp') {
    game.score = 648250;
    game.ball = 1;
    game.multiplier = 3;
    game.letters = [true, false, false, true, false];
    game.flash.spinner = 0.95;
    game.flash.ramps.left = 0.75;
    game.rampsMade = 1;
    game.bumpersHit = 4;
    ball.ride = {
      kind: 'ramp',
      key: 'left',
      path: TABLE.ramps.left.path,
      length: TABLE.ramps.left.length,
      speed: 760,
      eject: TABLE.ramps.left.eject,
      t: 0.44,
    };
    const at = pointAlong(TABLE.ramps.left.path, 0.44);
    ball.x = at.x;
    ball.y = at.y;
    ball.trail = [];
    flippers.left.angle = flippers.left.rest;
    pose(game, 'ESCAPEMENT LOOP +2,500', 'MULTIPLIER ×3', 'ivory', 0.25);
    return true;
  }

  if (name === 'targets') {
    game.score = 912450;
    game.ball = 3;
    game.multiplier = 5;
    game.gearworks = 11.8;
    game.targets = [true, true, true, true];
    game.targetsResetIn = 2.4;
    game.letters = [true, true, false, true, false];
    game.flash = { bumpers: { I: 1, II: 0.6, III: 0.35 }, lanes: {}, spinner: 0, targets: 0.9, ramps: { left: 0, right: 0 }, drain: 0, launch: 0 };
    game.archPulse = 1;
    game.bumpersHit = 14;
    game.spinnerSpins = 9;
    ball.x = 452;
    ball.y = 332;
    ball.vx = 150;
    ball.vy = 90;
    ball.trail = [
      { x: 414, y: 352 },
      { x: 428, y: 344 },
      { x: 440, y: 337 },
    ];
    flippers.right.angle = flippers.right.active;
    flippers.right.up = true;
    pose(game, 'GEARWORKS COMPLETE +7,500', 'SPINNER ×3 · 15 SECONDS', 'ember', 0.4);
    return true;
  }

  if (name === 'lanes') {
    game.score = 1867420;
    game.ball = 3;
    game.multiplier = 6;
    game.letters = [true, true, true, true, true];
    game.lettersHeld = 1.6;
    game.flash = { bumpers: {}, lanes: { 0: 0.8, 1: 0.55, 2: 0.9, 3: 0.6, 4: 0.75 }, spinner: 0, targets: 0, ramps: { left: 0, right: 0 }, drain: 0, launch: 0 };
    game.archPulse = 0.9;
    game.bumpersHit = 17;
    ball.x = 640;
    ball.y = 168;
    ball.vx = 8;
    ball.vy = 420;
    ball.trail = [
      { x: 640, y: 132 },
      { x: 640, y: 143 },
      { x: 640, y: 154 },
    ];
    pose(game, 'C-L-O-C-K +5,000', 'MULTIPLIER ×6', 'ember', 0.35);
    return true;
  }

  return false;
}
