// Vista principal: el clima para todos; la peronospora solo para quien la activa.
import { h, s, num, fmtFecha, fmtTs, diaSemana, hace } from './lib.js';
import { ahora, ESTADOS, SENSOR, rumbo, frescura, compartir, sigueP, guardarSigueP } from './comun.js';
import { chispa, abrirDetalle } from './grafico.js';
import { panelAvisos, cancelarAvisos } from './avisos.js';
import { panelPronostico } from './pronostico.js';

const FRASES = {
  alerta: 'Se cumplieron las tres condiciones de infección primaria.',
  atencion: 'Se cumplen dos de las tres condiciones.',
  libre: 'No se dan las condiciones de infección primaria.',
  apagada: 'No hay datos suficientes para evaluar el riesgo.',
};

// Cada condición es un anillo: se completa cuando el valor llega al umbral.
function anillo(etiqueta, valor, umbral, unidad) {
  const cumple = valor != null && valor >= umbral;
  const parte = valor == null ? 0 : Math.min(100, Math.max(0, (valor / umbral) * 100));
  return h('li', { class: cumple ? 'cumple' : '' },
    h('div', { class: 'anillo' },
      s('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' },
        s('circle', { class: 'pista', cx: 50, cy: 50, r: 43 }),
        s('circle', { class: 'avance', cx: 50, cy: 50, r: 43, pathLength: 100, 'stroke-dasharray': `${parte} 100`, transform: 'rotate(-90 50 50)' })),
      h('b', {}, num(valor), h('i', {}, unidad))),
    h('span', {}, etiqueta),
    h('small', {}, `${cumple ? '✓ supera' : 'falta para'} ${umbral} ${unidad}`));
}

function riesgo(est, reglas) {
  const v = est.evaluacion?.valores;
  return h('section', { class: `riesgo e-${est.clave}`, 'aria-labelledby': 't-riesgo' },
    h('p', { class: 'rotulo' }, 'Peronospora', est.referencia && est.clave !== 'apagada' ? ` · 3 días al ${fmtFecha(est.referencia)}` : ''),
    h('h2', { id: 't-riesgo' }, ESTADOS[est.clave].texto),
    h('p', { class: 'frase' }, FRASES[est.clave]),
    est.clave !== 'apagada' && v && h('ul', { class: 'anillos' },
      anillo('Mínima', v.tmin, reglas.tminC, '°C'),
      anillo('Lluvia', v.lluvia, reglas.lluviaMm, 'mm'),
      anillo('Humedad', v.hr, reglas.hrPct, '%')));
}

function proximos(est) {
  if (est.clave === 'apagada' || !est.pronostico.length) return null;
  const texto = { ninguna: 'no', posible: 'posible', probable: 'probable' };
  return h('section', { 'aria-labelledby': 't-prox' },
    h('h2', { id: 't-prox' }, 'Peronospora: próximos días', h('small', {}, 'vigilancia por pronóstico, no es alerta')),
    h('ol', { class: 'dias' }, est.pronostico.slice(0, 7).map((d) => h('li', { class: `n-${d.nivel}` },
      h('span', {}, diaSemana(d.fecha)), h('b', {}, String(Number(d.fecha.slice(8)))), h('em', {}, texto[d.nivel])))));
}

function brujula(dir) {
  const flecha = s('path', { class: 'flecha', d: 'M20 6 L26 24 L20 20 L14 24 Z' });
  if (dir != null) flecha.setAttribute('transform', `rotate(${(dir + 180) % 360} 20 20)`);
  return s('svg', { class: 'brujula', viewBox: '0 0 40 40', 'aria-hidden': 'true' }, s('circle', { cx: 20, cy: 20, r: 18 }), dir != null && flecha);
}

function ahoraEnLaEstacion(est, fresco) {
  const val = (id) => est.ultimo[id]?.valor ?? null;
  const dato = (etiqueta, valor) => (valor == null ? null : h('li', {}, h('span', {}, etiqueta), h('b', {}, valor)));
  const temp = val(SENSOR.temp);
  return h('section', { class: `clima ${fresco.nivel}`, 'aria-label': 'Clima ahora' },
    h('p', { class: 'temp' }, temp == null ? '–' : num(temp), h('i', {}, '°C')),
    val(SENSOR.sensacion) != null && h('p', { class: 'sensacion' }, `Sensación ${num(val(SENSOR.sensacion))} °C`),
    h('ul', {},
      dato('Lluvia hoy', val(SENSOR.lluviaDia) == null ? null : `${num(val(SENSOR.lluviaDia))} mm`),
      dato('Humedad', val(SENSOR.hr) == null ? null : `${num(val(SENSOR.hr), 0)} %`),
      dato(`Viento ${rumbo(val(SENSOR.dir))}`, val(SENSOR.viento) == null ? null : `${num(val(SENSOR.viento))} km/h`)));
}

function peronospora(est, indice, repintar) {
  if (!sigueP()) {
    return h('section', { class: 'opcional' },
      h('h2', {}, '¿Tenés viña?'),
      h('p', {}, 'Podés seguir el riesgo de peronospora en esta y otras estaciones, con aviso al teléfono.'),
      h('button', { type: 'button', class: 'boton-linea', onclick: () => { guardarSigueP(true); repintar(); } }, 'Seguir la peronospora'));
  }
  return h('div', { class: 'sanidad' },
    riesgo(est, indice.reglas),
    panelAvisos(est),
    proximos(est),
    h('p', { class: 'nota' }, 'Los umbrales de la regla están pendientes de confirmación por COVIAR. ',
      h('button', { type: 'button', class: 'enlace', onclick: () => { guardarSigueP(false); cancelarAvisos().catch((err) => console.error(err)); repintar(); } }, 'Dejar de seguir la peronospora')));
}

export function vistaEstacion(est, datos, indice, dialogo, repintar) {
  const { sensores } = indice;
  const fresco = frescura(est, ahora());
  const val = (id) => est.ultimo[id]?.valor ?? null;

  const ficha = (id, titulo, { grande = false, extra = null, dec = 1, detalle = null } = {}) => {
    if (val(id) == null) return null;
    const unidad = { 'Vcc': 'V', 'w/m2': 'W/m²', 'Km/h': 'km/h', 'mm/dia': 'mm/día' }[sensores[id].unidad] ?? sensores[id].unidad;
    return h('button', { type: 'button', class: `ficha${grande ? ' grande' : ''}`, onclick: () => abrirDetalle(dialogo, { estacion: est, id, titulo, unidad, serie: datos.series[id], campania: datos.campania }) },
      h('span', {}, titulo), extra,
      h('b', {}, num(val(id), dec), h('i', {}, unidad)),
      detalle && h('small', {}, detalle),
      chispa(datos.series[id], id === SENSOR.lluvia));
  };
  const grupo = (titulo, fichas) => (fichas.some(Boolean) ? h('section', {}, h('h2', {}, titulo), h('div', { class: 'fichas' }, fichas)) : null);

  const texto = () => [
    est.nombre,
    `Dato del ${fmtTs(est.ultimoTs ?? indice.generado)} h`,
    val(SENSOR.temp) != null && `Temperatura ${num(val(SENSOR.temp))} °C · Humedad ${num(val(SENSOR.hr), 0)} %`,
    val(SENSOR.viento) != null && `Viento ${num(val(SENSOR.viento))} km/h del ${rumbo(val(SENSOR.dir))}`,
    sigueP() && `Peronospora: ${ESTADOS[est.clave].texto}`,
  ].filter(Boolean).join('\n');

  return [
    fresco.nivel === 'caida' && h('p', { class: 'aviso', role: 'alert' }, h('b', {}, 'Esta estación no está enviando datos.'), ` Lo que ves abajo es lo último que mandó, ${est.ultimoTs ? `el ${fmtTs(est.ultimoTs)} h (${hace(fresco.min)})` : 'sin fecha'}. No es el estado actual.`),
    ahoraEnLaEstacion(est, fresco),
    panelPronostico(est),
    sigueP() && peronospora(est, indice, repintar),
    h('div', { class: fresco.nivel === 'caida' ? 'viejo' : '' },
      grupo('Aire', [
        ficha(SENSOR.temp, 'Temperatura', { grande: true, detalle: val(SENSOR.sensacion) != null ? `Sensación ${num(val(SENSOR.sensacion))} °C` : null }),
        ficha(SENSOR.hr, 'Humedad', { grande: true, dec: 0 }),
        ficha(SENSOR.rocio, 'Punto de rocío'),
        ficha(SENSOR.bulbo, 'Bulbo húmedo'),
        ficha(SENSOR.sensacion, 'Sensación térmica'),
        ficha(SENSOR.presion, 'Presión'),
      ]),
      grupo('Agua', [
        ficha(SENSOR.lluvia, 'Lluvia', { detalle: 'Última medición' }),
        ficha(SENSOR.lluviaDia, 'Acumulada del día'),
        ficha(SENSOR.et, 'Evapotranspiración'),
      ]),
      grupo('Viento', [
        ficha(SENSOR.viento, 'Viento', { extra: brujula(val(SENSOR.dir)), detalle: `Desde el ${rumbo(val(SENSOR.dir))}` }),
        ficha(SENSOR.rafaga, 'Ráfaga', { extra: brujula(val(SENSOR.dirRafaga)), detalle: `Desde el ${rumbo(val(SENSOR.dirRafaga))}` }),
      ]),
      grupo('Sol', [ficha(SENSOR.radiacion, 'Radiación solar', { dec: 0 })]),
      grupo('Equipo', [ficha(SENSOR.bateria, 'Batería', { dec: 2, detalle: est.bateriaBaja ? 'Batería baja' : 'Normal' })])),
    !sigueP() && peronospora(est, indice, repintar),
    h('button', { type: 'button', class: 'boton ancho', onclick: () => compartir(est.nombre, texto()) }, 'Compartir el clima'),
    h('p', { class: 'nota' }, `Maqueta con datos reales, actualizados el ${fmtTs(indice.generado)} h.`),
  ];
}
