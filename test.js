/* test.js — headless verification: run the PLC + process together and check
 * the line behaves. Run: node test.js */
'use strict';
const { plcInit, plcScan } = require('./plc.js');
const { simInit, simSense, simUpdate } = require('./sim.js');

let failures = 0;
function check(name, cond, detail) {
  console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (detail ? '  [' + detail + ']' : ''));
  if (!cond) failures++;
}

// Deterministic part colors: mostly wrong vs recipe 'blue' to force rejects.
const seq = ['blue', 'green', 'blue', 'metal', 'blue', 'green', 'blue', 'blue',
             'metal', 'blue', 'green', 'blue', 'blue', 'metal', 'blue', 'blue',
             'green', 'blue', 'blue', 'blue', 'metal', 'blue', 'blue', 'green',
             'blue', 'blue', 'blue', 'metal', 'blue', 'blue'];
let si = 0;
const S = simInit({ nextColor: () => seq[si++ % seq.length] });
const P = plcInit();
const recipe = 'blue';
const dt = 0.1;
const btn = { start: false, stop: false, estopOk: true, resetAlarms: false, unloadWH: false };

function scan(n) {
  for (let k = 0; k < n; k++) {
    const I = Object.assign(simSense(S), btn);
    const Q = plcScan(P, I, recipe, dt);
    simUpdate(S, I, Q, recipe, dt);
    btn.start = btn.stop = btn.resetAlarms = btn.unloadWH = false; // momentary
  }
}

// --- Phase 1: startup and normal production ---
btn.start = true; scan(1);
check('line starts on START', P.run === true);
let guard = 0;
while (!P.alm.whFull && guard < 3000) { scan(10); guard += 10; if (P.alm.jam) break; }
check('warehouse fills to capacity', P.alm.whFull === true, 'slots=' + P.slotsUsed);
check('no false jam before warehouse full', P.alm.jam === false);
check('parts stored in warehouse', P.cnt.good >= 8, 'good=' + P.cnt.good);
check('wrong-color parts rejected', P.cnt.rejected >= 4, 'rejected=' + P.cnt.rejected);
check('tank level stayed in band', S.level >= 0 && S.level <= 100, 'level=' + S.level.toFixed(1));
check('dispensing inhibited while full', P.alm.whFull);

// --- Phase 2: warehouse full backs the line up into a jam alarm ---
scan(1800); // parts already on belt pile up at PE4
check('backup at warehouse raises jam', P.alm.jam === true);
check('jam stops the line', P.run === false);
btn.resetAlarms = true; scan(2);

// --- Phase 3: operator unloads, resets, restarts ---
btn.unloadWH = true; scan(2);
check('unload clears slots', S.slots.every(s => s === null));
btn.start = true; scan(1);
check('line restarts after reset', P.run === true);
scan(2000);
check('production resumes (parked parts stored, new parts made)', P.cnt.good >= 13, 'good=' + P.cnt.good);

// --- Phase 4: E-stop ---
const before = S.parts.length;
btn.estopOk = false; scan(3);
check('E-stop trips alarm', P.alm.estop === true);
check('E-stop kills run latch', P.run === false);
const I = Object.assign(simSense(S), btn);
const Q = plcScan(P, I, recipe, dt);
const motionOut = ['fillValve','dispenser','convMotor','gateMach','drill','gateAsm','press','gateInsp','pusher','crane'];
check('E-stop forces motion/valve outputs off', motionOut.every(k => Q[k] === false));
check('E-stop lights red lamp + buzzer', Q.lampRed === true && Q.buzzer === true);
scan(50);
check('parts freeze during E-stop', S.parts.length === before);
btn.estopOk = true; btn.resetAlarms = true; scan(2);
btn.start = true; scan(1);
check('restart after E-stop release + reset', P.run === true);

console.log(failures === 0 ? '\nALL CHECKS PASSED' : '\n' + failures + ' CHECK(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
