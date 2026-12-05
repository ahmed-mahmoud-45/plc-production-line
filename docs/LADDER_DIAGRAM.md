# Ladder listing — key networks (ASCII)

The simulation executes the Structured Text program (logic.st); this listing is
the same logic drawn as ladder for the report. Contacts: —| |— NO, —|/|— NC.

## N3 — Start/stop seal-in

```
     StartBtn      StopBtn    EStopOK    AlmEStop   AlmJam       Run
  ----| |------------|/|---------| |--------|/--------|/----------( )----
        |                                                          |
     Run|                                                          |
  ----| |-----------------------------------------------------------
```

## N4 — Tank fill, hysteresis

```
     LSL(20%)                        LSH(95%)      AlmEStop    FillValve
  ----| |------------------------------|/------------|/----------( )----
        |                                                        |
     Filling                                                     |
  ----| |---------------------------------------------------------
```

## N8 — Machining cell

```
     Run         MachStep=0    PE1
  ----| |-----------| |----------| |--------[ MOV 1 -> MachStep ]

     MachStep=1   Run
  ----| |-----------| |----------( GateMach )
  ----| |-----------| |----------( Drill )
  ----| |-----------| |--------[ TON T1, 2s ]---( T1.Q -> MachStep=2 )
```

## N10 — Inspection and reject

```
     InspStep=1   Run
  ----| |-----------| |--------[ TON T3, 1s ]---+
                                                | color = recipe -> InspStep=3 (pass)
                                                | color <> recipe -> InspStep=2 (reject)

     InspStep=2   Run
  ----| |-----------| |----------( Pusher )
  ----| |-----------| |--------[ TON T4, 0.6s ]---[ CTU CntRejected ]---( InspStep=4 )
```

## N11 — Stacker crane

```
     Run         CraneStep=0   PE4         SlotsUsed<12
  ----| |-----------| |----------| |-----------| |-------[ MOV 1 -> CraneStep ]

     CraneStep=1  Run
  ----| |-----------| |----------( Crane )
  ----| |-----------| |--------[ TON T5, 1.5s ]---[ CTU CntGood, SlotsUsed+1 ]
```

## N12 — Jam detection (one rung per photoeye, PE0 shown)

```
     PE0
  ----| |----------------------[ TON, 15s ]---( AlmJam, latch )
```
