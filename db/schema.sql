PRAGMA foreign_keys = ON;

CREATE TABLE programas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE
);

CREATE TABLE estudiantes_academusoft (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo_documento TEXT NOT NULL DEFAULT 'CC',
  numero_documento TEXT NOT NULL UNIQUE,
  primer_nombre TEXT NOT NULL,
  segundo_nombre TEXT,
  primer_apellido TEXT NOT NULL,
  segundo_apellido TEXT,
  programa_id INTEGER NOT NULL,
  correo TEXT NOT NULL,
  matricula_pagada INTEGER NOT NULL DEFAULT 0 CHECK (matricula_pagada IN (0, 1)),
  estado_academico TEXT NOT NULL DEFAULT 'Inactivo',
  FOREIGN KEY (programa_id) REFERENCES programas (id)
);

CREATE TABLE usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('estudiante', 'administrador')),
  numero_documento TEXT UNIQUE,
  estado TEXT NOT NULL DEFAULT 'Activo',
  debe_cambiar_password INTEGER NOT NULL DEFAULT 1 CHECK (debe_cambiar_password IN (0, 1)),
  password_temporal_vence TEXT,
  intentos_fallidos INTEGER NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0),
  bloqueado_hasta TEXT,
  bloqueos_hoy INTEGER NOT NULL DEFAULT 0 CHECK (bloqueos_hoy >= 0),
  fecha_bloqueos TEXT,
  bloqueo_manual INTEGER NOT NULL DEFAULT 0 CHECK (bloqueo_manual IN (0, 1)),
  FOREIGN KEY (numero_documento)
    REFERENCES estudiantes_academusoft (numero_documento)
);

CREATE TABLE solicitudes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  radicado TEXT NOT NULL UNIQUE,
  numero_documento TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'Pendiente',
  fecha_solicitud TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  observaciones TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (numero_documento)
    REFERENCES estudiantes_academusoft (numero_documento)
);

CREATE TABLE correos_simulados (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  destinatario TEXT NOT NULL,
  asunto TEXT NOT NULL,
  cuerpo TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('Enviada', 'Fallida')),
  fecha TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE bitacora (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  evento TEXT NOT NULL,
  actor TEXT NOT NULL,
  detalle TEXT NOT NULL DEFAULT ''
);

CREATE TRIGGER bitacora_no_actualizar
BEFORE UPDATE ON bitacora
BEGIN
  SELECT RAISE(ABORT, 'La bitácora no es modificable');
END;

CREATE TRIGGER bitacora_no_eliminar
BEFORE DELETE ON bitacora
BEGIN
  SELECT RAISE(ABORT, 'La bitácora no es modificable');
END;
