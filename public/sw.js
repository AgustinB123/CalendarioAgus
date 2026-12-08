// Service worker liviano: notificaciones push y requisito de instalación de la PWA.
// NO guarda nada en caché: /api/* (AgusBot, eventos, tareas) y Supabase van siempre a la red.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  // Limpia cachés de versiones anteriores, si existieran.
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key)))).then(() => self.clients.claim()))
})

// NetworkOnly: sin `respondWith`, el navegador resuelve cada pedido directo contra la red.
self.addEventListener('fetch', () => {})

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data?.json() ?? {}
  } catch {
    data = { body: event.data?.text() }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Agenda Agustín', {
      body: data.body || '',
      icon: '/images/profile/icon-192.png',
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((windows) => (windows[0] ? windows[0].focus() : self.clients.openWindow('/'))),
  )
})
