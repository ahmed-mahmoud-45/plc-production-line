// logic.st — IEC 61131-3 Structured Text version of the control program.
// Same logic as plc.js, written so it can be adapted into a TIA Portal SCL
// block. Tag map in docs/IO_LIST.md. Timers shown as IEC TON calls.
// Reference code: not yet compiled in TIA Portal or run on hardware —
// compile and verify against your CPU before any real use.

PROGRAM MAIN
VAR
    // ---- input image (%I) ----
    StartBtn    : BOOL;  // %I0.0  HMI start (NO)
    StopBtn     : BOOL;  // %I0.1  HMI stop
    EStopOK     : BOOL;  // %I0.2  E-stop chain, NC (TRUE = healthy)
    PE0         : BOOL;  // %I0.3  photoeye, dispenser exit
    PE1         : BOOL;  // %I0.4  photoeye, machining
    PE2         : BOOL;  // %I0.5  photoeye, assembly
    PE3         : BOOL;  // %I0.6  photoeye, inspection
    PE4         : BOOL;  // %I0.7  photoeye, warehouse
    ColBlue     : BOOL;  // %I1.2  color sensor bits
    ColGreen    : BOOL;  // %I1.3
    ColMetal    : BOOL;  // %I1.4
    ResetAlm    : BOOL;  // %I1.5  HMI alarm reset
    UnloadWH    : BOOL;  // %I1.6  HMI warehouse unload
    TankLevel   : REAL;  // %IW64  analog level 0..100 %

    // ---- output image (%Q) ----
    FillValve   : BOOL;  // %Q0.0
    Dispenser   : BOOL;  // %Q0.1
    ConvMotor   : BOOL;  // %Q0.2
    GateMach    : BOOL;  // %Q0.3
    Drill       : BOOL;  // %Q0.4
    GateAsm     : BOOL;  // %Q0.5
    Press       : BOOL;  // %Q0.6
    GateInsp    : BOOL;  // %Q0.7
    Pusher      : BOOL;  // %Q1.0
    Crane       : BOOL;  // %Q1.1
    LampGreen   : BOOL;  // %Q1.2
    LampYellow  : BOOL;  // %Q1.3
    LampRed     : BOOL;  // %Q1.4
    Buzzer      : BOOL;  // %Q1.5

    // ---- memory ----
    Run         : BOOL;  // %M0.0  seal-in latch
    Filling     : BOOL;  // %M0.1  fill hysteresis latch
    AlmEStop    : BOOL;  // %M2.0  A4
    AlmJam      : BOOL;  // %M2.1  A2
    AlmLowLvl   : BOOL;  // %M2.2  A1
    AlmWHFull   : BOOL;  // %M2.3  A3
    MachStep    : INT;   // sequencer: 0 wait, 1 cycle, 2 release
    AsmStep     : INT;
    InspStep    : INT;   // 0 wait, 1 evaluate, 2 reject, 3 pass-exit, 4 reject-exit
    CraneStep   : INT;
    SlotsUsed   : INT;
    CntGood     : INT;
    CntRejected : INT;
    tMach       : TON;   // T1  2 s
    tAsm        : TON;   // T2  2 s
    tInsp       : TON;   // T3  1 s
    tPush       : TON;   // T4  0.6 s
    tStore      : TON;   // T5  1.5 s
    tDispCool   : TON;   // 2 s between dispensed parts
    tJam        : ARRAY[0..4] OF TON;  // 15 s per photoeye
    Recipe      : INT;   // HMI setpoint: 1=blue 2=green 3=metal
    Blink       : BOOL;
END_VAR

// N1 — E-stop chain, latched
IF NOT EStopOK THEN AlmEStop := TRUE; END_IF;

// N2 — reset only after the trip condition cleared
IF ResetAlm AND EStopOK THEN AlmEStop := FALSE; AlmJam := FALSE; END_IF;

// N3 — start/stop seal-in with safety series contacts
Run := (StartBtn OR Run) AND NOT StopBtn AND EStopOK AND NOT AlmEStop AND NOT AlmJam;

// N4 — tank fill, hysteresis 80/95 %
Filling := (TankLevel < 80.0 OR Filling) AND TankLevel < 95.0;
FillValve := Filling AND NOT AlmEStop;
AlmLowLvl := TankLevel < 20.0;

// N5 — warehouse capacity
IF UnloadWH THEN SlotsUsed := 0; END_IF;
AlmWHFull := SlotsUsed >= 12;

// N6 — dispenser pulse, inhibited by low level / full warehouse
tDispCool(IN := NOT Dispenser, PT := T#2S);
Dispenser := Run AND NOT AlmLowLvl AND NOT AlmWHFull AND NOT PE0 AND tDispCool.Q;

// N7 — conveyor
ConvMotor := Run;

// N8 — machining cell
IF Run AND MachStep = 0 AND PE1 THEN MachStep := 1; END_IF;
tMach(IN := MachStep = 1 AND Run, PT := T#2S);
GateMach := MachStep = 1 AND Run;
Drill    := MachStep = 1 AND Run;
IF tMach.Q THEN MachStep := 2; END_IF;
IF MachStep = 2 AND NOT PE1 THEN MachStep := 0; END_IF;

// N9 — assembly cell
IF Run AND AsmStep = 0 AND PE2 THEN AsmStep := 1; END_IF;
tAsm(IN := AsmStep = 1 AND Run, PT := T#2S);
GateAsm := AsmStep = 1 AND Run;
Press   := AsmStep = 1 AND Run;
IF tAsm.Q THEN AsmStep := 2; END_IF;
IF AsmStep = 2 AND NOT PE2 THEN AsmStep := 0; END_IF;

// N10 — inspection: compare color sensor against recipe, pass or reject
IF Run AND InspStep = 0 AND PE3 THEN InspStep := 1; END_IF;
tInsp(IN := InspStep = 1 AND Run, PT := T#1S);
GateInsp := (InspStep = 1 OR InspStep = 2) AND Run;
IF tInsp.Q THEN
    IF (Recipe = 1 AND ColBlue) OR (Recipe = 2 AND ColGreen) OR (Recipe = 3 AND ColMetal)
    THEN InspStep := 3; ELSE InspStep := 2; END_IF;
END_IF;
tPush(IN := InspStep = 2 AND Run, PT := T#600MS);
Pusher := InspStep = 2 AND Run;
IF tPush.Q THEN CntRejected := CntRejected + 1; InspStep := 4; END_IF;
IF (InspStep = 3 OR InspStep = 4) AND NOT PE3 THEN InspStep := 0; END_IF;

// N11 — stacker crane: store while a part waits at PE4 and a slot is free
IF Run AND CraneStep = 0 AND PE4 AND SlotsUsed < 12 THEN CraneStep := 1; END_IF;
tStore(IN := CraneStep = 1 AND Run, PT := T#1500MS);
Crane := CraneStep = 1 AND Run;
IF tStore.Q THEN CraneStep := 2; CntGood := CntGood + 1; SlotsUsed := SlotsUsed + 1; END_IF;
IF CraneStep = 2 AND NOT PE4 THEN CraneStep := 0; END_IF;  // output falls, part slotted, wait for PE4 to clear

// N12 — jam detection: any photoeye blocked longer than 15 s
tJam[0](IN := PE0, PT := T#15S); tJam[1](IN := PE1, PT := T#15S);
tJam[2](IN := PE2, PT := T#15S); tJam[3](IN := PE3, PT := T#15S);
tJam[4](IN := PE4, PT := T#15S);
IF tJam[0].Q OR tJam[1].Q OR tJam[2].Q OR tJam[3].Q OR tJam[4].Q THEN AlmJam := TRUE; END_IF;

// N13 — stack light + buzzer (Blink is a 2 Hz clock bit)
LampRed    := (AlmEStop OR AlmJam) AND Blink;
LampYellow := NOT (AlmEStop OR AlmJam) AND (AlmLowLvl OR AlmWHFull OR NOT Run);
LampGreen  := Run AND NOT AlmEStop AND NOT AlmJam AND NOT AlmLowLvl AND NOT AlmWHFull;
Buzzer     := (AlmEStop OR AlmJam) AND Blink;

END_PROGRAM
