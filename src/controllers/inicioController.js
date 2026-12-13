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

module.exports = {
  mostrarInicio,
  mostrarPendiente,
};
