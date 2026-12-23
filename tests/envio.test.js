import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { archivo, enviar, fila, ipNueva, jpg, png, registros, srv, texto, total, transparente } from './ayuda.js';
import { descifrar } from '../lib/seguridad.js';
import { enviarCorreos } from '../lib/correo.js';

after(srv.detener);

for (const [tipo, img] of [['dibujada', archivo(png)], ['escrita', archivo(transparente)], ['subida', archivo(jpg, 'image/jpeg', '../../x.jpg')]]) {
  test(`Envío con firma ${tipo}: guardada, recortada y adjunta al correo`, async () => {
    const { codigo, json } = await enviar({ firma_tipo: tipo, firma: img });
    assert.equal(codigo, 200, JSON.stringify(json));
    assert.match(json.numero, /^CT-\d{4}-[2-9A-Z]{6}$/);
    const s = await fila(json.numero);
    const m = await sharp(s.firma_png).metadata();
    assert.equal(m.format, 'png');
    assert.ok(m.width < 260 && m.height < 160, `${m.width}x${m.height}`);
    assert.equal(s.firma_tipo, tipo);
    assert.deepEqual([s.correo_cooperativa, s.correo_asociado], ['enviado', 'enviado']);

    const coop = srv.correos.find((c) => c.includes(`firma-${json.numero}.png`));
    const asoc = srv.correos.find((c) => /To:[^\r]*maria@/.test(c) && texto(c).includes(json.numero));
    assert.ok(texto(coop).includes(s.firma_png.toString('latin1')), 'la firma adjunta es idéntica a la guardada');
    assert.ok(texto(coop).includes('1234567890101'));
    assert.ok(texto(coop).includes('&#60;b&#62;ficticia'), 'el motivo sale escapado en el HTML');
    assert.ok(texto(asoc).includes('cuando la cooperativa verifique tu identidad'));
    assert.ok(!texto(asoc).includes('1234567890101') && !asoc.includes('image/png'), 'sin DPI completo ni firma');
  });
}

test('Datos de constancia, estado inicial y DPI cifrado', async () => {
  const ip = ipNueva();
  const s = await fila((await enviar({ motivo: "'); DROP TABLE solicitudes; --" }, { ip })).json.numero);
  assert.equal(s.estado, 'Pendiente de verificación');
  assert.deepEqual([s.ip, s.navegador, s.terminos_version, s.motivo], [ip, 'PruebaCopeba/1.0', 'v1-borrador', "'); DROP TABLE solicitudes; --"]);
  assert.ok(s.terminos_texto.includes('BORRADOR'));
  const gt = new Date(Date.now() - 6 * 3600e3).toISOString();
  assert.ok(s.fecha_guatemala.startsWith(`${gt.slice(8, 10)}/${gt.slice(5, 7)}/${gt.slice(0, 4)} ${gt.slice(11, 13)}:`), s.fecha_guatemala);
  assert.ok(!JSON.stringify(s).includes('1234567890101'));
  assert.equal(descifrar(s.dpi_cifrado, s.numero), '1234567890101');
});

test('Elimina código oculto dentro de la imagen', async () => {
  const { json } = await enviar({ firma: archivo(Buffer.concat([png, Buffer.from('MARCA_OCULTA')])) });
  assert.ok(!(await fila(json.numero)).firma_png.includes('MARCA_OCULTA'));
});

test('Con el correo caído la solicitud queda guardada, se registra y se puede reenviar', async () => {
  const puerto = process.env.SMTP_PORT;
  process.env.SMTP_PORT = '1';
  const { codigo, json } = await enviar();
  process.env.SMTP_PORT = puerto;
  assert.equal(codigo, 200);
  let s = await fila(json.numero);
  assert.deepEqual([s.correo_cooperativa, s.correo_asociado], ['error', 'error']);
  assert.equal(registros.filter((r) => r.includes('correo_fallido') && r.includes(json.numero)).length, 2);
  await enviarCorreos(json.numero);
  s = await fila(json.numero);
  assert.deepEqual([s.correo_cooperativa, s.correo_asociado], ['enviado', 'enviado']);
  assert.ok(!registros.join().includes('1234567890101') && !registros.join().includes('ejemplo.test'), 'registros sin datos personales');
});

test('Cuatro envíos simultáneos crean una sola solicitud', async () => {
  const antes = await total();
  const ip = ipNueva();
  const clave_envio = 'ab'.repeat(16);
  const r = await Promise.all([1, 2, 3, 4].map(() => enviar({ clave_envio }, { ip })));
  assert.equal(new Set(r.map((x) => x.json.numero)).size, 1, JSON.stringify(r));
  assert.equal(await total(), antes + 1);
});
