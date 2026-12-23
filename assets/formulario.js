(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const form = $('formulario');
  const pasos = [...document.querySelectorAll('.pasos li')];
  const soloDigitos = (v) => v.replace(/\D/g, '');
  let enviando = false;
  let urlResumen = null;

  const reglas = {
    nombre: (v) => /^\p{L}[\p{L}\p{M}'’. -]*$/u.test(v) && v.includes(' ') ? '' : 'Escribe tu nombre y apellido, solo con letras.',
    dpi: (v) => /^\d{13}$/.test(v) ? '' : 'El DPI debe tener 13 dígitos.',
    telefono: (v) => /^\d{8}$/.test(v) ? '' : 'El teléfono debe tener 8 dígitos.',
    correo: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Escribe un correo válido, por ejemplo nombre@correo.com.',
    tarjeta: (v) => /^\d{4}$/.test(v) ? '' : 'Escribe solo los últimos 4 dígitos.',
    motivo: (v) => /\d(?:[ .-]?\d){12,}/.test(v) ? 'No escribas números de tarjeta ni de DPI en este campo.' : '',
  };

  function marcar(campo, mensaje) {
    if (campo === 'firma') { FirmaCopeba.error(mensaje); return; }
    $('e-' + campo).textContent = mensaje;
    if (mensaje) $(campo).setAttribute('aria-invalid', 'true');
    else $(campo).removeAttribute('aria-invalid');
  }

  function errorGeneral(mensaje) {
    $('error-general').textContent = mensaje;
    $('error-general').hidden = !mensaje;
  }

  function enfocarPrimero(errores) {
    const primero = ['nombre', 'dpi', 'telefono', 'correo', 'tarjeta', 'motivo', 'acepto', 'firma'].find((c) => errores[c]);
    if (primero) $(primero === 'firma' ? 't-firma' : primero).focus();
  }

  function mostrar(paso, titulo, bajada) {
    [form, $('resumen'), $('listo')].forEach((el, i) => { el.hidden = i !== paso; });
    pasos.forEach((li, i) => {
      li.classList.toggle('hecho', i < paso);
      if (i === paso) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
    $('titulo').textContent = titulo;
    $('bajada').textContent = bajada;
    window.scrollTo(0, 0);
    $('titulo').focus({ preventScroll: true });
  }
  const textosInicio = [$('titulo').textContent, $('bajada').textContent];
  const volver = () => mostrar(0, ...textosInicio);

  /* ---------- Campos ---------- */
  for (const el of form.querySelectorAll('[data-digitos]')) {
    el.addEventListener('input', () => {
      const v = soloDigitos(el.value).slice(0, Number(el.dataset.digitos));
      if (v !== el.value) el.value = v;
    });
  }
  $('tarjeta').addEventListener('input', () => {
    const v = soloDigitos($('tarjeta').value);
    if (v !== $('tarjeta').value) $('tarjeta').value = v;
  });
  $('tarjeta').addEventListener('paste', (ev) => {
    // Sin esto, el navegador conservaría los primeros 4 dígitos de un número completo.
    if (soloDigitos(ev.clipboardData.getData('text')).length > 4) {
      ev.preventDefault();
      marcar('tarjeta', 'No pegues el número completo. Escribe solo los últimos 4 dígitos.');
    }
  });
  for (const campo of Object.keys(reglas)) {
    $(campo).addEventListener('change', () => marcar(campo, $(campo).value.trim() ? reglas[campo]($(campo).value.trim()) : ''));
    $(campo).addEventListener('input', () => { if ($(campo).hasAttribute('aria-invalid')) marcar(campo, reglas[campo]($(campo).value.trim())); });
  }
  $('acepto').addEventListener('change', () => { if ($('acepto').checked) marcar('acepto', ''); });

  /* ---------- Revisar ---------- */
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    errorGeneral('');
    const errores = {};
    for (const [campo, regla] of Object.entries(reglas)) errores[campo] = regla($(campo).value.trim());
    errores.acepto = $('acepto').checked ? '' : 'Debes aceptar los términos para continuar.';
    errores.firma = FirmaCopeba.actual().png ? '' : 'Agrega tu firma.';
    Object.entries(errores).forEach(([c, m]) => marcar(c, m));
    if (Object.values(errores).some(Boolean)) { enfocarPrimero(errores); return; }

    const filas = [
      ['Nombre completo', $('nombre').value.trim()],
      ['DPI', $('dpi').value],
      ['Teléfono', $('telefono').value],
      ['Correo electrónico', $('correo').value.trim()],
      ['Tarjeta terminada en', $('tarjeta').value],
      ['Motivo', $('motivo').value.trim() || 'No indicado'],
    ];
    $('resumen-datos').replaceChildren(...filas.map(([k, v]) => {
      const div = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = k;
      dd.textContent = v;
      div.append(dt, dd);
      return div;
    }));
    if (urlResumen) URL.revokeObjectURL(urlResumen);
    urlResumen = URL.createObjectURL(FirmaCopeba.actual().png);
    $('resumen-firma').src = urlResumen;
    mostrar(1, 'Revisa tu solicitud', 'Confirma que todo esté correcto antes de enviarla.');
  });
  $('corregir').addEventListener('click', volver);

  /* ---------- Sesión ---------- */
  // Identifica este formulario: reenviarlo nunca crea una segunda solicitud.
  form.elements.clave_envio.value = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

  /** Devuelve false si la página está en un sitio sin servidor (doble clic, GitHub Pages). */
  async function pedirSesion() {
    if (location.protocol === 'file:') return false;
    const r = await fetch('api/sesion', { cache: 'no-store' });
    if (!(r.headers.get('content-type') || '').includes('json')) return false;
    form.elements.csrf.value = (await r.json()).csrf || '';
    return true;
  }
  pedirSesion().then((hay) => { $('aviso-demo').hidden = hay; }, () => {});

  /* ---------- Enviar ---------- */
  function peticion() {
    const { tipo, png } = FirmaCopeba.actual();
    const datos = new FormData(form);
    datos.delete('estilo');
    datos.append('firma_tipo', tipo);
    datos.append('firma', png, 'firma.png');
    return fetch(form.action, { method: 'POST', body: datos, credentials: 'same-origin', headers: { Accept: 'application/json' } });
  }

  $('enviar').addEventListener('click', async () => {
    if (enviando) return;
    enviando = true;
    errorGeneral('');
    $('enviar').disabled = $('corregir').disabled = true;
    $('enviar').textContent = 'Enviando…';
    try {
      if (!form.elements.csrf.value && !(await pedirSesion())) {
        errorGeneral('Esta es una vista previa: la solicitud no se envió ni se guardó.');
        $('error-general').scrollIntoView({ block: 'center' });
        return;
      }
      let r = await peticion();
      let j = await r.json();
      if (j.csrf) {
        // La sesión venció mientras llenaba el formulario: se repite una vez con el token nuevo.
        form.elements.csrf.value = j.csrf;
        r = await peticion();
        j = await r.json();
      }
      if (j.ok) {
        $('numero').textContent = j.numero;
        $('listo-correo').textContent = $('correo').value.trim();
        mostrar(2, 'Recibimos tu solicitud', 'La cancelación se completará cuando la cooperativa verifique tu identidad.');
        form.reset();
        return;
      }
      if (j.errores) {
        volver();
        Object.entries(j.errores).forEach(([c, m]) => marcar(c, m));
        errorGeneral(j.mensaje);
        enfocarPrimero(j.errores);
      } else {
        errorGeneral(j.mensaje);
        $('error-general').scrollIntoView({ block: 'center' });
      }
    } catch {
      errorGeneral('No hay conexión con el servidor. Revisa tu internet y vuelve a enviarla; no se duplicará.');
      $('error-general').scrollIntoView({ block: 'center' });
    } finally {
      enviando = false;
      $('enviar').disabled = $('corregir').disabled = false;
      $('enviar').textContent = 'Enviar solicitud';
    }
  });
})();
