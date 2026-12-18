// Worker de Cloudflare: sirve la maqueta (assets), atiende la API de avisos y revisa las alertas.
import { DurableObject } from 'cloudflare:workers';
import webpush from 'web-push';
import { manejarApi, avisar, claveDe } from './api.mjs';
import { evaluarRed, REF } from '../dist/datos.js';

const RED = 'https://andrescerutti.github.io/alertas-coviar/data/red.json';
const DATOS = 'https://andrescerutti.github.io/alertas-coviar/data/maqueta';
const CONTACTO = 'mailto:avisos@example.com';

const almacenDe = (kv) => ({
  get: (clave) => kv.get(clave, 'json'),
  put: (clave, valor) => kv.put(clave, JSON.stringify(valor)),
  delete: (clave) => kv.delete(clave),
  list: async (prefijo) => (await kv.list({ prefix: prefijo })).keys.map((k) => k.name),
});

// Las claves de firma se generan solas la primera vez y quedan en KV: nadie las copia a mano.
async function clavesVapid(almacen) {
  const guardadas = await almacen.get('vapid');
  if (guardadas) return guardadas;
  const nuevas = webpush.generateVAPIDKeys();
  await almacen.put('vapid', nuevas);
  return nuevas;
}

function enviadorDe(almacen, claves, claveDeSuscripcion) {
  return async (suscripcion, mensaje) => {
    const pedido = webpush.generateRequestDetails(suscripcion, JSON.stringify(mensaje), {
      TTL: 6 * 3600,
      vapidDetails: { subject: CONTACTO, publicKey: claves.publicKey, privateKey: claves.privateKey },
    });
    const res = await fetch(pedido.endpoint, { method: 'POST', headers: pedido.headers, body: pedido.body });
    if (res.status === 404 || res.status === 410) await almacen.delete(await claveDeSuscripcion(suscripcion.endpoint)); // dada de baja por el navegador
    else if (!res.ok) console.error(`No se pudo mandar el aviso (${res.status})`);
    return res.ok;
  };
}

async function estadoDeLaRed() {
  const res = await fetch(RED, { cf: { cacheTtl: 300 } });
  if (!res.ok) throw new Error(`red.json: ${res.status}`);
  return evaluarRed(await res.json(), REF);
}

async function contexto(env) {
  const almacen = almacenDe(env.AVISOS);
  const claves = await clavesVapid(almacen);
  return { almacen, publica: claves.publicKey, enviar: enviadorDe(almacen, claves, claveDe) };
}

const CADA_MS = 15 * 60_000;

async function revisarTodas(env) {
  const base = await contexto(env);
  const claves = await base.almacen.list('sub:');
  if (!claves.length) return;
  const red = await estadoDeLaRed();
  for (const clave of claves) {
    const registro = await base.almacen.get(clave);
    if (!registro) continue;
    try {
      await avisar(base, clave, registro, red);
    } catch (error) {
      // Una suscripción defectuosa no puede frenar al resto; si sus claves no sirven, nunca va a funcionar: se da de baja.
      console.error(`Falló el aviso de ${clave}: ${error.message}`);
      if (/key|auth|p256dh/i.test(error.message)) await base.almacen.delete(clave);
    }
  }
}

// La cuenta gratis admite pocos cron y ya están usados: una alarma propia revisa las alertas cada 15 minutos.
export class Reloj extends DurableObject {
  async arrancar() {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + CADA_MS);
  }

  async alarm() {
    await this.ctx.storage.setAlarm(Date.now() + CADA_MS); // primero se agenda la próxima: un error no corta la cadena
    await revisarTodas(this.env);
  }
}

// Las mediciones las renueva la corrida horaria de GitHub; si no responde, queda la foto incluida en el despliegue.
async function datos(request, env, ruta) {
  const nombre = ruta.slice('/datos/'.length);
  if (/^(indice|\d+)\.json$/.test(nombre)) {
    const res = await fetch(`${DATOS}/${nombre}`, { cf: { cacheTtl: 300 } }).catch(() => null);
    if (res?.ok) return new Response(res.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex' } });
  }
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/datos/')) return datos(request, env, pathname);
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      ctx.waitUntil(env.RELOJ.get(env.RELOJ.idFromName('unico')).arrancar());
      const base = await contexto(env);
      const indice = await (await env.ASSETS.fetch(new URL('/datos/indice.json', request.url))).json();
      return await manejarApi(request, {
        ...base,
        idsConocidos: new Set(indice.estaciones.map((e) => e.id)),
        revisar: (clave, registro) => ctx.waitUntil(estadoDeLaRed().then((red) => avisar(base, clave, registro, red))),
      });
    } catch (err) {
      console.error('API de avisos:', err.stack ?? err.message);
      return Response.json({ error: 'error interno' }, { status: 500 });
    }
  },

};
