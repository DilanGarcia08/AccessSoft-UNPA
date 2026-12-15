const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte7a-')
);
const variablesAnteriores = {
  DATA_PATH: process.env.DATA_PATH,
  NODE_ENV: process.env.NODE_ENV,
};
process.env.DATA_PATH = path.join(directorioTemporal, 'datos.json');
process.env.NODE_ENV = 'test';

const datos = require('../src/repositories/datos');
const seed = require('../db/seed.json');
const reglas = require('../src/config/reglas');
const mensajes = require('../src/config/mensajes');
const credenciales = require('../src/services/credenciales.service');
const correo = require('../src/services/correo.service');
const solicitudCuenta = require('../src/services/solicitud.service');
const solicitudIngreso = require('../src/services/solicitud-ingreso.service');
const auth = require('../src/services/auth.service');
const gestion = require('../src/services/gestion-solicitudes.service');
const cuentas = require('../src/services/cuentas.service');

const actorPersonal = { usuario: 'personal', rol: 'personal' };
const actorAdmin = { usuario: 'admin', rol: 'administrador' };
const actorEstudiante = { usuario: 'jperez', rol: 'estudiante' };

// RF5.3 y D4A-1: prepara las cuentas administrativas para cada escenario.
function crearDatosBase() {
  datos.inicializarDatos(seed);
  reglas.MOSTRAR_PASSWORD_DEMO = true;
  for (const [usuario, rol] of [
    ['personal', 'personal'],
    ['admin', 'administrador'],
  ]) {
    datos.guardarUsuario({
      usuario,
      password_hash: credenciales.hashear(`${usuario}#2026a`),
      rol,
      numero_documento: null,
      estado: 'Activo',
      debe_cambiar_password: 0,
      password_temporal_vence: null,
      intentos_fallidos: 0,
      bloqueado_hasta: null,
      bloqueos_hoy: 0,
      fecha_bloqueos: null,
      bloqueo_manual: 0,
    });
  }
}

// RF3.1 y D4A-2: registra una solicitud En validación para Ana.
function solicitarAna(documentos = reglas.DOCUMENTOS_REQUERIDOS) {
  const ana = seed.aspirantes[0];
  return solicitudIngreso.solicitarIngreso({
    tipoDocumento: ana.tipo_documento,
    numeroDocumento: ana.numero_documento,
    nombres: 'Ana Lucía Torres Rivas',
    correo: ana.correo,
    programaInteresId: seed.programas[0].id,
    documentos: documentos.map((tipo, indice) => ({
      tipo,
      nombreArchivo: `ana-${indice + 1}.pdf`,
      tamano: 2048 + indice,
    })),
  });
}

// RN-04 y D4A-9: construye una cuenta con valores de bloqueo explícitos.
function guardarCuenta(usuario, numeroDocumento, cambios = {}) {
  return datos.guardarUsuario({
    usuario,
    password_hash: credenciales.hashear(cambios.password || 'Cuenta#2026a'),
    rol: cambios.rol || 'estudiante',
    numero_documento: numeroDocumento,
    estado: 'Activo',
    debe_cambiar_password: 0,
    password_temporal_vence: null,
    intentos_fallidos: cambios.intentosFallidos ?? 0,
    bloqueado_hasta: cambios.bloqueadoHasta ?? null,
    bloqueos_hoy: cambios.bloqueosHoy ?? 0,
    fecha_bloqueos: null,
    bloqueo_manual: cambios.bloqueoManual ? 1 : 0,
  });
}

test.beforeEach(crearDatosBase);

// RF5.3: elimina solamente los datos temporales de esta suite.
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

test('db:init crea el usuario personal con la contraseña hasheada', () => {
  const datosInicializados = path.join(directorioTemporal, 'init', 'datos.json');
  const directorioTrabajo = path.join(directorioTemporal, 'init');
  fs.mkdirSync(directorioTrabajo, { recursive: true });
  fs.writeFileSync(
    path.join(directorioTrabajo, '.env'),
    `DATA_PATH=${datosInicializados.replace(/\\/g, '/')}\n`
  );
  const ejecucion = spawnSync(
    process.execPath,
    [path.join(__dirname, '..', 'db', 'init.js')],
    {
      cwd: directorioTrabajo,
      encoding: 'utf8',
      env: {
        ...process.env,
        DATA_PATH: path.join(directorioTemporal, 'valor-terminal.json'),
      },
    }
  );

  assert.equal(
    ejecucion.status,
    0,
    `db:init falló:\n${ejecucion.stdout}\n${ejecucion.stderr}`
  );
  const datosInicializadosJson = JSON.parse(
    fs.readFileSync(datosInicializados, 'utf8')
  );
  assert.deepEqual(datosInicializadosJson.parametros, {});
  const personal = datosInicializadosJson.usuarios.find(
    (usuario) => usuario.usuario === 'personal'
  );
  assert.equal(personal.rol, 'personal');
  assert.equal(personal.debe_cambiar_password, 0);
  assert.equal(
    credenciales.verificar('Personal#2026a', personal.password_hash),
    true
  );
});

test('personal lista ingresos En validación y estudiante recibe sin_permiso', () => {
  const solicitud = solicitarAna();

  assert.equal(solicitud.estado, 'En validación');
  const lista = gestion.listarParaGestion(actorPersonal);
  assert.equal(lista.length, 1);
  assert.deepEqual(lista[0], {
    radicado: solicitud.radicado,
    fecha: datos.buscarSolicitudPorRadicado(solicitud.radicado).fecha_solicitud,
    nombre: 'Ana Lucía Torres Rivas',
    documento: '1.098.111.222',
    programaInteres: seed.programas[0].nombre,
    estado: 'En validación',
  });

  const denegado = gestion.listarParaGestion(actorEstudiante);
  assert.deepEqual(denegado, { ok: false, tipo: 'sin_permiso' });
  assert.deepEqual(
    gestion.obtenerDetalle(actorEstudiante, solicitud.radicado),
    { ok: false, tipo: 'sin_permiso' }
  );
  assert.deepEqual(
    gestion.decidirSolicitud(
      actorEstudiante,
      solicitud.radicado,
      'aprobar',
      ''
    ),
    { ok: false, tipo: 'sin_permiso' }
  );
  const accesosDenegados = datos
    .obtenerDatos()
    .bitacora.filter((registro) => registro.evento === 'ACCESO_DENEGADO');
  assert.equal(accesosDenegados.length, 3);
  assert.ok(accesosDenegados.every((registro) => registro.detalle === 'Acceso denegado.'));
  assert.ok(
    accesosDenegados.every(
      (registro) => !/1\.098\.111\.222|Ana/.test(registro.detalle)
    )
  );
});

test('el detalle incluye datos de admisión, programa, documentos e historial', () => {
  const solicitud = solicitarAna();
  const resultado = gestion.obtenerDetalle(actorPersonal, solicitud.radicado);

  assert.equal(resultado.ok, true);
  assert.deepEqual(resultado.solicitud.aspirante, {
    nombre: 'Ana Lucía Torres Rivas',
    documento: '1.098.111.222',
    correo: 'atorres@correo.com',
    estadoAdmision: 'Admitido',
    puntaje: 320,
  });
  assert.equal(resultado.solicitud.programaInteres, seed.programas[0].nombre);
  assert.equal(resultado.solicitud.documentos.length, 3);
  assert.deepEqual(resultado.solicitud.documentos[0], {
    tipo: reglas.DOCUMENTOS_REQUERIDOS[0],
    nombreArchivo: 'ana-1.pdf',
    tamano: 2048,
  });
  assert.equal(resultado.solicitud.historial[0].estado, 'En validación');
});

test('aprobar crea el perfil y las credenciales temporales y permite el primer ingreso', () => {
  const ahora = new Date();
  const solicitud = solicitarAna();
  const aprobada = gestion.decidirSolicitud(
    actorPersonal,
    solicitud.radicado,
    'aprobar',
    '  Identidad validada  ',
    ahora
  );

  assert.equal(aprobada.ok, true);
  assert.equal(aprobada.estado, 'Aprobada');
  assert.equal(aprobada.correoEnviado, true);
  assert.equal(aprobada.usuario, 'atorres');
  assert.equal(
    Date.parse(aprobada.venceEn),
    ahora.getTime() + reglas.VIGENCIA_TEMPORAL_HORAS * 60 * 60 * 1000
  );
  assert.equal(typeof aprobada.passwordTemporal, 'string');

  const registros = datos.obtenerDatos();
  const estudiante = registros.estudiantes.find(
    (persona) => persona.numero_documento === '1.098.111.222'
  );
  const usuario = registros.usuarios.find(
    (cuenta) => cuenta.usuario === 'atorres'
  );
  const solicitudGuardada = datos.buscarSolicitudPorRadicado(solicitud.radicado);
  assert.equal(estudiante.estado_academico, 'Admitido');
  assert.equal(estudiante.matricula_pagada, false);
  assert.equal(estudiante.programa_id, seed.programas[0].id);
  assert.equal(estudiante.correo, 'atorres@correo.com');
  assert.equal(usuario.rol, 'estudiante');
  assert.equal(usuario.debe_cambiar_password, 1);
  assert.equal(usuario.password_temporal_vence, aprobada.venceEn);
  assert.equal(
    credenciales.verificar(aprobada.passwordTemporal, usuario.password_hash),
    true
  );
  assert.equal(usuario.password_hash.includes(aprobada.passwordTemporal), false);
  assert.equal(solicitudGuardada.estado, 'Aprobada');
  assert.equal(solicitudGuardada.observaciones, 'Identidad validada');
  assert.equal(solicitudGuardada.historial.at(-1).actor, actorPersonal.usuario);
  assert.equal(solicitudGuardada.historial.at(-1).observacion, 'Identidad validada');

  const correoCredenciales = registros.correos.at(-1);
  assert.equal(correoCredenciales.destinatario, 'atorres@correo.com');
  assert.match(correoCredenciales.cuerpo, new RegExp(aprobada.usuario));
  assert.ok(correoCredenciales.cuerpo.includes(aprobada.passwordTemporal));
  assert.equal(
    JSON.stringify(registros.solicitudes).includes(aprobada.passwordTemporal),
    false
  );
  assert.equal(
    JSON.stringify(registros.bitacora).includes(aprobada.passwordTemporal),
    false
  );
  assert.equal(
    JSON.stringify(registros.bitacora).includes('Identidad validada'),
    false
  );

  const inicio = auth.iniciarSesion(
    aprobada.usuario,
    aprobada.passwordTemporal,
    ahora
  );
  assert.equal(inicio.ok, true);
  assert.equal(inicio.debeCambiarPassword, true);
});

test('al apagar la demo no devuelve la contraseña temporal', () => {
  reglas.MOSTRAR_PASSWORD_DEMO = false;
  const solicitud = solicitarAna();
  const resultado = gestion.decidirSolicitud(
    actorPersonal,
    solicitud.radicado,
    'aprobar',
    ''
  );

  assert.equal(resultado.ok, true);
  assert.equal(Object.hasOwn(resultado, 'passwordTemporal'), false);
  const registroCorreo = datos.obtenerDatos().correos.at(-1);
  assert.match(registroCorreo.cuerpo, /Contraseña temporal:/);
});

test('al colisionar atorres se genera atorres2', () => {
  guardarCuenta('atorres', '9.999.999.999');
  const solicitud = solicitarAna();
  const resultado = gestion.decidirSolicitud(
    actorPersonal,
    solicitud.radicado,
    'aprobar',
    ''
  );

  assert.equal(resultado.ok, true);
  assert.equal(resultado.usuario, 'atorres2');
});

test('valida decisión y observaciones sin modificar los datos', () => {
  const solicitud = solicitarAna();
  const antes = datos.obtenerDatos();

  assert.deepEqual(
    gestion.decidirSolicitud(actorPersonal, solicitud.radicado, 'rechazar', ''),
    { ok: false, tipo: 'observacion_obligatoria' }
  );
  assert.deepEqual(
    gestion.decidirSolicitud(actorPersonal, solicitud.radicado, 'pendiente', '  '),
    { ok: false, tipo: 'observacion_obligatoria' }
  );
  assert.deepEqual(
    gestion.decidirSolicitud(
      actorPersonal,
      solicitud.radicado,
      'rechazar',
      'x'.repeat(reglas.MAX_OBSERVACIONES_CARACTERES + 1)
    ),
    { ok: false, tipo: 'observacion_larga' }
  );
  assert.deepEqual(
    gestion.decidirSolicitud(actorPersonal, solicitud.radicado, 'otra', 'detalle'),
    { ok: false, tipo: 'decision_invalida' }
  );
  assert.deepEqual(datos.obtenerDatos(), antes);
});

test('rechazar notifica y permite que Ana envíe una solicitud nueva', () => {
  const solicitud = solicitarAna();
  const resultado = gestion.decidirSolicitud(
    actorPersonal,
    solicitud.radicado,
    'rechazar',
    '  Documento ilegible  '
  );

  assert.deepEqual(
    {
      ok: resultado.ok,
      estado: resultado.estado,
      correoEnviado: resultado.correoEnviado,
    },
    { ok: true, estado: 'Rechazada', correoEnviado: true }
  );
  const registros = datos.obtenerDatos();
  assert.equal(
    registros.usuarios.some(
      (cuenta) => cuenta.numero_documento === '1.098.111.222'
    ),
    false
  );
  assert.equal(
    registros.estudiantes.some(
      (estudiante) => estudiante.numero_documento === '1.098.111.222'
    ),
    false
  );
  assert.equal(registros.correos.at(-1).destinatario, 'atorres@correo.com');
  assert.match(registros.correos.at(-1).asunto, new RegExp(solicitud.radicado));
  assert.match(registros.correos.at(-1).cuerpo, /Documento ilegible/);
  assert.equal(
    datos.buscarSolicitudPorRadicado(solicitud.radicado).historial.at(-1).actor,
    actorPersonal.usuario
  );

  const nueva = solicitarAna();
  assert.equal(nueva.ok, true);
  assert.equal(nueva.estado, 'En validación');
  assert.notEqual(nueva.radicado, solicitud.radicado);
  assert.deepEqual(
    gestion.decidirSolicitud(
      actorPersonal,
      solicitud.radicado,
      'aprobar',
      ''
    ),
    { ok: false, tipo: 'ya_gestionada' }
  );
});

test('dejar pendiente notifica y permite una nueva solicitud completa', () => {
  const solicitud = solicitarAna();
  const resultado = gestion.decidirSolicitud(
    actorPersonal,
    solicitud.radicado,
    'pendiente',
    '  Falta validación manual  '
  );

  assert.equal(resultado.ok, true);
  assert.equal(resultado.estado, 'Pendiente');
  assert.equal(resultado.correoEnviado, true);
  assert.match(datos.obtenerDatos().correos.at(-1).cuerpo, /Falta validación manual/);
  assert.equal(
    datos.buscarSolicitudPorRadicado(solicitud.radicado).observaciones,
    'Falta validación manual'
  );
  assert.equal(solicitarAna().estado, 'En validación');
});

test('el estado Todas incluye ingresos en orden antiguo y Cuenta no es gestionable', () => {
  const ana = solicitarAna();
  const luis = solicitudIngreso.solicitarIngreso({
    tipoDocumento: seed.aspirantes[1].tipo_documento,
    numeroDocumento: seed.aspirantes[1].numero_documento,
    nombres: 'Luis Fernando Caicedo Mina',
    correo: seed.aspirantes[1].correo,
    programaInteresId: seed.programas[0].id,
    documentos: reglas.DOCUMENTOS_REQUERIDOS.map((tipo) => ({
      tipo,
      nombreArchivo: `${tipo}.pdf`,
      tamano: 100,
    })),
  });
  datos.actualizarSolicitud({
    ...datos.buscarSolicitudPorRadicado(ana.radicado),
    fecha_solicitud: '2026-02-01T00:00:00.000Z',
  });
  datos.actualizarSolicitud({
    ...datos.buscarSolicitudPorRadicado(luis.radicado),
    fecha_solicitud: '2026-01-01T00:00:00.000Z',
  });

  const todas = gestion.listarParaGestion(actorAdmin, 'Todas');
  assert.deepEqual(
    todas.map((item) => item.radicado),
    [luis.radicado, ana.radicado]
  );
  assert.equal(gestion.listarParaGestion(actorPersonal, 'Rechazada').length, 1);

  const juan = solicitudCuenta.solicitarCuenta({
    tipoDocumento: 'CC',
    numeroDocumento: '1.113.456.789',
    nombres: 'Juan Pérez',
    programa: String(seed.programas[0].id),
    correo: 'jperez@unpa.edu.co',
  });
  assert.equal(juan.ok, true);
  assert.deepEqual(gestion.obtenerDetalle(actorPersonal, juan.radicado), {
    ok: false,
    tipo: 'no_gestionable',
  });
  assert.deepEqual(
    gestion.decidirSolicitud(actorPersonal, juan.radicado, 'aprobar', ''),
    { ok: false, tipo: 'no_gestionable' }
  );
});

test('maneja solicitud inexistente y rechaza aprobar si ya hay cuenta', () => {
  assert.deepEqual(
    gestion.obtenerDetalle(actorPersonal, 'SOL-2026-9999'),
    { ok: false, tipo: 'no_existe' }
  );
  assert.deepEqual(
    gestion.decidirSolicitud(actorPersonal, 'SOL-2026-9999', 'aprobar', ''),
    { ok: false, tipo: 'no_existe' }
  );

  const solicitud = solicitarAna();
  guardarCuenta('ana-ya-registrada', '1.098.111.222');
  const antes = datos.obtenerDatos();
  assert.deepEqual(
    gestion.decidirSolicitud(actorPersonal, solicitud.radicado, 'aprobar', ''),
    { ok: false, tipo: 'cuenta_existente' }
  );
  assert.deepEqual(datos.obtenerDatos(), antes);
});

test('una decisión puede realizarla el administrador y los correos fallidos no revierten el estado', () => {
  const solicitud = solicitarAna();
  const enviarOriginal = correo.enviar;
  correo.enviar = () => ({ ok: false });
  try {
    const resultado = gestion.decidirSolicitud(
      actorAdmin,
      solicitud.radicado,
      'rechazar',
      'Validación administrativa'
    );
    assert.equal(resultado.ok, true);
    assert.equal(resultado.estado, 'Rechazada');
    assert.equal(resultado.correoEnviado, false);
    assert.equal(
      datos.buscarSolicitudPorRadicado(solicitud.radicado).estado,
      'Rechazada'
    );
  } finally {
    correo.enviar = enviarOriginal;
  }
});

test('el fallo de correo no registra destinatario ni observaciones en la bitácora', () => {
  const guardarCorreoOriginal = datos.guardarCorreo;
  let primeraEscritura = true;
  datos.guardarCorreo = (registro) => {
    if (primeraEscritura) {
      primeraEscritura = false;
      throw new Error('fallo simulado');
    }
    return guardarCorreoOriginal(registro);
  };
  try {
    assert.deepEqual(
      correo.enviar(
        'atorres@correo.com',
        'Actualización de solicitud',
        'Observación privada'
      ),
      { ok: false }
    );
    const registro = datos.obtenerDatos().bitacora.at(-1);
    assert.equal(registro.evento, 'Correo fallido');
    assert.equal(registro.detalle, 'No se pudo completar el envío simulado.');
    assert.doesNotMatch(
      registro.detalle,
      /atorres@correo\.com|Observación privada|fallo simulado/
    );
    assert.equal(datos.obtenerDatos().correos.at(-1).estado, 'Fallida');
  } finally {
    datos.guardarCorreo = guardarCorreoOriginal;
  }
});

test('lista bloqueos manuales y temporales vigentes sin devolver hashes', () => {
  const ahora = new Date('2026-12-14T12:00:00.000Z');
  guardarCuenta('manual', '1.130.987.654', {
    bloqueoManual: true,
    bloqueosHoy: 4,
  });
  guardarCuenta('temporal', '1.107.222.333', {
    bloqueadoHasta: new Date(ahora.getTime() + 60_000).toISOString(),
    bloqueosHoy: 2,
  });
  guardarCuenta('vencida', null, {
    bloqueadoHasta: new Date(ahora.getTime() - 60_000).toISOString(),
  });

  const lista = cuentas.listarBloqueadas(actorAdmin, ahora);
  assert.deepEqual(
    lista.map(({ usuario, tipo }) => ({ usuario, tipo })),
    [
      { usuario: 'manual', tipo: 'manual' },
      { usuario: 'temporal', tipo: 'temporal' },
    ]
  );
  assert.equal(lista[0].bloqueos_hoy, 4);
  assert.equal(lista[1].hasta, new Date(ahora.getTime() + 60_000).toISOString());
  assert.equal(Object.hasOwn(lista[0], 'password_hash'), false);
  assert.deepEqual(cuentas.listarBloqueadas(actorPersonal, ahora), {
    ok: false,
    tipo: 'sin_permiso',
  });
});

test('el administrador desbloquea, reinicia contadores y avisa al correo registrado', () => {
  const ahora = new Date();
  guardarCuenta('cmejia', '1.130.987.654', {
    password: 'Cmejia#2026',
    bloqueoManual: true,
    bloqueadoHasta: new Date(ahora.getTime() + 60_000).toISOString(),
    bloqueosHoy: 4,
    intentosFallidos: 2,
  });
  guardarCuenta('temporal', '1.107.222.333', {
    bloqueadoHasta: new Date(ahora.getTime() + 60_000).toISOString(),
    bloqueosHoy: 2,
    intentosFallidos: 1,
  });

  assert.deepEqual(
    cuentas.desbloquear(actorPersonal, 'cmejia', ahora),
    { ok: false, tipo: 'sin_permiso' }
  );
  assert.deepEqual(cuentas.desbloquear(actorAdmin, 'no-existe', ahora), {
    ok: false,
    tipo: 'no_existe',
  });

  assert.deepEqual(cuentas.desbloquear(actorAdmin, 'cmejia', ahora), {
    ok: true,
  });
  const cuenta = datos.buscarUsuario('cmejia');
  assert.equal(cuenta.bloqueo_manual, 0);
  assert.equal(cuenta.bloqueado_hasta, null);
  assert.equal(cuenta.intentos_fallidos, 0);
  assert.equal(cuenta.bloqueos_hoy, 0);
  assert.deepEqual(auth.iniciarSesion('cmejia', 'Cmejia#2026', ahora).ok, true);
  assert.equal(datos.obtenerDatos().correos.at(-1).destinatario, 'cmejia@unpa.edu.co');
  assert.equal(datos.obtenerDatos().correos.at(-1).asunto, mensajes.ASUNTO_CUENTA_DESBLOQUEADA);
  assert.equal(
    datos.obtenerDatos().bitacora.some(
      (registro) =>
        registro.evento === 'CUENTA_DESBLOQUEADA' &&
        registro.actor === actorAdmin.usuario &&
        registro.detalle === 'Usuario cmejia.'
    ),
    true
  );
  assert.deepEqual(cuentas.desbloquear(actorAdmin, 'temporal', ahora), {
    ok: true,
  });
  const cuentaTemporal = datos.buscarUsuario('temporal');
  assert.equal(cuentaTemporal.bloqueado_hasta, null);
  assert.equal(cuentaTemporal.intentos_fallidos, 0);
  assert.equal(cuentaTemporal.bloqueos_hoy, 0);
  assert.equal(datos.obtenerDatos().correos.at(-1).destinatario, 'mruiz@unpa.edu.co');
  assert.deepEqual(cuentas.desbloquear(actorAdmin, 'cmejia', ahora), {
    ok: false,
    tipo: 'no_bloqueada',
  });
});

test('desbloquear una cuenta sin perfil no genera correo', () => {
  guardarCuenta('sin-perfil', null, { bloqueoManual: true });
  const resultado = cuentas.desbloquear(actorAdmin, 'sin-perfil');

  assert.deepEqual(resultado, { ok: true });
  assert.equal(datos.obtenerDatos().correos.length, 0);
});
