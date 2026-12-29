// Only the Worker can address this object. Requests and results stay in memory.
export class GpuRelay {
  constructor(ctx) {
    this.ctx = ctx;
    this.pending = null;
    ctx.blockConcurrencyWhile(async () => {
      this.enabled = (await ctx.storage.get("enabled")) === true;
    });
  }
  finish(value = "") {
    const job = this.pending;
    if (!job) return;
    this.pending = null;
    clearTimeout(job.timer);
    job.resolve(value);
  }
  async fetch(req) {
    const path = new URL(req.url).pathname;
    const ws = this.ctx.getWebSockets().find(s => s.readyState === 1);
    if (path === "/connect") {
      if (ws) return new Response(null, {status:409});
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      pair[1].send(JSON.stringify({enabled:this.enabled}));
      return new Response(null, {status:101,webSocket:pair[0]});
    }
    if (path === "/enable" || path === "/disable") {
      const on = path === "/enable";
      await this.ctx.blockConcurrencyWhile(async () => {
        await this.ctx.storage.put("enabled",on);
        this.enabled = on;
        if (!on) this.finish();
        for (const socket of this.ctx.getWebSockets()) {
          try { socket.send(JSON.stringify({enabled:on})); } catch {}
        }
      });
      return new Response("OK");
    }
    if (path === "/status")
      return Response.json({enabled:this.enabled, connected:!!ws, busy:!!this.pending});
    if (path !== "/ask") return new Response(null, {status:404});
    const messages = await req.json();
    if (!this.enabled || !ws || this.pending || ws.readyState !== 1)
      return new Response(null, {status:503});
    const id = crypto.randomUUID();
    const result = await new Promise(resolve => {
      this.pending = {id, ws, resolve, timer:setTimeout(() => {
        this.finish();
        try { ws.send(JSON.stringify({cancel:id})); } catch {}
      }, 45000)};
      try { ws.send(JSON.stringify({id, messages})); } catch { this.finish(); }
    });
    return new Response(result, {status:result ? 200 : 503});
  }
  webSocketMessage(ws, raw) {
    if (!this.enabled || this.pending?.ws !== ws || typeof raw !== "string" || raw.length > 14000) return;
    try {
      const {id, answer} = JSON.parse(raw);
      if (id === this.pending.id && typeof answer === "string") this.finish(answer.trim().slice(0,2000));
    } catch {}
  }
  webSocketClose(ws) {
    if (this.pending?.ws === ws) this.finish();
    try { ws.close(1000, "Disconnected"); } catch {}
  }
  webSocketError(ws) { this.webSocketClose(ws); }
}

export function relay(env, path, messages) {
  const stub = env.GPU.get(env.GPU.idFromName("momentum"));
  return stub.fetch("https://internal/" + path, messages ?
    {method:"POST", body:JSON.stringify(messages)} : {});
}
