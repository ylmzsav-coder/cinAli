/* Web bildirimleri (Firebase Cloud Messaging): servis worker'a eklenir (vite.config.ts → workbox.importScripts).
   Sunucu (functions/src/push.ts) bildirimi gönderir; sayfa açık ve öndeyse telefona/masaüstüne düşmez,
   uygulama kendi işaretlerini gösterir. Bildirime tıklanınca oyun açılır ("sıra sende" → o bekleyen oyun). */
self.addEventListener("push", (event) => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch (e) { p = {}; }
  const n = p.notification || {};
  const data = Object.assign({}, p.data || {});
  const title = n.title || data.title || "Word Uzay Okey";
  const body = n.body || data.body || "";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      if (list.some((c) => c.visibilityState === "visible")) return undefined;
      return self.registration.showNotification(title, {
        body,
        icon: "icon-192.png",
        badge: "icon-192.png",
        tag: (data.kind || "") + (data.tableId || data.from || ""),
        data,
      });
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const d = event.notification.data || {};
  const url = new URL(self.registration.scope);
  if (d.kind === "turn" && d.tableId) url.searchParams.set("pushTable", d.tableId);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const c = list[0];
      if (c) {
        c.postMessage({ type: "push-tap", kind: d.kind || "", tableId: d.tableId || "" });
        return c.focus();
      }
      return self.clients.openWindow(url.href);
    }),
  );
});
