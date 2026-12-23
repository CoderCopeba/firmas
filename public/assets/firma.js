/* Las tres formas de firmar producen lo mismo: un PNG recortado, sobre fondo blanco. */
(() => {
  'use strict';

  const TINTA = '#00134a';
  const $ = (id) => document.getElementById(id);
  const TIPOS = ['dibujada', 'escrita', 'subida'];
  const firmas = { dibujada: null, escrita: null, subida: null };
  let activa = 'dibujada';
  let urlVista = null;
  // Descarta resultados que terminan después de un cambio más reciente.
  const turno = { dibujada: 0, escrita: 0, subida: 0 };

  function error(mensaje) { $('e-firma').textContent = mensaje; }

  function mostrarVista() {
    if (urlVista) URL.revokeObjectURL(urlVista);
    urlVista = firmas[activa] ? URL.createObjectURL(firmas[activa]) : null;
    $('vista').hidden = !urlVista;
    if (urlVista) $('vista-img').src = urlVista;
    else $('vista-img').removeAttribute('src');
  }

  function nuevoLienzo(ancho, alto) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(ancho));
    c.height = Math.max(1, Math.round(alto));
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    return [c, ctx];
  }

  /** Recorta los bordes vacíos. Devuelve null si no hay trazos visibles. */
  function recortar(origen) {
    const { width: w, height: h } = origen;
    const px = origen.getContext('2d').getImageData(0, 0, w, h).data;
    const luz = (i) => (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
    let max = 0;
    for (let i = 0; i < px.length; i += 4) max = Math.max(max, luz(i));
    let x1 = w, y1 = h, x2 = -1, y2 = -1, tinta = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (luz((y * w + x) * 4) < max - 60) {
          if (x < x1) x1 = x;
          if (x > x2) x2 = x;
          if (y < y1) y1 = y;
          y2 = y;
          tinta++;
        }
      }
    }
    if (tinta < 60) return null;
    const m = 16;
    x1 = Math.max(0, x1 - m); y1 = Math.max(0, y1 - m);
    x2 = Math.min(w - 1, x2 + m); y2 = Math.min(h - 1, y2 + m);
    const [c, ctx] = nuevoLienzo(x2 - x1 + 1, y2 - y1 + 1);
    ctx.drawImage(origen, -x1, -y1);
    return c;
  }

  const aPng = (c) => new Promise((ok) => c.toBlob(ok, 'image/png'));

  async function guardar(tipo, lienzo) {
    const mio = ++turno[tipo];
    const recorte = lienzo && recortar(lienzo);
    const png = recorte ? await aPng(recorte) : null;
    if (mio !== turno[tipo]) return;
    firmas[tipo] = png;
    if (png && tipo === activa) error('');
    if (tipo === activa) mostrarVista();
  }

  /* ---------- Dibujar ---------- */
  const lienzo = $('lienzo');
  const pad = new SignaturePad(lienzo, { penColor: TINTA, minWidth: 0.8, maxWidth: 2.8 });
  let anchoCss = 0;

  function ajustar() {
    const { width, height } = lienzo.getBoundingClientRect();
    if (!width || (width === anchoCss && lienzo.width === Math.round(width * devicePixelRatio))) return;
    const k = anchoCss ? width / anchoCss : 1;
    // También se escala el tiempo: así la velocidad, y con ella el grosor del trazo, no cambia.
    const datos = pad.toData().map((g) => ({
      ...g,
      minWidth: g.minWidth * k, maxWidth: g.maxWidth * k, dotSize: g.dotSize * k,
      points: g.points.map((p) => ({ ...p, x: p.x * k, y: p.y * k, time: p.time * k })),
    }));
    anchoCss = width;
    lienzo.width = Math.round(width * devicePixelRatio);
    lienzo.height = Math.round(height * devicePixelRatio);
    lienzo.getContext('2d').scale(devicePixelRatio, devicePixelRatio);
    pad.fromData(datos);
  }
  new ResizeObserver(ajustar).observe(lienzo);
  ajustar();

  function trazosCambiaron() {
    const datos = pad.toData();
    $('deshacer').disabled = $('borrar').disabled = !datos.length;
    let largo = 0;
    for (const { points: p } of datos) {
      for (let i = 1; i < p.length; i++) largo += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
    }
    // Un punto o un toque accidental no cuenta como firma.
    if (largo < anchoCss * 0.15) { guardar('dibujada', null); return; }
    // Se vuelve a dibujar en grande para que el PNG sea nítido en cualquier pantalla.
    const k = 1400 / anchoCss;
    const [c, ctx] = nuevoLienzo(1400, 700);
    ctx.scale(k, k);
    const copia = new SignaturePad(c, { backgroundColor: '#fff' });
    copia.fromData(datos);
    copia.off();
    guardar('dibujada', c);
  }
  pad.addEventListener('endStroke', trazosCambiaron);
  $('borrar').addEventListener('click', () => { pad.clear(); trazosCambiaron(); $('tab-dibujada').focus(); });
  $('deshacer').addEventListener('click', () => {
    pad.fromData(pad.toData().slice(0, -1));
    trazosCambiaron();
    if ($('deshacer').disabled) $('tab-dibujada').focus();
  });

  /* ---------- Escribir ---------- */
  const texto = $('texto-firma');
  let editado = false;

  async function escribir() {
    const nombre = texto.value.trim().replace(/\s+/g, ' ');
    document.querySelectorAll('[data-muestra]').forEach((m) => { m.textContent = nombre || 'Tu nombre'; });
    const mio = ++turno.escrita;
    if (!nombre) { guardar('escrita', null); return; }
    const letra = document.querySelector('input[name=estilo]:checked').value;
    await document.fonts.load(`150px "${letra}"`, nombre);
    if (mio !== turno.escrita) return;
    let px = 150;
    const [, medir] = nuevoLienzo(1, 1);
    medir.font = `${px}px "${letra}"`;
    const ancho = medir.measureText(nombre).width;
    if (ancho > 1300) px *= 1300 / ancho;
    // Margen amplio: las letras manuscritas se salen de su caja.
    const [c, ctx] = nuevoLienzo(Math.min(ancho, 1300) + px * 2, px * 3);
    ctx.font = `${px}px "${letra}"`;
    ctx.fillStyle = TINTA;
    ctx.textBaseline = 'middle';
    ctx.fillText(nombre, px, px * 1.5);
    guardar('escrita', c);
  }
  texto.addEventListener('input', () => { editado = true; escribir(); });
  document.querySelectorAll('input[name=estilo]').forEach((r) => r.addEventListener('change', escribir));

  /* ---------- Subir ---------- */
  $('archivo').addEventListener('change', async (ev) => {
    const archivo = ev.target.files[0];
    guardar('subida', null);
    error('');
    if (!archivo) return;
    const mio = turno.subida;
    const rechazar = (m) => { ev.target.value = ''; error(m); };
    if (archivo.size > 2 * 1024 * 1024) return rechazar('La imagen supera los 2 MB. Elige una más liviana.');
    const b = new Uint8Array(await archivo.slice(0, 4).arrayBuffer());
    const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
    const jpg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    try {
      if (!png && !jpg) throw new Error('tipo');
      img.src = url;
      await img.decode();
    } catch {
      if (mio === turno.subida) rechazar('El archivo no es una imagen PNG o JPG válida.');
      return;
    } finally {
      URL.revokeObjectURL(url);
    }
    if (mio !== turno.subida) return;
    const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
    const [c, ctx] = nuevoLienzo(img.naturalWidth * k, img.naturalHeight * k);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    await guardar('subida', c);
    if (!firmas.subida && activa === 'subida') rechazar('No se distingue una firma en la imagen. Prueba con otra.');
  });

  /* ---------- Pestañas ---------- */
  function activar(tipo, enfocar) {
    activa = tipo;
    for (const t of TIPOS) {
      const tab = $('tab-' + t);
      tab.setAttribute('aria-selected', t === tipo);
      tab.tabIndex = t === tipo ? 0 : -1;
      $('panel-' + t).hidden = t !== tipo;
    }
    if (enfocar) $('tab-' + tipo).focus();
    error('');
    if (tipo === 'escrita' && !editado) {
      texto.value = $('nombre').value.trim().slice(0, 60);
      escribir();
    }
    mostrarVista();
  }
  TIPOS.forEach((t, i) => {
    $('tab-' + t).addEventListener('click', () => activar(t));
    $('tab-' + t).addEventListener('keydown', (ev) => {
      const destino = { ArrowRight: (i + 1) % 3, ArrowLeft: (i + 2) % 3, Home: 0, End: 2 }[ev.key];
      if (destino === undefined) return;
      ev.preventDefault();
      activar(TIPOS[destino], true);
    });
  });
  // La firma escrita sigue al nombre mientras la persona no la edite.
  $('nombre').addEventListener('input', () => { if (activa === 'escrita' && !editado) activar('escrita'); });

  window.FirmaCopeba = { actual: () => ({ tipo: activa, png: firmas[activa] }), error };
})();
