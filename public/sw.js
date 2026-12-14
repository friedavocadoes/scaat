/* Scaat service worker: Web Push + on-device preview decryption.
   Deliberately has NO fetch handler: /api, /auth and Supabase are untouched. */

const KEY_DB = "scaat_e2ee_keys";
const KEY_STORE = "room_keys";

function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function readRoomKey(conversationId) {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(KEY_DB, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(KEY_STORE)) {
          db.createObjectStore(KEY_STORE);
        }
      };
      request.onerror = () => resolve(null);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(KEY_STORE)) {
          resolve(null);
          return;
        }
        const tx = db.transaction(KEY_STORE, "readonly");
        const get = tx.objectStore(KEY_STORE).get(conversationId);
        get.onsuccess = () => resolve(get.result || null);
        get.onerror = () => resolve(null);
      };
    } catch {
      resolve(null);
    }
  });
}

async function decryptText(data) {
  try {
    const encodedKey = await readRoomKey(data.conversationId);
    if (!encodedKey || !data.ciphertext || !data.iv) return null;
    const key = await crypto.subtle.importKey(
      "raw",
      base64ToBytes(encodedKey),
      { name: "AES-GCM" },
      false,
      ["decrypt"],
    );
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64ToBytes(data.iv) },
      key,
      base64ToBytes(data.ciphertext),
    );
    const payload = JSON.parse(new TextDecoder().decode(plaintext));
    const text = String(payload.text || "")
      .replace(/\s+/g, " ")
      .trim();
    return text || null;
  } catch {
    return null;
  }
}

function truncate(value, max) {
  if (!value) return "";
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

async function buildNotification(data) {
  if (data.mode !== "normal") {
    return {
      title: data.title || "Scaat",
      options: {
        body: data.body || "",
        icon: data.icon || "/icons/scaat-192.png",
        badge: data.badge || "/icons/scaat-192.png",
        tag: data.tag || "scaat",
        renotify: true,
        data: { url: data.url || "/" },
      },
    };
  }

  const sender = truncate(data.senderName || "Someone", 40);
  const group = data.groupName ? truncate(data.groupName, 34) : "";
  const title =
    data.isGroup && group ? `${sender} from ${group}` : sender;
  const icon = data.avatarUrl || "/icons/scaat-192.png";

  let body = "New encrypted message";
  if (data.isViewOnce) {
    body = "🔥 Sent a disappearing photo";
  } else if (data.type === "image") {
    body = "📷 Sent a photo";
  } else if (data.type === "sticker") {
    body = "Sent a sticker";
  } else if (data.type === "gif") {
    body = "Sent a GIF";
  } else if (data.type === "text") {
    const text = await decryptText(data);
    body = text ? truncate(text, 140) : "New encrypted message";
  }

  return {
    title,
    options: {
      body,
      icon,
      badge: "/icons/scaat-192.png",
      tag: data.tag || `chat-${data.conversationId}`,
      renotify: true,
      data: { url: data.url || `/?chat=${data.conversationId}` },
    },
  };
}

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let data = {};
      try {
        data = event.data ? event.data.json() : {};
      } catch {
        data = { body: event.data ? event.data.text() : "" };
      }
      // Never skip showNotification: iOS revokes push permission otherwise.
      try {
        const { title, options } = await buildNotification(data);
        await self.registration.showNotification(title, options);
      } catch {
        await self.registration.showNotification(
          typeof data.title === "string" ? data.title : "Scaat",
          {
            body: "New message",
            icon: "/icons/scaat-192.png",
            data: { url: "/" },
          },
        );
      }
    })(),
  );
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
