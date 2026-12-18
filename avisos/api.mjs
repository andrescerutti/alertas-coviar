// API de avisos, independiente de dónde corra: recibe el almacén (get/put/delete/list) y la función que envía.
import { validarSuscripcion, avisosPendientes } from './reglas.mjs';

const PREFIJO = 'sub:';
const TOPE_SUSCRIPCIONES = 1000;
const TOPE_CUERPO = 4000;

export const claveDe = async (endpoint) => {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return PREFIJO + [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

const responder = (estado, cuerpo) => Response.json(cuerpo, { status: estado, headers: { 'X-Content-Type-Options': 'nosniff' } });

export async function manejarApi(request, { almacen, publica, idsConocidos, enviar, revisar }) {
  const { pathname, origin } = new URL(request.url);
  if (request.method === 'GET' && pathname === '/api/clave') return responder(200, { publica });

  // Solo pedidos JSON del propio sitio.
  const origen = request.headers.get('Origin');
  if (!request.headers.get('Content-Type')?.startsWith('application/json') || (origen && origen !== origin)) return responder(403, { error: 'pedido no permitido' });
  const texto = await request.text();
  if (texto.length > TOPE_CUERPO) return responder(413, { error: 'pedido demasiado grande' });

  let cuerpo;
  let alta;
  try {
    cuerpo = JSON.parse(texto);
    if (request.method === 'POST' && pathname === '/api/suscripciones') alta = validarSuscripcion(cuerpo, idsConocidos);
  } catch (err) {
    return responder(400, { error: err instanceof SyntaxError ? 'JSON inválido' : err.message });
  }

  if (alta) {
    const clave = await claveDe(alta.suscripcion.endpoint);
    const previa = await almacen.get(clave);
    if (!previa && (await almacen.list(PREFIJO)).length >= TOPE_SUSCRIPCIONES) return responder(503, { error: 'sin cupo' });
    const registro = { suscripcion: alta.suscripcion, estaciones: [...new Set([...(previa?.estaciones ?? []), alta.estacion])], enviados: previa?.enviados ?? {} };
    await almacen.put(clave, registro);
    revisar(clave, registro);
    return responder(201, { estaciones: registro.estaciones });
  }

  const endpoint = typeof cuerpo?.endpoint === 'string' ? cuerpo.endpoint : '';
  const clave = await claveDe(endpoint);
  const guardada = await almacen.get(clave);
  if (!guardada) return responder(404, { error: 'no hay avisos activados en este equipo' });

  if (request.method === 'DELETE' && pathname === '/api/suscripciones') {
    const estaciones = guardada.estaciones.filter((id) => id !== cuerpo.estacion);
    if (estaciones.length) await almacen.put(clave, { ...guardada, estaciones });
    else await almacen.delete(clave);
    return responder(200, { estaciones });
  }
  if (request.method === 'POST' && pathname === '/api/prueba') {
    const ok = await enviar(guardada.suscripcion, { titulo: 'Aviso de prueba', cuerpo: 'Así te va a llegar una alerta de peronospora.', estacion: guardada.estaciones[0] });
    return responder(ok ? 200 : 502, { ok });
  }
  return responder(404, { error: 'no existe' });
}

// Manda lo que corresponda a una suscripción y deja anotado qué episodio ya se avisó.
export async function avisar({ almacen, enviar }, clave, registro, estaciones) {
  const { endpoint } = registro.suscripcion;
  const enviados = Object.fromEntries(Object.entries(registro.enviados).map(([id, fecha]) => [`${endpoint}|${id}`, fecha]));
  let nuevos = registro.enviados;
  for (const aviso of avisosPendientes([registro], estaciones, enviados)) {
    if (await enviar(registro.suscripcion, aviso.mensaje)) nuevos = { ...nuevos, [aviso.estacion]: aviso.referencia };
  }
  if (nuevos !== registro.enviados && (await almacen.get(clave))) await almacen.put(clave, { ...registro, enviados: nuevos });
}
