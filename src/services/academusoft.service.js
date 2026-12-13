const db = require('../config/db');

// RF1.2 y RF1.3: consulta el registro institucional por tipo y número de documento.
function buscarEstudiante(tipoDocumento, numeroDocumento) {
  return (
    db
      .prepare(`
        SELECT *
        FROM estudiantes_academusoft
        WHERE tipo_documento = ? AND numero_documento = ?
      `)
      .get(tipoDocumento, numeroDocumento) || null
  );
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
  buscarEstudiante,
  tieneCuentaActiva,
  estaHabilitado,
};
