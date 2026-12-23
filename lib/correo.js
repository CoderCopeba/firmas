import nodemailer from 'nodemailer';
import { consultar, registrar } from './bd.js';
import { descifrar } from './seguridad.js';

const e = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function cuerpo(titulo, intro, filas) {
  return {
    text: `${titulo}\n\n${intro}\n\n${filas.map(([k, v]) => `${k}: ${v}`).join('\n')}\n`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;color:#001c6b"><h1 style="font-size:20px;color:#007a00">${e(titulo)}</h1><p style="line-height:1.5">${e(intro)}</p><table style="border-collapse:collapse;font-size:14px">${filas.map(([k, v]) => `<tr><td style="padding:8px 16px 8px 0;color:#52525b;vertical-align:top">${e(k)}</td><td style="padding:8px 0"><strong>${e(v).replaceAll('\n', '<br>')}</strong></td></tr>`).join('')}</table></div>`,
  };
}

const mensajes = {
  correo_cooperativa: (s) => {
    if (!process.env.CORREO_COOPERATIVA) throw new Error('Falta CORREO_COOPERATIVA');
    return {
      to: process.env.CORREO_COOPERATIVA,
      replyTo: { name: s.nombre, address: s.correo },
      subject: `Solicitud de cancelación de tarjeta ${s.numero}`,
      ...cuerpo('Nueva solicitud de cancelación de tarjeta', 'Verifica la identidad de la persona antes de cancelar la tarjeta. La firma va adjunta en PNG.', [
        ['Número de solicitud', s.numero], ['Estado', s.estado], ['Nombre', s.nombre],
        ['DPI', descifrar(s.dpi_cifrado, s.numero)], ['Teléfono', s.telefono], ['Correo', s.correo],
        ['Tarjeta terminada en', s.tarjeta_ultimos4], ['Motivo', s.motivo ?? 'No indicado'], ['Tipo de firma', s.firma_tipo],
        ['Fecha y hora', `${s.fecha_guatemala} (Guatemala)`], ['IP', s.ip], ['Navegador', s.navegador], ['Versión de los términos', s.terminos_version],
      ]),
      attachments: [{ filename: `firma-${s.numero}.png`, content: s.firma_png, contentType: 'image/png' }],
    };
  },
  correo_asociado: (s) => ({
    to: { name: s.nombre, address: s.correo },
    subject: `Recibimos tu solicitud ${s.numero}`,
    ...cuerpo('Recibimos tu solicitud', 'La cancelación se completará cuando la cooperativa verifique tu identidad. Nunca te pediremos el número completo de tu tarjeta, el CVV, el PIN ni contraseñas.', [
      ['Número de solicitud', s.numero], ['Estado', s.estado], ['Nombre', s.nombre],
      ['DPI terminado en', s.dpi_ultimos4], ['Tarjeta terminada en', s.tarjeta_ultimos4], ['Fecha y hora', `${s.fecha_guatemala} (Guatemala)`],
    ]),
  }),
};

function transporte() {
  const { SMTP_HOST, SMTP_PORT, SMTP_SEGURIDAD = 'tls', SMTP_USER, SMTP_PASS, CORREO_REMITENTE } = process.env;
  if (!SMTP_HOST || !CORREO_REMITENTE) throw new Error('Falta configurar el SMTP');
  return nodemailer.createTransport({
    host: SMTP_HOST, port: Number(SMTP_PORT || 587),
    secure: SMTP_SEGURIDAD === 'ssl', requireTLS: SMTP_SEGURIDAD === 'tls', ignoreTLS: SMTP_SEGURIDAD === 'ninguno',
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000,
  });
}

/** Envía los correos que falten. Un fallo se registra y nunca afecta la solicitud guardada. */
export async function enviarCorreos(numero) {
  const { rows: [s] } = await consultar('SELECT * FROM solicitudes WHERE numero = $1', [numero]);
  if (!s) return;
  await Promise.all(Object.keys(mensajes).filter((cual) => s[cual] !== 'enviado').map(async (cual) => {
    let estado = 'enviado';
    try {
      await transporte().sendMail({ from: { name: 'Cooperativa COPEBA, R.L.', address: process.env.CORREO_REMITENTE }, ...mensajes[cual](s) });
    } catch (err) {
      estado = 'error';
      // Se ocultan las direcciones que el servidor SMTP repite en sus mensajes.
      registrar('correo_fallido', { solicitud: numero, destino: cual, error: String(err.message).replace(/[^\s<>@]+@[^\s<>@]+/g, '[correo]').slice(0, 300) });
    }
    // "cual" sale de la lista fija de arriba, no del usuario.
    await consultar(`UPDATE solicitudes SET ${cual} = $1 WHERE numero = $2`, [estado, numero]);
  }));
}
