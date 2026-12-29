"""Momentum Cloud GPU relay. No inbound server, external tools or content logging."""
import asyncio
import base64
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, utils
import http.client
import ssl
import certifi
import json
import os
import re
import time
import subprocess
from pathlib import Path
import win32crypt
from websockets.asyncio.client import connect
from backend.gpu_process import launch_model

ROOT = Path(os.environ["LOCALAPPDATA"]) / "MomentumRelay"
MODEL = "qwen3:4b-instruct"
ENDPOINT = "wss://momentum.nazlab.workers.dev/relay"


class DirectConnection(connect):
    def process_redirect(self, exc):
        return exc


def status(label):
    # A single local status marker contains no user data.
    (ROOT / "status").write_text(label, encoding="ascii")


def valid(data):
    rows = data.get("messages")
    return (
        isinstance(data.get("id"), str)
        and re.fullmatch(r"[a-f0-9-]{36}", data["id"])
        and isinstance(rows, list) and len(rows) == 2
        and all(isinstance(row, dict) and set(row) == {"role", "content"}
                and row["role"] == role and isinstance(row["content"], str)
                and 0 < len(row["content"]) <= limit
                for row, role, limit in zip(rows, ("system", "user"), (2000, 6200)))
    )


def request(host, path, payload=None):
    conn = http.client.HTTPConnection(host, timeout=48)
    try:
        body = json.dumps(payload).encode() if payload is not None else None
        conn.request("POST" if body else "GET", path, body, {"Content-Type":"application/json"})
        response = conn.getresponse()
        if response.status != 200:
            raise OSError("Inference unavailable")
        return json.loads(response.read(65536))
    finally:
        conn.close()


def infer(host, rows, deadline):
    while time.monotonic() < deadline:
        try:
            request(host, "/api/version")
            break
        except OSError:
            time.sleep(.12)
    else:
        raise TimeoutError()
    result = request(host, "/api/chat", {
        "model": MODEL, "stream": False, "think": False,
        "messages": rows, "keep_alive": "15s",
        "options": {"num_ctx":4096, "num_predict":220, "temperature":0.3},
    })
    answer = result["message"]["content"].strip()
    if not answer or "<think>" in answer:
        raise ValueError()
    return answer[:2000].replace("\u2014",", ").replace("\u2013","-")


async def generate(rows):
    job, host = launch_model(public=True)
    try:
        async with asyncio.timeout(55):
            return await asyncio.to_thread(infer, host, rows, time.monotonic()+8)
    finally:
        job.Close()


async def serve(ws):
    enabled = False
    task = current = None
    errors = 0
    retry = 0

    async def stop():
        if task and not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)

    async def monitor(summary):
        exe = Path(os.environ["SYSTEMROOT"]) / "System32/nvidia-smi.exe"
        if not exe.is_file():
            return
        while True:
            try:
                raw = await asyncio.to_thread(subprocess.check_output, [
                    str(exe), "--query-gpu=memory.used,utilization.gpu", "--format=csv,noheader,nounits"],
                    creationflags=subprocess.CREATE_NO_WINDOW, timeout=3)
                memory, load = map(int,raw.splitlines()[0].split(b","))
                summary["vram"] = max(summary["vram"],memory)
                summary["load"] = max(summary["load"],load)
            except Exception:
                return
            await asyncio.sleep(2)

    async def answer(data):
        nonlocal retry, errors
        start = time.monotonic()
        metrics = {"vram":0, "load":0}
        sampler = asyncio.create_task(monitor(metrics))
        try:
            status("Running")
            output = await generate(data["messages"])
            errors = 0
        except Exception:
            output = ""
            errors += 1
            if errors >= 3:
                retry = time.monotonic() + 300
        finally:
            sampler.cancel()
        if enabled:
            status("Cooling down" if retry > time.monotonic() else "Ready")
            await ws.send(json.dumps({"id":data["id"], "answer":output, **metrics,
                "ms": round((time.monotonic()-start)*1000)}, ensure_ascii=False))

    try:
        async for frame in ws:
            data = json.loads(frame)
            if type(data) is not dict:
                continue
            if type(data.get("enabled")) is bool:
                enabled = data["enabled"]
                if not enabled:
                    await stop()
                status("Ready" if enabled else "Admin paused")
            elif "cancel" in data and current == data["cancel"]:
                await stop()
                status("Ready" if enabled else "Admin paused")
            elif enabled and valid(data):
                if (task and not task.done()) or time.monotonic() < retry:
                    await ws.send(json.dumps({"id": data["id"], "answer":""}))
                    continue
                current = data["id"]
                task = asyncio.create_task(answer(data))
    finally:
        await stop()


def signed_headers(token, method="GET", path="/relay"):
    private = win32crypt.CryptUnprotectData((ROOT / "signer.dpapi").read_bytes(),
                                           b"momentum-host-v2", None, None, 1)[1]
    signer = serialization.load_der_private_key(private, password=None)
    stamp = str(time.time_ns() // 1_000_000)
    message = f"Momentum-v2\n{method}\nhttps://momentum.nazlab.workers.dev{path}\n{stamp}"
    der = signer.sign(message.encode(), ec.ECDSA(hashes.SHA256()))
    raw = b"".join(i.to_bytes(32, "big") for i in utils.decode_dss_signature(der))
    return {"Authorization": "Bearer " + token, "X-Host-Time": stamp,
            "X-Host-Signature": base64.b64encode(raw).decode("ascii")}


async def main():
    token = win32crypt.CryptUnprotectData((ROOT / "relay.dpapi").read_bytes(),
                                         b"momentum-relay-v1",None,None,1)[1].decode("ascii")
    tls = ssl.create_default_context()
    tls.load_verify_locations(cafile=certifi.where())
    status("Connecting")
    delay = 2
    while True:
        try:
            async with DirectConnection(ENDPOINT, ssl=tls, proxy=None, compression=None, max_size=32768,
                    additional_headers=signed_headers(token),
                    open_timeout=10, close_timeout=2, ping_interval=25, ping_timeout=12) as ws:
                delay = 2
                await serve(ws)
            status("Disconnected")
        except Exception as exc:
            # Keep only the type and status. Headers and message bodies stay private.
            code = getattr(getattr(exc, "response", None), "status_code", "")
            status(f"Disconnected {type(exc).__name__} {code} {getattr(exc, 'verify_code', '')}")
        await asyncio.sleep(delay)
        delay = min(120, delay*2)


if __name__ == "__main__":
    asyncio.run(main())
