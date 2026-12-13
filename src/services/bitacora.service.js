const db = require('../config/db');

// RF5.3: registra acciones en la bitácora usando únicamente INSERT.
function registrar(evento, actor, detalle) {
  return db
    .prepare(
      'INSERT INTO bitacora (evento, actor, detalle) VALUES (?, ?, ?)'
    )
    .run(evento, actor, detalle);
}

module.exports = {
  registrar,
};
