// Push alerts only. Nothing is cached, so no private data is stored for offline use.
self.addEventListener("push", (event) => {
  // The text is fixed here, so no private details can reach the lock screen.
  event.waitUntil(self.registration.showNotification("Blood Bridge", {
    body: "You have a new alert. / আপনার একটি নতুন সতর্কতা আছে।",
    icon: "/icon-192.png",
    tag: "blood-bridge",
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/#alerts"));
});
