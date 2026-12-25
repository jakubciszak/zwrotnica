# Campaign economy
Points are the sum of unique track tiles per train, station/bridge bonuses,
move efficiency, original planning seconds and optional workshop bonuses.
Workshop bonuses still appear in the record but cannot multiply the currency
award. For conversion to game currency, the time component is normalized to
the same fraction of the normal planning budget (the easy countdown is longer).
The route benchmark scales with board width, train count, planning budget and
the availability of detours/bridges. The bounded performance award is
15–25 currency units per completed route, plus 5 per best star (20–40 total).
A repeat earns only an improvement in the previous route award or best stars;
a lower score or identical reward earns no more currency. A prior save's 20
units per route and paid upgrades remain intact. Training and online play
grant no campaign currency. Countries are separate and have no real-money
purchases. The historical prices and existing locomotive/outfit milestone
unlocks stay unchanged. Shorter UK/US campaigns emphasize a preferred loadout
rather than buying every improvement; the longer Polish campaign allows more
collection and workshop progression. All upgrades automatically apply to every locomotive in the country at their strongest purchased rank; no mounting slots.

Calibration: deterministic simulations of all 136 legacy-seed route layouts
(illustrative score scenarios, not measured player telemetry). A relaxed
one-star finish with no remaining time and twice the move target yields about
1901/513/512 units across the Polish/British/US campaigns respectively. A
three-star finish with the move target, half the normal countdown, and detour
when available yields approximately 3213/870/868; an excellent scenario gives
3370/914/910. Actual totals depend on board, driven route and play. The cheap
first ranks cost 40–65, subsequent 75–125 and 125–200; a good introductory
route yields about 34. This retains meaningful early purchases after two
routes and makes higher ranks progressively harder instead of paying all
record points out directly.

Offline star grades are independent of the currency calculation: after a
successful finish, one star is guaranteed, two require 75%, and three require
90% of the ideal authored-route score on that exact board and difficulty.
The reference evaluates every mission-valid designed path combination, counts
minimum bidirectional rotations (including timed switch changes), unique
tiles per train, station/bridge and correct operation bonuses, and assumes
the full original countdown remains at departure. Decoy tracks can permit
unintended paths, so the reference is not asserted to be an exhaustive
mathematical maximum. Scores above it still earn three stars. Workshop point
bonuses are excluded from both the reference and grading score; classic and practice use the
same score grade, but practice never saves progress. Online star rules and score replay stay unchanged. Historic
stars, unlocks and rewards are never reduced.

## Tourist mode (offline)
Tourist is a separate, local sightseeing itinerary in each country. All
regions are available immediately, but stages within each region (and
classic levels) unlock sequentially. Tourist records and stars are personal
and never enter standard campaign achievements, the wallet, collection or
cloud backups. Existing locomotive selection is cosmetic; workshop powers
are disabled in Tourist. The first visit stores the same normal campaign
layout identity in a separate ledger, preserving deterministic Tourist
replays even if a normal cloud recovery changes its seed. Training still
writes no records. No countdown or time bonus applies; the designed-route
reference also has zero time points. Correct track changes, operation
completion, station/bridge bonuses and first-visit scoring remain unchanged.
Each train is launched manually with safe entrance clearance and spacing.
Independent unlimited stop/resume controls retain track occupancy, so other
trains may still collide if released into a blocked route. Correct operation
procedures remain required; crossing deadlines do not punish deliberate
stops, although closing gates at an incorrect position still loses that
bonus. Switching modes preserves both saved itineraries and restarts the
current route or returns to a valid frontier. The online catalog and
replay protocol do not include Tourist.
