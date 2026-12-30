// Synthetic provider and in-memory D1 facade for tests only.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { digest } from "./google.js";
import { makeWorker } from "./worker.js";

export const origin = "https://momentum.nazlab.workers.dev";
export const ok = { limit: async () => ({ success: true }) };
export function harness(identity, database = ":memory:") {
  const db = new DatabaseSync(database);
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("monitor.sql", import.meta.url), "utf8"));
  const env = {
    DATA_KEY:Buffer.alloc(32,11).toString("base64"),
    BETA_ENABLED: "yes",

    ORIGIN: origin,
    GOOGLE_CLIENT_ID: "test",
    GOOGLE_CLIENT_SECRET: "synthetic",
    LOGIN_LIMIT: ok,
    ASK_LIMIT: ok,
    AI_ENABLED: "yes",
    DB: {
      prepare(sql) {
        const s = db.prepare(sql);
        return {
          bind(...args) {
            return {
              first: async () => s.get(...args),
              all: async () => ({ results: s.all(...args) }),
              run: async () => s.run(...args),
            };
          },
        };
      },
      batch: async (rows) => Promise.all(rows.map((row) => row.run())),
    },
    AI: {
      run: async (model, data) => {
        assert.equal(model, "@cf/google/gemma-4-26b-a4b-it");
        assert.equal(data.max_tokens, 220);
        assert.equal(data.chat_template_kwargs.enable_thinking, false);
        return {
          choices: [{ message: { content: data.messages[1].content } }],
        };
      },
    },
  };
  const worker = makeWorker(identity || (async (_env, code) => digest("synthetic:" + code)));
  function request(path, cookies = "", body, headers = {}) {
    const opts = { headers: { Cookie: cookies, ...headers } };
    if (body !== undefined) {
      opts.method = "POST";
      opts.body = body;
      opts.headers = {
        Origin: origin,
        "Content-Type": "application/x-www-form-urlencoded",
        "Content-Length": String(Buffer.byteLength(body)),
        ...opts.headers,
      };
    }
    return worker.fetch(new Request(origin + path, opts), env);
  }
  async function start() {
    const r = await request("/beta/login", "", "");
    assert.equal(r.status, 303);
    const params = new URL(r.headers.get("Location")).searchParams;
    assert.equal(params.get("scope"), "openid email profile");
    assert.equal(params.get("code_challenge_method"), "S256");
    assert.equal(params.get("redirect_uri"), origin + "/beta/callback");
    const cookie = r.headers.get("Set-Cookie").split(";")[0];
    assert.equal(
      params.get("code_challenge"),
      await digest(cookie.split("=")[1].split(".")[0]),
    );
    return {
      path: "/beta/callback?state=" + params.get("state") + "&code=",
      cookie,
    };
  }
  async function finish(response) {
    if (response.headers.get("Location")!=="/beta/signup") return response;
    const cookie=response.headers.get("set-cookie").split(";")[0];
    const html=await (await request("/beta/signup",cookie)).text();
    const registration=html.match(/name="registration" value="([^"]+)"/)[1];
    return request("/beta/signup",cookie,"agree=yes&registration="+registration);
  }
  async function login(id) {
    const { path, cookie } = await start();
    const response = await finish(await request(path + id, cookie));
    assert.equal(response.headers.get("Location"), "/");
    const line = response.headers.getSetCookie()[1];
    assert.match(line, /Secure; Path=\/; HttpOnly; SameSite=Lax/);
    return line.split(";")[0];
  }
  const ask = (id, text = "test") =>
    request("/beta/ask", id, "question=" + encodeURIComponent(text));
  return { db, env, worker, request, start, login, finish, ask };
}
