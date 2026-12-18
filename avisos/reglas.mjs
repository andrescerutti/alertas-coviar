// Funciones puras de los avisos: qué suscripción se acepta y qué hay que mandar.
const SERVICIOS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
const DIAS_MISMO_EPISODIO = 3; // igual que el agrupado de episodios del motor
const BASE64URL = /^[A-Za-z0-9_-]{16,200}={0,2}$/;

// web-push exige una clave pública P-256 sin comprimir (65 bytes, empieza con 0x04) y un secreto de 16 bytes.
const bytesDe = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')), (c) => c.charCodeAt(0));
function clavesBien(p256dh, auth) {
  try {
    const k = bytesDe(p256dh);
    return k.length === 65 && k[0] === 4 && bytesDe(auth).length === 16;
  } catch {
    return false;
  }
}

export function endpointValido(endpoint) {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && (url.port === '' || url.port === '443') && endpoint.length < 1000 && SERVICIOS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

// El servidor le hace POST a la URL que manda el navegador: solo se aceptan servicios push conocidos.
export function validarSuscripcion(cuerpo, idsConocidos) {
  const { suscripcion, estacion } = cuerpo ?? {};
  if (!endpointValido(suscripcion?.endpoint)) throw new Error('endpoint no permitido');
  const { p256dh, auth } = suscripcion.keys ?? {};
  if (!BASE64URL.test(p256dh ?? '') || !BASE64URL.test(auth ?? '') || !clavesBien(p256dh, auth)) throw new Error('claves de suscripción inválidas');
  if (!idsConocidos.has(estacion)) throw new Error('estación desconocida');
  return { suscripcion: { endpoint: suscripcion.endpoint, keys: { p256dh, auth } }, estacion };
}

const coma = (n) => String(n).replace('.', ',');
const dias = (desde, hasta) => (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000;

export function mensajeDe(est) {
  const v = est.evaluacion.valores;
  return {
    titulo: `Alerta de peronospora · ${est.nombre}`,
    cuerpo: `Condiciones de infección primaria: ${coma(v.lluvia)} mm en 3 días, mínima ${coma(v.tmin)} °C, humedad ${coma(v.hr)} %.`,
    estacion: est.id,
  };
}

// enviados: { "endpoint|idEstacion": fecha de la última alerta avisada }
export function avisosPendientes(subs, estaciones, enviados) {
  const enAlerta = new Map(estaciones.filter((e) => e.clave === 'alerta').map((e) => [e.id, e]));
  return subs.flatMap(({ suscripcion, estaciones: seguidas }) => seguidas.flatMap((id) => {
    const est = enAlerta.get(id);
    if (!est) return [];
    const clave = `${suscripcion.endpoint}|${id}`;
    const previo = enviados[clave];
    if (previo && dias(previo, est.referencia) <= DIAS_MISMO_EPISODIO) return [];
    return [{ clave, estacion: id, referencia: est.referencia, suscripcion, mensaje: mensajeDe(est) }];
  }));
}
