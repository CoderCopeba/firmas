import sharp from 'sharp';

export class FirmaInvalida extends Error {}

/** Comprueba la imagen recibida y la devuelve recodificada como PNG y recortada. */
export async function procesarFirma(archivo) {
  if (!archivo || typeof archivo === 'string' || archivo.size === 0) throw new FirmaInvalida('Agrega tu firma.');
  if (archivo.size > 2 * 1024 * 1024) throw new FirmaInvalida('La imagen de la firma supera los 2 MB.');
  const datos = Buffer.from(await archivo.arrayBuffer());
  const noEsImagen = 'El archivo no es una imagen PNG o JPG válida.';

  // El tipo se decide por los primeros bytes; el nombre y el tipo declarado se ignoran.
  const png = datos.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const jpg = datos.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (!png && !jpg) throw new FirmaInvalida(noEsImagen);

  let crudo;
  try {
    const { width, height } = await sharp(datos).metadata();
    if (width * height > 12e6) throw new FirmaInvalida('La imagen de la firma es demasiado grande. Usa una de menor resolución.');
    // Sobre fondo blanco y solo píxeles: elimina transparencias, metadatos y cualquier contenido oculto.
    crudo = await sharp(datos, { limitInputPixels: 12e6 }).rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#fff' }).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  } catch (e) {
    throw e instanceof FirmaInvalida ? e : new FirmaInvalida(noEsImagen);
  }

  const { data: px, info: { width: w, height: h, channels: c } } = crudo;
  const luz = (i) => (c < 3 ? px[i] : (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000);
  let max = 0;
  for (let i = 0; i < px.length; i += c) max = Math.max(max, luz(i));
  let x1 = w, y1 = h, x2 = -1, y2 = -1, tinta = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (luz((y * w + x) * c) < max - 60) {
        if (x < x1) x1 = x;
        if (x > x2) x2 = x;
        if (y < y1) y1 = y;
        y2 = y;
        tinta++;
      }
    }
  }
  if (tinta < 60) throw new FirmaInvalida('La firma está vacía o casi no se ve. Vuelve a firmar.');
  const m = 12;
  x1 = Math.max(0, x1 - m); y1 = Math.max(0, y1 - m);
  x2 = Math.min(w - 1, x2 + m); y2 = Math.min(h - 1, y2 + m);
  return sharp(px, { raw: { width: w, height: h, channels: c } })
    .extract({ left: x1, top: y1, width: x2 - x1 + 1, height: y2 - y1 + 1 }).png().toBuffer();
}
