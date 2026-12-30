// Shows push notifications. It does not cache or intercept any request.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {}
  event.waitUntil(
    self.registration.showNotification("Pang Lima | " + (data.title || "Notification"), {
      body: data.body || "Open the app for details.",
      tag: data.tag,
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((tabs) =>
      tabs.length ? tabs[0].focus() : self.clients.openWindow("/"),
    ),
  );
});
