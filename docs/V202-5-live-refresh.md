# V202.5 live refresh and water levels

Based on production 38c8ee21e795a1f8418a8bea73a61ac8b2ffacf0.

- The floating refresh on the live page reads the current table in place,
  rather than calling the scorer renderer. Automatic and manual live reads
  do not race. Temporary read errors keep the last visible snapshot.
- The portrait viewer and projection share the original four water-level seat
  cards without enabling scoring actions. Water is red when ahead, green when
  behind, and neutral at zero. Height, ledger, chat and scoring are unchanged.
- The projection browser suite covers manual refresh, scroll continuity,
  temporary failure, read-only cards and the water colors on mobile.
