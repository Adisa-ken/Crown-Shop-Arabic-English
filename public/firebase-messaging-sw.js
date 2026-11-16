/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js');

let messagingInitialized = false;

function initFcmFromConfig(config) {
  if (messagingInitialized || !config || !config.apiKey || !config.projectId) return;
  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(config);
    }
    const messaging = firebase.messaging();
    messaging.onBackgroundMessage((payload) => {
      const title = payload?.notification?.title || payload?.data?.title || 'Crown & Blade';
      const body = payload?.notification?.body || payload?.data?.body || 'Appointment update';
      const url = payload?.data?.url || payload?.fcmOptions?.link || '/';
      self.registration.showNotification(title, {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        vibrate: [140, 70, 180, 70, 260],
        data: { url },
      });
    });
    messagingInitialized = true;
  } catch (err) {
    console.warn('FCM service worker init skipped:', err);
  }
}

try {
  const params = new URL(self.location.href).searchParams;
  const rawConfig = params.get('firebaseConfig');
  if (rawConfig) {
    initFcmFromConfig(JSON.parse(rawConfig));
  }
} catch {
  // Config can also arrive via postMessage
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'INIT_FCM' && event.data.config) {
    initFcmFromConfig(event.data.config);
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && targetUrl) {
            client.navigate(targetUrl);
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
