const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte4a-')
);
const rutaAnterior = process.env.DB_PATH;
const entornoAnterior = process.env.NODE_ENV;
process.env.DB_PATH = path.join(directorioTemporal, 'pruebas.db');
process.env.NODE_ENV = 'test';

const db = require('../src/config/db');
db.exec(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
db.exec(fs.readFileSync(path.join(__dirname, '..', 'db', 'seed.sql'), 'utf8'));

const reglas = require('../src/config/reglas');
const credenciales = require('../src/services/credenciales.service');
const authService = require('../src/services/auth.service');
const passwordService = require('../src/services/password.service');

// RF2.3: crea usuarios de prueba con contraseñas almacenadas como hash bcrypt.
function crearUsuario(usuario, password, opciones = {}) {
  const resultado = db.prepare(`
    INSERT INTO usuarios (
      usuario,
      password_hash,
      rol,
      estado,
      debe_cambiar_password,
      password_temporal_vence,
      intentos_fallidos,
      bloqueado_hasta,
      bloqueos_hoy,
      fecha_bloqueos,
      bloqueo_manual
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    usuario,
    credenciales.hashear(password),
    'estudiante',
    'Activo',
    opciones.debeCambiarPassword || 0,
    opciones.venceEn || null,
    opciones.intentosFallidos || 0,
    opciones.bloqueadoHasta || null,
    opciones.bloqueosHoy || 0,
    opciones.fechaBloqueos || null,
    opciones.bloqueoManual || 0
  );

  return Number(resultado.lastInsertRowid);
}

// RF5.3: elimina solamente la base temporal que creó esta suite.
test.after(() => {
  db.close();
  fs.rmSync(directorioTemporal, { recursive: true, force: true });

  if (rutaAnterior === undefined) {
    delete process.env.DB_PATH;
  } else {
    process.env.DB_PATH = rutaAnterior;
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
  assert.equal(
    db.prepare('SELECT intentos_fallidos FROM usuarios WHERE id = ?').get(id)
      .intentos_fallidos,
    0
  );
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

  const cuenta = db
    .prepare(`
      SELECT id, intentos_fallidos, bloqueado_hasta
      FROM usuarios
      WHERE usuario = ?
    `)
    .get('bloqueado');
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
  const id = crearUsuario('reinicio', 'Correcta#2026');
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
  assert.equal(
    db.prepare('SELECT intentos_fallidos FROM usuarios WHERE id = ?').get(id)
      .intentos_fallidos,
    1
  );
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

  const cuenta = db
    .prepare(`
      SELECT bloqueo_manual, bloqueos_hoy
      FROM usuarios
      WHERE usuario = ?
    `)
    .get('manual');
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
  const id = crearUsuario('fecha', 'Correcta#2026', {
    bloqueosHoy: reglas.MAX_BLOQUEOS_POR_DIA,
    fechaBloqueos: '2026-05-03',
  });
  const ahora = new Date('2026-05-04T10:00:00.000Z');

  authService.iniciarSesion('fecha', 'incorrecta', ahora);
  authService.iniciarSesion('fecha', 'incorrecta', ahora);
  const resultado = authService.iniciarSesion('fecha', 'incorrecta', ahora);

  assert.equal(resultado.tipo, 'bloqueado');
  const cuenta = db
    .prepare(`
      SELECT bloqueo_manual, bloqueos_hoy, fecha_bloqueos
      FROM usuarios
      WHERE id = ?
    `)
    .get(id);
  assert.equal(cuenta.bloqueo_manual, 0);
  assert.equal(cuenta.bloqueos_hoy, 1);
  assert.equal(cuenta.fecha_bloqueos, '2026-05-04');
});

test('la contraseña temporal vencida no inicia sesión y queda auditada', () => {
  const ahora = new Date('2026-05-05T10:00:00.000Z');
  const id = crearUsuario('vencida', 'Temporal#2026', {
    debeCambiarPassword: 1,
    venceEn: new Date(ahora.getTime() - 1).toISOString(),
    intentosFallidos: 2,
  });

  assert.deepEqual(
    authService.iniciarSesion('vencida', 'Temporal#2026', ahora),
    { ok: false, tipo: 'temporal_expirada' }
  );
  assert.equal(
    db
      .prepare(`
        SELECT COUNT(*) AS cantidad
        FROM bitacora
        WHERE evento = ?
      `)
      .get('LOGIN_TEMPORAL_EXPIRADA').cantidad,
    1
  );
  assert.equal(
    db.prepare('SELECT intentos_fallidos FROM usuarios WHERE id = ?').get(id)
      .intentos_fallidos,
    0
  );
});

test('una contraseña temporal vigente permite entrar y exige el cambio', () => {
  const ahora = new Date('2026-05-06T10:00:00.000Z');
  crearUsuario('vigente', 'Temporal#2026', {
    debeCambiarPassword: 1,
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
    debeCambiarPassword: 1,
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

  assert.deepEqual(
    passwordService.cambiarPasswordObligatorio(
      usuarioId,
      'Unpa#2026a',
      'Unpa#2026a'
    ),
    { ok: true }
  );

  const cuenta = db
    .prepare(`
      SELECT password_hash, debe_cambiar_password, password_temporal_vence
      FROM usuarios
      WHERE id = ?
    `)
    .get(usuarioId);
  assert.equal(credenciales.verificar('Unpa#2026a', cuenta.password_hash), true);
  assert.equal(cuenta.debe_cambiar_password, 0);
  assert.equal(cuenta.password_temporal_vence, null);
  assert.equal(
    db
      .prepare(`
        SELECT COUNT(*) AS cantidad
        FROM bitacora
        WHERE evento = ?
      `)
      .get('PASSWORD_CAMBIADA').cantidad,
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
