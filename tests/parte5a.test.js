const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte5a-')
);
const rutaAnterior = process.env.DATA_PATH;
const entornoAnterior = process.env.NODE_ENV;
process.env.DATA_PATH = path.join(directorioTemporal, 'datos.json');
process.env.NODE_ENV = 'test';

const datos = require('../src/repositories/datos');
const seed = require('../db/seed.json');
const reglas = require('../src/config/reglas');
const mensajes = require('../src/config/mensajes');
const solicitudCuenta = require('../src/services/solicitud.service');
const solicitudIngreso = require('../src/services/solicitud-ingreso.service');
const consultaSolicitud = require('../src/services/consulta-solicitud.service');

// RF5.3: prepara todas las colecciones, incluidos los aspirantes de prueba.
function prepararDatos() {
  datos.inicializarDatos(seed);
}

// RF3.1: crea metadatos de los documentos requeridos para las pruebas de CU_005.
function documentosCompletos() {
  return reglas.DOCUMENTOS_REQUERIDOS.map((tipo, indice) => ({
    tipo,
    nombreArchivo: `documento-${indice + 1}.pdf`,
    tamano: 1024 * (indice + 1),
  }));
}

// RF2.1: construye una solicitud de ingreso con los datos de una persona de seed.
function datosParaIngreso(aspirante, cambios = {}) {
  const programa = seed.programas[0];
  return {
    tipoDocumento: aspirante.tipo_documento,
    numeroDocumento: aspirante.numero_documento,
    nombres: `${aspirante.primer_nombre} ${aspirante.segundo_nombre || ''} ${aspirante.primer_apellido}`,
    correo: aspirante.correo,
    programaInteresId: programa.id,
    documentos: documentosCompletos(),
    ...cambios,
  };
}

// RF1.1 y D8: registra la solicitud CU_001 de Juan para probar el radicado compartido.
function solicitarCuentaJuan() {
  return solicitudCuenta.solicitarCuenta({
    tipoDocumento: 'CC',
    numeroDocumento: '1.113.456.789',
    nombres: 'Juan Pérez',
    programa: String(seed.programas[0].id),
    correo: 'jperez@unpa.edu.co',
  });
}

test.beforeEach(prepararDatos);

// RF5.3: elimina únicamente el archivo temporal de esta suite.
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

test('Ana con los tres documentos queda En validación', () => {
  const ana = seed.aspirantes[0];
  const resultado = solicitudIngreso.solicitarIngreso(
    datosParaIngreso(ana, {
      nombres: 'ANA LÚCIA TORRES RIVAS',
      correo: 'ATORRES@CORREO.COM',
    })
  );

  assert.equal(resultado.ok, true);
  assert.equal(resultado.estado, 'En validación');
  assert.equal(resultado.observaciones, mensajes.INGRESO_EN_VALIDACION);
  assert.deepEqual(resultado.faltantes, []);
  assert.equal(resultado.estadoAdmision, 'Admitido');

  const solicitud = datos.obtenerDatos().solicitudes[0];
  assert.equal(solicitud.tipo, 'Ingreso');
  assert.equal(solicitud.estado, 'En validación');
  assert.equal(solicitud.programa_interes_id, seed.programas[0].id);
  assert.equal(solicitud.documentos.length, reglas.DOCUMENTOS_REQUERIDOS.length);
  assert.equal(solicitud.documentos[0].nombre_archivo, 'documento-1.pdf');
  assert.equal(solicitud.historial[0].estado, 'En validación');
  assert.equal(solicitud.historial[0].observacion, resultado.observaciones);
  assert.equal(solicitud.historial[0].fecha, solicitud.fecha_solicitud);
  assert.match(resultado.radicado, /^SOL-\d{4}-\d{4}$/);
  const evento = datos.obtenerDatos().bitacora[0];
  assert.equal(evento.evento, 'INGRESO_REGISTRADO');
  assert.match(evento.detalle, new RegExp(resultado.radicado));
  assert.match(evento.detalle, /En validación/);
});

test('Ana no puede registrar otro ingreso mientras el anterior está En validación', () => {
  const ana = seed.aspirantes[0];
  const primera = solicitudIngreso.solicitarIngreso(datosParaIngreso(ana));
  const totalAntesDelDuplicado = datos.obtenerDatos().solicitudes.length;
  const duplicado = solicitudIngreso.solicitarIngreso(datosParaIngreso(ana));
  const registros = datos.obtenerDatos();
  const eventoDuplicado = registros.bitacora.at(-1);

  assert.equal(primera.ok, true);
  assert.deepEqual(duplicado, {
    ok: false,
    tipo: 'ya_en_curso',
    radicado: primera.radicado,
    estado: 'En validación',
  });
  assert.equal(registros.solicitudes.length, totalAntesDelDuplicado);
  assert.equal(eventoDuplicado.evento, 'INGRESO_DUPLICADO_BLOQUEADO');
  assert.equal(eventoDuplicado.detalle, `Radicado ${primera.radicado}.`);
  assert.equal(eventoDuplicado.detalle.includes(ana.numero_documento), false);
});

test('una solicitud Ingreso Aprobada también bloquea un nuevo envío', () => {
  const ana = seed.aspirantes[0];
  const fecha = new Date().toISOString();
  const radicado = datos.siguienteRadicado(new Date().getFullYear());
  datos.guardarSolicitud({
    radicado,
    numero_documento: ana.numero_documento,
    tipo: 'Ingreso',
    programa_interes_id: seed.programas[0].id,
    documentos: documentosCompletos(),
    estado: 'Aprobada',
    fecha_solicitud: fecha,
    observaciones: '',
    historial: [{ fecha, estado: 'Aprobada', observacion: '' }],
  });

  const resultado = solicitudIngreso.solicitarIngreso(datosParaIngreso(ana));

  assert.deepEqual(resultado, {
    ok: false,
    tipo: 'ya_en_curso',
    radicado,
    estado: 'Aprobada',
  });
  assert.equal(datos.obtenerDatos().solicitudes.length, 1);
});

test('Ana con documentos incompletos queda Pendiente y lista el faltante', () => {
  const ana = seed.aspirantes[0];
  const documentos = documentosCompletos().slice(0, 2);
  const resultado = solicitudIngreso.solicitarIngreso(
    datosParaIngreso(ana, { documentos })
  );
  const faltante = reglas.DOCUMENTOS_REQUERIDOS[2];

  assert.equal(resultado.ok, true);
  assert.equal(resultado.estado, 'Pendiente');
  assert.deepEqual(resultado.faltantes, [faltante]);
  assert.match(resultado.observaciones, new RegExp(faltante));
  assert.equal(datos.obtenerDatos().solicitudes[0].historial[0].observacion, resultado.observaciones);
});

test('Ana puede enviar una nueva solicitud si la anterior está Pendiente', () => {
  const ana = seed.aspirantes[0];
  const pendiente = solicitudIngreso.solicitarIngreso(
    datosParaIngreso(ana, { documentos: documentosCompletos().slice(0, 2) })
  );
  const nueva = solicitudIngreso.solicitarIngreso(
    datosParaIngreso(ana, { documentos: documentosCompletos() })
  );

  assert.equal(pendiente.estado, 'Pendiente');
  assert.equal(nueva.ok, true);
  assert.equal(nueva.estado, 'En validación');
  assert.notEqual(nueva.radicado, pendiente.radicado);
  assert.equal(datos.obtenerDatos().solicitudes.length, 2);
});

test('Luis queda Rechazada por puntaje bajo aunque adjunte todos los documentos', () => {
  const luis = seed.aspirantes[1];
  const resultado = solicitudIngreso.solicitarIngreso(
    datosParaIngreso(luis, { documentos: documentosCompletos() })
  );

  assert.equal(resultado.ok, true);
  assert.equal(resultado.estado, 'Rechazada');
  assert.equal(resultado.observaciones, mensajes.INGRESO_RECHAZADA);
  assert.equal(resultado.faltantes.length, 0);
  assert.equal(resultado.estadoAdmision, 'En proceso');
});

test('Luis puede volver a enviar después de una solicitud Rechazada', () => {
  const luis = seed.aspirantes[1];
  const primera = solicitudIngreso.solicitarIngreso(
    datosParaIngreso(luis, { documentos: documentosCompletos() })
  );
  const segunda = solicitudIngreso.solicitarIngreso(
    datosParaIngreso(luis, { documentos: documentosCompletos() })
  );

  assert.equal(primera.estado, 'Rechazada');
  assert.equal(segunda.ok, true);
  assert.equal(segunda.estado, 'Rechazada');
  assert.notEqual(segunda.radicado, primera.radicado);
  assert.equal(datos.obtenerDatos().solicitudes.length, 2);
});

test('documento inexistente y correo distinto devuelven el mismo rechazo genérico', () => {
  const ana = seed.aspirantes[0];
  const noExiste = solicitudIngreso.solicitarIngreso(
    datosParaIngreso(ana, {
      numeroDocumento: '9.999.999.999',
      nombres: 'Persona Desconocida',
      correo: 'desconocido@example.com',
    })
  );
  const correoDistinto = solicitudIngreso.solicitarIngreso(
    datosParaIngreso(ana, { correo: 'otro@example.com' })
  );

  assert.deepEqual(noExiste, { ok: false, tipo: 'no_encontrado' });
  assert.deepEqual(correoDistinto, noExiste);
  const bitacora = datos.obtenerDatos().bitacora;
  assert.equal(bitacora.length, 2);
  assert.ok(bitacora.every((registro) => registro.evento === 'INGRESO_RECHAZADO_NO_ENCONTRADO'));
  assert.ok(bitacora.every((registro) => registro.detalle === 'datos no coinciden'));
  assert.ok(bitacora.every((registro) => !registro.detalle.includes(ana.numero_documento)));
  assert.equal(datos.obtenerDatos().solicitudes.length, 0);
});

test('campos vacíos se devuelven como datos obligatorios', () => {
  const resultado = solicitudIngreso.solicitarIngreso({});

  assert.deepEqual(resultado, {
    ok: false,
    tipo: 'datos',
    camposFaltantes: [
      'tipoDocumento',
      'numeroDocumento',
      'nombres',
      'correo',
      'programaInteresId',
    ],
  });
});

test('un programa inexistente no registra la solicitud', () => {
  const resultado = solicitudIngreso.solicitarIngreso(
    datosParaIngreso(seed.aspirantes[0], { programaInteresId: 999 })
  );

  assert.deepEqual(resultado, {
    ok: false,
    tipo: 'programa_no_encontrado',
  });
  assert.equal(datos.obtenerDatos().solicitudes.length, 0);
});

test('CU_001 y CU_005 comparten radicados consecutivos', () => {
  const cuenta = solicitarCuentaJuan();
  const ingreso = solicitudIngreso.solicitarIngreso(
    datosParaIngreso(seed.aspirantes[0])
  );

  assert.equal(cuenta.ok, true);
  assert.equal(ingreso.ok, true);
  assert.equal(ingreso.radicado.slice(0, 9), cuenta.radicado.slice(0, 9));
  assert.equal(
    Number(ingreso.radicado.slice(-4)),
    Number(cuenta.radicado.slice(-4)) + 1
  );

  const solicitudCuentaGuardada = datos
    .obtenerDatos()
    .solicitudes.find((solicitud) => solicitud.radicado === cuenta.radicado);
  assert.equal(solicitudCuentaGuardada.tipo, 'Cuenta');
  assert.equal(solicitudCuentaGuardada.historial[0].estado, 'Aprobada');
});

test('CU_006 devuelve historial solo con el documento propietario', () => {
  const ingreso = solicitudIngreso.solicitarIngreso(
    datosParaIngreso(seed.aspirantes[0])
  );
  const resultado = consultaSolicitud.consultarPorRadicado(
    ingreso.radicado,
    seed.aspirantes[0].numero_documento
  );
  const noPropietario = consultaSolicitud.consultarPorRadicado(
    ingreso.radicado,
    seed.aspirantes[1].numero_documento
  );
  const noExiste = consultaSolicitud.consultarPorRadicado(
    'SOL-1900-0001',
    seed.aspirantes[0].numero_documento
  );

  assert.equal(resultado.ok, true);
  assert.equal(resultado.solicitud.fecha.length > 0, true);
  assert.equal(resultado.solicitud.estado, ingreso.estado);
  assert.equal(resultado.solicitud.observaciones, ingreso.observaciones);
  assert.equal(resultado.solicitud.historial[0].estado, ingreso.estado);
  assert.deepEqual(noPropietario, { ok: false, tipo: 'no_encontrada' });
  assert.deepEqual(noExiste, noPropietario);
  assert.equal(
    JSON.stringify(resultado.solicitud).includes(seed.aspirantes[0].correo),
    false
  );
});

test('listarMisSolicitudes incluye la solicitud de cuenta de Juan y no otras personas', () => {
  const cuenta = solicitarCuentaJuan();
  solicitudIngreso.solicitarIngreso(datosParaIngreso(seed.aspirantes[0]));

  const solicitudes = consultaSolicitud.listarMisSolicitudes('1.113.456.789');

  assert.equal(solicitudes.length, 1);
  assert.equal(solicitudes[0].radicado, cuenta.radicado);
  assert.equal(solicitudes[0].tipo, 'Cuenta');
  assert.equal(solicitudes[0].estado, 'Aprobada');
  assert.equal(solicitudes[0].historial[0].estado, 'Aprobada');
  assert.equal(
    JSON.stringify(solicitudes).includes(seed.aspirantes[0].numero_documento),
    false
  );
});

test('listarMisSolicitudes ordena las solicitudes de la más reciente a la más antigua', () => {
  const numeroDocumento = '1.113.456.789';
  const antigua = {
    radicado: datos.siguienteRadicado(new Date().getFullYear()),
    numero_documento: numeroDocumento,
    tipo: 'Cuenta',
    estado: 'Aprobada',
    fecha_solicitud: '2025-01-01T10:00:00.000Z',
    observaciones: '',
    historial: [],
  };
  datos.guardarSolicitud(antigua);
  const reciente = {
    ...antigua,
    radicado: datos.siguienteRadicado(new Date().getFullYear()),
    fecha_solicitud: '2025-02-01T10:00:00.000Z',
  };
  datos.guardarSolicitud(reciente);

  const solicitudes = consultaSolicitud.listarMisSolicitudes(numeroDocumento);

  assert.deepEqual(
    solicitudes.map((solicitud) => solicitud.radicado),
    [reciente.radicado, antigua.radicado]
  );
});
