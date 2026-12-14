const datos = require('../repositories/datos');

// RF5.3: agrega acciones a la bitácora sin permitir su edición o eliminación.
function registrar(evento, actor, detalle) {
  return datos.agregarBitacora(evento, actor, detalle);
}

module.exports = {
  registrar,
};
