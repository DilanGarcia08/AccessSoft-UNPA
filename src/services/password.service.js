const reglas = require('../config/reglas');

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

module.exports = {
  evaluarRequisitos,
  cumple,
};
