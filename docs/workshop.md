# Workshop (0.7 design)

Gold belongs to the existing local campaign save for each country independently.
A first clear earns 20 gold plus 5 gold for each of its stars. Replaying a
route only earns the difference between the new and previous best star count;
higher points, lower stars, retries, losses, free play, training and ranked
matches earn no gold. Old campaign results count immediately. Completing all
24 routes with three stars earns at most 840 gold per country. No purchase with
real money, no cross-country exchange, no leaderboard impact.

Each unlocked locomotive or legacy skin has its own permanent upgrades and
equipment. Up to three upgrades are equipped at a time; the first rank is
equipped automatically if a slot is free. The next attempt snapshots the
loadout so buying or selecting another model during a running attempt cannot
change its physics. Equip/unequip is free and does not refund gold.

| Upgrade | Rank 1 / 2 / 3 costs (incremental) | Rank effects |
|---|---:|---|
| Precision switching | 20 / 35 / 55 | +1 / 2 / 3 points (10 / 20 / 30% of base tile points) for each train's first correct traversal of a switch |
| Automatic signalman | 35 / 55 / 80 | 1 / 2 / 3 actions each attempt; select train and request the nearest misaligned switch; refuses occupied switches and switches still needed by an earlier train |
| Emergency brake | 30 / 45 / 65 | 1 / 2 / 3 actions each attempt; selected train stops immediately for 3 simulated seconds, retains track occupancy; other trains do not stop and may collide if sent into its block |
| Warning signal | 20 / 35 / 50 | one action each attempt, highlights misaligned tiles within the next 2 / 4 / 6 planned tiles for 4 game seconds |
| Extra preparation time | 15 / 30 / 45 | +3 / 6 / 10 seconds countdown |

The dispatcher controls are non-modal: time continues while choosing train A,
B or C. The ability charge is consumed only when a valid action is applied,
and is reset on retry. Speed-up multiplies simulated seconds as usual. The
automatic signalman counts as a rotation but does not spend a normal hint.
The correct switch bonus is deduplicated by train and tile, even in a loop.
Only offline campaign and classic free play use these effects; online
challenges retain original board, timer, score, actions and replay protocol.
Training remains an unmodified sandbox.

Future mechanics, deliberately not included until their semantics are tested:
undo (only most recent legal, unoccupied tile turn; never rewind a moving
train), safety shield (requires conservative collision-aware block
reservation), freight delivery bonus (requires actual cargo objective, not
just the cosmetic model), and perfect-run bonus (requires a clear measure of
routing mistakes). Do not advertise them as available in this build.
