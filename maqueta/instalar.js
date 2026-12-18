// Invitación a instalar la app en la pantalla de inicio (PWA): botón propio en Android/Chrome, instrucciones en iPhone.
import { h } from './lib.js';

const CLAVE = 'maqueta.instalar-descartado';
const SILENCIO_MS = 14 * 24 * 3_600_000;

const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent); // solo Safari puede instalar
const descartada = () => { try { return Date.now() - Number(localStorage.getItem(CLAVE)) < SILENCIO_MS; } catch { return false; } };
const descartar = () => { try { localStorage.setItem(CLAVE, String(Date.now())); } catch { /* sin almacenamiento: vuelve a aparecer */ } };

let cinta = null;
function mostrar(texto, accion) {
  if (cinta || instalada() || descartada()) return;
  cinta = h('aside', { class: 'instalar', role: 'region', 'aria-label': 'Instalar la app' },
    h('p', {}, texto),
    accion,
    h('button', { type: 'button', class: 'enlace', 'aria-label': 'Ahora no', onclick: () => { descartar(); quitar(); } }, '✕'));
  document.body.append(cinta);
}
function quitar() { cinta?.remove(); cinta = null; }

export function iniciarInstalacion() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((err) => console.error(err));
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault(); // el navegador no la muestra solo: la ofrecemos nosotros
    mostrar('Instalá la app en tu teléfono', h('button', { type: 'button', class: 'boton', onclick: async () => { quitar(); await ev.prompt(); } }, 'Instalar'));
  });
  window.addEventListener('appinstalled', quitar);
  if (esIphone()) mostrar('Para instalar la app: tocá Compartir y después «Agregar a pantalla de inicio».', null);
}
