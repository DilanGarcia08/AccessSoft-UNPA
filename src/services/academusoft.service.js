const db = require('../config/db');

// RF2.2: normaliza texto personal para comparar datos sin diferencias de formato.
function normalizarTexto(texto) {
  if (typeof texto !== 'string') {
    return '';
  }

  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

// RF1.2 y RF1.3: consulta el registro institucional por tipo y número de documento.
function buscarEstudiante(tipoDocumento, numeroDocumento) {
  return (
    db
      .prepare(`
        SELECT estudiante.*, programa.nombre AS programa
        FROM estudiantes_academusoft AS estudiante
        JOIN programas AS programa ON programa.id = estudiante.programa_id
        WHERE estudiante.tipo_documento = ? AND estudiante.numero_documento = ?
      `)
      .get(tipoDocumento, numeroDocumento) || null
  );
}

// RF1.1 y D9: lista los programas disponibles para formularios y reutilización en CU_005.
function listarProgramas() {
  return db
    .prepare('SELECT id, nombre FROM programas ORDER BY id')
    .all();
}

// RF1.3: comprueba si el estudiante ya tiene una cuenta activa.
function tieneCuentaActiva(numeroDocumento) {
  const usuario = db
    .prepare(`
      SELECT 1
      FROM usuarios
      WHERE numero_documento = ? AND estado = ?
      LIMIT 1
    `)
    .get(numeroDocumento, 'Activo');

  return Boolean(usuario);
}

// RF1.2 y RN-01: solo habilita matrícula pagada y estado académico activo.
function estaHabilitado(estudiante) {
  return Boolean(
    estudiante &&
      estudiante.matricula_pagada === 1 &&
      estudiante.estado_academico === 'Activo'
  );
}

module.exports = {
  normalizarTexto,
  buscarEstudiante,
  listarProgramas,
  tieneCuentaActiva,
  estaHabilitado,
};
