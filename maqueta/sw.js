// Service worker: recibe avisos y abre la estación al tocarlos. El manejador de fetch vacío es lo que
// Chrome pide para ofrecer la instalación; no guarda nada en caché, todo sigue yendo a la red.
self.addEventListener('fetch', () => {});

self.addEventListener('push', (ev) => {
  const { titulo, cuerpo, estacion } = ev.data?.json() ?? {};
  ev.waitUntil(self.registration.showNotification(titulo ?? 'Red COVIAR', { body: cuerpo, icon: 'icono-192.png', tag: `estacion-${estacion}`, data: { estacion } }));
});

self.addEventListener('notificationclick', (ev) => {
  ev.notification.close();
  const destino = new URL(`./?estacion=${ev.notification.data.estacion}#estacion`, self.registration.scope).href;
  ev.waitUntil(self.clients.openWindow(destino));
});
