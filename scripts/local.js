// Servidor de prueba en esta computadora:  npm run local
// Imita a Vercel con una base Postgres incluida y un buzón simulado. No envía nada a internet.
import http from 'node:http';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const escuchar = (s, puerto) => new Promise((ok, mal) => s.once('error', mal).listen(puerto, '127.0.0.1', () => ok(s.address().port)));

function buzon(alRecibir) {
  return net.createServer((c) => {
    let datos = false, resto = '', msg = '';
    c.on('error', () => {});
    c.write('220 prueba\r\n');
    c.on('data', (t) => {
      resto += t.toString('latin1');
      let i;
      while ((i = resto.indexOf('\r\n')) >= 0) {
        const l = resto.slice(0, i);
        resto = resto.slice(i + 2);
        if (datos) {
          if (l === '.') { datos = false; alRecibir(msg); msg = ''; c.write('250 ok\r\n'); } else msg += (l.startsWith('..') ? l.slice(1) : l) + '\r\n';
        } else if (/^DATA/i.test(l)) { datos = true; c.write('354 ok\r\n'); } else if (/^QUIT/i.test(l)) c.end('221 adios\r\n');
        else c.write('250 ok\r\n');
      }
    });
  });
}

export async function iniciar({ puerto = 3000, carpeta = null } = {}) {
  let clave = randomBytes(32).toString('base64');
  if (carpeta) {
    mkdirSync(`${carpeta}/correos`, { recursive: true });
    if (existsSync(`${carpeta}/clave`)) clave = readFileSync(`${carpeta}/clave`, 'utf8');
    else writeFileSync(`${carpeta}/clave`, clave);
  }
  const db = await PGlite.create(carpeta ? `${carpeta}/bd` : undefined);
  await db.exec(readFileSync(`${raiz}/database/esquema.sql`, 'utf8'));
  const pgSock = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1', maxConnections: 20 });
  await pgSock.start();

  const correos = [];
  const smtp = buzon((m) => {
    correos.push(m);
    if (carpeta) writeFileSync(`${carpeta}/correos/${Date.now()}-${correos.length}.eml`, m, 'latin1');
  });
  Object.assign(process.env, {
    DATABASE_URL: `postgres://postgres:postgres@${pgSock.getServerConn()}/postgres?sslmode=disable`,
    APP_KEY: clave, SMTP_HOST: '127.0.0.1', SMTP_PORT: String(await escuchar(smtp, 0)), SMTP_SEGURIDAD: 'ninguno',
    CORREO_REMITENTE: 'no-responder@copeba.test', CORREO_COOPERATIVA: 'tarjetas@copeba.test',
  });

  const { headers: [{ headers: cabeceras }] } = JSON.parse(readFileSync(`${raiz}/vercel.json`, 'utf8'));
  const srv = http.createServer(async (q, s) => {
    try {
      const url = new URL(q.url, `http://${q.headers.host}`);
      cabeceras.forEach(({ key, value }) => s.setHeader(key, value));
      const api = /^\/api\/(sesion|enviar)$/.exec(url.pathname);
      if (api) {
        const partes = [];
        for await (const p of q) partes.push(p);
        const h = new Headers({ 'x-real-ip': q.socket.remoteAddress });
        for (const [k, v] of Object.entries(q.headers)) h.set(k, String(v));
        const f = (await import(`../api/${api[1]}.js`))[q.method];
        const r = f ? await f(new Request(url, { method: q.method, headers: h, body: partes.length ? Buffer.concat(partes) : undefined })) : new Response('', { status: 405 });
        s.writeHead(r.status, Object.fromEntries(r.headers));
        return s.end(Buffer.from(await r.arrayBuffer()));
      }
      const ruta = ['/', '/cancelar-tarjeta'].includes(url.pathname) ? '/index.html' : normalize(decodeURIComponent(url.pathname)).replaceAll('\\', '/');
      const tipo = TIPOS[extname(ruta)];
      if (ruta.includes('..') || !tipo || !existsSync(`${raiz}/public${ruta}`)) { s.writeHead(404); return s.end('No encontrado'); }
      s.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-cache' });
      s.end(readFileSync(`${raiz}/public${ruta}`));
    } catch (e) {
      console.error('Error del servidor local:', e.message);
      s.headersSent || s.writeHead(500);
      s.end();
    }
  });
  const p = await escuchar(srv, puerto);
  const detener = async () => { srv.closeAllConnections(); srv.close(); smtp.close(); await (await import('../lib/bd.js')).cerrar(); await pgSock.stop(); await db.close(); };
  return { url: `http://localhost:${p}`, correos, detener };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await iniciar({ puerto: Number(process.env.PORT || 3000), carpeta: `${raiz}.local` });
  console.log(`Página lista en ${url}/cancelar-tarjeta\nCorreos simulados en .local/correos`);
}
