const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte4a-')
);
const rutaAnterior = process.env.DATA_PATH;
const entornoAnterior = process.env.NODE_ENV;
process.env.DATA_PATH = path.join(directorioTemporal, 'datos.json');
process.env.NODE_ENV = 'test';

const datos = require('../src/repositories/datos');
const seed = require('../db/seed.json');
datos.inicializarDatos(seed);

const reglas = require('../src/config/reglas');
const credenciales = require('../src/services/credenciales.service');
const authService = require('../src/services/auth.service');
const passwordService = require('../src/services/password.service');

// RF2.3: crea usuarios de prueba con contraseñas almacenadas como hash bcrypt.
function crearUsuario(usuario, password, opciones = {}) {
  const cuenta = datos.guardarUsuario({
    usuario,
    password_hash: credenciales.hashear(password),
    rol: 'estudiante',
    numero_documento: null,
    estado: 'Activo',
    debe_cambiar_password: opciones.debeCambiarPassword ? 1 : 0,
    password_temporal_vence: opciones.venceEn || null,
    intentos_fallidos: opciones.intentosFallidos || 0,
    bloqueado_hasta: opciones.bloqueadoHasta || null,
    bloqueos_hoy: opciones.bloqueosHoy || 0,
    fecha_bloqueos: opciones.fechaBloqueos || null,
    bloqueo_manual: opciones.bloqueoManual || 0,
  });

  return cuenta.id;
}

// RF5.3: elimina solamente el archivo temporal creado para estas pruebas.
test.after(() => {
  fs.rmSync(directorioTemporal, { recursive: true, force: true });

  if (rutaAnterior === undefined) {
    delete process.env.DATA_PATH;
  } else {
    process.env.DATA_PATH = rutaAnterior;
  }
  if (entornoAnterior === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = entornoAnterior;
  }
});

test('campos vacíos no incrementan intentos', () => {
  const id = crearUsuario('vacio', 'Correcta#2026');

  assert.deepEqual(authService.iniciarSesion('vacio', '', new Date()), {
    ok: false,
    tipo: 'vacio',
  });
  assert.deepEqual(authService.iniciarSesion('', 'Correcta#2026', new Date()), {
    ok: false,
    tipo: 'vacio',
  });
  assert.equal(datos.usuarioPorId(id).intentos_fallidos, 0);
});

test('tres fallos bloquean, la clave correcta sigue bloqueada y vence a los 15 minutos', () => {
  crearUsuario('bloqueado', 'Correcta#2026');
  const ahora = new Date('2026-05-01T10:00:00.000Z');

  const primero = authService.iniciarSesion('bloqueado', 'incorrecta', ahora);
  const segundo = authService.iniciarSesion('bloqueado', 'incorrecta', ahora);
  const tercero = authService.iniciarSesion('bloqueado', 'incorrecta', ahora);
  const hastaEsperado = new Date(
    ahora.getTime() + reglas.BLOQUEO_MINUTOS * 60 * 1000
  ).toISOString();

  assert.deepEqual(primero, { ok: false, tipo: 'credenciales', intento: 1 });
  assert.deepEqual(segundo, { ok: false, tipo: 'credenciales', intento: 2 });
  assert.deepEqual(tercero, {
    ok: false,
    tipo: 'bloqueado',
    hasta: hastaEsperado,
  });

  const cuenta = datos.buscarUsuario('bloqueado');
  assert.equal(cuenta.intentos_fallidos, 0);
  assert.equal(cuenta.bloqueado_hasta, hastaEsperado);

  assert.deepEqual(
    authService.iniciarSesion('bloqueado', 'Correcta#2026', ahora),
    { ok: false, tipo: 'bloqueado', hasta: hastaEsperado }
  );

  const despuesDelBloqueo = new Date(Date.parse(hastaEsperado) + 1);
  const acceso = authService.iniciarSesion(
    'bloqueado',
    'Correcta#2026',
    despuesDelBloqueo
  );
  assert.equal(acceso.ok, true);
  assert.deepEqual(acceso.usuario, {
    id: cuenta.id,
    usuario: 'bloqueado',
    rol: 'estudiante',
    numeroDocumento: null,
  });
  assert.equal(acceso.debeCambiarPassword, false);
  assert.equal(Object.hasOwn(acceso.usuario, 'password_hash'), false);
});

test('un ingreso correcto reinicia los intentos fallidos', () => {
  crearUsuario('reinicio', 'Correcta#2026');
  const ahora = new Date('2026-05-02T10:00:00.000Z');

  authService.iniciarSesion('reinicio', 'incorrecta', ahora);
  authService.iniciarSesion('reinicio', 'incorrecta', ahora);
  assert.equal(authService.iniciarSesion('reinicio', 'Correcta#2026', ahora).ok, true);
  const falloPosterior = authService.iniciarSesion(
    'reinicio',
    'incorrecta',
    ahora
  );

  assert.deepEqual(falloPosterior, {
    ok: false,
    tipo: 'credenciales',
    intento: 1,
  });
  assert.equal(datos.buscarUsuario('reinicio').intentos_fallidos, 1);
});

test('el cuarto bloqueo del día requiere desbloqueo manual y no vence por tiempo', () => {
  crearUsuario('manual', 'Correcta#2026');
  let ahora = new Date('2026-05-03T10:00:00.000Z');
  let ultimoResultado;

  for (
    let bloqueo = 1;
    bloqueo <= reglas.MAX_BLOQUEOS_POR_DIA + 1;
    bloqueo += 1
  ) {
    for (let intento = 1; intento <= reglas.MAX_INTENTOS_FALLIDOS; intento += 1) {
      ultimoResultado = authService.iniciarSesion('manual', 'incorrecta', ahora);
    }

    if (bloqueo <= reglas.MAX_BLOQUEOS_POR_DIA) {
      assert.equal(ultimoResultado.tipo, 'bloqueado');
      ahora = new Date(Date.parse(ultimoResultado.hasta) + 1);
    } else {
      assert.deepEqual(ultimoResultado, { ok: false, tipo: 'bloqueo_admin' });
    }
  }

  const cuenta = datos.buscarUsuario('manual');
  assert.equal(cuenta.bloqueo_manual, 1);
  assert.equal(cuenta.bloqueos_hoy, reglas.MAX_BLOQUEOS_POR_DIA + 1);
  assert.deepEqual(
    authService.iniciarSesion(
      'manual',
      'Correcta#2026',
      new Date(ahora.getTime() + 24 * 60 * 60 * 1000)
    ),
    { ok: false, tipo: 'bloqueo_admin' }
  );
});

test('al cambiar la fecha los bloqueos diarios vuelven a uno', () => {
  crearUsuario('fecha', 'Correcta#2026', {
    bloqueosHoy: reglas.MAX_BLOQUEOS_POR_DIA,
    fechaBloqueos: '2026-05-03',
  });
  const ahora = new Date('2026-05-04T10:00:00.000Z');

  authService.iniciarSesion('fecha', 'incorrecta', ahora);
  authService.iniciarSesion('fecha', 'incorrecta', ahora);
  const resultado = authService.iniciarSesion('fecha', 'incorrecta', ahora);

  assert.equal(resultado.tipo, 'bloqueado');
  const cuenta = datos.buscarUsuario('fecha');
  assert.equal(cuenta.bloqueo_manual, 0);
  assert.equal(cuenta.bloqueos_hoy, 1);
  assert.equal(cuenta.fecha_bloqueos, '2026-05-04');
});

test('la contraseña temporal vencida no inicia sesión y queda auditada', () => {
  const ahora = new Date('2026-05-05T10:00:00.000Z');
  crearUsuario('vencida', 'Temporal#2026', {
    debeCambiarPassword: true,
    venceEn: new Date(ahora.getTime() - 1).toISOString(),
    intentosFallidos: 2,
  });

  assert.deepEqual(
    authService.iniciarSesion('vencida', 'Temporal#2026', ahora),
    { ok: false, tipo: 'temporal_expirada' }
  );
  assert.equal(
    datos.obtenerDatos().bitacora.filter(
      (fila) => fila.evento === 'LOGIN_TEMPORAL_EXPIRADA'
    ).length,
    1
  );
  assert.equal(datos.buscarUsuario('vencida').intentos_fallidos, 0);
});

test('una contraseña temporal vigente permite entrar y exige el cambio', () => {
  const ahora = new Date('2026-05-06T10:00:00.000Z');
  crearUsuario('vigente', 'Temporal#2026', {
    debeCambiarPassword: true,
    venceEn: new Date(ahora.getTime() + 60 * 60 * 1000).toISOString(),
  });

  const resultado = authService.iniciarSesion('vigente', 'Temporal#2026', ahora);

  assert.equal(resultado.ok, true);
  assert.equal(resultado.debeCambiarPassword, true);
});

test('un usuario inexistente devuelve credenciales con intento acotado', () => {
  assert.deepEqual(
    authService.iniciarSesion('no-existe', 'cualquier-clave', new Date(), 0),
    { ok: false, tipo: 'credenciales', intento: 1 }
  );
  assert.deepEqual(
    authService.iniciarSesion(
      'no-existe',
      'cualquier-clave',
      new Date(),
      reglas.MAX_INTENTOS_FALLIDOS
    ),
    {
      ok: false,
      tipo: 'credenciales',
      intento: reglas.MAX_INTENTOS_FALLIDOS,
    }
  );
});

test('cambio obligatorio acumula errores y, al ser válido, permite iniciar sesión', () => {
  const usuarioId = crearUsuario('cambio', 'Temporal#2026', {
    debeCambiarPassword: true,
    venceEn: '2026-05-07T10:00:00.000Z',
  });

  const complejidad = passwordService.cambiarPasswordObligatorio(
    usuarioId,
    'juan123',
    'juan123'
  );
  const errorComplejidad = complejidad.errores.find(
    (error) => error.tipo === 'complejidad'
  );
  assert.ok(errorComplejidad);
  assert.deepEqual(errorComplejidad.requisitos, {
    longitud: false,
    mayuscula: false,
    minuscula: true,
    numero: true,
    especial: false,
  });

  const noCoinciden = passwordService.cambiarPasswordObligatorio(
    usuarioId,
    'Unpa#2026a',
    'Unpa#2026b'
  );
  assert.deepEqual(noCoinciden.errores.map((error) => error.tipo), [
    'no_coinciden',
  ]);

  const vacio = passwordService.cambiarPasswordObligatorio(usuarioId, '', '');
  assert.ok(vacio.errores.some((error) => error.tipo === 'vacio'));

  const hashTemporal = datos.buscarUsuario('cambio').password_hash;
  const repetida = passwordService.cambiarPasswordObligatorio(
    usuarioId,
    'Temporal#2026',
    'Temporal#2026'
  );
  assert.deepEqual(repetida.errores.map((error) => error.tipo), ['repetida']);
  assert.equal(datos.buscarUsuario('cambio').password_hash, hashTemporal);
  assert.equal(
    datos.obtenerDatos().bitacora.some(
      (fila) => fila.evento === 'PASSWORD_REPETIDA_RECHAZADA'
    ),
    true
  );

  assert.deepEqual(
    passwordService.cambiarPasswordObligatorio(
      usuarioId,
      'Unpa#2026a',
      'Unpa#2026a'
    ),
    { ok: true }
  );

  const cuenta = datos.buscarUsuario('cambio');
  assert.equal(credenciales.verificar('Unpa#2026a', cuenta.password_hash), true);
  assert.equal(cuenta.debe_cambiar_password, 0);
  assert.equal(cuenta.password_temporal_vence, null);
  assert.equal(
    datos.obtenerDatos().bitacora.filter(
      (fila) => fila.evento === 'PASSWORD_CAMBIADA'
    ).length,
    1
  );

  const acceso = authService.iniciarSesion(
    'cambio',
    'Unpa#2026a',
    new Date('2026-05-06T10:00:00.000Z')
  );
  assert.equal(acceso.ok, true);
  assert.equal(acceso.debeCambiarPassword, false);
});
