// Copia los términos vigentes a la página y a las funciones, para que nunca difieran.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const VERSION = 'v1-borrador'; // nombre del archivo en /terminos, sin ".html"

const ruta = (r) => new URL(`../${r}`, import.meta.url);
const html = readFileSync(ruta(`terminos/${VERSION}.html`), 'utf8').replaceAll('\r\n', '\n').trim();
const huella = createHash('sha256').update(html).digest('hex');

const antes = readFileSync(ruta('public/index.html'), 'utf8');
const despues = antes
  .replace(/<!--TERMINOS-->[\s\S]*<!--\/TERMINOS-->/, () => `<!--TERMINOS-->\n${html}\n<!--/TERMINOS-->`)
  .replace(/(name="terminos_huella" value=")[^"]*/, `$1${huella}`);
if (!despues.includes(html) || !despues.includes(huella)) throw new Error('No se pudieron insertar los términos');
if (antes !== despues) writeFileSync(ruta('public/index.html'), despues);
writeFileSync(ruta('lib/terminos.js'), `// Generado por scripts/construir.js. No editar.\nexport default ${JSON.stringify({ version: VERSION, html, huella }, null, 2)};\n`);
console.log(`Términos ${VERSION} insertados`);
