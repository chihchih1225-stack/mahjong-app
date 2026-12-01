# V202 account avatar preview

Base: V201 production, `24b33624c340402a2223474c050ef0784775d042`. This branch is for a Vercel preview, not production promotion.

- An account without a saved avatar gets a skippable selector the first time it reaches the home screen in a sign-in session. Personal statistics always offers an edit entry.
- Only an explicit save for the current account sends a PNG to the existing PocketBase `users.avatar` field. The other app write paths, scoring, room ACLs and historical records are unchanged.
- Same-origin Vercel preview saves a temporary example in the current tab without a PocketBase mutation. Directly opening the editor lets users try the art without an account or a save button.
- Room profiles use the existing member relation and rendering keeps initials when an image is unavailable. The score and viewer boards do not infer user identity from a guest nickname. The existing PocketBase access rules can suppress other members' avatars, in which case the player name remains visible as before.
- The three approved "嚎啕大哭" illustrations are the short-haired man, straight long-haired woman and pony. All nine women’s hairstyles now have "嚎啕大哭". The eight alternate cuts blend the approved expression into the original face while retaining their hair and silhouette. Other unillustrated male and animal combinations retain "委屈臉".
- Local browser check runs on synthetic account, room and match records. Run `node .github/tests/account-avatar-check.cjs` with Playwright browsers installed. `MAHJONG_CHROMIUM_EXECUTABLE` can select an available Chromium binary. The suite uses WebKit when installed.
- Actual production upload and cross-account PocketBase read rules were not exercised. No production DB or deployment changes are part of this preview.
- The straight, twin-braid and half-up long hairstyles needed front locks beyond the source sheet/teal shoulder boundary. The compositor extends and tapers those locks using the source pixels, over the fixed hoodie. Original WebP assets, other hairstyles and the approved cry drawings are unchanged.
- The offline avatar check exercises all 18 hairstyle choices, both thumbnail sizes, the preview PNG in personal stats, and the three repaired hairstyles across all expressions with default and tinted colours. Room, scoring, live and projection use the same saved image path and are checked with synthetic accounts.
- The last three men’s haircuts use a slightly raised hoodie, with the original front rim covering their uneven neck-to-collar seam. Automated checks cover each expression, and the avatar fixture saves all nine women’s cry looks without a database write.
- Padded, lowered rear hood and a raised front rim for women separate the neck from the loose strands. The compositor rejects the old teal sweater edge before tinting and preserves the foreground locks above the collar. The approved straight-hair crying illustration remains pixel-identical.
- Replaced the overlapping French bob and slicked-back cut with the pixie and tied topknot. Both added atlases have all six base expressions, and there are still nine cuts per gender. The other hairstyle slot IDs and options are unchanged.
