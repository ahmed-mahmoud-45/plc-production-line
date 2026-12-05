/* plc.js — Control program, IEC 61131-3 style, executed once per scan cycle (100 ms).
 * The HMI/sim feed it the input image table (I) and it writes the output image (Q),
 * exactly like a real PLC. This file mirrors logic.st (Structured Text) network by
 * network; the tag map is in docs/IO_LIST.md.
 */
(function (global) {
'use strict';

var T = {
  DRILL: 2.0,          // T1  machining cycle time (s)
  PRESS: 2.0,          // T2  assembly press time (s)
  INSPECT: 1.0,        // T3  vision evaluation time (s)
  PUSH: 0.6,           // T4  reject pusher pulse (s)
  STORE: 1.5,          // T5  stacker crane store cycle (s)
  DISP_COOLDOWN: 2.0,  // min time between dispensed parts (s)
  WIP_MAX: 5,           // max parts in process on the line
  JAM: 15.0,           // a photoeye ON longer than this = product jam (s)
  FILL_ON: 80,         // fill valve opens below this level (%)
  FILL_OFF: 95,        // fill valve closes at this level (%)
  LEVEL_LOW: 20,       // LSL threshold (%)
  WH_CAP: 12           // warehouse capacity (slots)
};

function plcInit() {
  return {
    scan: 0,
    run: false,            // M0.0  run latch (seal-in)
    filling: false,        // M0.1  fill valve latch
    dispCooldown: 0,
    mach:  { state: 0, t: 0 },   // sequencer: machining cell
    asm:   { state: 0, t: 0 },   // sequencer: assembly cell
    insp:  { state: 0, t: 0, pass: false }, // sequencer: inspection cell
    crane: { state: 0, t: 0 },   // sequencer: stacker crane
    peOnT: [0, 0, 0, 0, 0],      // PE0..PE4 continuous-ON timers (jam detect)
    prevPE4: false,
    slotsUsed: 0,
    alm: { lowLevel: false, jam: false, whFull: false, estop: false },
    cnt: { dispensed: 0, good: 0, rejected: 0 },
    lamps: { green: false, yellow: false, red: false, buzzer: false }
  };
}

/* One scan. I = input image, recipe = 'blue'|'green'|'metal', dt = scan time (s).
 * Returns the output image Q. */
function plcScan(P, I, recipe, dt) {
  var Q = {
    fillValve: false, dispenser: false, convMotor: false,
    gateMach: false, drill: false,
    gateAsm: false, press: false,
    gateInsp: false, pusher: false,
    crane: false,
    lampGreen: false, lampYellow: false, lampRed: false, buzzer: false
  };
  P.scan++;

  /* N1 — E-stop (I0.2, NC contact): loss of signal trips the line, latched */
  if (!I.estopOk) P.alm.estop = true;

  /* N2 — Alarm reset, only when the trip condition has cleared */
  if (I.resetAlarms && I.estopOk) { P.alm.estop = false; P.alm.jam = false; P.peOnT = [0, 0, 0, 0, 0]; }

  /* N3 — Start/stop seal-in circuit with safety series contacts */
  P.run = (I.start || P.run) && !I.stop && I.estopOk && !P.alm.estop && !P.alm.jam;

  /* N4 — Tank fill, hysteresis control (open < 80%, close at 95%) */
  P.filling = (I.level < T.FILL_ON || P.filling) && I.level < T.FILL_OFF;
  Q.fillValve = P.filling;
  P.alm.lowLevel = I.level < T.LEVEL_LOW;

  /* N5 — Warehouse capacity */
  if (I.unloadWH) P.slotsUsed = 0;
  P.alm.whFull = P.slotsUsed >= T.WH_CAP;

  /* N6 — Dispenser: one-scan pulse; inhibited by low level or full warehouse.
   * WIP control: parts-in-process = dispensed - stored - rejected, capped at
   * T.WIP_MAX so the belt never backs up into the stations. */
  if (P.dispCooldown > 0) P.dispCooldown -= dt;
  var wip = P.cnt.dispensed - P.cnt.good - P.cnt.rejected;
  Q.dispenser = P.run && !P.alm.lowLevel && !P.alm.whFull && !I.pe0 &&
                P.dispCooldown <= 0 && wip < T.WIP_MAX;
  if (Q.dispenser) { P.dispCooldown = T.DISP_COOLDOWN; P.cnt.dispensed++; }

  /* N7 — Conveyor motor */
  Q.convMotor = P.run;

  /* N8 — Machining cell: clamp + drill for T.DRILL, then release */
  var s = P.mach;
  if (P.run && s.state === 0 && I.pe1) { s.state = 1; s.t = 0; }
  if (s.state === 1 && P.run) {
    Q.gateMach = true; Q.drill = true; s.t += dt;
    if (s.t >= T.DRILL) s.state = 2;
  }
  if (s.state === 2 && !I.pe1) s.state = 0;

  /* N9 — Assembly cell: clamp + press for T.PRESS, then release */
  var a = P.asm;
  if (P.run && a.state === 0 && I.pe2) { a.state = 1; a.t = 0; }
  if (a.state === 1 && P.run) {
    Q.gateAsm = true; Q.press = true; a.t += dt;
    if (a.t >= T.PRESS) a.state = 2;
  }
  if (a.state === 2 && !I.pe2) a.state = 0;

  /* N10 — Inspection: hold part, evaluate color against recipe, pass or reject */
  var v = P.insp;
  if (P.run && v.state === 0 && I.pe3) { v.state = 1; v.t = 0; }
  if (v.state === 1 && P.run) {
    Q.gateInsp = true; v.t += dt;
    if (v.t >= T.INSPECT) {
      var seen = I.cBlue ? 'blue' : I.cGreen ? 'green' : I.cMetal ? 'metal' : 'none';
      v.pass = (seen === recipe);
      v.state = v.pass ? 3 : 2;
      v.t = 0;
    }
  }
  if (v.state === 2 && P.run) {           // reject path
    Q.gateInsp = true; Q.pusher = true; v.t += dt;
    if (v.t >= T.PUSH) { P.cnt.rejected++; v.state = 4; v.t = 0; }
  }
  if (v.state === 3 && !I.pe3) v.state = 0;   // good part left on the belt
  if (v.state === 4 && !I.pe3) v.state = 0;   // rejected part cleared

  /* N11 — Stacker crane: store on PE4 rising edge if a slot is free */
  if (I.pe4 && P.crane.state === 0 && P.run && P.slotsUsed < T.WH_CAP) {
    P.crane.state = 1; P.crane.t = 0;
  }
  var c = P.crane;
  if (c.state === 1 && P.run) {
    Q.crane = true; c.t += dt;
    if (c.t >= T.STORE) {
      c.state = 2;      // release: output falls, sim slots the part, wait for PE4 to clear
      P.cnt.good++;
      P.slotsUsed = Math.min(T.WH_CAP, P.slotsUsed + 1);
    }
  }
  if (c.state === 2 && !I.pe4) c.state = 0;

  /* N12 — Jam detection: any photoeye held ON longer than T.JAM */
  var pes = [I.pe0, I.pe1, I.pe2, I.pe3, I.pe4];
  for (var i = 0; i < 5; i++) P.peOnT[i] = pes[i] ? P.peOnT[i] + dt : 0;
  for (i = 0; i < 5; i++) if (P.peOnT[i] > T.JAM) P.alm.jam = true;

  /* N12b — Safety gating: with the run latch dropped, motion outputs are off;
   * an active E-stop also de-energizes the fill valve. */
  if (!P.run) {
    Q.dispenser = false; Q.convMotor = false;
    Q.gateMach = false; Q.drill = false;
    Q.gateAsm = false; Q.press = false;
    Q.gateInsp = false; Q.pusher = false;
    Q.crane = false;
  }
  if (P.alm.estop) Q.fillValve = false;

  /* N13 — Stack light + buzzer */
  var blink = Math.floor(P.scan / 5) % 2 === 0;   // 2 Hz at a 100 ms scan
  var crit = P.alm.estop || P.alm.jam;
  var warn = P.alm.lowLevel || P.alm.whFull;
  Q.lampRed = crit && blink;
  Q.lampYellow = !crit && (warn || !P.run);
  Q.lampGreen = P.run && !crit && !warn;
  Q.buzzer = crit && blink;

  return Q;
}

var api = { plcInit: plcInit, plcScan: plcScan, PLC_T: T };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
global.PLC = api;
})(typeof window !== 'undefined' ? window : globalThis);
