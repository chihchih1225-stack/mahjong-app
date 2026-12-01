# V202 account avatar preview

Base: V201 production, `24b33624c340402a2223474c050ef0784775d042`. This branch is for a Vercel preview, not production promotion.

- An account without a saved avatar gets a skippable selector the first time it reaches the home screen in a sign-in session. Personal statistics always offers an edit entry.
- Only an explicit save for the current account sends a PNG to the existing PocketBase `users.avatar` field. The other app write paths, scoring, room ACLs and historical records are unchanged.
- Same-origin Vercel preview saves a temporary example in the current tab without a PocketBase mutation. Directly opening the editor lets users try the art without an account or a save button.
- Room profiles use the existing member relation and rendering keeps initials when an image is unavailable. The score and viewer boards do not infer user identity from a guest nickname. The existing PocketBase access rules can suppress other members' avatars, in which case the player name remains visible as before.
- The chooser exposes 24 animals and no human styles. The same eleven existing animal IDs and artworks are retained. The thirteen added 3D plush characters are tiger, elephant, koala, lion, sheep, dragon, mouse, monkey, Malayan tapir, anteater, sloth, parrot and hedgehog. Fifteen backgrounds, including Moonlit Bamboo, and expression selection remain available, including the original painted pony cry. The animal controls do not request any unused human art.
- Previously uploaded avatars are not overwritten. Someone reopening an old human look sees the default animal in the chooser and can explicitly select and save a new look. Previously saved animal looks restore their species, background and expression.
- Local browser check runs on synthetic account, room and match records. Run `node .github/tests/account-avatar-check.cjs` with Playwright browsers installed. `MAHJONG_CHROMIUM_EXECUTABLE` can select an available Chromium binary. The suite uses WebKit when installed.
- Actual production upload and cross-account PocketBase read rules were not exercised. No production DB or deployment changes are part of this preview.
- The browser check renders every animal and its expressions, saves each look in preview, and checks the same account photo URL and unchanged balances on the recorder's score table, spectator live view and spectator projection. Guests and players without a selected avatar retain their names and normal card layout.

- V202.1 removes the homepage cover card so Personal Stats is first. The six-animal image remains the PWA icon and its shareable URL is unchanged.
