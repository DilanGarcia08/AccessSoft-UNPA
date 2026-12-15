const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte8a-')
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
const auditoria = require('../src/services/auditoria.service');
const consulta = require('../src/services/consulta-solicitudes.service');
const solicitudCuenta = require('../src/services/solicitud.service');
const solicitudIngreso = require('../src/services/solicitud-ingreso.service');

const actorAdmin = { usuario: 'admin', rol: 'administrador' };
const actorPersonal = { usuario: 'personal', rol: 'personal' };
const actorEstudiante = { usuario: 'jperez', rol: 'estudiante' };
const fechaLocal = (anio, mes, dia, hora = 12) =>
  new Date(anio, mes - 1, dia, hora).toISOString();

// D4B-8 y RNF-AUD-01: reinicia solo el archivo aislado de pruebas.
test.beforeEach(() => datos.inicializarDatos(seed));

// D4B-2 y D4B-3: prepara solicitudes de Juan y Ana con los flujos existentes.
function crearSolicitudesBase() {
  const juan = seed.estudiantes[0];
  const resultadoJuan = solicitudCuenta.solicitarCuenta({
    tipoDocumento: juan.tipo_documento,
    numeroDocumento: juan.numero_documento,
    nombres: 'Juan Pérez Gómez',
    programa: juan.programa_id,
    correo: juan.correo,
  });
  assert.equal(resultadoJuan.ok, true);

  const ana = seed.aspirantes[0];
  const resultadoAna = solicitudIngreso.solicitarIngreso({
    tipoDocumento: ana.tipo_documento,
    numeroDocumento: ana.numero_documento,
    nombres: 'Ana Lucía Torres Rivas',
    correo: ana.correo,
    programaInteresId: seed.programas[0].id,
    documentos: reglas.DOCUMENTOS_REQUERIDOS.map((tipo, indice) => ({
      tipo,
      nombreArchivo: `ana-${indice + 1}.pdf`,
      tamano: 2048 + indice,
    })),
  });
  assert.equal(resultadoAna.ok, true);
  return { juan: resultadoJuan.radicado, ana: resultadoAna.radicado };
}

// D4B-6: agrega eventos controlados exclusivamente al archivo temporal.
function insertarBitacora({ fecha, evento, actor, detalle, ...campos }) {
  const estado = JSON.parse(fs.readFileSync(process.env.DATA_PATH, 'utf8'));
  const registro = {
    id: Math.max(0, ...estado.bitacora.map((fila) => fila.id || 0)) + 1,
    fecha,
    evento,
    actor,
    detalle,
    ...campos,
  };
  estado.bitacora.push(registro);
  fs.writeFileSync(process.env.DATA_PATH, `${JSON.stringify(estado, null, 2)}\n`);
}

// D4B-4 y D4B-5: fija las fechas para validar filtros y paginación.
function fijarFechaSolicitud(radicado, fecha) {
  const solicitud = datos.buscarSolicitudPorRadicado(radicado);
  datos.actualizarSolicitud({ ...solicitud, fecha_solicitud: fecha });
}

// D4B-9 y D4B-10: crea filas de prueba sin depender del comportamiento de los flujos públicos.
function agregarSolicitudesAdicionales(cantidad) {
  const juan = seed.estudiantes[0];
  const ana = seed.aspirantes[0];
  for (let indice = 0; indice < cantidad; indice += 1) {
    const esIngreso = indice % 2 === 0;
    datos.guardarSolicitud({
      radicado: datos.siguienteRadicado('2026'),
      numero_documento: esIngreso ? ana.numero_documento : juan.numero_documento,
      tipo: esIngreso ? 'Ingreso' : 'Cuenta',
      ...(esIngreso ? { programa_interes_id: seed.programas[0].id } : {}),
      estado: esIngreso ? 'En validación' : 'Aprobada',
      fecha_solicitud: fechaLocal(2026, 2, 1 + indice),
      observaciones: 'Dato de prueba que no debe exponerse.',
      historial: [],
    });
  }
}

test('auditoría ordena lo más reciente primero y registra la consulta después de leer', () => {
  insertarBitacora({
    fecha: fechaLocal(2026, 1, 2),
    evento: 'EVENTO_ANTERIOR',
    actor: 'sistema',
    detalle: 'registro anterior',
  });
  insertarBitacora({
    fecha: fechaLocal(2026, 1, 3),
    evento: 'EVENTO_RECIENTE',
    actor: 'admin',
    detalle: 'registro reciente',
  });

  const bitacoraAntes = datos.listarBitacora();
  const resultado = auditoria.consultarAuditoria(actorAdmin, {});
  assert.equal(resultado.ok, true);
  assert.deepEqual(
    resultado.registros.map((registro) => registro.evento),
    ['EVENTO_RECIENTE', 'EVENTO_ANTERIOR']
  );
  assert.equal(
    resultado.eventosDisponibles.includes('AUDITORIA_CONSULTADA'),
    false
  );
  assert.deepEqual(resultado.eventosDisponibles, [
    'EVENTO_ANTERIOR',
    'EVENTO_RECIENTE',
  ]);

  const bitacoraActual = datos.listarBitacora();
  assert.equal(bitacoraActual.length, bitacoraAntes.length + 1);
  assert.deepEqual(bitacoraActual.slice(0, -1), bitacoraAntes);
  const consultasRegistradas = bitacoraActual.filter(
    (registro) => registro.evento === 'AUDITORIA_CONSULTADA'
  );
  assert.equal(consultasRegistradas.length, 1);
  assert.equal(consultasRegistradas[0].actor, actorAdmin.usuario);
  assert.equal(consultasRegistradas[0].detalle, 'consulta');
  assert.equal(
    resultado.registros.some(
      (registro) => registro.evento === 'AUDITORIA_CONSULTADA'
    ),
    false
  );
});

test('auditoría deniega personal y estudiante y registra ACCESO_DENEGADO', () => {
  assert.deepEqual(auditoria.consultarAuditoria(actorPersonal), {
    ok: false,
    tipo: 'sin_permiso',
  });
  assert.deepEqual(auditoria.consultarAuditoria(actorEstudiante), {
    ok: false,
    tipo: 'sin_permiso',
  });

  const denegaciones = datos
    .listarBitacora()
    .filter((registro) => registro.evento === 'ACCESO_DENEGADO');
  assert.equal(denegaciones.length, 2);
  assert.deepEqual(
    denegaciones.map((registro) => registro.detalle),
    ['Acceso denegado.', 'Acceso denegado.']
  );
});

test('auditoría aplica evento exacto, actor y texto sin tildes, y fechas inclusivas', () => {
  insertarBitacora({
    fecha: fechaLocal(2026, 1, 2, 0),
    evento: 'LOGIN_EXITOSO',
    actor: 'José Álvarez',
    detalle: 'Validación de contraseña para María',
  });
  insertarBitacora({
    fecha: fechaLocal(2026, 1, 2, 23),
    evento: 'SOLICITUD_REGISTRADA',
    actor: 'sistema',
    detalle: 'Radicado SOL-2026-0001.',
  });
  insertarBitacora({
    fecha: fechaLocal(2026, 1, 3),
    evento: 'LOGIN_EXITOSO',
    actor: 'otro',
    detalle: 'sin coincidencia',
  });

  const porEvento = auditoria.consultarAuditoria(actorAdmin, {
    evento: 'LOGIN_EXITOSO',
    desde: '2026-01-02',
    hasta: '2026-01-02',
  });
  assert.equal(porEvento.total, 1);
  assert.equal(porEvento.registros[0].actor, 'José Álvarez');

  const porActor = auditoria.consultarAuditoria(actorAdmin, {
    actor: 'jose alvarez',
  });
  assert.equal(porActor.total, 1);
  assert.equal(porActor.filtros.actor, 'jose alvarez');

  const porTexto = auditoria.consultarAuditoria(actorAdmin, {
    texto: 'validacion de contrasena',
  });
  assert.equal(porTexto.total, 1);
  assert.equal(porTexto.registros[0].evento, 'LOGIN_EXITOSO');

  const porDia = auditoria.consultarAuditoria(actorAdmin, {
    desde: '2026-01-02',
    hasta: '2026-01-02',
  });
  assert.equal(porDia.total, 2);

  const sinResultados = auditoria.consultarAuditoria(actorAdmin, {
    desde: '2026-02-01',
    hasta: '2026-02-02',
  });
  assert.deepEqual(sinResultados.registros, []);
  assert.equal(sinResultados.total, 0);
  assert.equal(sinResultados.ok, true);
});

test('auditoría rechaza fechas inválidas sin registrar una consulta', () => {
  const antes = datos.listarBitacora().length;
  assert.deepEqual(
    auditoria.consultarAuditoria(actorAdmin, {
      desde: '2026-02-30',
    }),
    { ok: false, tipo: 'fechas_invalidas' }
  );
  assert.deepEqual(
    auditoria.consultarAuditoria(actorAdmin, {
      desde: '2026-03-02',
      hasta: '2026-03-01',
    }),
    { ok: false, tipo: 'fechas_invalidas' }
  );
  assert.equal(datos.listarBitacora().length, antes);
});

test('auditoría ajusta páginas fuera de rango y proyecta solo campos permitidos', () => {
  const fecha = fechaLocal(2026, 1, 1);
  for (let indice = 0; indice < 25; indice += 1) {
    insertarBitacora({
      fecha,
      evento: `EVENTO_${indice}`,
      actor: 'admin',
      detalle: `registro ${indice}`,
      password_hash: 'hash-de-prueba',
      password: 'Clave#2026a',
      token: 'token-de-prueba',
    });
  }

  const primera = auditoria.consultarAuditoria(actorAdmin, {}, 0);
  assert.equal(primera.total, 25);
  assert.equal(primera.pagina, 1);
  assert.equal(primera.paginas, 2);
  assert.equal(primera.porPagina, 20);
  assert.equal(primera.registros.length, 20);
  assert.equal(primera.registros[0].evento, 'EVENTO_24');

  const ultima = auditoria.consultarAuditoria(actorAdmin, {}, 999);
  assert.equal(ultima.total, 26);
  assert.equal(ultima.pagina, 2);
  assert.equal(ultima.paginas, 2);
  assert.equal(ultima.registros.length, 6);
  for (const registro of ultima.registros) {
    assert.deepEqual(Object.keys(registro), [
      'fecha',
      'evento',
      'actor',
      'detalle',
    ]);
  }
  assert.doesNotMatch(JSON.stringify(ultima.registros), /hash-de-prueba|Clave#2026a|token-de-prueba/);
});

test('listarBitacora devuelve copias y no ofrece operaciones para editar o borrar', () => {
  insertarBitacora({
    fecha: fechaLocal(2026, 1, 1),
    evento: 'LECTURA',
    actor: 'admin',
    detalle: 'detalle',
  });
  const primeraLectura = datos.listarBitacora();
  primeraLectura[0].detalle = 'alteración externa';

  assert.notEqual(datos.listarBitacora()[0].detalle, 'alteración externa');
  const exportsBitacora = Object.keys(datos).filter((nombre) =>
    /bitacora/i.test(nombre)
  );
  assert.deepEqual(exportsBitacora.sort(), [
    'agregarBitacora',
    'listarBitacora',
  ]);
});

test('personal y administrador consultan solicitudes sin registrar evento de auditoría', () => {
  const radicados = crearSolicitudesBase();
  const bitacoraAntes = datos.listarBitacora();

  const personal = consulta.consultarSolicitudes(actorPersonal);
  const administrador = consulta.consultarSolicitudes(actorAdmin);
  assert.equal(personal.ok, true);
  assert.equal(administrador.ok, true);
  assert.equal(personal.total, 2);
  assert.equal(
    personal.filas.find((fila) => fila.radicado === radicados.juan).gestionable,
    false
  );
  assert.equal(
    personal.filas.find((fila) => fila.radicado === radicados.ana).gestionable,
    true
  );
  assert.deepEqual(datos.listarBitacora(), bitacoraAntes);
});

test('consulta masiva deniega a estudiantes y registra ACCESO_DENEGADO', () => {
  assert.deepEqual(consulta.consultarSolicitudes(actorEstudiante), {
    ok: false,
    tipo: 'sin_permiso',
  });
  const denegaciones = datos
    .listarBitacora()
    .filter((registro) => registro.evento === 'ACCESO_DENEGADO');
  assert.equal(denegaciones.length, 1);
  assert.equal(denegaciones[0].detalle, 'Acceso denegado.');
});

test('consulta masiva combina filtros por estado, tipo, programa, fecha y texto', () => {
  const radicados = crearSolicitudesBase();
  fijarFechaSolicitud(radicados.juan, fechaLocal(2026, 1, 2));
  fijarFechaSolicitud(radicados.ana, fechaLocal(2026, 1, 3));

  assert.equal(
    consulta.consultarSolicitudes(actorPersonal, { estado: 'Aprobada' }).total,
    1
  );
  assert.equal(
    consulta.consultarSolicitudes(actorPersonal, { tipo: 'Ingreso' }).total,
    1
  );
  assert.equal(
    consulta.consultarSolicitudes(actorPersonal, { programa: '1' }).total,
    2
  );
  assert.equal(
    consulta.consultarSolicitudes(actorPersonal, {
      desde: '2026-01-02',
      hasta: '2026-01-03',
    }).total,
    2
  );

  const sinTildes = consulta.consultarSolicitudes(actorPersonal, {
    texto: 'perez gomez',
  });
  const conTildes = consulta.consultarSolicitudes(actorPersonal, {
    texto: 'Pérez Gómez',
  });
  assert.equal(sinTildes.total, 1);
  assert.equal(conTildes.total, 1);
  assert.equal(conTildes.filas[0].radicado, sinTildes.filas[0].radicado);

  const documentoSinPuntos = consulta.consultarSolicitudes(actorPersonal, {
    texto: '1 113 456 789',
  });
  const documentoConPuntos = consulta.consultarSolicitudes(actorPersonal, {
    texto: '1.113.456.789',
  });
  assert.equal(documentoSinPuntos.total, 1);
  assert.equal(documentoConPuntos.total, 1);
  assert.equal(
    documentoSinPuntos.filas[0].radicado,
    documentoConPuntos.filas[0].radicado
  );

  const combinada = consulta.consultarSolicitudes(actorPersonal, {
    desde: '2026-01-03',
    hasta: '2026-01-03',
    estado: 'En validación',
    tipo: 'Ingreso',
    programa: 1,
    texto: 'ana lucia torres',
  });
  assert.equal(combinada.total, 1);
  assert.equal(combinada.filas[0].radicado, radicados.ana);

  const vacia = consulta.consultarSolicitudes(actorPersonal, {
    texto: 'persona inexistente',
  });
  assert.equal(vacia.ok, true);
  assert.equal(vacia.total, 0);
  assert.deepEqual(vacia.filas, []);
  assert.equal(
    consulta.consultarSolicitudes(actorPersonal, { texto: '...' }).total,
    0
  );
});

test('consulta masiva rechaza estados, tipos, programas y fechas inválidos', () => {
  crearSolicitudesBase();
  for (const filtros of [
    { estado: 'No existe' },
    { tipo: 'Otro' },
    { programa: '999' },
    { desde: '2026-13-01' },
  ]) {
    const resultado = consulta.consultarSolicitudes(actorPersonal, filtros);
    assert.deepEqual(resultado, {
      ok: false,
      tipo: filtros.desde ? 'fechas_invalidas' : 'filtro_invalido',
    });
  }
});

test('consulta masiva pagina más de diez solicitudes y omite datos sensibles', () => {
  crearSolicitudesBase();
  agregarSolicitudesAdicionales(10);

  const primera = consulta.consultarSolicitudes(actorAdmin, {}, 0);
  assert.equal(primera.total, 12);
  assert.equal(primera.pagina, 1);
  assert.equal(primera.paginas, 2);
  assert.equal(primera.porPagina, 10);
  assert.equal(primera.filas.length, 10);

  const ultima = consulta.consultarSolicitudes(actorAdmin, {}, 999);
  assert.equal(ultima.pagina, 2);
  assert.equal(ultima.filas.length, 2);
  for (const fila of primera.filas.concat(ultima.filas)) {
    assert.deepEqual(Object.keys(fila), [
      'radicado',
      'fecha',
      'tipo',
      'nombre',
      'documento',
      'programa',
      'estado',
      'gestionable',
    ]);
    assert.doesNotMatch(JSON.stringify(fila), /@|password|hash|observacion/i);
  }
});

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
