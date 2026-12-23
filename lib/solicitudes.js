import { createHash, randomInt } from 'node:crypto';
import { consultar } from './bd.js';
import { cifrar } from './seguridad.js';

export const ESTADO_INICIAL = 'Pendiente de verificación';

function fechaGuatemala(d) {
  return new Intl.DateTimeFormat('es-GT', { timeZone: 'America/Guatemala', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(d).replace(',', '');
}

function generarNumero(fecha) {
  // Sin 0, O, 1, I ni L para que se pueda dictar por teléfono.
  const letras = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const anio = fecha.slice(6, 10);
  return `CT-${anio}-${Array.from({ length: 6 }, () => letras[randomInt(letras.length)]).join('')}`;
}

export async function buscarPorClave(clave) {
  return (await consultar('SELECT numero FROM solicitudes WHERE clave_envio = $1', [clave])).rows[0]?.numero;
}

export async function crearSolicitud(d, { clave, png, terminos, ip, navegador }) {
  const ahora = new Date();
  const fecha = fechaGuatemala(ahora);
  for (let i = 0; i < 5; i++) {
    const numero = generarNumero(fecha);
    const fila = {
      numero, clave_envio: clave, estado: ESTADO_INICIAL, nombre: d.nombre,
      dpi_cifrado: cifrar(d.dpi, numero), dpi_ultimos4: d.dpi.slice(-4), telefono: d.telefono, correo: d.correo,
      tarjeta_ultimos4: d.tarjeta, motivo: d.motivo || null,
      firma_png: png, firma_tipo: d.firmaTipo, firma_sha256: createHash('sha256').update(png).digest('hex'),
      terminos_version: terminos.version, terminos_texto: terminos.html,
      ip, navegador: navegador.slice(0, 500), creada_en: ahora, fecha_guatemala: fecha,
    };
    const columnas = Object.keys(fila);
    const r = await consultar(
      `INSERT INTO solicitudes (${columnas.join(', ')}) VALUES (${columnas.map((_, n) => `$${n + 1}`).join(', ')}) ON CONFLICT DO NOTHING RETURNING numero`,
      Object.values(fila));
    if (r.rows.length) return { numero, nueva: true };
    // Repetido: o es un doble envío, o coincidió el número y se genera otro.
    const existente = await buscarPorClave(clave);
    if (existente) return { numero: existente, nueva: false };
  }
  throw new Error('No se pudo generar un número único');
}
