import { consultar, registrar } from '../lib/bd.js';
import { enviarCorreos } from '../lib/correo.js';
import { FirmaInvalida, procesarFirma } from '../lib/firma.js';
import { rechazar, responder } from '../lib/respuesta.js';
import { anotarIntento, csrfValido, ipCliente, nuevaSesion } from '../lib/seguridad.js';
import { buscarPorClave, crearSolicitud } from '../lib/solicitudes.js';
import terminos from '../lib/terminos.js';
import { validarDatos } from '../lib/validacion.js';

export async function POST(req) {
  let r, intento;
  try {
    if (Number(req.headers.get('content-length') || 0) > 3 * 1024 * 1024) return rechazar(413, 'El envío es demasiado grande. La firma puede pesar hasta 2 MB.');
    let form;
    try { form = await req.formData(); } catch { return rechazar(400, 'El envío no es válido. Recarga la página.'); }

    if (!csrfValido(req, form.get('csrf'))) {
      // Otro sitio no puede leer esta respuesta, así que es seguro devolver un token nuevo.
      const { csrf, cabeceras } = nuevaSesion(req);
      return rechazar(403, 'Tu sesión venció. Vuelve a presionar Enviar solicitud.', { csrf }, cabeceras);
    }
    const clave = form.get('clave_envio');
    if (typeof clave !== 'string' || !/^[a-f0-9]{32}$/.test(clave)) return rechazar(422, 'El formulario no es válido. Recarga la página.');
    // Reenvío de algo ya guardado (doble clic o conexión cortada): se responde lo mismo.
    const existente = await buscarPorClave(clave);
    if (existente) return responder(200, { ok: true, numero: existente });

    const ip = ipCliente(req);
    intento = await anotarIntento(ip);
    if (intento === null) return rechazar(429, 'Se alcanzó el límite de envíos desde esta conexión. Inténtalo más tarde.', {}, { 'Retry-After': '3600' });
    if (form.get('sitio_web')) {
      registrar('campo_trampa');
      return rechazar(422, 'No pudimos procesar el envío. Recarga la página e inténtalo de nuevo.');
    }

    const [datos, errores] = validarDatos(form);
    if (form.get('terminos_huella') !== terminos.huella) errores.acepto = 'Los términos cambiaron. Recarga la página para leer la versión vigente.';
    let png;
    if (!errores.firma) {
      try {
        png = await procesarFirma(form.get('firma'));
      } catch (e) {
        if (!(e instanceof FirmaInvalida)) throw e;
        errores.firma = e.message;
      }
    }
    if (Object.keys(errores).length) return rechazar(422, 'Revisa los campos marcados.', { errores });
    r = await crearSolicitud(datos, { clave, png, terminos, ip, navegador: req.headers.get('user-agent') || '' });
  } catch (e) {
    // Sin el mensaje completo, que podría incluir datos.
    registrar('envio_fallido', { tipo: e.name, codigo: e.code });
    return rechazar(500, 'No pudimos guardar tu solicitud. Inténtalo de nuevo en unos minutos.');
  }

  // Desde aquí la solicitud ya está guardada: nada debe convertirla en un error para el asociado.
  if (r.nueva) {
    try {
      await consultar('UPDATE intentos_envio SET aceptado = TRUE WHERE id = $1', [intento]);
      await enviarCorreos(r.numero);
    } catch (e) {
      registrar('posterior_al_guardado', { tipo: e.name, codigo: e.code });
    }
  }
  return responder(200, { ok: true, numero: r.numero });
}
