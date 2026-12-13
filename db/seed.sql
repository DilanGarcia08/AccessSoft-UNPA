INSERT INTO programas (id, nombre) VALUES
  (1, 'Ingeniería de Sistemas'),
  (2, 'Arquitectura'),
  (3, 'Administración de Negocios Internacionales'),
  (4, 'Sociología'),
  (5, 'Agronomía'),
  (6, 'Agronomía del Trópico Húmedo');

INSERT INTO estudiantes_academusoft (
  id,
  tipo_documento,
  numero_documento,
  primer_nombre,
  segundo_nombre,
  primer_apellido,
  segundo_apellido,
  programa_id,
  correo,
  matricula_pagada,
  estado_academico
) VALUES
  (
    1,
    'CC',
    '1.113.456.789',
    'Juan',
    NULL,
    'Pérez',
    'Gómez',
    1,
    'jperez@unpa.edu.co',
    1,
    'Activo'
  ),
  (
    2,
    'CC',
    '1.107.222.333',
    'María',
    'Fernanda',
    'Ruiz',
    'Cárdenas',
    3,
    'mruiz@unpa.edu.co',
    0,
    'Pendiente'
  ),
  (
    3,
    'CC',
    '1.130.987.654',
    'Carlos',
    'Andrés',
    'Mejía',
    NULL,
    1,
    'cmejia@unpa.edu.co',
    1,
    'Activo'
  );
