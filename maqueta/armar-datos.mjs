// Foto de datos reales para la maqueta: todos los sensores de cada estación, por hora, últimos 30 días.
// Uso: node maqueta/armar-datos.mjs            foto local en maqueta/datos/ (parte de lo publicado)
//      node maqueta/armar-datos.mjs <carpeta>  en la corrida horaria: parte de dist/data recién armado
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClientePegasus } from '../src/pegasus.js';
import { nombreCorto, zonaDe, redDe } from '../src/config.js';
import { sumarDias, evaluarVentanas } from '../src/motor.js';
import { ahoraLocal } from '../src/ingesta.js';
import { evaluarRed, REF } from '../dist/datos.js';

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITIO = 'https://andrescerutti.github.io/alertas-coviar';
const DIAS = 30;
const CAMPANIA_DESDE = '2026-09-01';
const ID = { lluvia: 5, dir: 8, rafaga: 9, dirRafaga: 10, lluviaDia: 30, et: 37 };

const DESTINO = process.argv[2]; // sin destino: maqueta local
const SALIDA = DESTINO ?? join(AQUI, 'datos');
const publicado = async (ruta) => {
  if (DESTINO) return JSON.parse(readFileSync(join(AQUI, '../dist/data', ruta), 'utf8'));
  const res = await fetch(`${SITIO}/data/${ruta}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${ruta}: ${res.status}`);
  return res.json();
};
const red = (n) => Math.round(n * 100) / 100;

function agregar(idSensor, valores) {
  if (idSensor === ID.lluvia) return red(valores.reduce((a, b) => a + b, 0));
  if (idSensor === ID.rafaga) return Math.max(...valores);
  if (idSensor === ID.dir || idSensor === ID.dirRafaga) {
    const rad = valores.map((v) => (v * Math.PI) / 180);
    const ang = Math.atan2(rad.reduce((a, r) => a + Math.sin(r), 0), rad.reduce((a, r) => a + Math.cos(r), 0));
    return Math.round((ang * 180) / Math.PI + 360) % 360;
  }
  if (idSensor === ID.lluviaDia || idSensor === ID.et) return valores.at(-1);
  return red(valores.reduce((a, b) => a + b, 0) / valores.length);
}

mkdirSync(SALIDA, { recursive: true });
if (!DESTINO) {
  cpSync(join(AQUI, '../public/vendor'), join(AQUI, 'vendor'), { recursive: true });
  cpSync(join(AQUI, '../public/lib.js'), join(AQUI, 'lib.js'));
}

const cliente = new ClientePegasus();
const equipos = await cliente.equipos();
const redPublicada = await publicado('red.json');
const riesgo = new Map(evaluarRed(redPublicada, REF).map((e) => [e.id, e]));
const hoy = ahoraLocal().slice(0, 10);
const indice = [];
const sensores = {};
const cola = [...equipos];

async function procesar(eq) {
  const r = riesgo.get(eq.idEquipo);
  const fin = r?.ultimoTs?.slice(0, 10) ?? hoy; // una estación caída muestra sus últimos 30 días con dato
  const desde = sumarDias(fin, -(DIAS - 1));
  const series = {};
  const ultimo = {};
  for (const s of eq.sensores) {
    sensores[s.idSensor] = { nombre: s.nombre, unidad: s.unidad };
    const filas = (await cliente.historico(eq.idEquipo, s.idSensor, desde, fin)).filter((f) => f.valor > -900);
    if (!filas.length) continue;
    ultimo[s.idSensor] = { ts: filas.at(-1).fecha.slice(0, 16), valor: filas.at(-1).valor };
    const porHora = new Map();
    for (const f of filas) {
      const hora = f.fecha.slice(0, 13);
      porHora.set(hora, [...(porHora.get(hora) ?? []), f.valor]);
    }
    series[s.idSensor] = [...porHora].map(([hora, v]) => [hora, agregar(s.idSensor, v)]);
  }
  const diario = await publicado(`diario/${eq.idEquipo}.json`).catch(() => ({ dias: [] }));
  const dias = diario.dias.filter((d) => d.fecha >= CAMPANIA_DESDE && d.nTemp > 0);
  const eventos = evaluarVentanas(diario.dias).filter((e) => e.fecha >= CAMPANIA_DESDE && e.estado === 'alerta').map((e) => e.fecha);
  writeFileSync(join(SALIDA, `${eq.idEquipo}.json`), JSON.stringify({
    series,
    campania: dias.map(({ fecha, tmin, hrMedia, lluvia }) => ({ fecha, tmin, hrMedia, lluvia })),
    alertas: eventos,
  }));
  indice.push({
    id: eq.idEquipo,
    nombre: nombreCorto(eq.descripcion),
    zona: zonaDe(eq.descripcion),
    red: redDe(eq.descripcion),
    lat: eq.lat,
    lng: eq.lng,
    ultimoTs: ultimo[11]?.ts ?? r?.ultimoTs ?? null, // la temperatura manda: los acumulados diarios vienen fechados a las 23:59
    clave: r?.clave ?? 'apagada',
    referencia: r?.referencia ?? null,
    evaluacion: r?.evaluacion ?? null,
    pronostico: (r?.vigilancia.dias ?? []).map(({ fecha, nivel, n, total }) => ({ fecha, nivel, n, total })),
    bateriaBaja: r?.salud.bateria.baja ?? false,
    ultimo,
  });
  console.log(`  ${nombreCorto(eq.descripcion)}`);
}

await Promise.all(Array.from({ length: 3 }, async () => { while (cola.length) await procesar(cola.shift()); }));
indice.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
writeFileSync(join(SALIDA, 'indice.json'), JSON.stringify({ generado: ahoraLocal(), reglas: redPublicada.reglas, sensores, estaciones: indice }));
console.log(`Listo: ${indice.length} estaciones`);
