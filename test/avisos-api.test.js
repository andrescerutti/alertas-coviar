import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manejarApi, avisar, claveDe } from '../avisos/api.mjs';

const endpoint = 'https://fcm.googleapis.com/fcm/send/abc';
const suscripcion = { endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } };

function entorno() {
  const datos = new Map();
  const mandados = [];
  return {
    mandados,
    datos,
    almacen: {
      get: async (k) => datos.get(k) ?? null,
      put: async (k, v) => { datos.set(k, v); },
      delete: async (k) => { datos.delete(k); },
      list: async (p) => [...datos.keys()].filter((k) => k.startsWith(p)),
    },
    publica: 'clave-publica',
    idsConocidos: new Set([10]),
    enviar: async (_s, m) => { mandados.push(m); return true; },
    revisar: () => {},
  };
}
const pedir = (metodo, ruta, cuerpo, headers = { 'Content-Type': 'application/json' }) =>
  new Request(`https://sitio.test${ruta}`, { method: metodo, headers, body: cuerpo && JSON.stringify(cuerpo) });

test('alta, prueba y baja de una suscripción', async () => {
  const e = entorno();
  assert.equal((await manejarApi(pedir('POST', '/api/suscripciones', { suscripcion, estacion: 10 }), e)).status, 201);
  assert.equal((await manejarApi(pedir('POST', '/api/prueba', { endpoint }), e)).status, 200);
  assert.equal(e.mandados.length, 1);
  assert.equal((await manejarApi(pedir('DELETE', '/api/suscripciones', { endpoint, estacion: 10 }), e)).status, 200);
  assert.equal(e.datos.size, 0);
});

test('rechaza pedidos de otro origen, sin JSON o con datos inválidos', async () => {
  const e = entorno();
  const ajeno = { 'Content-Type': 'application/json', Origin: 'https://otro.test' };
  assert.equal((await manejarApi(pedir('POST', '/api/suscripciones', { suscripcion, estacion: 10 }, ajeno), e)).status, 403);
  assert.equal((await manejarApi(pedir('POST', '/api/suscripciones', { suscripcion, estacion: 10 }, { 'Content-Type': 'text/plain' }), e)).status, 403);
  assert.equal((await manejarApi(pedir('POST', '/api/suscripciones', { suscripcion, estacion: 99 }), e)).status, 400);
  assert.equal((await manejarApi(pedir('POST', '/api/prueba', { endpoint }), e)).status, 404);
});

test('anota el episodio avisado para no repetirlo', async () => {
  const e = entorno();
  const clave = await claveDe(endpoint);
  e.datos.set(clave, { suscripcion, estaciones: [10], enviados: {} });
  const red = [{ id: 10, clave: 'alerta', referencia: '2026-12-13', nombre: 'E10', evaluacion: { valores: { tmin: 12, lluvia: 11, hr: 74 } } }];
  await avisar(e, clave, e.datos.get(clave), red);
  await avisar(e, clave, e.datos.get(clave), red);
  assert.equal(e.mandados.length, 1);
});
