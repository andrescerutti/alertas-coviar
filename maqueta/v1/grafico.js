// Gráficos SVG: chispa de 24 h para las fichas y hoja de detalle con rangos, lectura al tocar, tabla y CSV.
import { h, s, num, fmtFecha, fmtTs, poner } from './lib.js';
import { msDe, compartir } from './comun.js';

const RANGOS = [['24 h', 1], ['7 días', 7], ['30 días', 30], ['Campaña', 0]];
const CAMPANIA = { 11: ['tmin', 'Temperatura mínima de cada día, desde el 1 de septiembre'], 12: ['hrMedia', 'Media de cada día'], 5: ['lluvia', 'Lluvia de cada día'] };

export function ultimasHoras(serie, dias) {
  if (!serie?.length) return [];
  const desde = msDe(serie.at(-1)[0]) - dias * 86_400_000;
  return serie.filter(([t]) => msDe(t) > desde);
}

export function chispa(serie, barras) {
  const puntos = ultimasHoras(serie, 1);
  if (puntos.length < 2) return null;
  const vals = puntos.map((p) => p[1]);
  const min = barras ? 0 : Math.min(...vals);
  const max = Math.max(...vals, min + 1);
  const y = (v) => 26 - ((v - min) / (max - min)) * 24;
  const x = (i) => (i / (puntos.length - 1)) * 100;
  const forma = barras
    ? vals.map((v, i) => s('rect', { x: x(i) * 0.96, width: 2.4, y: y(v), height: 26 - y(v) }))
    : [s('polyline', { points: vals.map((v, i) => `${x(i)},${y(v)}`).join(' ') })];
  return s('svg', { class: 'chispa', viewBox: '0 0 100 28', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, ...forma);
}

function dibujar(puntos, { barras, unidad, etiqueta, lectura }) {
  const W = 360, H = 190, izq = 38, der = 6, arr = 8, aba = 18;
  const ancho = W - izq - der, alto = H - arr - aba;
  const vals = puntos.map((p) => p[1]);
  let min = barras ? 0 : Math.floor(Math.min(...vals));
  let max = Math.ceil(Math.max(...vals));
  if (max <= min) max = min + 1;
  const paso = ancho / puntos.length;
  const x = (i) => izq + paso * (i + 0.5);
  const y = (v) => arr + alto - ((v - min) / (max - min)) * alto;
  const svg = s('svg', { class: 'grafico', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': etiqueta });

  for (const v of [min, (min + max) / 2, max]) {
    svg.append(s('line', { class: 'guia', x1: izq, x2: W - der, y1: y(v), y2: y(v) }), s('text', { class: 'eje', x: izq - 5, y: y(v) + 3, 'text-anchor': 'end' }, num(v, max - min < 5 ? 1 : 0)));
  }
  if (barras) puntos.forEach(([, v], i) => { if (v > 0) svg.append(s('rect', { class: 'barra-g', x: x(i) - paso * 0.4, width: Math.max(paso * 0.8, 0.8), y: y(v), height: arr + alto - y(v) })); });
  else svg.append(s('polyline', { class: 'linea-g', points: vals.map((v, i) => `${x(i)},${y(v)}`).join(' ') }));
  for (const i of [0, Math.floor(puntos.length / 2), puntos.length - 1]) {
    const t = puntos[i][0];
    const texto = puntos.length <= 26 && t.length > 10 ? `${t.slice(11, 13)} h` : fmtFecha(t.slice(0, 10));
    svg.append(s('text', { class: 'eje', x: x(i), y: H - 4, 'text-anchor': i === 0 ? 'start' : i === puntos.length - 1 ? 'end' : 'middle' }, texto));
  }

  const cursor = s('line', { class: 'cursor', y1: arr, y2: arr + alto, x1: -9, x2: -9 });
  svg.append(cursor);
  const leer = (ev) => {
    const caja = svg.getBoundingClientRect();
    const i = Math.min(puntos.length - 1, Math.max(0, Math.floor((((ev.clientX - caja.left) / caja.width) * W - izq) / paso)));
    cursor.setAttribute('x1', x(i));
    cursor.setAttribute('x2', x(i));
    const t = puntos[i][0];
    lectura.textContent = `${t.length > 10 ? `${fmtTs(t)} h` : fmtFecha(t)}  ·  ${num(puntos[i][1])} ${unidad}`;
  };
  svg.addEventListener('pointerdown', leer);
  svg.addEventListener('pointermove', leer);
  return svg;
}

const resumen = (vals, barras, unidad, nombres = ['Mínima', 'Promedio', 'Máxima']) => (barras
  ? [['Total', vals.reduce((a, b) => a + b, 0)], ['Pico', Math.max(...vals)]]
  : [[nombres[0], Math.min(...vals)], [nombres[1], vals.reduce((a, b) => a + b, 0) / vals.length], [nombres[2], Math.max(...vals)]]
).map(([k, v]) => h('div', {}, h('span', {}, k), h('b', {}, num(v), h('i', {}, unidad))));

function descargar(nombre, puntos, unidad) {
  const csv = `fecha;valor (${unidad})\n${puntos.map(([t, v]) => `${t};${String(v).replace('.', ',')}`).join('\n')}\n`;
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv' }));
  const a = h('a', { href: url, download: nombre });
  a.click();
  URL.revokeObjectURL(url);
}

export function abrirDetalle(dialogo, { estacion, id, titulo, unidad, serie, campania }) {
  const barras = id === 5;
  const cuerpo = h('div', {});
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Período' });
  const deCampania = CAMPANIA[id];

  const mostrar = (dias) => {
    const puntos = dias ? ultimasHoras(serie, dias) : campania.filter((d) => d[deCampania[0]] != null).map((d) => [d.fecha, d[deCampania[0]]]);
    for (const b of chips.children) b.setAttribute('aria-pressed', String(Number(b.dataset.dias) === dias));
    if (!puntos.length) return poner(cuerpo, h('p', { class: 'vacio' }, 'La estación no envió este dato en el período.'));
    const lectura = h('p', { class: 'lectura' }, 'Tocá el gráfico para leer un valor');
    poner(cuerpo,
      h('div', { class: 'cifras' }, resumen(puntos.map((p) => p[1]), barras, unidad, !dias && id === 11 ? ['La más baja', 'Promedio', 'La más alta'] : undefined)),
      !dias && h('p', { class: 'aclara' }, deCampania[1]),
      lectura,
      dibujar(puntos, { barras, unidad, etiqueta: titulo, lectura }),
      h('details', {}, h('summary', {}, 'Ver la tabla'),
        h('table', {}, h('tbody', {}, [...puntos].reverse().slice(0, 200).map(([t, v]) => h('tr', {}, h('th', {}, t.length > 10 ? `${fmtTs(t)} h` : fmtFecha(t)), h('td', {}, `${num(v)} ${unidad}`)))))),
      h('div', { class: 'acciones' },
        h('button', { type: 'button', class: 'boton-linea', onclick: () => descargar(`${estacion.nombre}-${titulo}.csv`, puntos, unidad) }, 'Descargar planilla'),
        h('button', { type: 'button', class: 'boton', onclick: () => compartir(titulo, `${estacion.nombre} · ${titulo}\n${resumen(puntos.map((p) => p[1]), barras, unidad).map((n) => `${n.firstChild.textContent}: ${n.lastChild.textContent}`).join('\n')}`) }, 'Compartir')));
    return null;
  };

  for (const [texto, dias] of RANGOS) {
    if (!dias && !(deCampania && campania.length)) continue;
    chips.append(h('button', { type: 'button', 'data-dias': String(dias), onclick: () => mostrar(dias) }, texto));
  }
  poner(dialogo, h('div', { class: 'hoja-cab' }, h('h2', {}, titulo, h('small', {}, estacion.nombre)), h('button', { type: 'button', onclick: () => dialogo.close() }, 'Cerrar')), chips, cuerpo);
  mostrar(7);
  dialogo.showModal();
}
