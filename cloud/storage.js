// Worker-only storage. The signed session supplies the account, never the form.
const encoder = new TextEncoder();
const json = (values, status = 200) =>
  Response.json(values, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
const conflict = () =>
  json({ error: "Another device saved changes. Reload before editing." }, 409);
const invalid = () => json({ error: "Invalid data." }, 400);
const quota = () =>
  json({ error: "Too much data. Export a copy before continuing." }, 413);

export async function readPayload(req, max = 900000) {
  if (!req.body || Number(req.headers.get("Content-Length")) > max) return null;
  let text = "",
    size = 0;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  for await (const chunk of req.body) {
    size += chunk.length;
    if (size > max) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

// A leading FF inside the authenticated payload cannot occur in legacy
// UTF-8 text. A user's old entry may itself look like a JSON array.
export async function seal(key, scope, text, diary = false) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  let payload = encoder.encode(text);
  if (diary) {
    const packed = new Uint8Array(payload.length + 1);
    packed[0] = 255;
    packed.set(payload, 1);
    payload = packed;
  }
  const body = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(scope) },
    key,
    payload,
  );
  const bytes = new Uint8Array(12 + body.byteLength);
  bytes.set(iv);
  bytes.set(new Uint8Array(body), 12);
  return bytes;
}
export async function open(key, scope, row, diary = false) {
  const bytes = new Uint8Array(row.data);
  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: bytes.slice(0, 12),
      additionalData: encoder.encode(scope),
    },
    key,
    bytes.slice(12),
  );
  const bytesOut = new Uint8Array(plain);
  const decoder = new TextDecoder("utf-8", {fatal:true});
  if (!diary) return decoder.decode(bytesOut);
  return bytesOut[0] === 255
    ? JSON.parse(decoder.decode(bytesOut.subarray(1)))
    : [decoder.decode(bytesOut)];
}

export function dataKey(env) {
  return crypto.subtle.importKey(
    "raw",
    Uint8Array.from(atob(env.DATA_KEY), (c) => c.charCodeAt(0)),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
}

// Reserved server-only slot. Neither the fitness nor the dated journal API can address it.
export async function saveMemberEmail(env, session, email) {
  if (!env.DATA_KEY) return;
  const account = await env.DB.prepare(
    "SELECT a.code FROM accounts a JOIN sessions s ON a.subject=s.subject WHERE s.id=? AND a.disabled=0"
  ).bind(session).first();
  if (!account) return;
  const { code } = account;
  if (!email) {
    await env.DB.prepare("DELETE FROM records WHERE account=? AND slot='admin-email'").bind(code).run();
    return;
  }
  const blob = await seal(await dataKey(env), code + "/admin-email", email);
  await env.DB.prepare(
    "INSERT INTO records(account,slot,revision,data) SELECT code,'admin-email',1,? FROM accounts " +
    "WHERE code=? AND disabled=0 AND subject=(SELECT subject FROM sessions WHERE id=?) " +
    "ON CONFLICT(account,slot) DO UPDATE SET data=excluded.data, revision=revision+1"
  ).bind(blob, code, session).run();
}

export async function memberEmails(env, rows) {
  if (!env.DATA_KEY) return;
  const key = await dataKey(env);
  await Promise.all(rows.map(async row => {
    if (!row.data) return;
    try { row.email = await open(key, row.code + "/admin-email", row); }
    catch { row.unreadable = true; }
  }));
}

export async function store(req, env, user, sessionId) {
  if (!user || req.headers.get("X-Momentum-Account") !== user.code)
    return json({ error: "Sign in again." }, 401);
  if (!env.DATA_KEY) return json({ error: "Cloud storage unavailable." }, 503);
  if (
    env.SAVE_LIMIT &&
    !(await env.SAVE_LIMIT.limit({ key: user.subject })).success
  )
    return json({ error: "Please wait before saving again." }, 429);
  let data;
  try {
    data = await readPayload(req);
  } catch {
    return invalid();
  }
  if (!data) return quota();
  const { kind, day, op } = data;
  const diary = kind === "diary";
  if (!diary && kind !== "journal") return invalid();
  if (
    diary &&
    (typeof day !== "string" ||
      !/^\d{4}-\d\d-\d\d$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day)
  )
    return invalid();
  const slot = diary ? day : "fitness",
    db = env.DB,
    code = user.code;
  const key = await dataKey(env);
  const scope = code + "/" + slot;
  const active =
    "EXISTS(SELECT 1 FROM accounts JOIN sessions USING(subject) WHERE code=? AND disabled=0 AND id=? AND expires>unixepoch())";
  if (diary && op === "delete") {
    const deleted = await db
      .prepare(
        "DELETE FROM records WHERE account=? AND slot=? AND revision=? AND " +
          active +
          " RETURNING revision",
      )
      .bind(code, slot, data.version, code, sessionId)
      .first();
    return deleted ? json({ ok: true }) : conflict();
  }
  if ((diary && op === "write") || (!diary && data.state !== undefined)) {
    let text;
    if (diary) {
      if (
        typeof data.body !== "string" ||
        !data.body.trim() ||
        data.body.length > 20000
      )
        return invalid();
      text = data.body;
    } else {
      const s = data.state;
      if (
        s?.version !== 1 ||
        !validBuddies(s.profile) ||
        !s.days ||
        Array.isArray(s.days) ||
        typeof s.days !== "object"
      )
        return invalid();
      text = JSON.stringify({
        version: 1,
        profile: s.profile,
        days: s.days,
        weights: s.weights,
        personal: s.personal,
      });
    }
    const previous = diary
      ? data.version === ""
        ? 0
        : data.version
      : data.revision;
    if (!Number.isSafeInteger(previous) || previous < 0) return invalid();
    if (diary) {
      let history = [];
      if (previous) {
        const current = await db.prepare(
          "SELECT data FROM records WHERE account=? AND slot=? AND revision=?"
        ).bind(code, slot, previous).first();
        if (!current) return conflict();
        history = await open(key, scope, current, true);
        if (data.checkpoint === false || history[0] === text) history.shift();
      } else if (data.importHistory !== undefined) {
        history = data.importHistory;
        if (!Array.isArray(history) || history.length > 5 ||
            history.some(v => typeof v !== "string" || !v.trim() || v.length > 20000))
          return invalid();
      }
      text = JSON.stringify([text, ...history.slice(0, 5)]);
    }
    const blob = await seal(key, scope, text, diary);
    // A fresh revision on recreation prevents stale edits after a delete.
    const revision = crypto.getRandomValues(new Uint32Array(2));
    const next = (revision[0] % 1048576) * 4294967296 + revision[1] + 1;
    const row =
      previous === 0
        ? await db
            .prepare(
              "INSERT INTO records(account,slot,revision,data) SELECT ?,?,?,? WHERE " +
                active +
                " AND (SELECT count(*) FROM records WHERE account=? AND slot NOT IN ('admin-email','support','terms'))<5001 ON CONFLICT(account,slot) DO NOTHING RETURNING revision",
            )
            .bind(code, slot, next, blob, code, sessionId, code)
            .first()
        : await db
            .prepare(
              "UPDATE records SET revision=?,data=? WHERE account=? AND slot=? AND revision=? AND " +
                active +
                " RETURNING revision",
            )
            .bind(next, blob, code, slot, previous, code, sessionId)
            .first();
    if (!row) return conflict();
    return json(diary ? { version: next } : { revision: next });
  }
  if (op !== undefined) return invalid();
  const row = await db
    .prepare("SELECT revision,data FROM records WHERE account=? AND slot=?")
    .bind(code, slot)
    .first();
  if (!diary) {
    const revision = row?.revision || 0;
    if (revision === data.revision) return json({ revision });
    return json({
      revision,
      state: row ? JSON.parse(await open(key, scope, row)) : null,
    });
  }
  const days = await db
    .prepare(
      "SELECT slot FROM records WHERE account=? AND slot NOT IN ('fitness','admin-email','support','terms') ORDER BY slot DESC",
    )
    .bind(code)
    .all();
  const pages = row ? await open(key, scope, row, true) : [];
  return json({
    body: pages[0] || "",
    history: pages.slice(1),
    version: row?.revision || "",
    days: days.results.map((row) => row.slot),
  });
}

// Match Personal and the editor's UTF-16 limit. Names stay plain data.
function validBuddy(value) {
  return typeof value === "string" && value.length <= 18 &&
    value.trim().length > 0 &&
    !/[\p{Cc}\p{Cs}\p{Bidi_Control}\u200b\u2028\u2029\ufeff]/u.test(value);
}

function validBuddies(profile) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile))
    return false;
  for (const [key, max] of Object.entries({name:50,firstName:40,lastName:40,nickname:18})) {
    if (!(key in profile)) continue;
    const v = profile[key];
    if (typeof v !== "string" || v.length > max || /[\p{Cc}\p{Cs}\p{Bidi_Control}\u200b\u2028\u2029\ufeff]/u.test(v))
      return false;
  }
  if ("cat" in profile && !validBuddy(profile.cat)) return false;
  if (!("myCats" in profile)) return true;
  return Array.isArray(profile.myCats) && profile.myCats.length <= 8 &&
    profile.myCats.every((entry) => validBuddy(entry?.cat));
}

// Short-lived Google hints are bound to a single sign-in and never stored in D1.
export async function nameHints(env, token, value, write) {
  const key = await crypto.subtle.importKey("raw", Uint8Array.from(atob(env.DATA_KEY),
    c => c.charCodeAt(0)), "AES-GCM", false, ["encrypt","decrypt"]);
  const scope = "profile/" + token;
  if (write) return btoa(String.fromCharCode(...await seal(key, scope, JSON.stringify(value))));
  const data = Uint8Array.from(atob(value), c => c.charCodeAt(0));
  return encodeURIComponent(await open(key, scope, {data}));
}
