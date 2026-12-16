# Logan & Layton's Level Up

A phone workout app for a two-day-a-week machine plan at Edge Fitness. Each lifter picks their name when they open it, gets their own weekly weight picks and streak, and their log is saved on their own phone.

Live site: https://jclark1978.github.io/levelup/

## Install on a phone
- **iPhone (Safari):** open the site, tap Share, then **Add to Home Screen**. Open it from the home screen icon from then on. Safari can clear data for sites you only visit in the browser, so the home screen app is the safe way to keep the log.
- **Android (Chrome):** open the site, tap the menu, then **Install app** or **Add to Home screen**.

## Password
The password screen only keeps strangers out of the app. It is not real security: the check runs in the browser. To change it, put the SHA-256 of the new password in `PASS_HASH` in `index.html`:

```
echo -n 'newpassword' | shasum -a 256
```

Each phone keeps its own data, so nobody else who opens the site can see or change Logan's or Layton's workouts.

## Where the data lives
Everything is in the phone's browser storage, per lifter. Use **Plan > Settings > Download backup** now and then. **Restore backup** loads it on a new phone.

## Weekly weight picks (optional)
The app picks each week's weights from the last week's log. To set specific weights for a week, edit `picks.json`:

```json
{
  "logan":  { "3": { "weights": { "legpress": 110, "chest": 50 }, "why": { "legpress": "Dad's pick: you crushed it." } } },
  "layton": {}
}
```

Week numbers count from each lifter's start date. Machine keys: legpress, chest, row, shoulder, calf, abs, legext, legcurl, lat, fly, curl, tri.

## Coach chat (hidden)
Off by default. Plan > Settings has the switch plus fields for a Hermes agent API address, agent name and key. The Hermes profile needs `API_SERVER_ENABLED=true`, `API_SERVER_KEY`, and `API_SERVER_CORS_ORIGINS=https://jclark1978.github.io`.

## Adding a lifter
Add the name to `LIFTERS` in `index.html`.
