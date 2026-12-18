// Navegación, selector de estación, mapa y lista de la red.
import { $, h, poner, hace, por, fmtTs, num } from './lib.js';
import { ahora, ESTADOS, frescura, cargarIndice, cargarEstacion, sigueP, SENSOR } from './comun.js';
import { vistaEstacion } from './estacion.js';
import { vistaRadar } from './radar.js';
import { iniciarInstalacion } from './instalar.js';

const CLAVE_GUARDADA = 'maqueta.estacion';
const vista = $('#vista');
const selector = $('#selector');
const detalle = $('#detalle');
let indice;
let actual;
let mapa;
let distanciaKm = null; // solo cuando la estación se eligió por ubicación
let eligioAMano = false;

const leerGuardada = () => { try { return Number(localStorage.getItem(CLAVE_GUARDADA)); } catch { return 0; } };
const guardar = (id) => { try { localStorage.setItem(CLAVE_GUARDADA, String(id)); } catch { /* sin almacenamiento: se elige de nuevo */ } };

const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es');
const porRiesgo = (a, b) => ESTADOS[a.clave].orden - ESTADOS[b.clave].orden || porNombre(a, b);
const porClima = (a, b) => caida(a) - caida(b) || porNombre(a, b); // las que no envían datos, al final
const orden = () => (sigueP() ? porRiesgo : porClima);
const caida = (est) => frescura(est, ahora()).nivel === 'caida';
// Sin peronospora el color solo dice si la estación está enviando datos.
const colorDe = (est) => (sigueP() ? `e-${est.clave}` : caida(est) ? 'e-apagada' : 'e-clima');
const temperatura = (est, dec = 1) => (caida(est) || est.ultimo[SENSOR.temp] == null ? '–' : `${num(est.ultimo[SENSOR.temp].valor, dec)}°`);

function fila(est) {
  const { min, nivel } = frescura(est, ahora());
  return h('button', { type: 'button', class: 'fila', onclick: () => elegir(est.id) },
    h('span', { class: `punto ${colorDe(est)}` }),
    h('span', { class: 'fila-nombre' }, est.nombre, h('small', {}, nivel === 'caida' ? `Sin datos ${hace(min)}` : est.zona)),
    sigueP() ? h('span', { class: `etiqueta e-${est.clave}` }, ESTADOS[est.clave].corto) : h('span', { class: 'fila-temp' }, temperatura(est)));
}

function elegir(id, km = null) {
  distanciaKm = km;
  eligioAMano = km == null;
  actual = indice.estaciones.find((e) => e.id === id);
  guardar(id);
  if (selector.open) selector.close();
  if (location.hash === '#estacion') pintar();
  else location.hash = 'estacion';
}

function cabecera() {
  const { min, nivel } = frescura(actual, ahora());
  $('#nombre').textContent = actual.nombre;
  $('#punto').className = `punto ${colorDe(actual)}`;
  const edad = $('#edad');
  const cerca = distanciaKm == null ? '' : `La más cercana, a ${distanciaKm < 1 ? 'menos de 1' : Math.round(distanciaKm)} km · `;
  edad.textContent = cerca + (actual.ultimoTs ? `Último dato ${hace(min)}` : 'Sin datos');
  edad.className = `edad ${nivel}`;
}

function vistaMapa() {
  const riesgo = sigueP();
  const lienzo = h('div', { id: 'mapa', role: 'region', 'aria-label': 'Mapa de estaciones' });
  const leyenda = riesgo
    ? h('ul', { class: 'leyenda' }, Object.entries(ESTADOS).map(([k, v]) => h('li', {}, h('span', { class: `punto e-${k}` }), `${v.texto} (${indice.estaciones.filter((e) => e.clave === k).length})`)))
    : h('p', { class: 'nota' }, 'Temperatura ahora en cada estación. Las grises no están enviando datos.');
  poner(vista, lienzo, leyenda);
  mapa = L.map(lienzo, { scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: '© OpenStreetMap' }).addTo(mapa);
  const marcas = indice.estaciones.map((est) => {
    const activa = est.id === actual.id ? ' activa' : '';
    const icon = riesgo
      ? L.divIcon({ className: `marca e-${est.clave}${activa}`, iconSize: [22, 22] })
      : L.divIcon({ className: `marca-temp${caida(est) ? ' caida' : ''}${activa}`, iconSize: [38, 26], html: temperatura(est, 0) });
    return L.marker([est.lat, est.lng], { icon, title: `${est.nombre}: ${riesgo ? ESTADOS[est.clave].texto : temperatura(est)}` }).on('click', () => elegir(est.id)).addTo(mapa);
  });
  mapa.fitBounds(L.featureGroup(marcas).getBounds(), { padding: [24, 24] });
}

function vistaRed() {
  const propias = indice.estaciones.filter((e) => e.red === 'coviar').sort(orden());
  const otras = indice.estaciones.filter((e) => e.red !== 'coviar').sort(orden());
  poner(vista,
    h('h1', { class: 'titulo' }, sigueP() ? 'La red hoy' : 'La red ahora'),
    h('p', { class: 'nota' }, `${sigueP() ? 'Ordenada por riesgo de peronospora. ' : ''}Datos al ${fmtTs(indice.generado)} h.`),
    h('div', {}, propias.map(fila)),
    h('h2', {}, 'Fuera de la red COVIAR'),
    h('div', {}, otras.map(fila)));
}

async function pintar() {
  const nombre = location.hash.slice(1) || 'estacion';
  for (const a of document.querySelectorAll('.pie a')) a.toggleAttribute('aria-current', a.dataset.vista === nombre);
  if (mapa) { mapa.remove(); mapa = null; }
  cabecera();
  if (nombre === 'mapa') vistaMapa();
  else if (nombre === 'red') vistaRed();
  else if (nombre === 'radar') vistaRadar(vista, actual);
  else {
    const pedida = actual;
    const datos = await cargarEstacion(pedida.id);
    if (pedida !== actual || (location.hash.slice(1) || 'estacion') !== 'estacion') return;
    poner(vista, ...vistaEstacion(pedida, datos, indice, detalle, pintar).filter(Boolean));
  }
  window.scrollTo(0, 0);
}

function listar(filtro = '') {
  const q = filtro.trim().toLowerCase();
  const zonas = por(indice.estaciones.filter((e) => `${e.nombre} ${e.zona}`.toLowerCase().includes(q)), (e) => e.zona);
  poner($('#lista'), Object.entries(zonas).sort(([a], [b]) => a.localeCompare(b, 'es')).flatMap(([zona, lista]) => [h('h3', {}, zona), ...lista.map(fila)]));
}

const KM_POR_GRADO = 111.2;
const distancia = (e, c) => KM_POR_GRADO * Math.hypot(e.lat - c.latitude, (e.lng - c.longitude) * Math.cos((c.latitude * Math.PI) / 180));

// La más cercana que esté enviando datos: una estación caída no sirve como pantalla de inicio.
function cercanaA(coords) {
  const vivas = indice.estaciones.filter((e) => !caida(e));
  return (vivas.length ? vivas : indice.estaciones).map((e) => ({ e, km: distancia(e, coords) })).sort((a, b) => a.km - b.km)[0];
}

function ubicar({ automatico }) {
  const boton = $('#cerca');
  const fallo = () => { if (!automatico) boton.textContent = 'No se pudo obtener tu ubicación'; };
  if (!navigator.geolocation) return fallo();
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    if (automatico && eligioAMano) return; // si mientras tanto eligió otra, manda su elección
    const { e, km } = cercanaA(coords);
    elegir(e.id, km);
  }, fallo, { timeout: 10_000, maximumAge: 600_000 });
  return null;
}

async function iniciar() {
  iniciarInstalacion();
  indice = await cargarIndice();
  const delAviso = Number(new URLSearchParams(location.search).get('estacion'));
  if (indice.estaciones.some((e) => e.id === delAviso)) eligioAMano = true; // abrió desde un aviso: manda esa estación
  const guardada = eligioAMano ? delAviso : leerGuardada();
  actual = indice.estaciones.find((e) => e.id === guardada) ?? indice.estaciones.filter((e) => e.red === 'coviar' && /Sur/.test(e.zona) && !caida(e)).sort(porNombre)[0] ?? indice.estaciones[0];
  $('#elegir').addEventListener('click', () => { $('#buscar').value = ''; listar(); selector.showModal(); });
  $('#buscar').addEventListener('input', (ev) => listar(ev.target.value));
  $('#cerca').addEventListener('click', () => ubicar({ automatico: false }));
  selector.querySelector('[data-cerrar]').addEventListener('click', () => selector.close());
  window.addEventListener('hashchange', pintar);
  await pintar();
  ubicar({ automatico: true });
}

iniciar().catch((err) => {
  console.error(err);
  poner(vista, h('p', { class: 'aviso' }, 'No se pudieron cargar los datos. Probá de nuevo en un momento.'));
});

// Al volver a la app después de un rato se recarga, para no mostrar mediciones viejas.
let ocultaDesde = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) ocultaDesde = Date.now();
  else if (ocultaDesde && Date.now() - ocultaDesde > 15 * 60_000) location.reload();
});
