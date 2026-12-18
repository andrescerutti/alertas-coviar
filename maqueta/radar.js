// Radar de la Dirección de Contingencias de Mendoza: se muestran sus imágenes públicas, sin copiarlas.
import { h, poner } from './lib.js';

const BASE = 'https://www2.contingencias.mendoza.gov.ar/radar';
const VISTAS = [['animacion', 'Animación'], ['norte', 'Norte'], ['centro', 'Centro'], ['sur', 'Sur']];
const ZONAS = { Sur: 'sur', Este: 'norte', Centro: 'norte', 'Valle de Uco': 'centro' };
const RENOVAR_MS = 5 * 60_000;

export function vistaRadar(vista, estacion) {
  const imagen = h('img', { class: 'radar', alt: 'Imagen del radar meteorológico de Mendoza' });
  const falla = h('p', { class: 'nota', hidden: true }, 'No se pudo cargar la imagen. Probá en unos minutos o mirala en el sitio de Contingencias.');
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Zona' });
  imagen.addEventListener('error', () => { falla.hidden = false; });
  const mostrar = (id) => {
    falla.hidden = true;
    // El parámetro cambia cada 5 minutos para que el navegador no muestre una imagen vieja.
    imagen.src = `${BASE}/${id}.gif?t=${Math.floor(Date.now() / RENOVAR_MS)}`;
    for (const b of chips.children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
  };
  chips.append(...VISTAS.map(([id, texto]) => h('button', { type: 'button', 'data-id': id, onclick: () => mostrar(id) }, texto)));
  poner(vista,
    h('h1', { class: 'titulo' }, 'Radar'),
    chips,
    h('a', { href: `${BASE}/animacion.gif`, target: '_blank', rel: 'noopener', class: 'radar-marco' }, imagen),
    falla,
    h('p', { class: 'nota' }, 'La hora impresa en la imagen está en UTC: restale 3 horas. Tocá la imagen para verla grande.'),
    h('p', { class: 'nota' }, 'Fuente: ', h('a', { href: 'https://www.mendoza.gov.ar/contingencias/radar/', target: '_blank', rel: 'noopener' }, 'Dirección de Contingencias Climáticas de Mendoza'), '.'));
  mostrar(ZONAS[estacion.zona] ?? 'animacion');
  const enlace = vista.querySelector('.radar-marco');
  enlace.addEventListener('click', () => { enlace.href = imagen.src; });
}
