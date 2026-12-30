// Only the Worker can address this object. Requests and results stay in memory.
export class GpuRelay {
  constructor(ctx, env) {
    this.hostTag = "host:" + env.RELAY_PUBLIC_KEY;
    this.ctx = ctx;
    this.pending = null;
    ctx.blockConcurrencyWhile(async () => {
      this.enabled = (await ctx.storage.get("enabled")) === true;
      this.shared = this.enabled && (await ctx.storage.get("shared")) === true;
      this.stats = await ctx.storage.get("stats") || {};
    });
  }
  finish(value = "") {
    const job = this.pending;
    if (!job) return;
    this.pending = null;
    clearTimeout(job.timer);
    const day = Math.floor(Date.now()/86400000);
    if (day !== this.stats.day) this.stats = {day,ok:0,failed:0};
    this.stats[value ? "ok" : "failed"]++;
    this.stats.ms = Math.max(0,Date.now()-job.start);
    this.stats.vram = job.vram || 0;
    this.stats.load = job.load || 0;
    this.ctx.storage.put("stats",this.stats);
    job.resolve(value);
  }
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/admit") {
      const stamp = Number(await req.text());
      const accepted = await this.ctx.storage.transaction(async tx => {
        if (!Number.isSafeInteger(stamp) || Math.abs(Date.now()-stamp)>30000 ||
            stamp <= (await tx.get("lastProof") || 0)) return false;
        await tx.put("lastProof", stamp);
        return true;
      });
      return new Response(null, {status:accepted ? 204 : 403});
    }
    const ws = this.ctx.getWebSockets(this.hostTag).find(s => s.readyState === 1);
    if (path === "/connect") {
      if (ws) return new Response(null, {status:409});
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1], [this.hostTag]);
      pair[1].send(JSON.stringify({enabled:this.enabled}));
      return new Response(null, {status:101,webSocket:pair[0]});
    }
    if (["/enable","/share","/disable"].includes(path)) {
      const on = path !== "/disable";
      const shared = path === "/share";
      await this.ctx.blockConcurrencyWhile(async () => {
        await this.ctx.storage.put({enabled:on,shared});
        this.shared = shared;
        if (!shared && this.pending?.member) {
          const job=this.pending;
          this.finish();
          try { job.ws.send(JSON.stringify({cancel:job.id})); } catch {}
        }
        this.enabled = on;
        if (!on) this.finish();
        for (const socket of this.ctx.getWebSockets(this.hostTag)) {
          try { socket.send(JSON.stringify({enabled:on})); } catch {}
        }
      });
      return new Response("OK");
    }
    if (path === "/audience") return Response.json({shared:this.enabled && this.shared});
    if (path === "/status")
      return Response.json({enabled:this.enabled, shared:this.shared, connected:!!ws, busy:!!this.pending, stats:this.stats.day === Math.floor(Date.now()/86400000) ? this.stats : {}});
    const member = path === "/member";
    if (!member && path !== "/ask") return new Response(null, {status:404});
    const messages = await req.json();
    if (member && !this.shared) return new Response(null,{status:403});
    if (!this.enabled || !ws || this.pending || ws.readyState !== 1)
      return new Response(null, {status:503});
    const id = crypto.randomUUID();
    const result = await new Promise(resolve => {
      this.pending = {id, ws, member, start:Date.now(), resolve, timer:setTimeout(() => {
        this.finish();
        try { ws.send(JSON.stringify({cancel:id})); } catch {}
      }, 60000)};
      try { ws.send(JSON.stringify({id, messages})); } catch { this.finish(); }
    });
    return new Response(result, {status:result ? 200 : 503});
  }
  webSocketMessage(ws, raw) {
    if (!this.enabled || this.pending?.ws !== ws || typeof raw !== "string" || raw.length > 14000) return;
    try {
      const {id, answer, vram, load} = JSON.parse(raw);
      if (id === this.pending.id && typeof answer === "string") {
        if(Number.isInteger(vram) && vram>0 && vram<100000) this.pending.vram=vram;
        if(Number.isInteger(load) && load>=0 && load<=100) this.pending.load=load;
        this.finish(answer.trim().slice(0,2000));
      }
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

// Verify the operator-pinned public key before reserving this proof once.
export async function signedHost(req, env) {
  const time = req.headers.get("X-Host-Time");
  const signature = req.headers.get("X-Host-Signature");
  if (!env.RELAY_PUBLIC_KEY || !/^[0-9]{13}$/.test(time) ||
      Math.abs(Date.now()-Number(time))>30000 || signature?.length!==88) return false;
  try {
    const decode = value => Uint8Array.from(atob(value), c=>c.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw",decode(env.RELAY_PUBLIC_KEY),
      {name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
    const message = new TextEncoder().encode(["Momentum-v2", req.method, req.url, time].join("\n"));
    if (!await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,decode(signature),message))
      return false;
    return (await relay(env,"admit",Number(time))).status === 204;
  } catch { return false; }
}
