# I/O list — Smart Production Line

Siemens-style addresses so the table can be imported into TIA Portal as a tag table.

## Digital inputs

| Address | Tag        | Device                        | Description                    |
|---------|------------|-------------------------------|--------------------------------|
| %I0.0   | StartBtn   | HMI pushbutton (NO)           | Start command                  |
| %I0.1   | StopBtn    | HMI pushbutton                | Stop command                   |
| %I0.2   | EStopOK    | E-stop mushroom (NC contact)  | TRUE = chain healthy           |
| %I0.3   | PE0        | Photoeye, dispenser exit      | Part left the dispenser        |
| %I0.4   | PE1        | Photoeye, machining           | Part at drill station          |
| %I0.5   | PE2        | Photoeye, assembly            | Part at press station          |
| %I0.6   | PE3        | Photoeye, inspection          | Part at vision station         |
| %I0.7   | PE4        | Photoeye, warehouse           | Part at crane pick position    |
| %I1.0   | LSL        | Level switch, low             | Tank below 20 %                |
| %I1.1   | LSH        | Level switch, high            | Tank at 95 %                   |
| %I1.2   | ColBlue    | Color sensor bit 0            | Part reads blue                |
| %I1.3   | ColGreen   | Color sensor bit 1            | Part reads green               |
| %I1.4   | ColMetal   | Color sensor bit 2            | Part reads metal               |
| %I1.5   | ResetAlm   | HMI pushbutton                | Alarm reset                    |
| %I1.6   | UnloadWH   | HMI pushbutton                | Empty the AS/RS rack           |

## Analog inputs

| Address | Tag       | Device          | Description       |
|---------|-----------|-----------------|-------------------|
| %IW64   | TankLevel | Level transmitter 4–20 mA | 0–100 % |

## Digital outputs

| Address | Tag       | Device                  | Description             |
|---------|-----------|-------------------------|-------------------------|
| %Q0.0   | FillValve | Solenoid valve          | Tank refill             |
| %Q0.1   | Dispenser | Dispense actuator       | Drop one base part      |
| %Q0.2   | ConvMotor | Contactor               | Conveyor run            |
| %Q0.3   | GateMach  | Pneumatic stop gate     | Hold part at drill      |
| %Q0.4   | Drill     | Drill motor             | Machining cycle         |
| %Q0.5   | GateAsm   | Pneumatic stop gate     | Hold part at press      |
| %Q0.6   | Press     | Press cylinder          | Fit lid to base         |
| %Q0.7   | GateInsp  | Pneumatic stop gate     | Hold part at vision     |
| %Q1.0   | Pusher    | Reject pusher cylinder  | Divert bad part to bin  |
| %Q1.1   | Crane     | Stacker crane drive     | Store part in AS/RS     |
| %Q1.2   | LampGreen | Stack light green       | Line running            |
| %Q1.3   | LampYellow| Stack light yellow      | Stopped / warning       |
| %Q1.4   | LampRed   | Stack light red         | Fault (flashing)        |
| %Q1.5   | Buzzer    | Audible alarm           | Fault (flashing)        |

## Memory

| Tag        | Type | Description                        |
|------------|------|------------------------------------|
| %M0.0 Run  | BOOL | Start/stop seal-in latch           |
| %M0.1 Filling | BOOL | Fill hysteresis latch           |
| MachStep / AsmStep / InspStep / CraneStep | INT | Cell sequencers |
| T1–T5      | TON  | Drill, press, inspect, push, store |
| CntGood / CntRejected | INT | Production counters |
| Recipe     | INT  | HMI recipe setpoint (1/2/3)        |
