// Pronóstico del tiempo de Open-Meteo para la ubicación de la estación (sin ajustar con sus mediciones).
import { h, num, diaSemana } from './lib.js';

const URL_BASE = 'https://api.open-meteo.com/v1/forecast';
const cache = new Map();

// Códigos WMO agrupados en lo que le importa a quien mira el cielo.
const CIELO = [[0, '☀️', 'Despejado'], [2, '🌤️', 'Algo nublado'], [3, '☁️', 'Nublado'], [48, '🌫️', 'Niebla'], [57, '🌦️', 'Llovizna'], [67, '🌧️', 'Lluvia'], [77, '🌨️', 'Nieve'], [82, '🌧️', 'Chaparrones'], [86, '🌨️', 'Nieve'], [99, '⛈️', 'Tormenta']];
const cielo = (codigo) => CIELO.find(([tope]) => codigo <= tope) ?? [0, '·', 'Sin dato'];

async function pedir(est) {
  const params = new URLSearchParams({ latitude: est.lat, longitude: est.lng, timezone: 'America/Argentina/Mendoza', forecast_days: 7, daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max' });
  const res = await fetch(`${URL_BASE}?${params}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Open-Meteo: ${res.status}`);
  return (await res.json()).daily;
}

function dia(d, i) {
  const [, icono, texto] = cielo(d.weather_code[i]);
  const lluvia = d.precipitation_sum[i];
  return h('li', {},
    h('span', { class: 'dia' }, i === 0 ? 'Hoy' : diaSemana(d.time[i])),
    h('span', { class: 'cielo', role: 'img', 'aria-label': texto, title: texto }, icono),
    h('span', { class: 'agua' }, lluvia >= 0.1 ? `${num(lluvia)} mm` : '', h('small', {}, d.precipitation_probability_max[i] >= 20 ? `${d.precipitation_probability_max[i]} %` : '')),
    h('span', { class: 'rafaga' }, `${num(d.wind_gusts_10m_max[i], 0)} km/h`),
    h('span', { class: 'temps' }, h('small', {}, `${num(d.temperature_2m_min[i], 0)}°`), h('b', {}, `${num(d.temperature_2m_max[i], 0)}°`)));
}

export function panelPronostico(est) {
  const lista = h('ol', { class: 'semana' });
  const estado = h('p', { class: 'nota' }, 'Cargando pronóstico…');
  if (!cache.has(est.id)) cache.set(est.id, pedir(est).catch((err) => { cache.delete(est.id); throw err; }));
  cache.get(est.id).then((d) => {
    lista.append(...d.time.map((_, i) => dia(d, i)));
    estado.textContent = 'Pronóstico de Open-Meteo: lluvia, ráfaga máxima, mínima y máxima.';
  }, () => { estado.textContent = 'No se pudo cargar el pronóstico. Probá en un momento.'; });
  return h('section', { 'aria-labelledby': 't-pron' }, h('h2', { id: 't-pron' }, 'Pronóstico'), lista, estado);
}
