# Smart Roster Management System
Browser app to plan, generate, validate and edit monthly rosters across brands, processes and pods.

## Run and deploy
No build step, no keys (so no .env). Open `index.html`, or push to GitHub and enable Settings → Pages → Deploy from branch → main / root.

## Architecture
- `scheduler.js`: pure functions (data + month → daily status, coverage, issues).
- `index.html`: views, editing, CSV export. Data is stored in the browser's localStorage.

## Sample data and assumptions
31 employees (25 owners + 6 relievers), some owning two brands, 5 pods, 25 brands (20 single-owner, 5 shared), processes CS/ACC/NDR.
- Day and Night shifts cannot be mixed on one date; an employee handles at most 6 process slots per day.
- Maximum 6 consecutive working days.
- CS calendar varies by brand; ACC and NDR are off on Sundays and holidays.
- Weekly off is a preference; coverage can override it. Leave, comp-off and manual edits are never overridden.

## How I think
1. **Model:** employees belong to pods (with a lead); brands have process rules (calendar, min, per-weekday min); assignments link brand + process + employee, so one-to-many works both ways.
2. **Generation:** day by day: apply leave, manual edits, holidays and weekly offs; count assigned owners; fill shortages with a working backup (same pod first, then relievers), then call someone in from a weekly off. Whatever is still short is a hard conflict. It is a greedy heuristic, not an optimiser.
3. **Single vs shared brands:** same logic. A single-owner brand has no co-owner, so it depends on backups; shared brands use co-owners first.
4. **Sole owner unavailable:** a backup covers all that brand's due processes where capacity allows and this is logged; otherwise a hard conflict shows the reason and possible actions.
5. **Conflicts:** hard (coverage, capacity, consecutive days) blocks publishing; soft (weekly off overridden) and info (backup cover) are shown for review.
6. **Automated vs human:** drafting, cover and validation are automated. Leave, overrides, rules and publishing stay with the manager because they need context.
7. **At double scale:** move to Postgres/Supabase with roles and audit history, add brand-skill mapping for backups, run generation server-side, and use a constraint solver (OR-Tools CP-SAT).
8. **One more week:** skill-based backups, fairer weekly-off and call-in distribution across months (streaks currently reset each month), automated tests, approval workflow.

## Known limitations
Single user (no login or shared database), no clock-time shifts, no skill matching for backups.
