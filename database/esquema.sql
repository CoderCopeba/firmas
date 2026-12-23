CREATE TABLE IF NOT EXISTS solicitudes (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  numero             TEXT NOT NULL UNIQUE,
  clave_envio        TEXT NOT NULL UNIQUE, -- evita duplicados por doble clic
  estado             TEXT NOT NULL DEFAULT 'Pendiente de verificación',
  nombre             TEXT NOT NULL,
  dpi_cifrado        TEXT NOT NULL, -- AES-256-GCM con APP_KEY
  dpi_ultimos4       CHAR(4) NOT NULL,
  telefono           CHAR(8) NOT NULL,
  correo             TEXT NOT NULL,
  tarjeta_ultimos4   CHAR(4) NOT NULL, -- nunca el número completo
  motivo             TEXT,
  firma_png          BYTEA NOT NULL, -- dentro de la base: no tiene URL
  firma_tipo         TEXT NOT NULL CHECK (firma_tipo IN ('dibujada', 'escrita', 'subida')),
  firma_sha256       TEXT NOT NULL,
  terminos_version   TEXT NOT NULL,
  terminos_texto     TEXT NOT NULL,
  ip                 TEXT NOT NULL,
  navegador          TEXT NOT NULL,
  creada_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha_guatemala    TEXT NOT NULL, -- fecha y hora en America/Guatemala
  correo_cooperativa TEXT NOT NULL DEFAULT 'pendiente' CHECK (correo_cooperativa IN ('pendiente', 'enviado', 'error')),
  correo_asociado    TEXT NOT NULL DEFAULT 'pendiente' CHECK (correo_asociado IN ('pendiente', 'enviado', 'error'))
);

CREATE TABLE IF NOT EXISTS intentos_envio (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip        TEXT NOT NULL,
  aceptado  BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_intentos_ip ON intentos_envio (ip, creado_en);
