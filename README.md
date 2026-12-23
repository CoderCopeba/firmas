# Solicitud de cancelación de tarjeta: Cooperativa COPEBA, R.L.

Registra **solicitudes**. No cancela tarjetas por sí sola.

## Verla

- **Solo mirar:** abre `public/index.html` con doble clic. No envía ni guarda nada.
- **Probarla completa en esta computadora:** `npm install` y luego `npm run local`. Abre http://localhost:3000/cancelar-tarjeta. Usa una base y un buzón simulados en `.local`; no envía nada a internet.
- **Pruebas:** `npm test`

## Publicar en Vercel

1. Nunca subas a este repositorio público un archivo `.env`, claves ni datos de asociados.
2. En Vercel: *Add New → Project* e importa este repositorio. No cambies la configuración de compilación.
3. En *Storage*, crea una base **Postgres (Neon)** y conéctala al proyecto. Agrega `DATABASE_URL` sola.
4. En el editor SQL de la base, ejecuta `database/esquema.sql`.
5. En *Settings → Environment Variables*, agrega las variables de `.env.example`. Guarda una copia segura de `APP_KEY`: sin ella no se pueden leer los DPI guardados.
6. Vuelve a publicar (*Redeploy*), abre `/cancelar-tarjeta` y envía una solicitud ficticia.

Vercel ya incluye HTTPS. Revisa las condiciones de su plan gratuito: está pensado para uso personal, no para una organización.

**GitHub Pages** solo muestra páginas: no puede guardar solicitudes ni enviar correos. Allí el formulario aparece como "Vista previa". La rama `gh-pages` contiene una copia de `public`. Para actualizarla: `git subtree push --prefix public origin gh-pages`.

## Tareas comunes

- **Logo y colores:** tomados de copeba.com.gt. El logo es `public/assets/logo.png`; los colores están al inicio de `public/assets/estilos.css`.
- **Términos definitivos:** crea `terminos/v1.html` y cambia `VERSION` en `scripts/construir.js`. No edites una versión ya usada; cada solicitud guarda el texto aceptado.
- **Correos que fallaron:** con un archivo `.env` completo, ejecuta `npm run reenviar`.
- **Firmas:** están en la columna `firma_png` de la base, sin dirección pública, y llegan adjuntas por correo.

Licencias: signature_pad (MIT); fuentes Josefin Sans, Yeseva One, Caveat, Dancing Script y Great Vibes (OFL 1.1).
