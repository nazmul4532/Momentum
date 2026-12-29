"use strict";
// Network only. Never cache signed-in responses or user data.
self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate")
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(
            "<meta name=viewport content='width=device-width'><title>Momentum</title><h1>Reconnect to Momentum</h1><p>Check Tailscale and enable HTTPS phone access on your PC.</p><a href='/'>Try again</a>",
            {
              headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
              },
            },
          ),
      ),
    );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: "window" })
      .then((w) => (w.length ? w[0].focus() : self.clients.openWindow("/"))),
  );
});
