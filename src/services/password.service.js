const reglas = require('../config/reglas');
const credenciales = require('./credenciales.service');

// RN-03: evalúa cada condición de complejidad configurada para las contraseñas.
function evaluarRequisitos(password) {
  if (typeof password !== 'string') {
    throw new TypeError('La contraseña debe ser texto.');
  }

  return {
    longitud: password.length >= reglas.PASSWORD_MIN_LONGITUD,
    mayuscula: /[A-Z]/.test(password),
    minuscula: /[a-z]/.test(password),
    numero: /[0-9]/.test(password),
    especial: [...password].some((caracter) =>
      reglas.PASSWORD_CARACTERES_ESPECIALES.includes(caracter)
    ),
  };
}

// RN-03: indica si la contraseña cumple todas las condiciones de complejidad.
function cumple(password) {
  return Object.values(evaluarRequisitos(password)).every(Boolean);
}

// RF1.5 y RN-03: cambia la contraseña temporal y audita la operación atómicamente.
function cambiarPasswordObligatorio(usuarioId, nueva, confirmacion) {
  const errores = [];
  const nuevaTexto = typeof nueva === 'string' ? nueva : '';
  const confirmacionTexto =
    typeof confirmacion === 'string' ? confirmacion : '';

  if (
    !Number.isSafeInteger(usuarioId) ||
    usuarioId <= 0 ||
    nuevaTexto.length === 0 ||
    confirmacionTexto.length === 0
  ) {
    errores.push({ tipo: 'vacio' });
  }

  const requisitos = evaluarRequisitos(nuevaTexto);
  if (!Object.values(requisitos).every(Boolean)) {
    errores.push({ tipo: 'complejidad', requisitos });
  }

  if (nueva !== confirmacion) {
    errores.push({ tipo: 'no_coinciden' });
  }

  if (errores.length > 0) {
    return { ok: false, errores };
  }

  const db = require('../config/db');
  const bitacora = require('./bitacora.service');
  const passwordHash = credenciales.hashear(nuevaTexto);
  db.exec('BEGIN');
  try {
    const usuario = db
      .prepare(`
        SELECT usuario
        FROM usuarios
        WHERE id = ? AND debe_cambiar_password = ?
      `)
      .get(usuarioId, 1);

    if (!usuario) {
      throw new Error('No existe una cuenta que requiera cambio obligatorio.');
    }

    const actualizacion = db.prepare(`
      UPDATE usuarios
      SET password_hash = ?,
          debe_cambiar_password = 0,
          password_temporal_vence = NULL
      WHERE id = ? AND debe_cambiar_password = ?
    `).run(passwordHash, usuarioId, 1);

    if (actualizacion.changes !== 1) {
      throw new Error('No se pudo actualizar la contraseña obligatoria.');
    }

    bitacora.registrar(
      'PASSWORD_CAMBIADA',
      usuario.usuario,
      'Cambio obligatorio de contraseña completado.'
    );
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return { ok: true };
}

module.exports = {
  evaluarRequisitos,
  cumple,
  cambiarPasswordObligatorio,
};
