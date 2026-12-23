// Reintenta los correos que fallaron:  npm run reenviar   (lee el archivo .env)
import { cerrar, consultar } from '../lib/bd.js';
import { enviarCorreos } from '../lib/correo.js';

// Las de los últimos 2 minutos se dejan: pueden estar enviándose en este momento.
const { rows } = await consultar("SELECT numero FROM solicitudes WHERE (correo_cooperativa <> 'enviado' OR correo_asociado <> 'enviado') AND creada_en < now() - interval '2 minutes' ORDER BY id LIMIT 50");
for (const { numero } of rows) await enviarCorreos(numero);
console.log(`${rows.length} solicitudes procesadas`);
await cerrar();
