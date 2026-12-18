// Vista principal: primero el riesgo, después todo lo que mide la estación.
import { h, s, num, fmtFecha, fmtTs, diaSemana, hace } from './lib.js';
import { ESTADOS, SENSOR, rumbo, frescura, compartir } from './comun.js';
import { chispa, abrirDetalle } from './grafico.js';

const FRASES = {
  alerta: 'Se cumplieron las tres condiciones de infección primaria.',
  atencion: 'Se cumplen dos de las tres condiciones.',
  libre: 'No se dan las condiciones de infección primaria.',
  apagada: 'No hay datos suficientes para evaluar el riesgo.',
};

function medidor(etiqueta, valor, umbral, unidad, tope) {
  const cumple = valor != null && valor >= umbral;
  const pos = (v) => `${Math.min(100, Math.max(0, (v / tope) * 100))}%`;
  const relleno = h('i', {});
  const marca = h('u', {});
  relleno.style.width = valor == null ? '0' : pos(valor);
  marca.style.left = pos(umbral);
  return h('li', { class: cumple ? 'cumple' : '' },
    h('span', {}, etiqueta), h('b', {}, `${num(valor)} ${unidad}`),
    h('div', { class: 'riel' }, relleno, marca),
    h('small', {}, `${cumple ? 'Cumple' : 'No cumple'} · umbral ${umbral} ${unidad}`));
}

function riesgo(est, reglas) {
  const v = est.evaluacion?.valores;
  return h('section', { class: `riesgo e-${est.clave}`, 'aria-labelledby': 't-riesgo' },
    h('p', { class: 'rotulo' }, 'Peronospora', est.referencia && est.clave !== 'apagada' ? ` · 3 días al ${fmtFecha(est.referencia)}` : ''),
    h('h1', { id: 't-riesgo' }, ESTADOS[est.clave].texto),
    h('p', {}, FRASES[est.clave]),
    est.clave !== 'apagada' && v && h('ul', { class: 'medidores' },
      medidor('Mínima más baja', v.tmin, reglas.tminC, '°C', 25),
      medidor('Lluvia acumulada', v.lluvia, reglas.lluviaMm, 'mm', reglas.lluviaMm * 2),
      medidor('Humedad más baja', v.hr, reglas.hrPct, '%', 100)));
}

function proximos(est) {
  if (est.clave === 'apagada' || !est.pronostico.length) return null;
  const texto = { ninguna: 'no', posible: 'posible', probable: 'probable' };
  return h('section', { 'aria-labelledby': 't-prox' },
    h('h2', { id: 't-prox' }, 'Próximos días', h('small', {}, 'vigilancia por pronóstico, no es alerta')),
    h('ol', { class: 'dias' }, est.pronostico.slice(0, 7).map((d) => h('li', { class: `n-${d.nivel}` },
      h('span', {}, diaSemana(d.fecha)), h('b', {}, String(Number(d.fecha.slice(8)))), h('em', {}, texto[d.nivel])))));
}

function brujula(dir) {
  const flecha = s('path', { class: 'flecha', d: 'M20 6 L26 24 L20 20 L14 24 Z' });
  if (dir != null) flecha.setAttribute('transform', `rotate(${(dir + 180) % 360} 20 20)`);
  return s('svg', { class: 'brujula', viewBox: '0 0 40 40', 'aria-hidden': 'true' }, s('circle', { cx: 20, cy: 20, r: 18 }), dir != null && flecha);
}

export function vistaEstacion(est, datos, indice, dialogo) {
  const { sensores } = indice;
  const fresco = frescura(est, indice.generado);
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
    `${est.nombre} — ${ESTADOS[est.clave].texto} por peronospora`,
    `Dato del ${fmtTs(est.ultimoTs ?? indice.generado)} h`,
    val(SENSOR.temp) != null && `Temperatura ${num(val(SENSOR.temp))} °C · Humedad ${num(val(SENSOR.hr), 0)} %`,
    val(SENSOR.viento) != null && `Viento ${num(val(SENSOR.viento))} km/h del ${rumbo(val(SENSOR.dir))}`,
  ].filter(Boolean).join('\n');

  return [
    fresco.nivel === 'caida' && h('p', { class: 'aviso', role: 'alert' }, h('b', {}, 'Esta estación no está enviando datos.'), ` Lo que ves abajo es lo último que mandó, ${est.ultimoTs ? `el ${fmtTs(est.ultimoTs)} h (${hace(fresco.min)})` : 'sin fecha'}. No es el estado actual.`),
    riesgo(est, indice.reglas),
    proximos(est),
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
    h('button', { type: 'button', class: 'boton ancho', onclick: () => compartir(est.nombre, texto()) }, 'Compartir el estado'),
    h('p', { class: 'nota' }, `Maqueta con datos reales tomados el ${fmtTs(indice.generado)} h. Los umbrales de la regla están pendientes de confirmación por COVIAR.`),
  ];
}
