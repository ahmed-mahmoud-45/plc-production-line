# Sequence of operation

Auto mode after START (seal-in latch M0.0 set, green lamp on):

```
        level < 80%                      PE0 free, cooldown done,
        ┌────────┐    level >= 95%       level ok, WH not full
FV  ON ─────────► FILLING ─────────► FV OFF      DISPENSE ──► part on belt
     ◄───────────                                  │
        refill                                     ▼
                                        PE1 ──► GATE+DRILL 2 s ──► release
                                                  │
                                        PE2 ──► GATE+PRESS 2 s ──► release
                                                  │
                                        PE3 ──► GATE, evaluate 1 s
                                                  │            │
                                          color = recipe   color ≠ recipe
                                                  │            │
                                              release      PUSHER 0.6 s
                                                  │         (CntRejected+1)
                                                  ▼            ▼
                                        PE4 ──► CRANE 1.5 s ──► rack slot
                                        (CntGood+1, SlotsUsed+1)
```

## Cell sequencers

| Step | Machining | Assembly | Inspection | Crane |
|------|-----------|----------|------------|-------|
| 0 | wait PE1 | wait PE2 | wait PE3 | wait PE4 & slot free |
| 1 | gate + drill, T1 2 s | gate + press, T2 2 s | gate, evaluate, T3 1 s | crane run, T5 1.5 s |
| 2 | release, wait PE1 off | release, wait PE2 off | reject: pusher, T4 0.6 s | count, back to 0 |
| 3 | | | pass: release, wait PE3 off | |
| 4 | | | reject exit, wait PE3 off | |

## Stop conditions

- STOP button: run latch drops, motion outputs off, cycles resume after START.
- Warehouse full (A3): dispensing inhibited, yellow lamp; line resumes after UNLOAD.
- Low level (A1, < 20 %): dispensing inhibited, yellow lamp; resumes when refilled.
- Jam (A2, any photoeye blocked > 15 s): latched fault, red lamp + buzzer, line stops until RESET.
- E-stop (A4): latched fault, all motion outputs and fill valve off, requires release + RESET.
