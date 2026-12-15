const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte6a-')
);
const variablesAnteriores = {
  DATA_PATH: process.env.DATA_PATH,
  DEMO_MOSTRAR_PASSWORD: process.env.DEMO_MOSTRAR_PASSWORD,
  TOKEN_MIN: process.env.TOKEN_MIN,
  NODE_ENV: process.env.NODE_ENV,
};
process.env.DATA_PATH = path.join(directorioTemporal, 'datos.json');
process.env.DEMO_MOSTRAR_PASSWORD = '1';
process.env.TOKEN_MIN = '30';
process.env.NODE_ENV = 'test';

const datos = require('../src/repositories/datos');
const seed = require('../db/seed.json');
const reglas = require('../src/config/reglas');
const mensajes = require('../src/config/mensajes');
const credenciales = require('../src/services/credenciales.service');
const recuperacion = require('../src/services/recuperacion.service');
const auth = require('../src/services/auth.service');

// RF2.3 y RF2.4: prepara la cuenta de estudiante y la cuenta administrativa de prueba.
function crearUsuario(usuario, password, opciones = {}) {
  return datos.guardarUsuario({
    usuario,
    password_hash: credenciales.hashear(password),
    rol: opciones.rol || 'estudiante',
    numero_documento: opciones.numeroDocumento || null,
    estado: 'Activo',
    debe_cambiar_password: opciones.debeCambiarPassword ? 1 : 0,
    password_temporal_vence: opciones.venceEn || null,
    intentos_fallidos: opciones.intentosFallidos || 0,
    bloqueado_hasta: opciones.bloqueadoHasta || null,
    bloqueos_hoy: opciones.bloqueosHoy || 0,
    fecha_bloqueos: opciones.fechaBloqueos || null,
    bloqueo_manual: opciones.bloqueoManual ? 1 : 0,
  });
}

// RF5.3: inicializa los datos aislados y las cuentas necesarias en cada caso.
function prepararDatos() {
  datos.inicializarDatos(seed);
  crearUsuario('cmejia', 'Cmejia#2026', {
    numeroDocumento: '1.130.987.654',
  });
  crearUsuario('admin', 'Admin#2026a', { rol: 'administrador' });
}

// RF2.4 y D28: obtiene el secreto solo de la respuesta de demostración.
function extraerToken(resultado) {
  const coincidencia = resultado.enlace?.match(
    /^\/restablecer-contrasena\/([a-f0-9]{64})$/
  );
  assert.ok(coincidencia, 'La respuesta demo debe incluir el enlace válido.');
  return coincidencia[1];
}

// RF5.3: elimina únicamente el archivo temporal de esta suite y restaura el entorno.
test.after(() => {
  fs.rmSync(directorioTemporal, { recursive: true, force: true });
  for (const [nombre, valor] of Object.entries(variablesAnteriores)) {
    if (valor === undefined) {
      delete process.env[nombre];
    } else {
      process.env[nombre] = valor;
    }
  }
});

test.beforeEach(prepararDatos);

test('un identificador vacío devuelve datos y no consulta ni registra la cuenta', () => {
  assert.deepEqual(recuperacion.solicitarRecuperacion('   '), {
    ok: false,
    tipo: 'datos',
  });
  assert.equal(datos.obtenerDatos().bitacora.length, 0);
  assert.equal(datos.obtenerDatos().correos.length, 0);
});

test('Carlos solicita recuperación por correo y recibe un enlace simulado', () => {
  const ahora = new Date('2026-12-14T20:00:00.000Z');
  const resultado = recuperacion.solicitarRecuperacion(
    'CMEJIA@UNPA.EDU.CO',
    ahora
  );
  const token = extraerToken(resultado);
  const registros = datos.obtenerDatos();
  const correo = registros.correos[0];
  const hash = crypto.createHash('sha256').update(token).digest('hex');

  assert.deepEqual(resultado, {
    ok: true,
    correoEnviado: true,
    enlace: `/restablecer-contrasena/${token}`,
  });
  assert.equal(correo.destinatario, 'cmejia@unpa.edu.co');
  assert.match(correo.cuerpo, new RegExp(`/restablecer-contrasena/${token}`));
  assert.equal(registros.recuperaciones.length, 1);
  assert.deepEqual(registros.recuperaciones[0], {
    usuario: 'cmejia',
    token_hash: hash,
    creado_en: ahora.toISOString(),
    vence_en: new Date(
      ahora.getTime() + reglas.TOKEN_RECUPERACION_MINUTOS * 60 * 1000
    ).toISOString(),
    usado: false,
  });
  assert.equal(
    JSON.stringify(registros.recuperaciones).includes(token),
    false,
    'El archivo de recuperaciones no debe guardar el token en claro.'
  );
});

test('Carlos puede solicitar recuperación con el documento sin puntos', () => {
  const resultado = recuperacion.solicitarRecuperacion('1130987654');
  const token = extraerToken(resultado);
  const recuperaciones = datos.obtenerDatos().recuperaciones;

  assert.equal(resultado.correoEnviado, true);
  assert.equal(recuperaciones.length, 1);
  assert.equal(recuperaciones[0].usuario, 'cmejia');
  assert.equal(
    recuperaciones[0].token_hash,
    crypto.createHash('sha256').update(token).digest('hex')
  );
  assert.equal(datos.obtenerDatos().correos[0].destinatario, 'cmejia@unpa.edu.co');
});

test('correo y documento inexistentes quedan auditados sin datos personales', () => {
  assert.deepEqual(recuperacion.solicitarRecuperacion('nadie@unpa.edu.co'), {
    ok: false,
    tipo: 'no_existe',
  });
  assert.deepEqual(recuperacion.solicitarRecuperacion('9999999999'), {
    ok: false,
    tipo: 'no_existe',
  });
  const eventos = datos.obtenerDatos().bitacora;

  assert.equal(eventos.length, 2);
  assert.ok(
    eventos.every(
      (evento) =>
        evento.evento === 'RECUPERACION_CUENTA_NO_EXISTE' &&
        evento.actor === 'sistema' &&
        !evento.detalle.includes('nadie') &&
        !evento.detalle.includes('9999999999')
    )
  );
});

test('María no puede recuperar una cuenta que todavía no existe', () => {
  const resultado = recuperacion.solicitarRecuperacion('1.107.222.333');

  assert.deepEqual(resultado, { ok: false, tipo: 'no_existe' });
  assert.equal(
    datos.obtenerDatos().bitacora[0].evento,
    'RECUPERACION_CUENTA_NO_EXISTE'
  );
  assert.equal(datos.obtenerDatos().correos.length, 0);
});

test('el usuario administrador no puede recuperar contraseña por CU_003', () => {
  const resultado = recuperacion.solicitarRecuperacion('admin');

  assert.deepEqual(resultado, { ok: false, tipo: 'no_existe' });
  assert.equal(datos.obtenerDatos().recuperaciones.length, 0);
  assert.equal(datos.obtenerDatos().correos.length, 0);
});

test('un token válido pasa y uno inventado o vencido se rechaza', () => {
  const ahora = new Date('2026-12-14T20:00:00.000Z');
  const solicitud = recuperacion.solicitarRecuperacion(
    '1.130.987.654',
    ahora
  );
  const token = extraerToken(solicitud);
  const inventado = 'a'.repeat(64);

  assert.deepEqual(recuperacion.validarToken(token, ahora), { ok: true });
  assert.deepEqual(recuperacion.validarToken(inventado, ahora), {
    ok: false,
    tipo: 'expirado',
  });
  assert.deepEqual(
    recuperacion.validarToken(
      token,
      new Date(
        ahora.getTime() + (reglas.TOKEN_RECUPERACION_MINUTOS + 1) * 60 * 1000
      )
    ),
    { ok: false, tipo: 'expirado' }
  );
  assert.equal(
    datos.obtenerDatos().bitacora.filter(
      (evento) => evento.evento === 'RECUPERACION_ENLACE_EXPIRADO'
    ).length,
    2
  );
});

test('una nueva solicitud invalida el enlace de recuperación anterior', () => {
  const ahora = new Date('2026-12-14T20:00:00.000Z');
  const primero = extraerToken(
    recuperacion.solicitarRecuperacion('cmejia@unpa.edu.co', ahora)
  );
  const segundo = extraerToken(
    recuperacion.solicitarRecuperacion(
      '1.130.987.654',
      new Date(ahora.getTime() + 1000)
    )
  );

  assert.deepEqual(recuperacion.validarToken(primero, ahora), {
    ok: false,
    tipo: 'expirado',
  });
  assert.deepEqual(recuperacion.validarToken(segundo, ahora), { ok: true });
  assert.equal(
    datos.obtenerDatos().recuperaciones.filter((registro) => registro.usado)
      .length,
    1
  );
});

test('errores de contraseña no consumen el token y detallan los casos solicitados', () => {
  const token = extraerToken(
    recuperacion.solicitarRecuperacion('cmejia@unpa.edu.co')
  );
  const debil = recuperacion.restablecerPassword(token, 'juan123', 'juan123');
  const distinta = recuperacion.restablecerPassword(
    token,
    'Unpa#2026a',
    'Otra#2026a'
  );
  const vacia = recuperacion.restablecerPassword(token, '', '');

  assert.deepEqual(debil.errores.map((error) => error.tipo), ['complejidad']);
  assert.deepEqual(
    Object.keys(debil.errores[0].requisitos).filter(
      (requisito) => !debil.errores[0].requisitos[requisito]
    ),
    ['longitud', 'mayuscula', 'especial']
  );
  assert.deepEqual(distinta.errores.map((error) => error.tipo), [
    'no_coinciden',
  ]);
  assert.deepEqual(vacia.errores.map((error) => error.tipo), [
    'vacio',
    'complejidad',
  ]);
  assert.deepEqual(recuperacion.validarToken(token), { ok: true });
  assert.equal(datos.obtenerDatos().recuperaciones[0].usado, false);
});

test('una contraseña actual se rechaza sin consumir el token y una distinta sí funciona', () => {
  const token = extraerToken(
    recuperacion.solicitarRecuperacion('cmejia@unpa.edu.co')
  );
  const hashActual = datos.buscarUsuario('cmejia').password_hash;
  const repetida = recuperacion.restablecerPassword(
    token,
    'Cmejia#2026',
    'Cmejia#2026'
  );

  assert.deepEqual(repetida, {
    ok: false,
    errores: [{ tipo: 'repetida' }],
  });
  assert.deepEqual(recuperacion.validarToken(token), { ok: true });
  assert.equal(datos.obtenerDatos().recuperaciones[0].usado, false);
  assert.equal(datos.buscarUsuario('cmejia').password_hash, hashActual);
  const evento = datos.obtenerDatos().bitacora.find(
    (registro) => registro.evento === 'PASSWORD_REPETIDA_RECHAZADA'
  );
  assert.ok(evento);
  assert.equal(evento.actor, 'sistema');
  assert.doesNotMatch(JSON.stringify(evento), /Cmejia#2026|cmejia|token/i);

  assert.deepEqual(
    recuperacion.restablecerPassword(
      token,
      'Unpa#2026a',
      'Unpa#2026a'
    ),
    { ok: true }
  );
  assert.equal(
    credenciales.verificar(
      'Unpa#2026a',
      datos.buscarUsuario('cmejia').password_hash
    ),
    true
  );
});

test('restablecer permite entrar con la nueva contraseña y rechaza la anterior', () => {
  const token = extraerToken(
    recuperacion.solicitarRecuperacion('cmejia@unpa.edu.co')
  );
  const resultado = recuperacion.restablecerPassword(
    token,
    'Unpa#2026a',
    'Unpa#2026a'
  );
  const usuario = datos.buscarUsuario('cmejia');
  const ingresoCorrecto = auth.iniciarSesion('cmejia', 'Unpa#2026a');
  const ingresoAnterior = auth.iniciarSesion('cmejia', 'Cmejia#2026');

  assert.deepEqual(resultado, { ok: true });
  assert.equal(usuario.debe_cambiar_password, 0);
  assert.equal(usuario.password_temporal_vence, null);
  assert.equal(usuario.intentos_fallidos, 0);
  assert.equal(credenciales.verificar('Unpa#2026a', usuario.password_hash), true);
  assert.equal(ingresoCorrecto.ok, true);
  assert.equal(ingresoCorrecto.debeCambiarPassword, false);
  assert.deepEqual(ingresoAnterior, {
    ok: false,
    tipo: 'credenciales',
    intento: 1,
  });
  assert.equal(datos.obtenerDatos().recuperaciones[0].usado, true);
  assert.equal(
    datos.obtenerDatos().correos[1].asunto,
    mensajes.ASUNTO_PASSWORD_RESTABLECIDA
  );
  assert.equal(
    datos.obtenerDatos().bitacora.some(
      (evento) => evento.evento === 'PASSWORD_RESTABLECIDA'
    ),
    true
  );
});

test('un token usado no puede restablecer la contraseña una segunda vez', () => {
  const token = extraerToken(
    recuperacion.solicitarRecuperacion('cmejia@unpa.edu.co')
  );
  assert.deepEqual(
    recuperacion.restablecerPassword(token, 'Unpa#2026a', 'Unpa#2026a'),
    { ok: true }
  );
  assert.deepEqual(
    recuperacion.restablecerPassword(token, 'Nueva#2026a', 'Nueva#2026a'),
    { ok: false, tipo: 'expirado' }
  );
});

test('restablecer no levanta el bloqueo manual ni altera el bloqueo temporal', () => {
  const ahora = new Date('2026-12-14T20:00:00.000Z');
  const bloqueoHasta = new Date(ahora.getTime() + 60 * 60 * 1000).toISOString();
  const usuario = datos.buscarUsuario('cmejia');
  datos.guardarUsuario({
    ...usuario,
    bloqueado_hasta: bloqueoHasta,
    bloqueo_manual: 1,
    intentos_fallidos: 2,
  });
  const token = extraerToken(
    recuperacion.solicitarRecuperacion('cmejia@unpa.edu.co', ahora)
  );

  assert.deepEqual(
    recuperacion.restablecerPassword(
      token,
      'Unpa#2026a',
      'Unpa#2026a',
      ahora
    ),
    { ok: true }
  );
  const actualizado = datos.buscarUsuario('cmejia');
  assert.equal(actualizado.bloqueado_hasta, bloqueoHasta);
  assert.equal(actualizado.bloqueo_manual, 1);
  assert.equal(actualizado.intentos_fallidos, 0);
  assert.deepEqual(auth.iniciarSesion('cmejia', 'Unpa#2026a', ahora), {
    ok: false,
    tipo: 'bloqueo_admin',
  });
});

test('una contraseña temporal vencida puede restablecerse y entrar sin cambio obligatorio', () => {
  const vencimiento = new Date('2026-12-10T00:00:00.000Z').toISOString();
  const cuenta = datos.buscarUsuario('cmejia');
  datos.guardarUsuario({
    ...cuenta,
    debe_cambiar_password: 1,
    password_temporal_vence: vencimiento,
  });
  const token = extraerToken(
    recuperacion.solicitarRecuperacion('cmejia@unpa.edu.co')
  );

  assert.deepEqual(
    recuperacion.restablecerPassword(
      token,
      'Unpa#2026a',
      'Unpa#2026a'
    ),
    { ok: true }
  );
  const ingreso = auth.iniciarSesion('cmejia', 'Unpa#2026a');
  assert.equal(ingreso.ok, true);
  assert.equal(ingreso.debeCambiarPassword, false);
  assert.equal(datos.buscarUsuario('cmejia').password_temporal_vence, null);
});

test('la bitácora nunca almacena el token en claro', () => {
  const token = extraerToken(
    recuperacion.solicitarRecuperacion('cmejia@unpa.edu.co')
  );
  recuperacion.validarToken('token-inventado');

  const bitacoraJson = JSON.stringify(datos.obtenerDatos().bitacora);
  assert.equal(bitacoraJson.includes(token), false);
  assert.match(bitacoraJson, /RECUPERACION_SOLICITADA/);
  assert.match(bitacoraJson, /RECUPERACION_ENLACE_EXPIRADO/);
});

test('los archivos antiguos reciben la colección recuperaciones al leerse', () => {
  const rutaDatos = process.env.DATA_PATH;
  const datosAntiguos = { ...seed };
  delete datosAntiguos.recuperaciones;
  fs.writeFileSync(rutaDatos, JSON.stringify(datosAntiguos), 'utf8');

  assert.deepEqual(datos.obtenerDatos().recuperaciones, []);
});
