/** Valida lo recibido. Devuelve los datos limpios y los errores por campo. */
export function validarDatos(form) {
  const leer = (k) => { const v = form.get(k); return typeof v === 'string' ? v.trim() : ''; };
  const numerico = (k) => leer(k).replace(/[\s-]+/g, '');
  const d = {
    nombre: leer('nombre').replace(/\s+/g, ' '),
    dpi: numerico('dpi'),
    telefono: numerico('telefono'),
    correo: leer('correo'),
    tarjeta: leer('tarjeta'),
    motivo: leer('motivo').replaceAll('\r\n', '\n').replace(/(?!\n)\p{C}/gu, ''),
    firmaTipo: leer('firma_tipo'),
  };
  const err = {};
  if (d.nombre.length > 120 || !/^\p{L}[\p{L}\p{M}'’. -]*$/u.test(d.nombre) || !d.nombre.includes(' ')) err.nombre = 'Escribe tu nombre y apellido, solo con letras.';
  if (!/^\d{13}$/.test(d.dpi)) err.dpi = 'El DPI debe tener 13 dígitos.';
  if (!/^\d{8}$/.test(d.telefono)) err.telefono = 'El teléfono debe tener 8 dígitos.';
  if (d.correo.length > 190 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/.test(d.correo)) err.correo = 'Escribe un correo válido, por ejemplo nombre@correo.com.';
  if (!/^\d{4}$/.test(d.tarjeta)) err.tarjeta = 'Escribe solo los últimos 4 dígitos.';
  if (d.motivo.length > 500) err.motivo = 'El motivo puede tener hasta 500 caracteres.';
  else if (/\d(?:[ .-]?\d){12,}/.test(d.motivo)) err.motivo = 'No escribas números de tarjeta ni de DPI en este campo.';
  if (form.get('acepto') !== '1') err.acepto = 'Debes aceptar los términos para continuar.';
  if (!['dibujada', 'escrita', 'subida'].includes(d.firmaTipo)) err.firma = 'Agrega tu firma.';
  return [d, err];
}
