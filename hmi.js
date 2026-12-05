/* hmi.js — SCADA/HMI layer: canvas visualization of the process, operator
 * controls, watch table and alarm display. Runs the PLC at a fixed 100 ms
 * scan, exactly like the cycle-time setting of a real CPU. */
(function () {
'use strict';
var X = SIM.SIM_X;
var cv = document.getElementById('cv');
var ctx = cv.getContext('2d');
var BELT_Y = 320, BELT_TOP = 306;

var P = PLC.plcInit();
var S = SIM.simInit();
var recipe = 'blue';
var speed = 1;
var btn = { start: false, stop: false, estopOk: true, resetAlarms: false, unloadWH: false };
var lastQ = null;

/* ---------- operator controls ---------- */
function press(id, fn) { document.getElementById(id).addEventListener('click', fn); }
press('btnStart', function () { btn.start = true; });
press('btnStop', function () { btn.stop = true; });
press('btnEstop', function () {
  btn.estopOk = !btn.estopOk;
  document.getElementById('btnEstop').classList.toggle('tripped', !btn.estopOk);
});
press('btnReset', function () { btn.resetAlarms = true; });
press('btnUnload', function () { btn.unloadWH = true; });
press('btnSpeed', function () {
  speed = speed === 1 ? 4 : 1;
  document.getElementById('btnSpeed').textContent = 'Speed ×' + speed;
});
Array.prototype.forEach.call(document.querySelectorAll('.rcp'), function (b) {
  b.addEventListener('click', function () {
    recipe = b.dataset.r;
    document.querySelectorAll('.rcp').forEach(function (x) { x.classList.toggle('sel', x === b); });
  });
});

/* ---------- main loop: fixed 100 ms scan ---------- */
var acc = 0, last = performance.now();
function frame(now) {
  acc += Math.min(0.5, (now - last) / 1000) * speed;
  last = now;
  while (acc >= 0.1) {
    acc -= 0.1;
    var I = Object.assign(SIM.simSense(S), btn);
    lastQ = PLC.plcScan(P, I, recipe, 0.1);
    SIM.simUpdate(S, I, lastQ, recipe, 0.1);
    btn.start = btn.stop = btn.resetAlarms = btn.unloadWH = false;
  }
  render();
  panels();
  requestAnimationFrame(frame);
}

/* ---------- drawing helpers ---------- */
var COLORS = { blue: '#3b82f6', green: '#22c55e', metal: '#9ca3af' };
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function partColor(c) { return COLORS[c] || '#64748b'; }

function drawPart(p) {
  var px = p.x - 13, py = BELT_TOP - 20 - (p.state === 'reject' ? 0 : 0) + (p.y ? 0 : 0);
  var y = BELT_TOP - 18 + (p.state === 'reject' ? p.y : 0);
  if (p.state === 'store') {
    /* animate the crane carry: up the mast, then sideways into the rack */
    var t = Math.min(1, p.storeT / 1.5);
    var slotPos = slotXY(p.slot);
    var upT = Math.min(1, t * 2), sideT = Math.max(0, t * 2 - 1);
    px = X.WH - 13 + (slotPos.x - (X.WH - 13)) * sideT;
    y = (BELT_TOP - 18) + (slotPos.y - (BELT_TOP - 18)) * upT;
  }
  ctx.fillStyle = partColor(p.color);
  rr(px, y, 26, 18, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.stroke();
  if (p.machined) {
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.beginPath(); ctx.arc(px + 13, y + 9, 3.5, 0, 7); ctx.fill();
  }
  if (p.assembled) {
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.fillRect(px + 3, y - 5, 20, 5);
  }
}

function slotXY(i) {
  if (i < 0) return { x: X.WH, y: BELT_TOP - 20 };
  var col = i % 3, row = Math.floor(i / 3);
  return { x: 1040 + col * 44, y: 250 - row * 52 };
}

var beltOffset = 0;

function render() {
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#10151c'; ctx.fillRect(0, 0, cv.width, cv.height);

  /* ---- tank ---- */
  ctx.strokeStyle = '#33475e'; ctx.lineWidth = 3;
  ctx.strokeRect(50, 140, 90, 180);
  var lh = 176 * S.level / 100;
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(53, 317 - lh, 84, lh);
  ctx.fillStyle = '#dbe4ee'; ctx.font = '12px ui-monospace, monospace';
  ctx.fillText('TANK', 78, 132);
  ctx.fillText(S.level.toFixed(0) + '%', 82, 334);
  ctx.fillStyle = '#fbbf24'; ctx.fillText('LSL', 20, 317 - 176 * 0.2);
  ctx.fillStyle = '#4ade80'; ctx.fillText('LSH', 20, 317 - 176 * 0.95);
  /* fill valve + pipe */
  ctx.strokeStyle = lastQ && lastQ.fillValve ? '#4ade80' : '#33475e';
  ctx.beginPath(); ctx.moveTo(95, 60); ctx.lineTo(95, 140); ctx.stroke();
  ctx.fillStyle = lastQ && lastQ.fillValve ? '#4ade80' : '#33475e';
  ctx.fillText(lastQ && lastQ.fillValve ? 'FV OPEN' : 'FV', 112, 95);
  if (lastQ && lastQ.fillValve) {
    ctx.fillStyle = '#60a5fa';
    for (var d = 0; d < 3; d++) ctx.fillRect(92, 70 + ((performance.now() / 6 + d * 24) % 60), 6, 10);
  }
  /* outlet pipe to dispenser */
  ctx.strokeStyle = '#33475e';
  ctx.beginPath(); ctx.moveTo(140, 300); ctx.lineTo(X.DISP - 20, 300); ctx.lineTo(X.DISP - 20, 180); ctx.stroke();

  /* ---- dispenser hopper ---- */
  ctx.fillStyle = lastQ && lastQ.dispenser ? '#4ade80' : '#22303f';
  ctx.beginPath();
  ctx.moveTo(X.DISP - 30, 170); ctx.lineTo(X.DISP + 10, 170);
  ctx.lineTo(X.DISP - 2, 230); ctx.lineTo(X.DISP - 18, 230);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7d8da1'; ctx.fillText('DISPENSER', X.DISP - 38, 162);

  /* ---- conveyor ---- */
  ctx.fillStyle = '#1b2531'; ctx.fillRect(180, BELT_TOP, 830, 26);
  ctx.strokeStyle = '#33475e'; ctx.lineWidth = 2; ctx.strokeRect(180, BELT_TOP, 830, 26);
  if (lastQ && lastQ.convMotor) beltOffset = (beltOffset + 2.2 * speed) % 24;
  ctx.strokeStyle = '#2c3c4f';
  for (var bx = 180 + beltOffset; bx < 1010; bx += 24) {
    ctx.beginPath(); ctx.moveTo(bx, BELT_TOP + 3); ctx.lineTo(bx - 8, BELT_TOP + 23); ctx.stroke();
  }
  /* legs */
  ctx.strokeStyle = '#22303f';
  for (var lx = 220; lx <= 980; lx += 190) {
    ctx.beginPath(); ctx.moveTo(lx, BELT_TOP + 26); ctx.lineTo(lx, 380); ctx.stroke();
  }

  /* ---- stations ---- */
  station(X.MACH, 'DRILL', lastQ && lastQ.drill, lastQ && lastQ.gateMach);
  station(X.ASM, 'PRESS', lastQ && lastQ.press, lastQ && lastQ.gateAsm);
  station(X.INSP, 'VISION', lastQ && lastQ.gateInsp, lastQ && lastQ.gateInsp);
  /* reject pusher */
  ctx.fillStyle = lastQ && lastQ.pusher ? '#f87171' : '#22303f';
  ctx.fillRect(X.INSP - 20, 250, 40, 12);
  if (lastQ && lastQ.pusher) ctx.fillRect(X.INSP - 4, 262, 8, BELT_TOP - 262);
  ctx.fillStyle = '#7d8da1'; ctx.fillText('PUSHER', X.INSP - 22, 244);
  /* reject bin */
  ctx.strokeStyle = '#33475e'; ctx.strokeRect(X.INSP - 34, 380, 68, 40);
  ctx.fillStyle = '#7d8da1'; ctx.fillText('REJECTS: ' + S.bin, X.INSP - 34, 434);

  /* ---- warehouse crane mast + rack ---- */
  ctx.strokeStyle = '#33475e';
  ctx.beginPath(); ctx.moveTo(X.WH, 130); ctx.lineTo(X.WH, BELT_TOP); ctx.stroke();
  ctx.fillStyle = lastQ && lastQ.crane ? '#4ade80' : '#22303f';
  var craneY = lastQ && lastQ.crane ? 240 : 140;
  ctx.fillRect(X.WH - 10, craneY, 20, 16);
  ctx.fillStyle = '#7d8da1'; ctx.fillText('CRANE', X.WH - 22, 122);
  /* rack 3 x 4 */
  ctx.strokeStyle = '#33475e';
  for (var i = 0; i < 12; i++) {
    var sp = slotXY(i);
    ctx.strokeRect(sp.x, sp.y, 40, 44);
    if (S.slots[i]) {
      ctx.fillStyle = partColor(S.slots[i]);
      rr(sp.x + 5, sp.y + 8, 30, 30, 4); ctx.fill();
    }
  }
  ctx.fillStyle = '#7d8da1'; ctx.fillText('AS/RS  ' + P.slotsUsed + '/12', 1040, 80);

  /* ---- parts ---- */
  S.parts.forEach(drawPart);

  /* ---- stack light ---- */
  ctx.strokeStyle = '#33475e';
  ctx.beginPath(); ctx.moveTo(170, 300); ctx.lineTo(170, 180); ctx.stroke();
  lamp(170, 168, '#ef4444', lastQ && lastQ.lampRed);
  lamp(170, 146, '#fbbf24', lastQ && lastQ.lampYellow);
  lamp(170, 124, '#4ade80', lastQ && lastQ.lampGreen);
  if (lastQ && lastQ.buzzer) { ctx.fillStyle = '#f87171'; ctx.fillText(')))', 182, 172); }

  /* ---- status ---- */
  ctx.font = 'bold 15px ui-monospace, monospace';
  var st = P.alm.estop ? 'E-STOP' : P.alm.jam ? 'FAULT' : P.run ? 'RUN' : 'STOP';
  ctx.fillStyle = P.alm.estop || P.alm.jam ? '#f87171' : P.run ? '#4ade80' : '#fbbf24';
  ctx.fillText(st, 20, 30);
  ctx.fillStyle = '#54657a'; ctx.font = '12px ui-monospace, monospace';
  ctx.fillText('scan ' + P.scan, 20, 48);
}

function station(x, name, active, gate) {
  ctx.strokeStyle = '#33475e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 24, BELT_TOP); ctx.lineTo(x - 24, 220); ctx.lineTo(x + 24, 220); ctx.lineTo(x + 24, BELT_TOP); ctx.stroke();
  ctx.fillStyle = active ? '#4ade80' : '#22303f';
  var headY = active ? 250 + (performance.now() / 60 % 12) : 236;
  ctx.fillRect(x - 8, headY, 16, 22);
  if (gate) { ctx.fillStyle = '#fbbf24'; ctx.fillRect(x + 16, BELT_TOP - 24, 6, 26); }
  ctx.fillStyle = '#7d8da1'; ctx.fillText(name, x - 20, 212);
}

function lamp(x, y, color, on) {
  ctx.beginPath(); ctx.arc(x, y, 9, 0, 7);
  ctx.fillStyle = on ? color : '#22303f'; ctx.fill();
  if (on) { ctx.shadowColor = color; ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0; }
}

/* ---------- DOM panels ---------- */
var WATCH = [
  ['I0.0  Start', function (I) { return [I.start]; }],
  ['I0.2  EStop_OK', function (I) { return [I.estopOk]; }],
  ['I0.3  PE0 dispense', function (I) { return [I.pe0]; }],
  ['I0.4  PE1 drill', function (I) { return [I.pe1]; }],
  ['I0.5  PE2 press', function (I) { return [I.pe2]; }],
  ['I0.6  PE3 vision', function (I) { return [I.pe3]; }],
  ['I0.7  PE4 crane', function (I) { return [I.pe4]; }],
  ['AI0   Tank level', function (I) { return [null, I.level.toFixed(1) + ' %']; }],
  ['Q0.0  Fill valve', function () { return [lastQ.fillValve]; }],
  ['Q0.1  Dispenser', function () { return [lastQ.dispenser]; }],
  ['Q0.2  Conveyor', function () { return [lastQ.convMotor]; }],
  ['Q0.4  Drill', function () { return [lastQ.drill]; }],
  ['Q0.6  Press', function () { return [lastQ.press]; }],
  ['Q1.0  Reject pusher', function () { return [lastQ.pusher]; }],
  ['Q1.1  Stacker crane', function () { return [lastQ.crane]; }],
  ['M0.0  Run latch', function () { return [P.run]; }]
];
var ALARMS = [
  ['A1', 'Tank level low', 'warn', function () { return P.alm.lowLevel; }],
  ['A2', 'Product jam (photoeye blocked)', 'crit', function () { return P.alm.jam; }],
  ['A3', 'Warehouse full', 'warn', function () { return P.alm.whFull; }],
  ['A4', 'Emergency stop', 'crit', function () { return P.alm.estop; }]
];
function panels() {
  if (!lastQ) return;
  var I = Object.assign(SIM.simSense(S), btn);
  var html = '';
  WATCH.forEach(function (w) {
    var r = w[1](I), on = r[0];
    html += '<tr><td>' + w[0] + '</td><td class="' + (r[1] ? 'val' : on ? 'on' : 'off') + '">' +
            (r[1] ? r[1] : on ? 'TRUE' : 'FALSE') + '</td></tr>';
  });
  document.getElementById('watch').innerHTML = html;

  var active = ALARMS.filter(function (a) { return a[3](); });
  document.getElementById('alarmlist').innerHTML = active.length
    ? active.map(function (a) { return '<li><span class="sev-' + a[2] + '">' + a[0] + '</span>' + a[1] + '</li>'; }).join('')
    : '<li class="ok">No active alarms</li>';
  var bar = document.getElementById('alarmbar');
  var crit = active.filter(function (a) { return a[2] === 'crit'; });
  bar.classList.toggle('on', crit.length > 0);
  bar.textContent = crit.length ? 'ALARM: ' + crit.map(function (a) { return a[0] + ' ' + a[1]; }).join(' — ') : '';

  document.getElementById('stGood').textContent = P.cnt.good;
  document.getElementById('stRej').textContent = P.cnt.rejected;
  var tot = P.cnt.good + P.cnt.rejected;
  document.getElementById('stRate').textContent = tot ? Math.round(100 * P.cnt.good / tot) + '%' : '—';
  document.getElementById('stScan').textContent = P.scan;
}

var dm = /[?&]demo=1/.test(location.search);
var pre = (location.search.match(/[?&]t=(\d+)/) || [0, 0])[1] | 0;
if (dm || pre > 0) {
  btn.start = true;
  for (var k = 0; k < pre * 10; k++) {
    var pI = Object.assign(SIM.simSense(S), btn);
    var pQ = PLC.plcScan(P, pI, recipe, 0.1);
    SIM.simUpdate(S, pI, pQ, recipe, 0.1);
    btn.start = false;
    lastQ = pQ;
  }
  render(); panels();
  if (dm) setTimeout(function () { btn.start = true; }, 400);
}
requestAnimationFrame(frame);
})();
