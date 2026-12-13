const test = require('node:test');
const assert = require('node:assert/strict');
const reglas = require('../src/config/reglas');
const credenciales = require('../src/services/credenciales.service');
const passwordService = require('../src/services/password.service');

test('genera un usuario sin tildes y en minúsculas', () => {
  const estudiante = {
    primer_nombre: 'José',
    primer_apellido: 'Pérez',
  };

  assert.equal(credenciales.generarUsuario(estudiante, () => false), 'jperez');
});

test('agrega un sufijo numérico cuando el usuario ya existe', () => {
  const estudiante = {
    primer_nombre: 'Juan',
    primer_apellido: 'Pérez',
  };
  const existentes = new Set(['jperez', 'jperez2']);

  assert.equal(
    credenciales.generarUsuario(estudiante, (usuario) => existentes.has(usuario)),
    'jperez3'
  );
});

test('usa el nombre completo si el usuario inicial queda corto', () => {
  const estudiante = {
    primer_nombre: 'Ana',
    primer_apellido: 'Li',
  };

  assert.equal(credenciales.generarUsuario(estudiante, () => false), 'anali');
});

test('mantiene el usuario dentro del formato y longitud configurados', () => {
  const estudiante = {
    primer_nombre: 'Juan'.repeat(20),
    primer_apellido: 'Pérez'.repeat(20),
  };
  const usuario = credenciales.generarUsuario(estudiante, () => false);

  assert.ok(usuario.length >= reglas.USUARIO_MIN_LONGITUD);
  assert.ok(usuario.length <= reglas.USUARIO_MAX_LONGITUD);
  assert.match(usuario, reglas.USUARIO_FORMATO);
});

test('genera 200 contraseñas temporales que cumplen todos los requisitos', () => {
  for (let intento = 0; intento < 200; intento += 1) {
    const password = credenciales.generarPasswordTemporal();
    assert.equal(passwordService.cumple(password), true, `Contraseña inválida en intento ${intento + 1}`);
  }
});

test('calcula el vencimiento según la vigencia configurada', () => {
  const inicio = Date.now();
  const vencimiento = Date.parse(credenciales.calcularVencimiento());
  const duracionEsperada = require('../src/config/reglas').VIGENCIA_TEMPORAL_HORAS * 60 * 60 * 1000;

  assert.ok(vencimiento >= inicio + duracionEsperada);
  assert.ok(vencimiento <= Date.now() + duracionEsperada);
});

test('hashea y verifica contraseñas con bcrypt', () => {
  const password = 'Cmejia#2026';
  const hash = credenciales.hashear(password);

  assert.notEqual(hash, password);
  assert.equal(credenciales.verificar(password, hash), true);
  assert.equal(credenciales.verificar('incorrecta', hash), false);
});

test('evalúa cada requisito de juan123', () => {
  assert.deepEqual(passwordService.evaluarRequisitos('juan123'), {
    longitud: false,
    mayuscula: false,
    minuscula: true,
    numero: true,
    especial: false,
  });
});

test('evalúa que Unpa#2026a cumple todos los requisitos', () => {
  assert.deepEqual(passwordService.evaluarRequisitos('Unpa#2026a'), {
    longitud: true,
    mayuscula: true,
    minuscula: true,
    numero: true,
    especial: true,
  });
});
