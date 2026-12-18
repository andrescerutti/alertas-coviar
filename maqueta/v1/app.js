// Navegación, selector de estación, mapa y lista de la red.
import { $, h, poner, hace, por, fmtTs } from './lib.js';
import { ESTADOS, frescura, cargarIndice, cargarEstacion } from './comun.js';
import { vistaEstacion } from './estacion.js';

const CLAVE_GUARDADA = 'maqueta.estacion';
const vista = $('#vista');
const selector = $('#selector');
const detalle = $('#detalle');
let indice;
let actual;
let mapa;

const leerGuardada = () => { try { return Number(localStorage.getItem(CLAVE_GUARDADA)); } catch { return 0; } };
const guardar = (id) => { try { localStorage.setItem(CLAVE_GUARDADA, String(id)); } catch { /* sin almacenamiento: se elige de nuevo */ } };

const porRiesgo = (a, b) => ESTADOS[a.clave].orden - ESTADOS[b.clave].orden || a.nombre.localeCompare(b.nombre, 'es');

function fila(est) {
  const { min, nivel } = frescura(est, indice.generado);
  return h('button', { type: 'button', class: 'fila', onclick: () => elegir(est.id) },
    h('span', { class: `punto e-${est.clave}` }),
    h('span', { class: 'fila-nombre' }, est.nombre, h('small', {}, nivel === 'caida' ? `Sin datos ${hace(min)}` : est.zona)),
    h('span', { class: `etiqueta e-${est.clave}` }, ESTADOS[est.clave].corto));
}

function elegir(id) {
  actual = indice.estaciones.find((e) => e.id === id);
  guardar(id);
  if (selector.open) selector.close();
  if (location.hash === '#estacion') pintar();
  else location.hash = 'estacion';
}

function cabecera() {
  const { min, nivel } = frescura(actual, indice.generado);
  $('#nombre').textContent = actual.nombre;
  $('#punto').className = `punto e-${actual.clave}`;
  const edad = $('#edad');
  edad.textContent = actual.ultimoTs ? `Último dato ${hace(min)}` : 'Sin datos';
  edad.className = `edad ${nivel}`;
}

function vistaMapa() {
  const lienzo = h('div', { id: 'mapa', role: 'region', 'aria-label': 'Mapa de estaciones' });
  const leyenda = h('ul', { class: 'leyenda' }, Object.entries(ESTADOS).map(([k, v]) => h('li', {}, h('span', { class: `punto e-${k}` }), `${v.texto} (${indice.estaciones.filter((e) => e.clave === k).length})`)));
  poner(vista, lienzo, leyenda);
  mapa = L.map(lienzo, { scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: '© OpenStreetMap' }).addTo(mapa);
  const marcas = indice.estaciones.map((est) => L.marker([est.lat, est.lng], {
    icon: L.divIcon({ className: `marca e-${est.clave}${est.id === actual.id ? ' activa' : ''}`, iconSize: [22, 22] }),
    title: `${est.nombre}: ${ESTADOS[est.clave].texto}`,
  }).on('click', () => elegir(est.id)).addTo(mapa));
  mapa.fitBounds(L.featureGroup(marcas).getBounds(), { padding: [24, 24] });
}

function vistaRed() {
  const propias = indice.estaciones.filter((e) => e.red === 'coviar').sort(porRiesgo);
  const otras = indice.estaciones.filter((e) => e.red !== 'coviar').sort(porRiesgo);
  poner(vista,
    h('h1', { class: 'titulo' }, 'La red hoy'),
    h('p', { class: 'nota' }, `Ordenada por riesgo. Datos al ${fmtTs(indice.generado)} h.`),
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
  else {
    const pedida = actual;
    const datos = await cargarEstacion(pedida.id);
    if (pedida !== actual || (location.hash.slice(1) || 'estacion') !== 'estacion') return;
    poner(vista, ...vistaEstacion(pedida, datos, indice, detalle));
  }
  window.scrollTo(0, 0);
}

function listar(filtro = '') {
  const q = filtro.trim().toLowerCase();
  const zonas = por(indice.estaciones.filter((e) => `${e.nombre} ${e.zona}`.toLowerCase().includes(q)), (e) => e.zona);
  poner($('#lista'), Object.entries(zonas).sort(([a], [b]) => a.localeCompare(b, 'es')).flatMap(([zona, lista]) => [h('h3', {}, zona), ...lista.map(fila)]));
}

function masCercana() {
  const boton = $('#cerca');
  const fallo = () => { boton.textContent = 'No se pudo obtener tu ubicación'; };
  if (!navigator.geolocation) return fallo();
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    const distancia = (e) => Math.hypot(e.lat - coords.latitude, (e.lng - coords.longitude) * Math.cos((coords.latitude * Math.PI) / 180));
    elegir([...indice.estaciones].sort((a, b) => distancia(a) - distancia(b))[0].id);
  }, fallo, { timeout: 8000 });
  return null;
}

async function iniciar() {
  indice = await cargarIndice();
  const guardada = leerGuardada();
  actual = indice.estaciones.find((e) => e.id === guardada) ?? indice.estaciones.filter((e) => e.red === 'coviar' && /Sur/.test(e.zona)).sort(porRiesgo)[0] ?? indice.estaciones[0];
  $('#elegir').addEventListener('click', () => { $('#buscar').value = ''; listar(); selector.showModal(); });
  $('#buscar').addEventListener('input', (ev) => listar(ev.target.value));
  $('#cerca').addEventListener('click', masCercana);
  selector.querySelector('[data-cerrar]').addEventListener('click', () => selector.close());
  window.addEventListener('hashchange', pintar);
  await pintar();
}

iniciar().catch((err) => {
  console.error(err);
  poner(vista, h('p', { class: 'aviso' }, 'No se pudieron cargar los datos. Probá de nuevo en un momento.'));
});
