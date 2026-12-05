/* sim.js — Process simulation (the physical line). Computes the sensors the PLC
 * reads and moves the world according to the PLC outputs, the way Factory I/O
 * sits between a real PLC and the machine. Layout constants match the HMI. */
(function (global) {
'use strict';

var X = { DISP: 230, MACH: 400, ASM: 570, INSP: 740, WH: 950 };
var BELT_START = 190, BELT_END = 990;
var SPEED = 120;        // belt speed, px/s
var GAP = 60;           // min spacing between parts, px
var SENSOR = 16;        // photoeye detection half-window, px
var FILL_RATE = 6;      // tank fill, %/s
var PART_VOLUME = 4;    // tank level consumed per dispensed part, %

function simInit(opts) {
  opts = opts || {};
  return {
    level: 50,
    parts: [],                 // {x,y,color,machined,assembled,drillT,asmT,state,storeT,slot}
    slots: new Array(12).fill(null),
    bin: 0,                    // rejected parts collected
    prevDisp: false,
    prevCrane: false,
    nextColor: opts.nextColor || null,  // test hook: () => 'blue'|'green'|'metal'
    rng: opts.rng || Math.random
  };
}

function pickColor(S, recipe) {
  if (S.nextColor) return S.nextColor();
  if (S.rng() < 0.75) return recipe;
  var others = ['blue', 'green', 'metal'].filter(function (c) { return c !== recipe; });
  return others[Math.floor(S.rng() * 2)];
}

function near(part, sx) { return Math.abs(part.x - sx) < SENSOR; }

function onBelt(p) { return p.state === 'belt'; }

/* Process-side sensor evaluation — this is the input image the PLC scans. */
function simSense(S) {
  var I = {
    pe0: false, pe1: false, pe2: false, pe3: false, pe4: false,
    lsl: S.level < 20, lsh: S.level >= 95, level: S.level,
    cBlue: false, cGreen: false, cMetal: false
  };
  for (var i = 0; i < S.parts.length; i++) {
    var p = S.parts[i];
    if (!onBelt(p)) continue;
    if (near(p, X.DISP)) I.pe0 = true;
    if (near(p, X.MACH)) I.pe1 = true;
    if (near(p, X.ASM))  I.pe2 = true;
    if (near(p, X.INSP)) { I.pe3 = true; I.cBlue = p.color === 'blue'; I.cGreen = p.color === 'green'; I.cMetal = p.color === 'metal'; }
    if (near(p, X.WH))   I.pe4 = true;
  }
  return I;
}

function simUpdate(S, I, Q, recipe, dt) {
  /* Tank */
  if (Q.fillValve) S.level = Math.min(100, S.level + FILL_RATE * dt);

  /* Dispenser (rising edge of the PLC pulse) */
  if (Q.dispenser && !S.prevDisp) {
    var zoneFree = !S.parts.some(function (p) { return onBelt(p) && p.x < X.DISP + GAP; });
    if (zoneFree && S.level >= PART_VOLUME) {
      S.level -= PART_VOLUME;
      S.parts.push({ x: X.DISP, y: 0, color: pickColor(S, recipe),
                     machined: false, assembled: false, drillT: 0, asmT: 0,
                     state: 'belt', storeT: 0, slot: -1 });
    }
  }
  S.prevDisp = Q.dispenser;

  /* Work being done on held parts */
  for (var i = 0; i < S.parts.length; i++) {
    var p = S.parts[i];
    if (!onBelt(p)) continue;
    if (Q.drill && near(p, X.MACH)) { p.drillT += dt; if (p.drillT >= 2) p.machined = true; }
    if (Q.press && near(p, X.ASM))  { p.asmT += dt;  if (p.asmT >= 2)  p.assembled = true; }
    if (Q.pusher && near(p, X.INSP)) p.state = 'reject';
    if (Q.crane && near(p, X.WH) && !S.parts.some(function (q) { return q.state === 'store'; })) {
      p.state = 'store'; p.storeT = 0;
      p.slot = S.slots.indexOf(null);
    }
  }

  /* Part motion. Parts being stored still count as obstacles so followers
   * keep clear of the crane pick position (the photoeye then clears). */
  var belt = S.parts.filter(function (p) { return onBelt(p) || p.state === 'store'; })
                    .sort(function (a, b) { return b.x - a.x; });
  for (i = 0; i < belt.length; i++) {
    p = belt[i];
    if (p.state === 'store') continue;
    var held =
      (Q.gateMach && near(p, X.MACH)) ||
      (Q.gateAsm  && near(p, X.ASM))  ||
      (Q.gateInsp && near(p, X.INSP));
    if (held) {
      if (Q.gateMach && near(p, X.MACH)) p.x = X.MACH;
      if (Q.gateAsm  && near(p, X.ASM))  p.x = X.ASM;
      if (Q.gateInsp && near(p, X.INSP)) p.x = X.INSP;
      continue;
    }
    if (!Q.convMotor) continue;
    var nx = p.x + SPEED * dt;
    /* stop at a raised gate rather than passing through it (behind the gate) */
    if (Q.gateMach && p.x < X.MACH - SENSOR && nx > X.MACH - GAP) nx = X.MACH - GAP;
    if (Q.gateAsm  && p.x < X.ASM  - SENSOR && nx > X.ASM  - GAP) nx = X.ASM  - GAP;
    if (Q.gateInsp && p.x < X.INSP - SENSOR && nx > X.INSP - GAP) nx = X.INSP - GAP;
    /* keep spacing to the part ahead */
    var ahead = belt[i - 1];
    if (ahead && nx > ahead.x - GAP) nx = ahead.x - GAP;
    p.x = Math.min(nx, X.WH);   // parts wait at the warehouse until the crane takes them
  }

  /* Rejected parts slide down into the bin */
  for (i = S.parts.length - 1; i >= 0; i--) {
    p = S.parts[i];
    if (p.state === 'reject') {
      p.y += 220 * dt;
      if (p.y > 90) { S.parts.splice(i, 1); S.bin++; }
    }
  }

  /* Crane cycle finished (falling edge): slot the part */
  if (!Q.crane && S.prevCrane) {
    for (i = S.parts.length - 1; i >= 0; i--) {
      p = S.parts[i];
      if (p.state === 'store') {
        if (p.slot >= 0) S.slots[p.slot] = p.color;
        S.parts.splice(i, 1);
      }
    }
  }
  S.prevCrane = Q.crane;
  for (i = 0; i < S.parts.length; i++) if (S.parts[i].state === 'store') S.parts[i].storeT += dt;

  /* Manual warehouse unload */
  if (I.unloadWH) { S.slots = S.slots.map(function () { return null; }); }
}

var api = { simInit: simInit, simSense: simSense, simUpdate: simUpdate, SIM_X: X };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
global.SIM = api;
})(typeof window !== 'undefined' ? window : globalThis);
