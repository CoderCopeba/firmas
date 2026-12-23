import { registrar } from '../lib/bd.js';
import { rechazar, responder } from '../lib/respuesta.js';
import { nuevaSesion } from '../lib/seguridad.js';

export function GET(req) {
  try {
    const { csrf, cabeceras } = nuevaSesion(req);
    return responder(200, { csrf }, cabeceras);
  } catch (e) {
    registrar('sesion_fallida', { error: e.message });
    return rechazar(500, 'El formulario no está disponible en este momento.');
  }
}
