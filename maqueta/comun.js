// Datos y vocabulario compartidos por las vistas.
export const ESTADOS = {
  alerta: { texto: 'Alerta', corto: 'Alerta', orden: 0 },
  atencion: { texto: 'Atención', corto: '2 de 3', orden: 1 },
  libre: { texto: 'Sin riesgo', corto: 'Sin riesgo', orden: 2 },
  apagada: { texto: 'Sin datos', corto: 'Sin datos', orden: 3 },
};

export const SENSOR = { presion: 1, lluvia: 5, viento: 6, dir: 8, rafaga: 9, dirRafaga: 10, temp: 11, hr: 12, radiacion: 15, bateria: 16, bulbo: 20, lluviaDia: 30, rocio: 34, sensacion: 35, et: 37 };

const ROSA = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
export const rumbo = (grados) => (grados == null ? '–' : ROSA[Math.round(grados / 22.5) % 16]);

const aMs = (ts) => Date.parse(`${(ts.length === 13 ? `${ts}:00` : ts).replace(' ', 'T')}:00Z`);
export const msDe = aMs;
export const minutosEntre = (desde, hasta) => (desde ? Math.max(0, Math.round((aMs(hasta) - aMs(desde)) / 60_000)) : null);

// Los equipos suben en tandas: hasta 3 h de atraso es normal; más de un día es equipo caído.
export function frescura(estacion, ahora) {
  const min = minutosEntre(estacion.ultimoTs, ahora);
  return { min, nivel: min == null || min > 1440 ? 'caida' : min > 180 ? 'demorada' : 'al-dia' };
}

async function json(ruta) {
  const res = await fetch(ruta, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${ruta}: ${res.status}`);
  return res.json();
}
// Hora de Mendoza (UTC-3) en el mismo formato que los datos.
export const ahora = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');
export const cargarIndice = () => json('datos/indice.json');
const cache = new Map();
export function cargarEstacion(id) {
  if (!cache.has(id)) cache.set(id, json(`datos/${id}.json`).catch((err) => { cache.delete(id); throw err; }));
  return cache.get(id);
}

export async function compartir(titulo, texto) {
  if (navigator.share) {
    try { await navigator.share({ title: titulo, text: texto }); } catch (err) { if (err.name !== 'AbortError') throw err; }
    return;
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
}

// La peronospora es opcional: el clima es para todos, el riesgo sanitario solo para quien lo activa.
const CLAVE_PERONOSPORA = 'maqueta.peronospora';
export const sigueP = () => { try { return localStorage.getItem(CLAVE_PERONOSPORA) === 'si'; } catch { return false; } };
export const guardarSigueP = (si) => { try { localStorage.setItem(CLAVE_PERONOSPORA, si ? 'si' : 'no'); } catch { /* sin almacenamiento: queda apagada */ } };
