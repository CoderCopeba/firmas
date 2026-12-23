// Utilidades de prueba. Solo datos ficticios y servicios locales.
import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { iniciar } from '../scripts/local.js';
import terminos from '../lib/terminos.js';

export const srv = await iniciar({ puerto: 0 });
export const { consultar } = await import('../lib/bd.js');
export const registros = [];
console.error = (t) => registros.push(String(t));

const svg = (fondo) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="${fondo}"/><path d="M200 100L380 170L250 180" fill="none" stroke="#0b2244" stroke-width="4"/></svg>`);
export const png = await sharp(svg('#fff')).png().toBuffer();
export const transparente = await sharp(svg('none')).png().toBuffer();
export const jpg = await sharp(svg('#f4f1ea')).jpeg().toBuffer();
export const gif = await sharp(svg('#fff')).gif().toBuffer();
export const blanca = await sharp({ create: { width: 300, height: 100, channels: 3, background: '#fff' } }).png().toBuffer();
export const enorme = await sharp({ create: { width: 5000, height: 5000, channels: 3, background: '#888' } }).png().toBuffer();
export const archivo = (b, tipo = 'image/png', nombre = 'firma.png') => new File([b], nombre, { type: tipo });

let n = 0;
export const ipNueva = () => `203.0.113.${++n}`;
export async function sesion() {
  const r = await fetch(`${srv.url}/api/sesion`);
  return { csrf: (await r.json()).csrf, cookie: r.headers.get('set-cookie').split(';')[0], galleta: r.headers.get('set-cookie') };
}
export async function enviar(cambios = {}, { ip = ipNueva(), s } = {}) {
  s ??= await sesion();
  const campos = {
    csrf: s.csrf, clave_envio: randomBytes(16).toString('hex'), terminos_huella: terminos.huella, sitio_web: '',
    nombre: 'María Ficticia Peñalonzo', dpi: '1234567890101', telefono: '55550000', correo: 'maria@ejemplo.test',
    tarjeta: '4321', motivo: 'Prueba <b>ficticia</b>', acepto: '1', firma_tipo: 'dibujada', firma: archivo(png), ...cambios,
  };
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) if (v !== null) f.append(k, v);
  const r = await fetch(`${srv.url}/api/enviar`, { method: 'POST', body: f, headers: { cookie: s.cookie, 'x-real-ip': ip, 'user-agent': 'PruebaCopeba/1.0' } });
  return { codigo: r.status, json: await r.json() };
}
export const fila = async (numero) => (await consultar('SELECT * FROM solicitudes WHERE numero = $1', [numero])).rows[0];
export const total = async () => (await consultar('SELECT count(*)::int AS n FROM solicitudes')).rows[0].n;
/** Decodifica un correo completo para poder buscar texto dentro. */
export function texto(eml) {
  return eml.split(/\r\n--[^\r\n]+/).map((parte) => {
    const [cab, ...resto] = parte.split('\r\n\r\n');
    const c = resto.join('\r\n\r\n');
    if (/base64/i.test(cab)) return Buffer.from(c, 'base64').toString('latin1');
    if (/quoted-printable/i.test(cab)) return Buffer.from(c.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8');
    return parte;
  }).join('\n');
}
