# Smart Production Line — PLC + SCADA simulation project

A portfolio-scale simulation of a smart manufacturing line: a PLC-style
controller (scan cycle, seal-in circuits, TON timers, counters, sequencers,
latched alarms) running a virtual process with an animated SCADA/HMI screen.
No special software needed: the whole thing runs in any browser, on a laptop
or a phone.

<img width="1220" height="900" alt="SCADA/HMI screen of the simulated production line" src="https://github.com/user-attachments/assets/bb45ef38-7575-4f57-bdf7-03198514343d" />

Inspired by full Factory I/O + Siemens S7-1500 production-line builds
(tank farm, machining pairs, assembly, vision inspection, AS/RS storage),
scaled to one of each station so the control logic stays readable end to end.

## The line

| Station        | What it does                                              |
|----------------|-----------------------------------------------------------|
| Supply tank    | Auto-refill with hysteresis (80/95 %), low-level hold      |
| Dispenser      | Drops parts, WIP-capped; held by low level / full WH |
| Machining      | Stop gate + drill, 2 s cycle                               |
| Assembly       | Stop gate + press, fits lid, 2 s cycle                     |
| Vision inspect | Compares part color against selected recipe, rejects bad   |
| Stacker crane  | Stores good parts in a 12-slot AS/RS rack                  |

Alarms: low level (warning), warehouse full (warning), product jam (critical,
latched), E-stop (critical, latched). Stack light + buzzer follow the alarm
class. Recipe selector (blue / green / metal) changes what inspection accepts.

## Run it

Open `index.html` in any browser. That's it.
Optionally serve it: `python3 -m http.server` then http://localhost:8000.

Controls: START / STOP / E-STOP / RESET ALARMS / UNLOAD WAREHOUSE, recipe
buttons, and a ×4 speed toggle for demos. The watch table shows live input,
output and memory tags; the alarm panel lists active alarms by code.

## Project layout

```
index.html   HMI page (open this)
plc.js       control program — IEC-style logic, one execution per 100 ms scan
sim.js       process simulation — sensors, actuators, tank, conveyor, parts
hmi.js       SCADA screen — canvas visualization, watch table, alarms
logic.st     the same control program in IEC 61131-3 Structured Text
test.js      headless test run of the whole line (node test.js)
docs/        IO_LIST.md, SEQUENCE.md, ALARM_TABLE.md, LADDER_DIAGRAM.md
```

## Porting to a real PLC

The logic was written so it ports directly:

1. Import the tag table from `docs/IO_LIST.md` into TIA Portal.
2. Create an SCL block and paste `logic.st`, then compile it and verify it
   against your CPU before running. It uses standard TON timers and plain IF
   assignments with no vendor-specific calls, but it has not been compiled in
   TIA Portal yet — treat it as reference code to adapt, not a tested block.
3. Wire the HMI buttons to the same tags in WinCC.
4. In Factory I/O, map the same addresses to the scene's sensors/actuators.

## CV / LinkedIn

CV bullet:

> Designed and simulated a smart production line in IEC 61131-3 Structured
> Text: scan-cycle architecture, start/stop seal-in safety circuit, TON/CTU
> timer-counter logic, station sequencers for machining, assembly and vision
> inspection with recipe-based rejects, AS/RS stacker-crane storage, and a
> four-class alarm system with stack light — with an animated SCADA/HMI and
> full engineering documentation (I/O list, sequence, alarm table, ladder).

LinkedIn caption idea:

> Built a smart production line simulator: tank supply with level control,
> machining and assembly cells, vision inspection rejecting off-recipe parts,
> and a stacker crane filling an AS/RS rack — all driven by PLC-style logic on
> a real 100 ms scan cycle, with a live HMI, watch tables and latched alarms.
> Logic written in IEC 61131-3 Structured Text, written to be adapted into
> TIA Portal (not yet compiled or run on hardware).

---

## تشغيل سريع (عربي)

افتح ملف `index.html` في أي متصفح، على اللابتوب أو الموبايل.
الخط بيشتغل لوحده: الخزان بيتملى، القطع بتنزل على السير، بتتخرم، يتركب ليها
غطا، الكاميرا بتفحص اللون حسب الريسبي اللي بتختاره، والغلط بيترمي في سلة
المرفوض، والصح بيتخزن في المخزن الأوتوماتيك.
الأزرار: START/STOP تشغيل ووقف، E-STOP طوارئ (دوس عليه تاني عشان ترجعه)،
RESET ALARMS تصفير الإنذارات، UNLOAD WAREHOUSE تفريغ المخزن، وزرار السرعة ×4
للعرض. جدول المراقبة بيعرض قيم الحساسات والأوتبوت لايف، زي Watch Table في
TIA Portal بالظبط.
