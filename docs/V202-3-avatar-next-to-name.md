# V202.3 player avatar placement
Builds on deployed V202.2 (d720fc86ff4eb9414575e9990a1a7fa100f69a50).
No PocketBase changes, account permission changes, or new artwork.

Use compact circular avatars beside player names in the player picker, random
and manual seat assignment, dealer and recorder selection, score and payment
UI, live viewing, projection, live cashflow, room champion, rankings, badges
and member statistics. Existing room member rows keep their portrait and size.
Native select options remain text; the selected portrait sits beside the field.
The historic cashflow table and SVG labels are unchanged.

Missing, ambiguous, out-of-room, guest, or broken-image portraits fall back to
a nickname initial. The browser reconciles initially rendered names after the
current room's membership/portrait request completes; avatar lookup still uses
the existing room-scoped permissions and only the matching active room.

Regression: run `node .github/tests/account-avatar-check.cjs` with Playwright.
