// Clockwork Atelier — the rule sheet.
// One job: what everything is worth, when a mode is running, how a ball begins and ends,
// and which callout the player reads. No drawing and no physics.

import { SCORE, MODES, BALLS_PER_GAME, CLOCK_LETTERS } from './config.js';

const HIGH_SCORE_KEY = 'clockwork-atelier-high-score';

function readHighScore() {
  try {
    const stored = Number(window.sessionStorage.getItem(HIGH_SCORE_KEY));
    return Number.isFinite(stored) && stored > 0 ? stored : 0;
  } catch {
    return 0;
  }
}

function writeHighScore(value) {
  try {
    window.sessionStorage.setItem(HIGH_SCORE_KEY, String(value));
  } catch {
    /* A browser with storage off still plays; the high score just lives for the page. */
  }
}

export function createGameState() {
  return {
    phase: 'attract', // attract | ready | play | gameover
    paused: false,
    score: 0,
    highScore: readHighScore(),
    ball: 1,
    ballsTotal: BALLS_PER_GAME,
    multiplier: 1,
    letters: CLOCK_LETTERS.map(() => false),
    lettersHeld: 0,
    targets: [false, false, false, false],
    targetsResetIn: 0,
    bumpersHit: 0,
    spinnerSpins: 0,
    rampsThisBall: { left: false, right: false },
    rampsMade: 0,
    mainspring: 0,
    gearworks: 0,
    ballSave: 0,
    extraAwarded: false,
    plunger: { charge: 0, charging: false, fired: false },
    callouts: [],
    sounds: [],
    flash: { bumpers: {}, lanes: {}, spinner: 0, targets: 0, ramps: { left: 0, right: 0 }, drain: 0, launch: 0 },
    archPulse: 0,
    lastEvent: '',
    time: 0,
    ballInPlayTime: 0,
    ballsPlayed: 0,
    bestBallScore: 0,
    ballScore: 0,
    totalBumperHits: 0,
    lastBonus: 0,
  };
}

/** Sound ids are queued here and played by the shell; the rules never touch WebAudio. */
function sound(game, id) {
  game.sounds.push(id);
}

function callout(game, text, sub, tone, life = 2.2) {
  game.callouts.unshift({ text, sub, tone: tone ?? 'brass', life, age: 0 });
  if (game.callouts.length > 3) game.callouts.length = 3;
}

export function isLitMode(game) {
  return game.mainspring > 0 || game.gearworks > 0;
}

function award(game, base) {
  const mode = game.mainspring > 0 ? MODES.mainspringMultiplier : 1;
  const points = Math.round(base * game.multiplier * mode);
  game.score += points;
  game.ballScore += points;
  if (game.ballScore > game.bestBallScore) game.bestBallScore = game.ballScore;
  if (!game.extraAwarded && game.score >= SCORE.extraBallAt) {
    game.extraAwarded = true;
    game.ballsTotal += 1;
    callout(game, 'EXTRA BALL', '750,000 PASSED', 'ember', 2.6);
    sound(game, 'extraBall');
  }
  return points;
}

export function startGame(game) {
  game.phase = 'ready';
  game.paused = false;
  game.score = 0;
  game.ball = 1;
  game.ballsTotal = BALLS_PER_GAME;
  game.ballsPlayed = 0;
  game.multiplier = 1;
  game.letters = CLOCK_LETTERS.map(() => false);
  game.lettersHeld = 0;
  game.targets = [false, false, false, false];
  game.targetsResetIn = 0;
  game.bumpersHit = 0;
  game.spinnerSpins = 0;
  game.rampsThisBall = { left: false, right: false };
  game.rampsMade = 0;
  game.mainspring = 0;
  game.gearworks = 0;
  game.ballSave = 0;
  game.extraAwarded = false;
  game.plunger = { charge: 0, charging: false, fired: false };
  game.callouts.length = 0;
  game.flash = { bumpers: {}, lanes: {}, spinner: 0, targets: 0, ramps: { left: 0, right: 0 }, drain: 0, launch: 0 };
  game.ballScore = 0;
  game.bestBallScore = 0;
  game.totalBumperHits = 0;
  game.lastBonus = 0;
  game.lastEvent = 'start';
  callout(game, 'CLOCKWORK ATELIER', 'BALL 1 — PULL THE PLUNGER', 'brass', 2.8);
  sound(game, 'start');
}

/** The moment the plunger lets go: the ball is live and the ball save starts ticking. */
export function beginPlay(game) {
  game.phase = 'play';
  game.ballSave = MODES.ballSaveSeconds;
  game.ballsPlayed += 1;
  game.ballScore = 0;
  game.rampsThisBall = { left: false, right: false };
  game.lastEvent = 'launch';
  sound(game, 'launch');
  game.flash.launch = 1;
}

export function bumpBumper(game, id) {
  game.bumpersHit += 1;
  game.totalBumperHits += 1;
  game.flash.bumpers[id] = 1;
  game.lastEvent = 'bumper';
  award(game, SCORE.bumper);
  sound(game, 'bumper');
}

export function hitSling(game) {
  game.lastEvent = 'sling';
  award(game, SCORE.sling);
  sound(game, 'sling');
}

export function dropTarget(game, id) {
  if (game.targets[id]) return;
  game.targets[id] = true;
  game.flash.targets = 1;
  game.lastEvent = 'target';
  award(game, SCORE.dropTarget);
  sound(game, 'target');
  if (game.targets.every(Boolean)) {
    award(game, SCORE.bankComplete);
    game.gearworks = MODES.gearworksSeconds;
    game.targetsResetIn = 2.6;
    game.archPulse = 1;
    callout(game, 'GEARWORKS COMPLETE +7,500', 'SPINNER ×3 — 15 SECONDS', 'ember', 2.8);
    sound(game, 'modeStart');
  }
}

export function spinSpinner(game) {
  game.spinnerSpins += 1;
  game.flash.spinner = 1;
  game.lastEvent = 'spinner';
  const base = SCORE.spinner * (game.gearworks > 0 ? MODES.gearworksSpinnerMultiplier : 1);
  award(game, base);
  sound(game, 'spinner');
}

/** A ramp ride ends at the top: score it, light the insert, advance the multiplier. */
export function completeRamp(game, side) {
  const rampName = side === 'left' ? 'ESCAPEMENT LOOP' : 'MAINSPRING RUN';
  award(game, SCORE.ramp);
  game.flash.ramps[side] = 1;
  game.rampsMade += 1;
  game.rampsThisBall[side] = true;
  game.multiplier = Math.min(MODES.maxMultiplier, game.multiplier + 1);
  const bonusText = side === 'left' ? 'ESCAPEMENT LOOP +2,500' : 'MAINSPRING RUN +2,500';
  callout(game, bonusText, `MULTIPLIER ×${game.multiplier}`, 'ivory', 2.1);
  game.lastEvent = 'ramp';
  sound(game, 'ramp');
  if (game.rampsThisBall.left && game.rampsThisBall.right && game.mainspring <= 0) {
    game.mainspring = MODES.mainspringSeconds;
    game.archPulse = 1;
    callout(game, 'MAINSPRING 2×', 'BOTH LOOPS MADE — 20 SECONDS', 'brass', 2.8);
    sound(game, 'modeStart');
  }
}

export function rollLane(game, index) {
  game.flash.lanes[index] = 1;
  game.lastEvent = 'lane';
  sound(game, 'lane');
  if (game.letters[index]) {
    award(game, 250);
    return;
  }
  game.letters[index] = true;
  if (game.letters.every(Boolean)) {
    award(game, SCORE.lanesComplete);
    game.multiplier = Math.min(MODES.maxMultiplier, game.multiplier + 1);
    game.lettersHeld = 1.4;
    game.archPulse = 1;
    callout(game, 'C-L-O-C-K +5,000', `MULTIPLIER ×${game.multiplier}`, 'ember', 2.6);
    sound(game, 'lanes');
  }
}

/** End of a ball: the bonus counts what the bumpers did, then the next ball is teed up. */
export function loseBall(game) {
  if (game.phase !== 'play') return 'ignored';
  if (game.ballSave > 0) {
    game.flash.drain = 1;
    game.phase = 'ready';
    game.plunger = { charge: 0, charging: false, fired: false };
    game.lastEvent = 'saved';
    callout(game, 'BALL SAVED', 'SHOOT AGAIN', 'green', 2.0);
    sound(game, 'ballSave');
    return 'saved';
  }
  const bonus = Math.round(SCORE.bonusPerBumper * game.multiplier * game.bumpersHit);
  game.score += bonus;
  game.lastBonus = bonus;
  game.flash.drain = 1;
  game.lastEvent = 'drain';
  sound(game, 'drain');
  if (bonus > 0) callout(game, `BONUS +${bonus.toLocaleString('en-US')}`, `${game.bumpersHit} BUMPER HITS × ×${game.multiplier}`, 'ivory', 2.6);
  if (game.ball < game.ballsTotal) {
    game.ball += 1;
    game.bumpersHit = 0;
    game.spinnerSpins = 0;
    game.mainspring = 0;
    game.gearworks = 0;
    game.ballSave = 0;
    game.targets = [false, false, false, false];
    game.targetsResetIn = 0;
    game.plunger = { charge: 0, charging: false, fired: false };
    game.phase = 'ready';
    game.ballScore = 0;
    callout(game, `BALL ${game.ball}`, 'PLUNGE WHEN READY', 'brass', 2.2);
    return 'next';
  }
  game.phase = 'gameover';
  game.mainspring = 0;
  game.gearworks = 0;
  game.ballSave = 0;
  if (game.score > game.highScore) {
    game.highScore = game.score;
    writeHighScore(game.highScore);
    callout(game, 'HIGH SCORE', game.score.toLocaleString('en-US'), 'ember', 4);
  } else {
    callout(game, 'GAME OVER', 'PRESS R TO PLAY AGAIN', 'ivory', 4);
  }
  sound(game, 'gameOver');
  return 'over';
}

/** Timers, flashes and callout ages, advanced once per rendered frame. */
export function updateRules(game, dt) {
  game.time += dt;
  if (game.phase === 'play') game.ballInPlayTime += dt;
  game.mainspring = Math.max(0, game.mainspring - dt);
  game.gearworks = Math.max(0, game.gearworks - dt);
  game.ballSave = Math.max(0, game.ballSave - dt);
  game.archPulse = Math.max(0, game.archPulse - dt * 0.55);
  game.flash.spinner = Math.max(0, game.flash.spinner - dt * 2.4);
  game.flash.targets = Math.max(0, game.flash.targets - dt * 2.2);
  game.flash.drain = Math.max(0, game.flash.drain - dt * 1.6);
  game.flash.launch = Math.max(0, game.flash.launch - dt * 2);
  game.flash.ramps.left = Math.max(0, game.flash.ramps.left - dt * 1.1);
  game.flash.ramps.right = Math.max(0, game.flash.ramps.right - dt * 1.1);
  for (const key of Object.keys(game.flash.bumpers)) {
    game.flash.bumpers[key] = Math.max(0, game.flash.bumpers[key] - dt * 3.2);
  }
  for (const key of Object.keys(game.flash.lanes)) {
    game.flash.lanes[key] = Math.max(0, game.flash.lanes[key] - dt * 1.8);
  }
  if (game.lettersHeld > 0) {
    game.lettersHeld = Math.max(0, game.lettersHeld - dt);
    if (game.lettersHeld === 0) game.letters = CLOCK_LETTERS.map(() => false);
  }
  if (game.targetsResetIn > 0) {
    game.targetsResetIn = Math.max(0, game.targetsResetIn - dt);
    if (game.targetsResetIn === 0) game.targets = [false, false, false, false];
  }
  for (const c of game.callouts) c.age += dt;
  while (game.callouts.length > 0 && game.callouts[game.callouts.length - 1].age > game.callouts[game.callouts.length - 1].life) {
    game.callouts.pop();
  }
  if (game.phase === 'gameover' && game.score > game.highScore) game.highScore = game.score;
}

/** What the backbox banner says right now. */
export function bannerFor(game) {
  if (game.mainspring > 0) return { text: 'MAINSPRING 2×', sub: `${Math.ceil(game.mainspring)}s`, tone: 'brass' };
  if (game.gearworks > 0) return { text: 'GEARWORKS', sub: `SPINNER ×3 · ${Math.ceil(game.gearworks)}s`, tone: 'ember' };
  if (game.phase === 'ready') return { text: 'READY TO PLUNGE', sub: 'HOLD SPACE', tone: 'ivory' };
  if (game.phase === 'attract') return null;
  return null;
}

/** Score with the thousands separators the backbox prints. */
export function formatScore(value) {
  return Math.max(0, Math.round(value)).toLocaleString('en-US');
}
