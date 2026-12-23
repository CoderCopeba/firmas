import pg from 'pg';

let pool;
export function consultar(sql, valores) {
  if (!pool) {
    if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL');
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000 });
    // Una conexión inactiva que se corta no debe detener la función.
    pool.on('error', () => registrar('conexion_bd_cortada'));
  }
  return pool.query(sql, valores);
}
export const cerrar = () => pool?.end();

/** Registro interno. Nunca pasar aquí DPI, firma ni otros datos del asociado. */
export function registrar(evento, detalle = {}) {
  console.error(JSON.stringify({ evento, ...detalle }));
}
