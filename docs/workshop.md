# Workshop (0.9.7)

Rail tokens are fictional in-game rewards (◈ PL, ◈ GB, ◈ US), not real money.
Each country retains its own existing integer balance and purchases. Route rewards
are 15–25 tokens based on the best eligible score and route tier, plus five
tokens for each newly earned star. Replays pay only the improvement. The
existing save migration and historical purchase prices are unchanged. Tokens
cannot be purchased, withdrawn, or exchanged between countries.

Purchased upgrades apply to every locomotive in the current country, including
newly unlocked models. The highest purchased rank is snapshotted at the next
attempt; no mounting, slots or activation buttons are needed. The in-game
workshop panel only shows availability and remaining charges. Old equipment
metadata remains in the canonical save for backward compatibility.

| Upgrade | Rank 1 / 2 / 3 costs (incremental tokens) | Rank effects |
|---|---:|---|
| Precision switching | 45 / 90 / 150 | +1 / 2 / 3 points (10 / 20 / 30% of base tile points) for each train's first correct traversal of a switch. |
| Automatic signalman | 65 / 125 / 200 | 1 / 2 / 3 automatic corrections just before train entry; respects the chosen route, occupancy and earlier trains' plan. |
| Emergency brake | 55 / 105 / 175 | 1 / 2 / 3 automatic three-second stops before an occupied or disconnected track when other protection will not resolve it; one charge per encounter; other trains keep moving. |
| Warning signal | 40 / 80 / 140 | Once per route, automatically highlights existing errors in the next 2 / 4 / 6 planned tiles of an approaching train for four game seconds. |
| Extra preparation time | 40 / 75 / 125 | +3 / 6 / 10 seconds countdown. |
| Undo track turn | 45 / 90 / 150 | 1 / 2 / 3 automatic restores of the last incorrect manual turn at approach, only when its previous alignment was correct and no train entered it since. |
| Safety shield | 65 / 125 / 200 | 1 / 2 / 3 automatic stops before an actual, fixable, disconnected upcoming tile; resumes after repair and clearance. Not protection against collisions, wrong-station/board-edge exits or closed bridges. |
| Freight bonus | 55 / 105 / 175 | +10 / 20 / 30% of base tile points for each cargo train that reaches its assigned station in Port or West Pomerania. Every locomotive can carry cargo. |
| Perfect run | 50 / 100 / 170 | +10 / 20 / 30% of base route score after winning with three stars without triggering a limited assist. Does not multiply other workshop bonuses. |

Charges are consumed only when an automatic effect applies and reset on retry.
Automatic track corrections spend neither a player move nor a hint. Optional
detour choices remain available: at a detour or key-loop endpoint, a connected switch is left in the player’s chosen position, including when taking another lap. Signalman and undo still repair invalid connections and other genuine alignment errors. Warning does not treat a connected route choice as an error. No occupied tile is modified; no physics is
rewound. A stopped train can still block other trains and time continues. Only
offline campaign and classic free play use these effects; online challenges,
training and Tourist mode retain their current rules and no workshop bonuses.

A loss never awards tokens or writes a campaign record. Existing saves,
historic purchases, scores and cloud backup formats are preserved.
