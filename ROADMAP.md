# Roadmap: Zwrotnica / Switchyard
First ship the existing puzzle as a standalone offline Android app, Polish and
English. Do not mix the following future features into that initial port.

1. **Campaigns.** Themed sets of boards with their own progression (mountains,
   city, port); introduce new track or signalling mechanics gradually.
2. **Daily challenge.** All players receive the same deterministic, versioned
   board; compare best scores and reward returning without punitive streaks.
3. **Leaderboards.** Friends and global seasonal standings, with server-side
   score validation, pseudonyms, optional participation and abuse controls.
4. **Online play.** Begin with asynchronous head-to-head challenges: the same
   board, difficulty and scoring rules, then compare results and offer rematches.
   Later explore cooperative play on separate sections of one railway network.
5. **Unlockables and variety.** Earn locomotives, scenery and achievement badges
   by solving routes and creative detours; no need for artificial grind.

Keep the deterministic game engine separate from future online services. The
shape of scoring data, player identities, privacy and moderation should be
designed before adding a competitive backend.
