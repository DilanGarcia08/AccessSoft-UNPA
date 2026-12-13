const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const bcrypt = require('bcryptjs');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte3b-')
);
const rutaAnterior = process.env.DB_PATH;
process.env.DB_PATH = path.join(directorioTemporal, 'pruebas.db');
process.env.NODE_ENV = 'test';

const db = require('../src/config/db');
db.exec(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
db.exec(fs.readFileSync(path.join(__dirname, '..', 'db', 'seed.sql'), 'utf8'));

const academusoftService = require('../src/services/academusoft.service');

db.prepare(`
  INSERT INTO usuarios (
    usuario,
    password_hash,
    rol,
    numero_documento,
    estado,
    debe_cambiar_password
  ) VALUES (?, ?, ?, ?, ?, ?)
`).run(
  'cmejia',
  bcrypt.hashSync('Cmejia#2026', 10),
  'estudiante',
  '1.130.987.654',
  'Activo',
  0
);

const solicitudService = require('../src/services/solicitud.service');
const programaSistemasId = db
  .prepare('SELECT id FROM programas WHERE nombre = ?')
  .get('Ingeniería de Sistemas').id;
const programaNegociosId = db
  .prepare('SELECT id FROM programas WHERE nombre = ?')
  .get('Administración de Negocios Internacionales').id;

// RF1.1: construye datos de formulario para cada caso de prueba.
function datosPara(numeroDocumento, nombres, correo, cambios = {}) {
  return {
    tipoDocumento: 'CC',
    numeroDocumento,
    nombres,
    programa: String(programaSistemasId),
    correo,
    ...cambios,
  };
}

// RF5.3: cierra y elimina solamente la base temporal creada para estas pruebas.
test.after(() => {
  db.close();
  fs.rmSync(directorioTemporal, { recursive: true, force: true });

  if (rutaAnterior === undefined) {
    delete process.env.DB_PATH;
  } else {
    process.env.DB_PATH = rutaAnterior;
  }
});

// D9 y RF3.1: el catálogo se comparte con el formulario y futuros formularios de CU_005.
test('lista el catálogo de programas del seed', () => {
  assert.deepEqual(
    academusoftService.listarProgramas().map((programa) => programa.nombre),
    [
      'Ingeniería de Sistemas',
      'Arquitectura',
      'Administración de Negocios Internacionales',
      'Sociología',
      'Agronomía',
      'Agronomía del Trópico Húmedo',
    ]
  );
});

test('Juan Pérez y el nombre completo normalizado registran la solicitud', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara(
      '1.113.456.789',
      'Juan Pérez',
      'JPEREZ@UNPA.EDU.CO'
    )
  );

  assert.equal(resultado.ok, true);
  assert.match(resultado.radicado, /^SOL-\d{4}-\d{4}$/);
  assert.equal(resultado.usuario, 'jperez');
  assert.equal(resultado.correo, 'jperez@unpa.edu.co');
  assert.equal(resultado.correoEnviado, true);

  const usuario = db
    .prepare(`
      SELECT password_hash, debe_cambiar_password, password_temporal_vence
      FROM usuarios
      WHERE usuario = ?
    `)
    .get('jperez');
  assert.equal(bcrypt.getRounds(usuario.password_hash), 10);
  assert.equal(usuario.debe_cambiar_password, 1);
  assert.equal(usuario.password_temporal_vence, resultado.venceEn);

  db.prepare('DELETE FROM solicitudes WHERE radicado = ?').run(resultado.radicado);
  db.prepare('DELETE FROM usuarios WHERE usuario = ?').run('jperez');
  db.prepare('DELETE FROM correos_simulados WHERE destinatario = ?').run(
    'jperez@unpa.edu.co'
  );

  const resultadoNombreCompleto = solicitudService.solicitarCuenta(
    datosPara(
      '1.113.456.789',
      '  juan   perez gomez  ',
      'jperez@unpa.edu.co'
    )
  );
  assert.equal(resultadoNombreCompleto.ok, true);
  assert.equal(resultadoNombreCompleto.usuario, 'jperez');

  const correo = db
    .prepare('SELECT destinatario, estado FROM correos_simulados')
    .get();
  assert.equal(correo.destinatario, 'jperez@unpa.edu.co');
  assert.equal(correo.estado, 'Enviada');
  assert.deepEqual(
    db.prepare('SELECT evento FROM bitacora ORDER BY id DESC LIMIT 2').all()
      .reverse()
      .map((fila) => fila.evento),
    ['SOLICITUD_REGISTRADA', 'CREDENCIALES_GENERADAS']
  );
  assert.equal(
    db.prepare('SELECT COUNT(*) AS cantidad FROM solicitudes').get().cantidad,
    1
  );
});

test('Juan con un programa distinto se rechaza sin revelar qué dato no coincide', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara(
      '1.113.456.789',
      'Juan Pérez Gómez',
      'jperez@unpa.edu.co',
      { programa: String(programaNegociosId) }
    )
  );

  assert.deepEqual(resultado, { ok: false, tipo: 'no_encontrado' });
  const registro = db
    .prepare(`
      SELECT actor, detalle
      FROM bitacora
      WHERE evento = ?
      ORDER BY id DESC
      LIMIT 1
    `)
    .get('SOLICITUD_RECHAZADA_NO_ENCONTRADO');
  assert.equal(registro.actor, 'solicitante');
  assert.equal(registro.detalle, 'datos no coinciden');
  assert.equal(
    db.prepare('SELECT COUNT(*) AS cantidad FROM solicitudes').get().cantidad,
    1
  );
});

test('la segunda solicitud de Juan se rechaza por cuenta existente', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('1.113.456.789', 'Juan Pérez Gómez', 'jperez@unpa.edu.co')
  );

  assert.deepEqual(
    {
      ok: resultado.ok,
      tipo: resultado.tipo,
      usuario: resultado.usuario,
    },
    {
      ok: false,
      tipo: 'cuenta_existente',
      usuario: 'jperez',
    }
  );
  assert.equal(
    db
      .prepare(`
        SELECT COUNT(*) AS cantidad
        FROM bitacora
        WHERE evento = ?
      `)
      .get('SOLICITUD_RECHAZADA_CUENTA_EXISTENTE').cantidad,
    1
  );
});

test('María se rechaza por matrícula pendiente', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara(
      '1.107.222.333',
      'María Fernanda Ruiz Cárdenas',
      'mruiz@unpa.edu.co',
      { programa: String(programaNegociosId) }
    )
  );

  assert.equal(resultado.ok, false);
  assert.equal(resultado.tipo, 'matricula');
  assert.equal(resultado.estudiante.numero_documento, '1.107.222.333');
  assert.equal(
    db
      .prepare(`
        SELECT COUNT(*) AS cantidad
        FROM bitacora
        WHERE evento = ?
      `)
      .get('SOLICITUD_RECHAZADA_MATRICULA').cantidad,
    1
  );
});

test('Carlos se rechaza porque ya tiene cuenta activa', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('1.130.987.654', 'Carlos Andrés Mejía', 'cmejia@unpa.edu.co')
  );

  assert.equal(resultado.ok, false);
  assert.equal(resultado.tipo, 'cuenta_existente');
  assert.equal(resultado.usuario, 'cmejia');
});

test('un documento inexistente se rechaza y registra el evento correspondiente', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('9.999.999.999', 'Persona Desconocida', 'persona@example.com')
  );

  assert.deepEqual(resultado, { ok: false, tipo: 'no_encontrado' });
  assert.equal(
    db
      .prepare(`
        SELECT COUNT(*) AS cantidad
        FROM bitacora
        WHERE evento = ?
      `)
      .get('SOLICITUD_RECHAZADA_NO_ENCONTRADO').cantidad,
    2
  );
});

test('un nombre que no coincide se rechaza sin revelar los datos personales', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('1.113.456.789', 'Pedro Gómez', 'jperez@unpa.edu.co')
  );

  assert.deepEqual(resultado, { ok: false, tipo: 'no_encontrado' });
  const registro = db
    .prepare(`
      SELECT detalle
      FROM bitacora
      WHERE evento = ?
      ORDER BY id DESC
      LIMIT 1
    `)
    .get('SOLICITUD_RECHAZADA_NO_ENCONTRADO');
  assert.equal(registro.detalle, 'datos no coinciden');
});

test('un correo que no coincide se rechaza aunque exista el documento', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('1.113.456.789', 'Juan Pérez Gómez', 'otro@example.com')
  );

  assert.deepEqual(resultado, { ok: false, tipo: 'no_encontrado' });
  assert.equal(
    db
      .prepare(`
        SELECT COUNT(*) AS cantidad
        FROM bitacora
        WHERE evento = ?
      `)
      .get('SOLICITUD_RECHAZADA_NO_ENCONTRADO').cantidad,
    4
  );
});

test('los campos vacíos se devuelven antes de consultar Academusoft', () => {
  const resultado = solicitudService.solicitarCuenta({
    tipoDocumento: '',
    numeroDocumento: '',
    nombres: '',
    programa: '',
    correo: '',
  });

  assert.deepEqual(resultado, {
    ok: false,
    tipo: 'datos',
    camposFaltantes: [
      'tipoDocumento',
      'numeroDocumento',
      'nombres',
      'programa',
      'correo',
    ],
  });
});

test('un nombre vacío se devuelve como dato obligatorio', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('1.113.456.789', '', 'jperez@unpa.edu.co')
  );

  assert.deepEqual(resultado, {
    ok: false,
    tipo: 'datos',
    camposFaltantes: ['nombres'],
  });
});

test('un correo con formato inválido se rechaza antes de registrar una solicitud', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('1.113.456.789', 'Juan Pérez Gómez', 'correo-invalido')
  );

  assert.deepEqual(resultado, {
    ok: false,
    tipo: 'correo_invalido',
    camposInvalidos: ['correo'],
  });
  assert.equal(
    db.prepare('SELECT COUNT(*) AS cantidad FROM solicitudes').get().cantidad,
    1
  );
});

test('los rechazos no crean registros de solicitud', () => {
  assert.equal(
    db.prepare('SELECT COUNT(*) AS cantidad FROM solicitudes').get().cantidad,
    1
  );
});

test('dos solicitudes distintas reciben radicados consecutivos', () => {
  const insertarEstudiante = db.prepare(`
    INSERT INTO estudiantes_academusoft (
      tipo_documento,
      numero_documento,
      primer_nombre,
      primer_apellido,
      programa_id,
      correo,
      matricula_pagada,
      estado_academico
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertarEstudiante.run(
    'CC',
    '9.000.000.001',
    'Ana',
    'Gómez',
    programaSistemasId,
    'ana@example.com',
    1,
    'Activo'
  );
  insertarEstudiante.run(
    'CC',
    '9.000.000.002',
    'Luis',
    'Vega',
    programaSistemasId,
    'luis@example.com',
    1,
    'Activo'
  );

  const primera = solicitudService.solicitarCuenta(
    datosPara('9.000.000.001', 'Ana Gómez', 'ana@example.com')
  );
  const segunda = solicitudService.solicitarCuenta(
    datosPara('9.000.000.002', 'Luis Vega', 'luis@example.com')
  );

  assert.equal(primera.ok, true);
  assert.equal(segunda.ok, true);
  assert.equal(segunda.radicado.slice(0, 9), primera.radicado.slice(0, 9));
  assert.equal(Number(segunda.radicado.slice(-4)), Number(primera.radicado.slice(-4)) + 1);
});
