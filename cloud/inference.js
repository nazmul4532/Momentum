// Treat both saved preferences and model replies as untrusted plain text.
// Allow normal multilingual text, line breaks and emoji joiners.
const unsafe = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff\ufffd]/u;
export const cleanText = (value, limit) =>
  typeof value === "string" && value.length <= limit && !unsafe.test(value);
const text = limit => v => cleanText(v, limit);
const list = (limit, valid) => v => Array.isArray(v) && v.length <= limit && v.every(valid);
const oneOf = (...values) => v => values.includes(v);
const common = {
  style: text(256),
  availableDumbbellsKg: list(32, n => Number.isFinite(n) && n >= 0.1 && n <= 200),
  minutes: n => Number.isFinite(n) && n >= 1 && n <= 120,
};
const chat = {
  ...common, companionName: text(40), tone: oneOf("Warm","Playful","Direct","Calm"),
  memories: list(12, text(100)), goals: list(5, text(64)),
  energy: oneOf("Low","Steady","High"), lastReply: text(480), previous: list(2, text(140)),
};
const plan = {
  ...common, count: n => Number.isInteger(n) && n >= 1 && n <= 21,
  strengthDays: n => Number.isInteger(n) && n >= 1 && n <= 6,
  slots: list(21, oneOf("strength","cardio","easy","recovery","rest")),
  options: list(48, v => typeof v === "string" && /^[a-z][a-z0-9]{0,31}$/.test(v)),
  easeOff: v => typeof v === "boolean",
};

export function preferences(kind, raw) {
  let data;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const schema = kind === "chat" ? chat : plan;
  for (const [key, value] of Object.entries(data))
    if (!Object.hasOwn(schema, key) || !schema[key](value)) return null;
  if (kind !== "chat" && (!data.options?.length ||
      (kind === "week" ? !data.count || data.slots?.length !== data.count :
        data.count !== 1 || data.slots !== undefined))) return null;
  return data;
}

export function plainAnswer(value) {
  if (!cleanText(value, 8192) || !value.trim()) throw Error("Invalid reply");
  const clipped = value.trim().slice(0, 2000);
  return clipped.replace(/[\ud800-\udbff]$/, "");
}
