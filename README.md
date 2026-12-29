# fat 2 fit

A phone workout app for Edge Fitness. Logan and Layton share one plan: three short full-body machine workouts and an optional easy-cardio day. Each lifter has their own weekly weight picks, log, and streak.

Live site: https://gym.loganclark.vip/

Run the plan tests with `node --test`. If the three-day plan needs to be turned off, set `THREE_DAY` to `false` in `index.html` rather than deploying a version that cannot read already-saved Day C workouts.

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

The coach is called **Luffy** in the app and in his system prompt; the code still says `coach`.
Off by default. Plan > Settings has the switch plus fields for the server address (blank uses OpenRouter), model and key. The key stays on that phone, so use a separate OpenRouter key with a low credit limit. Pick a model that supports tools if you want the lookups below.

The system prompt holds only coaching and safety rules. Coach can talk about everyday food and well-studied supplements, following American Academy of Pediatrics guidance for teens; it won't recommend stimulants, hormones or creatine, or give doses, calorie targets or weight-loss plans. With every message the app adds live data built from the same plan and log the screens use: today's sets, reps, weights and ratings, the lifter's plan, this week's weight picks and recent workouts. The model can also ask for two read-only lookups, which run on the phone: form cues for a machine, and that lifter's history on a machine. The coach can't change anything.

OpenRouter requests ask for providers that don't collect prompts (`data_collection: "deny"`). The lifter's name isn't sent.

Once the switch is on and the key and model are filled in, a coach avatar (`icons/coach-avatar.png`) sits at the bottom right on every page but the Luffy tab. It opens the latest chat in a bubble; the X, a tap outside or Escape closes it. Each lifter can turn the avatar off on the Coach page; it's on by default.

**Luffy's personality** is a switch on the same page, on by default and saved per lifter. On, the prompt adds `LUFFY_VOICE`; off, it adds the plain `PLAIN_VOICE`. The coaching and safety rules are the same either way, and he drops the act for pain, injuries and other serious topics.

**New chat** starts fresh and keeps the old conversation under **Past chats**, where it can be reopened, continued or deleted. The last 30 chats are saved per lifter on that phone only; they aren't synced or in the backup file. Coach sends the new question, up to three previous exchanges, and the live data. Replies are capped at 300 tokens.

Any other OpenAI-style address works too, including a Hermes agent (`API_SERVER_ENABLED=true`, `API_SERVER_KEY`, `API_SERVER_CORS_ORIGINS=https://gym.loganclark.vip`), with live data but without the lookups.

## Adding a lifter
Add the name to `LIFTERS` in `index.html`.
