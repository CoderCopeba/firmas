import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { archivo, blanca, enorme, enviar, gif, ipNueva, png, sesion, srv, total } from './ayuda.js';

after(srv.detener);

const casos = [
  ['sin firma', { firma: null }, 'firma'], ['sin tipo de firma', { firma_tipo: null }, 'firma'],
  ['firma en blanco', { firma: archivo(blanca) }, 'firma'], ['firma como texto', { firma: 'hola' }, 'firma'],
  ['archivo que no es imagen llamado .png', { firma: archivo('<?php echo 1; ?>') }, 'firma'],
  ['PNG falso con cabecera real', { firma: archivo(Buffer.concat([png.subarray(0, 8), Buffer.from('basura')])) }, 'firma'],
  ['GIF llamado .png', { firma: archivo(gif) }, 'firma'],
  ['imagen de más de 2 MB', { firma: archivo(Buffer.concat([png, Buffer.alloc(2 * 1024 * 1024)])) }, 'firma'],
  ['imagen de 5000 × 5000', { firma: archivo(enorme) }, 'firma'],
  ['sin casilla', { acepto: null }, 'acepto'], ['sin nombre', { nombre: '' }, 'nombre'],
  ['nombre con HTML', { nombre: '<script>x</script> y' }, 'nombre'], ['DPI de 12 dígitos', { dpi: '123456789010' }, 'dpi'],
  ['teléfono de 7 dígitos', { telefono: '5555000' }, 'telefono'], ['correo con cabeceras inyectadas', { correo: 'a@b.test\r\nBcc: x@y.test' }, 'correo'],
  ['número completo de tarjeta', { tarjeta: '4111111111111111' }, 'tarjeta'], ['tarjeta dentro del motivo', { motivo: 'Es la 4111 1111 1111 1111' }, 'motivo'],
  ['términos distintos a los vigentes', { terminos_huella: '0' }, 'acepto'],
];
for (const [nombre, cambio, campo] of casos) {
  test(`Rechaza ${nombre}`, async () => {
    const { codigo, json } = await enviar(cambio);
    assert.equal(codigo, 422);
    assert.deepEqual(Object.keys(json.errores), [campo]);
  });
}
test('Rechaza el campo trampa', async () => assert.equal((await enviar({ sitio_web: 'http://bot.test' })).codigo, 422));
test('Rechaza un CSRF falso, ajeno o vencido', async () => {
  const [a, b] = [await sesion(), await sesion()];
  assert.equal((await enviar({ csrf: 'falso' })).codigo, 403);
  assert.equal((await enviar({ csrf: b.csrf }, { s: a })).codigo, 403);
  assert.equal((await enviar({ csrf: a.csrf.replace(/^\d+/, '1000000000000') }, { s: a })).codigo, 403);
  assert.match(a.galleta, /HttpOnly; SameSite=Lax/);
});
test('Los rechazos no guardaron nada', async () => assert.equal(await total(), 0));
test('Límite de 5 solicitudes y de 30 intentos por IP', async () => {
  let ip = ipNueva();
  const c = [];
  for (let i = 0; i < 6; i++) c.push((await enviar({}, { ip })).codigo);
  assert.deepEqual(c, [200, 200, 200, 200, 200, 429]);
  ip = ipNueva();
  let ultimo;
  for (let i = 0; i < 31; i++) {
    if (i === 30) assert.equal(ultimo, 422);
    ultimo = (await enviar({ nombre: '' }, { ip })).codigo;
  }
  assert.equal(ultimo, 429);
});
test('Solo se sirve la carpeta pública', async () => {
  for (const r of ['/.env', '/.env.example', '/lib/firma.js', '/database/esquema.sql', '/.local/clave', '/package.json', '/..%2f..%2fpackage.json']) assert.equal((await fetch(srv.url + r)).status, 404, r);
  const p = await fetch(`${srv.url}/cancelar-tarjeta`);
  assert.equal(p.status, 200);
  assert.match(p.headers.get('content-security-policy'), /default-src 'none'/);
});
