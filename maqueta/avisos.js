// Botón de avisos de la pantalla de estación: activa, prueba y desactiva las notificaciones push.
import { h, poner } from './lib.js';

const api = async (metodo, ruta, cuerpo) => {
  const res = await fetch(ruta, { method: metodo, headers: cuerpo && { 'Content-Type': 'application/json' }, body: cuerpo && JSON.stringify(cuerpo) });
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(datos.error ?? `El servidor respondió ${res.status}`);
  return datos;
};

const hayPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const aBytes = (base64) => Uint8Array.from(atob(base64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const CLAVE = 'maqueta.avisos';
const seguidas = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) ?? []; } catch { return []; } };
const recordar = (ids) => { try { localStorage.setItem(CLAVE, JSON.stringify(ids)); } catch { /* sin almacenamiento */ } };

const suscripcionActual = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;

async function activar(estacion) {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Los avisos están bloqueados en este navegador. Habilitalos desde los permisos del sitio.');
  await navigator.serviceWorker.register('sw.js');
  const registro = await navigator.serviceWorker.ready;
  const { publica } = await api('GET', 'api/clave');
  const suscripcion = await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(publica) });
  recordar((await api('POST', 'api/suscripciones', { suscripcion: suscripcion.toJSON(), estacion })).estaciones);
}

async function desactivar(estacion) {
  const suscripcion = await suscripcionActual();
  if (suscripcion) recordar((await api('DELETE', 'api/suscripciones', { endpoint: suscripcion.endpoint, estacion })).estaciones);
  else recordar([]);
}

export function panelAvisos(est) {
  const panel = h('section', { class: 'avisos' });
  if (!hayPush()) {
    poner(panel, h('p', { class: 'nota' }, 'Este navegador no permite avisos. En iPhone, agregá la app a la pantalla de inicio y abrila desde ahí.'));
    return panel;
  }
  const estado = h('p', { class: 'nota', role: 'status' });
  const intentar = (accion) => async (ev) => {
    ev.currentTarget.disabled = true;
    try {
      const mensaje = await accion();
      pintar();
      if (mensaje) estado.textContent = mensaje;
    } catch (err) {
      pintar();
      estado.textContent = err.message;
    }
  };
  function pintar() {
    const activo = seguidas().includes(est.id);
    estado.textContent = '';
    poner(panel,
      activo
        ? [h('p', {}, h('b', {}, '🔔 Te avisamos si esta estación entra en alerta.')),
          h('div', { class: 'acciones' },
            h('button', { type: 'button', class: 'boton-linea', onclick: intentar(() => desactivar(est.id)) }, 'Desactivar'),
            h('button', { type: 'button', class: 'boton', onclick: intentar(async () => { await api('POST', 'api/prueba', { endpoint: (await suscripcionActual())?.endpoint }); return 'Aviso de prueba enviado.'; }) }, 'Probar'))]
        : h('button', { type: 'button', class: 'boton ancho', onclick: intentar(() => activar(est.id)) }, '🔔 Avisarme si hay alerta'),
      estado);
  }
  pintar();
  return panel;
}

// Al dejar de seguir la peronospora no tienen que seguir llegando avisos.
export async function cancelarAvisos() {
  recordar([]);
  if (hayPush()) await (await suscripcionActual())?.unsubscribe(); // el servidor la borra al primer envío rechazado
}
