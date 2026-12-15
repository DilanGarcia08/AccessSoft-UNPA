const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte9c-')
);
const variableAnterior = process.env.DATA_PATH;
process.env.DATA_PATH = path.join(directorioTemporal, 'datos.json');

const datos = require('../src/repositories/datos');
const seed = require('../db/seed.json');
const reportes = require('../src/services/reportes.service');

const admin = { usuario: 'admin', rol: 'administrador' };
const personal = { usuario: 'personal', rol: 'personal' };
const estudiante = { usuario: 'jperez', rol: 'estudiante' };

function fecha(hora) {
  return new Date(hora).toISOString();
}

// D4C-13: inserta solicitudes e historiales con fechas fijas para controlar los cálculos.
function crearSolicitudesBase() {
  const [ana, luis] = seed.aspirantes;
  const juan = seed.estudiantes[0];
  const solicitudes = [
    {
      radicado: 'SOL-2026-9001',
      numero_documento: ana.numero_documento,
      tipo: 'Ingreso',
      programa_interes_id: 1,
      estado: 'Aprobada',
      fecha_solicitud: fecha('2026-01-02T10:00:00Z'),
      fechaDecision: fecha('2026-01-02T10:45:00Z'),
    },
    {
      radicado: 'SOL-2026-9002',
      numero_documento: ana.numero_documento,
      tipo: 'Ingreso',
      programa_interes_id: 2,
      estado: 'Aprobada',
      fecha_solicitud: fecha('2026-02-01T10:00:00Z'),
      fechaDecision: fecha('2026-02-01T12:30:00Z'),
    },
    {
      radicado: 'SOL-2026-9003',
      numero_documento: luis.numero_documento,
      tipo: 'Ingreso',
      programa_interes_id: 3,
      estado: 'Rechazada',
      fecha_solicitud: fecha('2026-02-15T10:00:00Z'),
      fechaDecision: fecha('2026-02-16T11:00:00Z'),
    },
    {
      radicado: 'SOL-2026-9004',
      numero_documento: ana.numero_documento,
      tipo: 'Ingreso',
      programa_interes_id: 1,
      estado: 'Pendiente',
      fecha_solicitud: fecha('2026-03-01T10:00:00Z'),
    },
    {
      radicado: 'SOL-2026-9005',
      numero_documento: luis.numero_documento,
      tipo: 'Ingreso',
      programa_interes_id: 2,
      estado: 'En validación',
      fecha_solicitud: fecha('2026-03-03T10:00:00Z'),
    },
    {
      radicado: 'SOL-2026-9006',
      numero_documento: juan.numero_documento,
      tipo: 'Cuenta',
      estado: 'Aprobada',
      fecha_solicitud: fecha('2026-02-20T10:00:00Z'),
    },
  ];

  for (const solicitud of solicitudes) {
    const historial = [
      {
        fecha: solicitud.fecha_solicitud,
        estado: 'En validación',
        observacion: 'OBSERVACION_CONFIDENCIAL',
      },
    ];
    if (solicitud.fechaDecision) {
      historial.push({
        fecha: solicitud.fechaDecision,
        estado: solicitud.estado,
        observacion: 'OBSERVACION_CONFIDENCIAL',
      });
    } else {
      historial[0].estado = solicitud.estado;
    }

    datos.guardarSolicitud({
      ...solicitud,
      observaciones: 'OBSERVACION_CONFIDENCIAL',
      historial,
    });
  }
}

test.beforeEach(() => datos.inicializarDatos(seed));

test.after(() => {
  fs.rmSync(directorioTemporal, { recursive: true, force: true });
  if (variableAnterior === undefined) {
    delete process.env.DATA_PATH;
  } else {
    process.env.DATA_PATH = variableAnterior;
  }
});

test('personal y administrador generan reportes, el estudiante recibe acceso denegado', () => {
  crearSolicitudesBase();
  for (const actor of [personal, admin]) {
    const resultado = reportes.generarReporte(actor, 'estados');
    assert.equal(resultado.ok, true);
    assert.equal(resultado.tipoReporte, 'estados');
  }

  assert.deepEqual(reportes.generarReporte(estudiante, 'estados'), {
    ok: false,
    tipo: 'sin_permiso',
  });
  const denegaciones = datos
    .listarBitacora()
    .filter((registro) => registro.evento === 'ACCESO_DENEGADO');
  assert.equal(denegaciones.length, 1);
  assert.equal(denegaciones[0].detalle, 'Acceso denegado.');
});

test('valida el tipo de reporte y sus filtros', () => {
  crearSolicitudesBase();
  assert.deepEqual(reportes.generarReporte(admin, 'otro'), {
    ok: false,
    tipo: 'tipo_invalido',
  });
  for (const [filtros, tipo] of [
    [{ desde: '2026-02-30' }, 'fechas_invalidas'],
    [{ desde: '2026-03-02', hasta: '2026-03-01' }, 'fechas_invalidas'],
    [{ programa: '999' }, 'filtro_invalido'],
    [{ tipoSolicitud: 'Otro' }, 'filtro_invalido'],
    [{ agrupacion: 'año' }, 'filtro_invalido'],
  ]) {
    assert.deepEqual(
      reportes.generarReporte(admin, 'volumen', filtros),
      { ok: false, tipo }
    );
  }
});

test('el reporte de estados cuenta por estado, programa y tasa sobre decididas', () => {
  crearSolicitudesBase();
  const resultado = reportes.generarReporte(admin, 'estados', {
    tipoSolicitud: 'Ingreso',
  });
  assert.equal(resultado.ok, true);
  assert.equal(resultado.total, 5);
  assert.deepEqual(
    Object.fromEntries(
      resultado.porEstado.map(({ estado, cantidad }) => [estado, cantidad])
    ),
    {
      Aprobada: 2,
      Rechazada: 1,
      Pendiente: 1,
      'En validación': 1,
    }
  );
  assert.equal(resultado.decididas, 3);
  assert.equal(resultado.tasaAprobacion, 66.7);
  assert.equal(resultado.tasaRechazo, 33.3);
  assert.deepEqual(resultado.porPrograma, [
    {
      programa: 'Ingeniería de Sistemas',
      total: 2,
      aprobadas: 1,
      rechazadas: 0,
      otras: 1,
    },
    {
      programa: 'Arquitectura',
      total: 2,
      aprobadas: 1,
      rechazadas: 0,
      otras: 1,
    },
    {
      programa: 'Administración de Negocios Internacionales',
      total: 1,
      aprobadas: 0,
      rechazadas: 1,
      otras: 0,
    },
  ]);
});

test('las tasas son null cuando no hay solicitudes decididas', () => {
  const ana = seed.aspirantes[0];
  datos.guardarSolicitud({
    radicado: 'SOL-2026-9010',
    numero_documento: ana.numero_documento,
    tipo: 'Ingreso',
    programa_interes_id: 1,
    estado: 'Pendiente',
    fecha_solicitud: fecha('2026-03-01T10:00:00Z'),
    observaciones: '',
    historial: [
      {
        fecha: fecha('2026-03-01T10:00:00Z'),
        estado: 'Pendiente',
        observacion: '',
      },
    ],
  });
  const resultado = reportes.generarReporte(admin, 'estados');
  assert.equal(resultado.decididas, 0);
  assert.equal(resultado.tasaAprobacion, null);
  assert.equal(resultado.tasaRechazo, null);
  const tiempos = reportes.generarReporte(admin, 'tiempos');
  assert.equal(tiempos.ok, true);
  assert.equal(tiempos.vacio, true);
});

test('volumen agrupa por mes y por día, ordena y omite períodos sin solicitudes', () => {
  crearSolicitudesBase();
  const mensual = reportes.generarReporte(admin, 'volumen');
  assert.equal(mensual.agrupacion, 'mes');
  assert.equal(mensual.total, 6);
  assert.deepEqual(mensual.periodos, [
    { periodo: '2026-01', cantidad: 1 },
    { periodo: '2026-02', cantidad: 3 },
    { periodo: '2026-03', cantidad: 2 },
  ]);

  const diario = reportes.generarReporte(admin, 'volumen', {
    agrupacion: 'dia',
  });
  assert.equal(diario.agrupacion, 'dia');
  assert.deepEqual(
    diario.periodos.map(({ periodo }) => periodo),
    [
      '2026-01-02',
      '2026-02-01',
      '2026-02-15',
      '2026-02-20',
      '2026-03-01',
      '2026-03-03',
    ]
  );
});

test('tiempos solo incluye ingresos decididos y calcula y formatea las duraciones', () => {
  crearSolicitudesBase();
  const resultado = reportes.generarReporte(admin, 'tiempos');
  assert.deepEqual(
    {
      decididas: resultado.decididas,
      promedioMinutos: resultado.promedioMinutos,
      minimoMinutos: resultado.minimoMinutos,
      maximoMinutos: resultado.maximoMinutos,
      promedioTexto: resultado.promedioTexto,
      minimoTexto: resultado.minimoTexto,
      maximoTexto: resultado.maximoTexto,
    },
    {
      decididas: 3,
      promedioMinutos: 565,
      minimoMinutos: 45,
      maximoMinutos: 1500,
      promedioTexto: '9 h 25 min',
      minimoTexto: '45 min',
      maximoTexto: '1 d 1 h',
    }
  );
  assert.equal(reportes.formatearDuracion(45), '45 min');
  assert.equal(reportes.formatearDuracion(150), '2 h 30 min');
  assert.equal(reportes.formatearDuracion(1500), '1 d 1 h');
});

test('aplica fechas inclusivas, programa y tipo de solicitud', () => {
  crearSolicitudesBase();
  const porFecha = reportes.generarReporte(admin, 'estados', {
    desde: '2026-01-02',
    hasta: '2026-01-02',
  });
  assert.equal(porFecha.total, 1);
  const porPrograma = reportes.generarReporte(admin, 'estados', {
    programa: '2',
  });
  assert.equal(porPrograma.total, 2);
  const porTipo = reportes.generarReporte(admin, 'estados', {
    tipoSolicitud: 'Cuenta',
  });
  assert.equal(porTipo.total, 1);
  assert.equal(porTipo.porEstado.find(({ estado }) => estado === 'Aprobada').cantidad, 1);
  const combinados = reportes.generarReporte(admin, 'estados', {
    desde: '2026-02-01',
    hasta: '2026-02-01',
    programa: '2',
    tipoSolicitud: 'Ingreso',
  });
  assert.equal(combinados.total, 1);
});

test('sin coincidencias devuelve vacio y no registra evento', () => {
  crearSolicitudesBase();
  const antes = datos.listarBitacora().length;
  const resultado = reportes.generarReporte(admin, 'estados', {
    programa: '4',
  });
  assert.deepEqual(resultado, {
    ok: true,
    vacio: true,
    tipoReporte: 'estados',
    filtros: {
      desde: '',
      hasta: '',
      programa: '4',
      tipoSolicitud: '',
      agrupacion: '',
    },
  });
  assert.equal(datos.listarBitacora().length, antes);

  datos.inicializarDatos(seed);
  const sinSolicitudes = reportes.generarReporte(admin, 'volumen');
  assert.equal(sinSolicitudes.ok, true);
  assert.equal(sinSolicitudes.vacio, true);
  assert.equal(datos.listarBitacora().length, 0);
});

test('los resultados son agregados y el evento de generación no guarda filtros', () => {
  crearSolicitudesBase();
  const resultado = reportes.generarReporte(admin, 'estados', {
    desde: '2026-01-01',
    programa: '1',
  });
  assert.equal(resultado.ok, true);
  assert.doesNotMatch(
    JSON.stringify(resultado),
    /Ana|Lucía|Torres|Luis|Caicedo|Juan|Pérez|1\.098|1\.113|@|password_hash|OBSERVACION_CONFIDENCIAL/i
  );

  const eventos = datos
    .listarBitacora()
    .filter((registro) => registro.evento === 'REPORTE_GENERADO');
  assert.equal(eventos.length, 1);
  assert.equal(eventos[0].actor, admin.usuario);
  assert.equal(eventos[0].detalle, 'estados');
  assert.doesNotMatch(eventos[0].detalle, /2026|programa|1/);
});

test('exporta CSV UTF-8 para Excel con metadatos, decimales y escape seguro', () => {
  crearSolicitudesBase();
  const exportacion = reportes.exportarCsv(admin, 'estados', {
    tipoSolicitud: 'Ingreso',
  });
  assert.equal(exportacion.ok, true);
  assert.match(exportacion.nombreArchivo, /^reporte-estados-\d{8}\.csv$/);
  assert.equal(exportacion.contenido.charCodeAt(0), 0xfeff);
  assert.ok(exportacion.contenido.includes(';'));
  assert.ok(exportacion.contenido.includes('\r\n'));
  assert.ok(exportacion.contenido.includes('66,7'));
  assert.ok(exportacion.contenido.includes('Reporte: Solicitudes por estado'));
  assert.ok(
    exportacion.contenido.includes('Tipo de solicitud: Ingreso')
  );
  assert.equal(reportes.escaparCeldaCsv('=SUM(A1;A2)'), '"\'=SUM(A1;A2)"');
  assert.equal(reportes.escaparCeldaCsv('a;"b"'), '"a;""b"""');

  const bitacora = datos.listarBitacora();
  const generados = bitacora.filter(
    (registro) => registro.evento === 'REPORTE_GENERADO'
  );
  const exportados = bitacora.filter(
    (registro) => registro.evento === 'REPORTE_EXPORTADO'
  );
  assert.equal(generados.length, 1);
  assert.equal(exportados.length, 1);
  assert.equal(exportados[0].actor, admin.usuario);
  assert.equal(exportados[0].detalle, 'estados CSV');
  assert.doesNotMatch(exportados[0].detalle, /Ingreso|2026|programa/);
});

test('no exporta reportes vacíos o inválidos y deniega exportación al estudiante', () => {
  const vacio = reportes.exportarCsv(admin, 'volumen');
  assert.equal(vacio.vacio, true);
  assert.equal(Object.hasOwn(vacio, 'contenido'), false);
  assert.deepEqual(
    reportes.exportarCsv(admin, 'volumen', { desde: 'fecha-invalida' }),
    { ok: false, tipo: 'fechas_invalidas' }
  );
  const error = reportes.exportarCsv(admin, 'invalido');
  assert.deepEqual(error, { ok: false, tipo: 'tipo_invalido' });
  assert.equal(Object.hasOwn(error, 'contenido'), false);
  assert.deepEqual(reportes.exportarCsv(estudiante, 'estados'), {
    ok: false,
    tipo: 'sin_permiso',
  });
  assert.equal(
    datos.listarBitacora().filter(
      (registro) => registro.evento === 'REPORTE_GENERADO'
    ).length,
    0
  );
  assert.equal(
    datos.listarBitacora().filter(
      (registro) => registro.evento === 'REPORTE_EXPORTADO'
    ).length,
    0
  );
});
