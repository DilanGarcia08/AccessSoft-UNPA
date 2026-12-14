const mensajes = require('../config/mensajes');

// RNF-ACC-01 y RNF-CMP-01: presenta el inicio con contenido accesible y adaptable.
function mostrarInicio(req, res) {
  res.render('pages/inicio');
}

function mostrarPendiente(req, res, bloque) {
  res.render('pages/pendiente', {
    mensaje: mensajes.pendienteBloque(bloque),
  });
}

// RF3.6: marcador temporal para la consulta que se implementa en la Parte 5C.
function mostrarConsultaEstado(req, res) {
  // TODO: reemplazar esta vista por CU_006 en la Parte 5C.
  res.render('pages/consultar-estado', { mensajes });
}

module.exports = {
  mostrarInicio,
  mostrarPendiente,
  mostrarConsultaEstado,
};
