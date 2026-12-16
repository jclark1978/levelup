// levelup-sync: stores each lifter's workouts and settings in D1 so a lost phone doesn't lose the log
// and so Dad (or Claude, through the Cloudflare connector) can see progress.
// Routes:  GET /api/<lifter>  -> all records for that lifter
//          PUT /api/<lifter>  -> body {records:[{kind,id,updatedAt,data}]}; newer updatedAt wins
// Auth: X-Sync-Key header must equal the SYNC_KEY secret (sha256 of "levelup-sync:" + site password).
const ORIGINS = ["https://gym.loganclark.vip", "https://jclark1978.github.io", "http://localhost:8765"];
const LIFTERS = ["logan", "layton"];
const KINDS = ["workouts", "settings"];
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const MAX_RECORDS = 50;
const MAX_BYTES = 64 * 1024;

function same(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
      "Access-Control-Allow-Methods": "GET,PUT,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,X-Sync-Key",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    };
    const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    const parts = new URL(req.url).pathname.split("/").filter(Boolean);
    if (parts[0] !== "api") return json({ ok: true, app: "levelup-sync" });
    if (!same(req.headers.get("X-Sync-Key") || "", env.SYNC_KEY || "")) return json({ error: "unauthorized" }, 401);
    const lifter = (parts[1] || "").toLowerCase();
    if (parts.length !== 2 || !LIFTERS.includes(lifter)) return json({ error: "not found" }, 404);

    if (req.method === "GET") {
      const { results } = await env.DB.prepare("SELECT kind, id, data, updated_at FROM records WHERE lifter = ?").bind(lifter).all();
      return json({ records: results.map(r => ({ kind: r.kind, id: r.id, updatedAt: r.updated_at, data: JSON.parse(r.data) })) });
    }

    if (req.method === "PUT") {
      let body;
      try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
      const recs = Array.isArray(body && body.records) ? body.records : null;
      if (!recs || !recs.length || recs.length > MAX_RECORDS) return json({ error: "send 1 to " + MAX_RECORDS + " records" }, 400);
      const now = Date.now();
      const stmts = [];
      for (const r of recs) {
        if (!r || !KINDS.includes(r.kind) || !ID_RE.test(String(r.id)) || typeof r.data !== "object" || r.data === null) return json({ error: "bad record" }, 400);
        const data = JSON.stringify(r.data);
        if (data.length > MAX_BYTES) return json({ error: "record too large" }, 413);
        const ts = Number.isFinite(+r.updatedAt) ? Math.max(0, Math.floor(+r.updatedAt)) : now;
        stmts.push(env.DB.prepare(
          `INSERT INTO records (lifter, kind, id, data, updated_at, received_at) VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (lifter, kind, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, received_at = excluded.received_at
           WHERE excluded.updated_at >= records.updated_at`
        ).bind(lifter, r.kind, String(r.id), data, ts, now));
      }
      await env.DB.batch(stmts);
      return json({ ok: true, saved: stmts.length });
    }
    return json({ error: "method not allowed" }, 405);
  },
};
