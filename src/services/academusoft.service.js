const datos = require('../repositories/datos');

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
  return datos.buscarEstudiante(tipoDocumento, numeroDocumento);
}

// RF1.1 y D9: lista los programas disponibles para formularios y reutilización en CU_005.
function listarProgramas() {
  return datos.listarProgramas();
}

// RF1.3: comprueba si el estudiante ya tiene una cuenta activa.
function tieneCuentaActiva(numeroDocumento) {
  const usuario = datos.usuarioPorDocumento(numeroDocumento);
  return Boolean(usuario && usuario.estado === 'Activo');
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
