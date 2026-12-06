# V202.4 growth and radar fix

Production base: 99299e5577e3232757316899fb3473d71faa6ddc. Keeps the existing practice release.

- Member radar and personal statistics now share the same filtered records and
  player, without reading the decorative avatar initial as part of the name.
- XP is derived from loaded official archived games under one rule set, including
  old games. No persistence, database migration or historical game edits.
  Practice games are excluded. Unknown detail is not guessed. Recorder credit
  uses the recorded seat/name, not the account that imported a settlement.
- Each 100 XP advances one level; each game is capped at 90. The rules and
  old/new level comparison are shown in the member card, and the settlement
  shows the itemized XP. Level ranking uses total XP.
- Browser and scoring-model checks use synthetic records only. Actual old/new
  figures are calculated from the signed-in member's authorized loaded history.
