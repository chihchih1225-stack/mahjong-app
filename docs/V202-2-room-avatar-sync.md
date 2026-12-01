# V202.2 room avatar sync

Base is the deployed V202.1 commit `35bc30d7a4cc79381dd2bece1db21d3d72a47adc`.
The repository's main branch is not the V202.1 deployment source.

The existing users View rule stays `id = @request.auth.id`. The old room roster used
`expand=user`, which cannot read another member's auth record. The new read-only
PocketBase route `GET /api/mahjong/rooms/{roomId}/avatars` checks an actual
room membership and returns only each room member's ID and current avatar filename.
It does not change account rules, account data, scoring, history, or assets.
The roster loads it when entering or refreshing the room and the same verified
portraits are available to scoring, live viewing and projection. If the endpoint
is not installed or unavailable, room membership and initials still display.

## Isolated verification

- Run `MAHJONG_TEST_POCKETBASE=/path/to/pocketbase node .github/tests/room-avatar-pocketbase.cjs`.
  It creates an ephemeral loopback instance, signs in two members and an outsider,
  uploads fixture avatars, checks both directions, refreshes after a replacement,
  checks the image response, and checks denied outsider, anonymous and former
  member requests. It does not connect to the production hostname.
- Run `node .github/tests/account-avatar-check.cjs` with Playwright to check
  rendering and fallback on the roster, scoring, live and projection surfaces.

## Release after approval

Deploy `pocketbase/pb_hooks/202_room_avatar_sync.pb.js` with the existing
PocketBase JavaScript hooks on NAS, preserving all existing hooks and checking
the running PocketBase version. No database migration or ACL change is required.
First verify the route on the intended environment, then release the matching
frontend. Vercel alone cannot activate a PocketBase hook or demonstrate the live
cross-account fix before a matching backend is installed. A Vercel preview
therefore only validates the front-end deployment if it points at production
PocketBase before the hook is installed. Rollback is removing just the new hook
and restoring the previous frontend deployment.
