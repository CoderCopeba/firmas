export const responder = (codigo, datos, cabeceras = {}) =>
  Response.json(datos, { status: codigo, headers: { 'Cache-Control': 'no-store', ...cabeceras } });
export const rechazar = (codigo, mensaje, extra = {}, cabeceras) => responder(codigo, { ok: false, mensaje, ...extra }, cabeceras);
