# Alarm table

| Code | Name          | Trigger                          | Class   | Line response                          | Reset            |
|------|---------------|----------------------------------|---------|----------------------------------------|------------------|
| A1   | Tank level low| TankLevel < 20 %                 | Warning | Dispensing inhibited, yellow lamp      | Auto (level ok)  |
| A2   | Product jam   | Any PE0–PE4 ON > 15 s            | Critical| Run latch drops, red lamp + buzzer     | Manual (RESET)   |
| A3   | Warehouse full| SlotsUsed = 12                   | Warning | Dispensing inhibited, yellow lamp      | UNLOAD button    |
| A4   | Emergency stop| E-stop chain open (%I0.2 = 0)    | Critical| All motion + fill valve off, latched   | Release + RESET  |

Stack light truth table:

| Green | Yellow | Red (flashing) | Meaning                        |
|-------|--------|----------------|--------------------------------|
| ON    | off    | off            | Running, no warnings           |
| off   | ON     | off            | Stopped, or warning A1/A3      |
| off   | off    | ON             | Critical fault A2/A4 (+ buzzer)|
