import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarSuscripcion, avisosPendientes } from '../avisos/reglas.mjs';

const sub = (extra = {}) => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) }, ...extra });
const ids = new Set([10, 20]);
const estacion = (id, clave, referencia) => ({ id, clave, referencia, nombre: `E${id}`, evaluacion: { valores: { tmin: 12, lluvia: 11.8, hr: 74 } } });

test('acepta una suscripción de un servicio push conocido', () => {
  assert.equal(validarSuscripcion({ suscripcion: sub(), estacion: 10 }, ids).estacion, 10);
});

test('rechaza endpoints que no son de un servicio push', () => {
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.evil.test/x', 'no-es-url']) {
    assert.throws(() => validarSuscripcion({ suscripcion: sub({ endpoint }), estacion: 10 }, ids), /endpoint/);
  }
});

test('rechaza estaciones desconocidas y claves mal formadas', () => {
  assert.throws(() => validarSuscripcion({ suscripcion: sub(), estacion: 99 }, ids), /estación/);
  assert.throws(() => validarSuscripcion({ suscripcion: sub({ keys: {} }), estacion: 10 }, ids), /claves/);
});

test('avisa solo las estaciones suscriptas que están en alerta', () => {
  const subs = [{ suscripcion: sub(), estaciones: [10, 20] }];
  const avisos = avisosPendientes(subs, [estacion(10, 'alerta', '2026-12-13'), estacion(20, 'atencion', '2026-12-13')], {});
  assert.deepEqual(avisos.map((a) => a.estacion), [10]);
  assert.match(avisos[0].mensaje.cuerpo, /11,8 mm/);
});

test('no repite el aviso dentro del mismo episodio y vuelve a avisar en uno nuevo', () => {
  const subs = [{ suscripcion: sub(), estaciones: [10] }];
  const [primero] = avisosPendientes(subs, [estacion(10, 'alerta', '2026-12-13')], {});
  const enviados = { [primero.clave]: '2026-12-13' };
  assert.equal(avisosPendientes(subs, [estacion(10, 'alerta', '2026-12-16')], enviados).length, 0);
  assert.equal(avisosPendientes(subs, [estacion(10, 'alerta', '2026-12-20')], enviados).length, 1);
});

test('rechaza claves que web-push no puede usar y puertos distintos de 443', () => {
  const malas = [{ p256dh: 'B'.repeat(40), auth: 'a'.repeat(22) }, { p256dh: 'A'.repeat(87), auth: 'a'.repeat(22) }, { p256dh: 'B'.repeat(87), auth: 'a'.repeat(40) }];
  for (const keys of malas) assert.throws(() => validarSuscripcion({ suscripcion: sub({ keys }), estacion: 10 }, ids), /claves/);
  assert.throws(() => validarSuscripcion({ suscripcion: sub({ endpoint: 'https://fcm.googleapis.com:8443/x' }), estacion: 10 }, ids), /endpoint/);
});
