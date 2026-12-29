# fat 2 fit

A phone workout app for Edge Fitness. Logan has three short full-body machine workouts and an optional easy-cardio day. Layton keeps his two-day machine plan and original bonus. Each lifter has their own weekly weight picks, log, and streak.

Live site: https://gym.loganclark.vip/

Run the plan tests with `node --test`. If the three-day plan needs to be turned off, set `LOGAN_THREE_DAY` to `false` in `index.html` rather than deploying a version that cannot read already-saved Day C workouts.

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
Each save goes to the phone first, then syncs to a Cloudflare Worker (`levelup-sync`, code in `worker/worker.js`) backed by a D1 database named `levelup`. Picking your name on a new phone pulls your log back down. If the phone is offline, changes wait and sync later. **Plan > Settings > Download backup** is extra insurance.

The worker checks an `X-Sync-Key` header against its `SYNC_KEY` secret, which is the SHA-256 of `levelup-sync:` plus the site password. **If you change the password, update `SYNC_KEY` too**, or syncing stops:

```
echo -n 'levelup-sync:newpassword' | shasum -a 256
```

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
Off by default. Plan > Settings has the switch plus fields for a Hermes agent API address, agent name and key. The Hermes profile needs `API_SERVER_ENABLED=true`, `API_SERVER_KEY`, and `API_SERVER_CORS_ORIGINS=https://gym.loganclark.vip`.

**New chat** clears the current conversation without touching workouts or settings. Coach sends the new question, up to three previous exchanges, and the recent workout summary. Replies are capped at 300 tokens.

## Adding a lifter
Add the name to `LIFTERS` in `index.html`.
