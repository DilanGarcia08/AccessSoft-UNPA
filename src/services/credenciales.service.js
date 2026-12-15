const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const reglas = require('../config/reglas');
const parametrosService = require('./parametros.service');

// RN-02: normaliza nombres a los caracteres permitidos para el nombre de usuario.
function normalizarNombre(valor) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.]/g, '');
}

// RN-02 y RF1.4: genera un usuario normalizado, único y dentro de la longitud permitida.
function generarUsuario(estudiante, existe) {
  if (
    !estudiante ||
    typeof estudiante.primer_nombre !== 'string' ||
    typeof estudiante.primer_apellido !== 'string' ||
    typeof existe !== 'function'
  ) {
    throw new TypeError('Se requieren los nombres del estudiante y la función existe.');
  }

  const longitudMinima = reglas.USUARIO_MIN_LONGITUD;
  const longitudMaxima = reglas.USUARIO_MAX_LONGITUD;

  if (longitudMinima > longitudMaxima) {
    throw new RangeError('La longitud mínima de usuario supera la máxima.');
  }

  const primerNombre = normalizarNombre(estudiante.primer_nombre);
  const primerApellido = normalizarNombre(estudiante.primer_apellido);

  if (!primerNombre || !primerApellido) {
    throw new TypeError('El primer nombre y el primer apellido deben contener caracteres válidos.');
  }

  let base = `${primerNombre[0]}${primerApellido}`;

  if (base.length < longitudMinima) {
    base = `${primerNombre}${primerApellido}`;
  }
  base = base.slice(0, longitudMaxima);

  if (base.length < longitudMinima) {
    for (let numero = 1; ; numero += 1) {
      const sufijo = String(numero);
      if (sufijo.length >= longitudMaxima) {
        throw new RangeError('No se pudo generar un usuario dentro de la longitud permitida.');
      }

      const usuario = `${base.slice(0, longitudMaxima - sufijo.length)}${sufijo}`;
      if (
        usuario.length >= longitudMinima &&
        reglas.USUARIO_FORMATO.test(usuario) &&
        !existe(usuario)
      ) {
        return usuario;
      }
    }
  }

  if (reglas.USUARIO_FORMATO.test(base) && !existe(base)) {
    return base;
  }

  for (let numero = 2; ; numero += 1) {
    const sufijo = String(numero);
    if (sufijo.length >= longitudMaxima) {
      throw new RangeError('No se pudo generar un usuario único dentro de la longitud permitida.');
    }

    const usuario = `${base.slice(0, longitudMaxima - sufijo.length)}${sufijo}`;
    if (
      usuario.length >= longitudMinima &&
      reglas.USUARIO_FORMATO.test(usuario) &&
      !existe(usuario)
    ) {
      return usuario;
    }
  }
}

// RN-03 y RF1.5: genera una contraseña temporal con todos los grupos requeridos.
function generarPasswordTemporal() {
  const grupos = [
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    'abcdefghijklmnopqrstuvwxyz',
    '0123456789',
    reglas.PASSWORD_CARACTERES_ESPECIALES,
  ];

  if (grupos.some((grupo) => grupo.length === 0)) {
    throw new Error('La configuración no contiene todos los grupos de contraseña requeridos.');
  }

  const longitud = Math.max(reglas.PASSWORD_MIN_LONGITUD, grupos.length);
  const caracteres = grupos.map((grupo) => grupo[crypto.randomInt(grupo.length)]);
  const todosLosCaracteres = grupos.join('');

  while (caracteres.length < longitud) {
    caracteres.push(todosLosCaracteres[crypto.randomInt(todosLosCaracteres.length)]);
  }

  for (let indice = caracteres.length - 1; indice > 0; indice -= 1) {
    const otroIndice = crypto.randomInt(indice + 1);
    [caracteres[indice], caracteres[otroIndice]] = [
      caracteres[otroIndice],
      caracteres[indice],
    ];
  }

  return caracteres.join('');
}

// RN-03: calcula el vencimiento ISO según la vigencia configurada.
function calcularVencimiento() {
  const vigenciaMs =
    parametrosService.obtenerParametro('vigenciaTemporalHoras') *
    60 *
    60 *
    1000;
  return new Date(Date.now() + vigenciaMs).toISOString();
}

// RNF-SEG-01: almacena contraseñas únicamente como hash bcrypt.
function hashear(password) {
  if (typeof password !== 'string') {
    throw new TypeError('La contraseña debe ser texto.');
  }

  return bcrypt.hashSync(password, 10);
}

// RNF-SEG-01: verifica la contraseña contra un hash bcrypt sin comparar texto plano almacenado.
function verificar(password, hash) {
  if (typeof password !== 'string' || typeof hash !== 'string') {
    throw new TypeError('La contraseña y su hash deben ser texto.');
  }

  return bcrypt.compareSync(password, hash);
}

module.exports = {
  generarUsuario,
  generarPasswordTemporal,
  calcularVencimiento,
  hashear,
  verificar,
};
