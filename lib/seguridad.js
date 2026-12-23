import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { consultar } from './bd.js';

const DURACION = 2 * 60 * 60 * 1000;

function clave() {
  const k = Buffer.from(process.env.APP_KEY || '', 'base64');
  if (k.length !== 32) throw new Error('APP_KEY falta o no es válida');
  return k;
}

/* ---------- CSRF: token firmado y ligado a una cookie HttpOnly ---------- */
const firmar = (sid, vence) => createHmac('sha256', clave()).update(`csrf|${sid}|${vence}`).digest('hex');
const leerSid = (req) => /(?:^|;\s*)copeba_sid=([a-f0-9]{32})(?:;|$)/.exec(req.headers.get('cookie') || '')?.[1];

export function nuevaSesion(req) {
  const sid = leerSid(req) || randomBytes(16).toString('hex');
  const vence = Date.now() + DURACION;
  const segura = process.env.VERCEL ? '; Secure' : '';
  return {
    csrf: `${vence}.${firmar(sid, vence)}`,
    cabeceras: { 'Set-Cookie': `copeba_sid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DURACION / 1000}${segura}` },
  };
}

export function csrfValido(req, token) {
  const sid = leerSid(req);
  const m = typeof token === 'string' && /^(\d{13})\.([a-f0-9]{64})$/.exec(token);
  if (!sid || !m || Number(m[1]) < Date.now()) return false;
  return timingSafeEqual(Buffer.from(m[2]), Buffer.from(firmar(sid, m[1])));
}

/** Vercel escribe esta cabecera; el visitante no puede falsificarla. */
export const ipCliente = (req) => (req.headers.get('x-real-ip') || '0.0.0.0').slice(0, 45);

/** Anota el intento y devuelve su id, o null si la IP superó el límite de una hora. */
export async function anotarIntento(ip) {
  await consultar("DELETE FROM intentos_envio WHERE creado_en < now() - interval '1 day'");
  // Se inserta antes de contar para que los envíos simultáneos también cuenten.
  const { rows: [{ id }] } = await consultar('INSERT INTO intentos_envio (ip) VALUES ($1) RETURNING id', [ip]);
  const { rows: [n] } = await consultar(
    "SELECT count(*)::int AS intentos, (count(*) FILTER (WHERE aceptado))::int AS aceptados FROM intentos_envio WHERE ip = $1 AND creado_en >= now() - interval '1 hour'", [ip]);
  const excede = n.intentos > Number(process.env.LIMITE_INTENTOS || 30) || n.aceptados >= Number(process.env.LIMITE_SOLICITUDES || 5);
  return excede ? null : id;
}

/** Cifra ligando el resultado al número de solicitud, para que no se pueda copiar a otra fila. */
export function cifrar(texto, numero) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', clave(), iv).setAAD(Buffer.from(numero));
  const datos = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), datos]).toString('base64');
}
export function descifrar(dato, numero) {
  const b = Buffer.from(dato, 'base64');
  const d = createDecipheriv('aes-256-gcm', clave(), b.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(numero)).setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
