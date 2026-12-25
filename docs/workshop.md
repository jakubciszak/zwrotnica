# Workshop (0.7 design)

Gold belongs to the existing local campaign save for each country independently.
A first clear earns 20 gold plus 5 gold for each of its stars. Replaying a
route only earns the difference between the new and previous best star count;
higher points, lower stars, retries, losses, free play, training and ranked
matches earn no gold. Old campaign results count immediately. Completing all
88 Polish routes with three stars earns at most 3,080 gold in Poland; each 24-route UK/US campaign earns at most 840 gold. No purchase with
real money, no cross-country exchange, no leaderboard impact.

All purchased upgrades are automatically available on every locomotive in the
current country, including newly unlocked models. Each upgrade contributes
only its highest purchased rank. No mounting or slot limits apply. The next
attempt snapshots the active ranks, so buying or selecting another model
during a running attempt cannot change its physics. Old equipment metadata
remains in the canonical v3 save for backward compatibility but is ignored by
the current client.

| Upgrade | Rank 1 / 2 / 3 costs (incremental) | Rank effects |
|---|---:|---|
| Precision switching | 20 / 35 / 55 | +1 / 2 / 3 points (10 / 20 / 30% of base tile points) for each train's first correct traversal of a switch |
| Automatic signalman | 35 / 55 / 80 | 1 / 2 / 3 actions each attempt; select train and request the nearest misaligned switch; refuses occupied switches and switches still needed by an earlier train |
| Emergency brake | 30 / 45 / 65 | 1 / 2 / 3 actions each attempt; selected train stops immediately for 3 simulated seconds, retains track occupancy; other trains do not stop and may collide if sent into its block |
| Warning signal | 20 / 35 / 50 | one action each attempt, highlights misaligned tiles within the next 2 / 4 / 6 planned tiles for 4 game seconds |
| Extra preparation time | 15 / 30 / 45 | +3 / 6 / 10 seconds countdown |
| Undo track turn | 20 / 35 / 55 | 1 / 2 / 3 uses; only the last manual turn; refused if another train entered the tile since, the tile is occupied or another action replaced the turn. Counts as a movement, never rewinds physics. |
| Safety shield | 35 / 55 / 80 | 1 / 2 / 3 automatic stops before an actual, fixable, disconnected upcoming tile. Other trains move, previous blocks remain occupied, and the stopped train resumes only when it can enter that tile. Does not avert collisions, wrong-station/board-edge exits or closed bridges. |
| Freight bonus | 25 / 40 / 65 | +10 / 20 / 30% of base tile points for each cargo train that reaches its assigned station in either dispatcher port campaign (Port or West Pomerania). Every locomotive can carry cargo on these routes; manifest appears in game HUD, no cargo created in other modes. |
| Perfect run | 25 / 45 / 65 | +10 / 20 / 30% of base route score after winning with three stars and no manual ability or shield use. Does not multiply other workshop bonuses. |

The dispatcher controls are non-modal: time continues while choosing train A,
B or C. The ability charge is consumed only when a valid action is applied,
and is reset on retry. Speed-up multiplies simulated seconds as usual. The
automatic signalman counts as a rotation but does not spend a normal hint.
The correct switch bonus is deduplicated by train and tile, even in a loop.
Only offline campaign and classic free play use these effects; online
challenges retain original board, timer, score, actions and replay protocol.
Training remains an unmodified sandbox.

Undo does not permit rewinding trains or occupied tiles. The safety shield
does not make collisions impossible, and a stopped train may still block
other trains. The cargo manifest is tied to successful delivery to the train's
assigned station, not an arbitrary locomotive power multiplier. A loss never
writes a record or gold even if one of several portions had already arrived.
