/* Scaat service worker: Web Push only. No fetch/caching interceptors. */

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "Scaat";
  const options = {
    body: data.body || "",
    icon: data.icon || "/icons/scaat-192.png",
    badge: data.badge || "/icons/scaat-192.png",
    tag: data.tag || "scaat",
    renotify: true,
    data: { url: data.url || "/" },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";

  event.waitUntil(
    (async () => {
      const target = new URL(targetUrl, self.location.origin);
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of windows) {
        const clientUrl = new URL(client.url);
        if (clientUrl.origin !== target.origin) continue;
        if (clientUrl.pathname !== target.pathname && "navigate" in client) {
          try {
            await client.navigate(target.href);
          } catch {
            /* focus the existing window if navigation is blocked */
          }
        }
        return client.focus();
      }

      return self.clients.openWindow(target.href);
    })(),
  );
});
