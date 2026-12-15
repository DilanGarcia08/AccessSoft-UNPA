const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { once } = require('node:events');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte9d-')
);
const directorioAnterior = process.cwd();
const nombresVariables = [
  'DATA_PATH',
  'SESSION_SECRET',
  'NODE_ENV',
  'DEMO_MOSTRAR_PASSWORD',
];
const variablesAnteriores = Object.fromEntries(
  nombresVariables.map((nombre) => [nombre, process.env[nombre]])
);
const rutaDatos = path.join(directorioTemporal, 'datos.json');
for (const nombre of nombresVariables) {
  delete process.env[nombre];
}
process.env.DATA_PATH = rutaDatos;
process.env.SESSION_SECRET = 'clave-de-prueba-reportes-parte9d';
process.env.NODE_ENV = 'test';
process.env.DEMO_MOSTRAR_PASSWORD = '1';
fs.writeFileSync(
  path.join(directorioTemporal, '.env'),
  [
    `DATA_PATH=${rutaDatos.replace(/\\/g, '/')}`,
    `SESSION_SECRET=${process.env.SESSION_SECRET}`,
    'NODE_ENV=test',
    'DEMO_MOSTRAR_PASSWORD=1',
  ].join('\n')
);
process.chdir(directorioTemporal);

const app = require('../app');
const datos = require('../src/repositories/datos');
const seed = require('../db/seed.json');
const reglas = require('../src/config/reglas');
const mensajes = require('../src/config/mensajes');
const credenciales = require('../src/services/credenciales.service');
const reportesService = require('../src/services/reportes.service');
const server = app.listen(0);
const servidorListo = once(server, 'listening');
let urlBase;

function fecha(iso) {
  return new Date(iso).toISOString();
}

// RF2.3 y D4C-12: prepara actores de prueba con credenciales hasheadas.
function crearUsuario(usuario, password, rol) {
  datos.guardarUsuario({
    usuario,
    password_hash: credenciales.hashear(password),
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

// D4C-13: inserta solicitudes e historiales con fechas de recepción y decisión controladas.
function crearSolicitudes() {
  const [ana, luis] = seed.aspirantes;
  const juan = seed.estudiantes[0];
  const solicitudes = [
    {
      radicado: 'SOL-2026-9101',
      numero_documento: ana.numero_documento,
      tipo: 'Ingreso',
      programa_interes_id: 1,
      estado: 'Aprobada',
      fecha_solicitud: fecha('2026-01-02T10:00:00Z'),
      fechaDecision: fecha('2026-01-02T10:45:00Z'),
    },
    {
      radicado: 'SOL-2026-9102',
      numero_documento: ana.numero_documento,
      tipo: 'Ingreso',
      programa_interes_id: 2,
      estado: 'Aprobada',
      fecha_solicitud: fecha('2026-02-01T10:00:00Z'),
      fechaDecision: fecha('2026-02-01T12:30:00Z'),
    },
    {
      radicado: 'SOL-2026-9103',
      numero_documento: luis.numero_documento,
      tipo: 'Ingreso',
      programa_interes_id: 3,
      estado: 'Rechazada',
      fecha_solicitud: fecha('2026-02-15T10:00:00Z'),
      fechaDecision: fecha('2026-02-16T11:00:00Z'),
    },
    {
      radicado: 'SOL-2026-9104',
      numero_documento: ana.numero_documento,
      tipo: 'Ingreso',
      programa_interes_id: 1,
      estado: 'Pendiente',
      fecha_solicitud: fecha('2026-03-01T10:00:00Z'),
    },
    {
      radicado: 'SOL-2026-9105',
      numero_documento: luis.numero_documento,
      tipo: 'Ingreso',
      programa_interes_id: 2,
      estado: 'En validación',
      fecha_solicitud: fecha('2026-03-03T10:00:00Z'),
    },
    {
      radicado: 'SOL-2026-9106',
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
        estado: solicitud.fechaDecision ? 'En validación' : solicitud.estado,
        observacion: 'OBSERVACION_PRIVADA',
      },
    ];
    if (solicitud.fechaDecision) {
      historial.push({
        fecha: solicitud.fechaDecision,
        estado: solicitud.estado,
        observacion: 'OBSERVACION_PRIVADA',
      });
    }
    datos.guardarSolicitud({
      ...solicitud,
      observaciones: 'OBSERVACION_PRIVADA',
      historial,
    });
  }
}

function crearCliente() {
  let cookie;
  return async function solicitar(ruta, opciones = {}) {
    const headers = { ...(opciones.headers || {}) };
    if (cookie) {
      headers.Cookie = cookie;
    }
    const respuesta = await fetch(`${urlBase}${ruta}`, {
      ...opciones,
      headers,
      redirect: 'manual',
    });
    const cookieRecibida = respuesta.headers.get('set-cookie');
    if (cookieRecibida) {
      cookie = cookieRecibida.split(';')[0];
    }
    return respuesta;
  };
}

// D4C-17: obtiene los atributos y campos del formulario renderizado.
function extraerFormulario(html, nombresRequeridos) {
  const formularios = [...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)];
  const formulario = formularios.find(([, , contenido]) => {
    const campos = [
      ...contenido.matchAll(/<(?:input|select|textarea)\b([^>]*)>/gi),
    ]
      .map(([, atributos]) => atributos.match(/\bname="([^"]+)"/i)?.[1])
      .filter(Boolean);
    return nombresRequeridos.every((nombre) => campos.includes(nombre));
  });
  assert.ok(
    formulario,
    `No se encontró un formulario con: ${nombresRequeridos.join(', ')}`
  );

  const [, atributos, contenido] = formulario;
  const action = atributos.match(/\baction="([^"]*)"/i)?.[1];
  const method = atributos.match(/\bmethod="([^"]*)"/i)?.[1];
  const campos = [
    ...contenido.matchAll(/<(?:input|select|textarea)\b([^>]*)>/gi),
  ]
    .map(([, atributosCampo]) =>
      atributosCampo.match(/\bname="([^"]+)"/i)?.[1]
    )
    .filter(Boolean);
  const valores = Object.fromEntries(
    [...contenido.matchAll(/<input\b([^>]*)>/gi)]
      .map(([, atributosCampo]) => {
        const nombre = atributosCampo.match(/\bname="([^"]+)"/i)?.[1];
        const valor = atributosCampo.match(/\bvalue="([^"]*)"/i)?.[1];
        return nombre && valor !== undefined ? [nombre, valor] : null;
      })
      .filter(Boolean)
  );
  for (const [, atributosSelect, contenidoSelect] of contenido.matchAll(
    /<select\b([^>]*)>([\s\S]*?)<\/select>/gi
  )) {
    const nombre = atributosSelect.match(/\bname="([^"]+)"/i)?.[1];
    if (!nombre) {
      continue;
    }
    const opcion = [...contenidoSelect.matchAll(/<option\b([^>]*)>/gi)].find(
      ([, atributosOpcion]) => /\bselected\b/i.test(atributosOpcion)
    );
    if (opcion) {
      valores[nombre] =
        opcion[1].match(/\bvalue="([^"]*)"/i)?.[1] || '';
    }
  }
  assert.ok(action, 'El formulario debe indicar su acción.');
  assert.ok(method, 'El formulario debe indicar su método.');
  return { action, method, campos, valores };
}

// D4C-17: envía los campos descubiertos, conservando el resto de valores del formulario.
function enviarFormulario(cliente, formulario, valores = {}) {
  const query = new URLSearchParams();
  for (const nombre of new Set(formulario.campos)) {
    query.set(
      nombre,
      Object.hasOwn(valores, nombre)
        ? String(valores[nombre])
        : formulario.valores[nombre] || ''
    );
  }
  if (formulario.method.toLowerCase() === 'get') {
    const separador = formulario.action.includes('?') ? '&' : '?';
    return cliente(`${formulario.action}${separador}${query.toString()}`, {
      method: 'GET',
    });
  }
  return cliente(formulario.action, {
    method: formulario.method.toUpperCase(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: query.toString(),
  });
}

function extraerHref(html, texto) {
  const enlace = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].find(
    ([, , contenido]) =>
      contenido.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim() === texto
  );
  assert.ok(enlace, `No se encontró el enlace "${texto}".`);
  const href = enlace[1].match(/\bhref="([^"]+)"/i)?.[1];
  assert.ok(href, `El enlace "${texto}" debe tener href.`);
  return href.replace(/&amp;/g, '&');
}

async function iniciarSesion(cliente, usuario, password) {
  const pagina = await cliente('/iniciar-sesion');
  const formulario = extraerFormulario(await pagina.text(), [
    'usuario',
    'password',
  ]);
  return enviarFormulario(cliente, formulario, { usuario, password });
}

async function formularioReportes(cliente) {
  const respuesta = await cliente('/reportes');
  const html = await respuesta.text();
  assert.equal(respuesta.status, 200);
  const formulario = extraerFormulario(html, [
    'tipo',
    'desde',
    'hasta',
    'programa',
    'tipoSolicitud',
  ]);
  return { respuesta, html, formulario };
}

// D4C-17: comprueba que la validación del formulario inicial no genere reportes.
async function solicitarFormularioSinGenerar(cliente, ruta) {
  const generarOriginal = reportesService.generarReporte;
  let llamadas = 0;
  reportesService.generarReporte = (...argumentos) => {
    llamadas += 1;
    return generarOriginal(...argumentos);
  };
  try {
    const respuesta = await cliente(ruta);
    return { respuesta, llamadas };
  } finally {
    reportesService.generarReporte = generarOriginal;
  }
}

test.before(async () => {
  await servidorListo;
  urlBase = `http://localhost:${server.address().port}`;
});

test.beforeEach(() => {
  datos.inicializarDatos(seed);
  reglas.MOSTRAR_PASSWORD_DEMO = true;
  crearUsuario('personal', 'Personal#2026a', 'personal');
  crearUsuario('admin', 'Admin#2026a', 'administrador');
  crearUsuario('estudiante', 'Estudiante#2026a', 'estudiante');
  crearSolicitudes();
});

test.after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  );
  process.chdir(directorioAnterior);
  fs.rmSync(directorioTemporal, { recursive: true, force: true });
  for (const [nombre, valor] of Object.entries(variablesAnteriores)) {
    if (valor === undefined) {
      delete process.env[nombre];
    } else {
      process.env[nombre] = valor;
    }
  }
});

test('personal y administrador abren el formulario; estudiante y anónimo no acceden', async () => {
  for (const [usuario, password] of [
    ['personal', 'Personal#2026a'],
    ['admin', 'Admin#2026a'],
  ]) {
    const cliente = crearCliente();
    await iniciarSesion(cliente, usuario, password);
    const antes = datos.listarBitacora().length;
    const pagina = await formularioReportes(cliente);
    assert.equal(pagina.formulario.action, '/reportes');
    assert.equal(pagina.formulario.method.toLowerCase(), 'get');
    assert.match(pagina.html, new RegExp(mensajes.TITULO_REPORTES));
    assert.deepEqual(pagina.formulario.campos.slice(0, 5), [
      'tipo',
      'desde',
      'hasta',
      'programa',
      'tipoSolicitud',
    ]);
    assert.equal(pagina.formulario.campos.includes('agrupacion'), false);
    assert.equal(datos.listarBitacora().length, antes);
  }

  const clienteEstudiante = crearCliente();
  await iniciarSesion(
    clienteEstudiante,
    'estudiante',
    'Estudiante#2026a'
  );
  const denegado = await clienteEstudiante('/reportes');
  assert.equal(denegado.status, 403);
  assert.match(await denegado.text(), new RegExp(mensajes.ACCESO_DENEGADO));

  const anonimo = await crearCliente()('/reportes');
  assert.equal(anonimo.status, 302);
  assert.equal(anonimo.headers.get('location'), '/iniciar-sesion');
});

test('fechas invertidas sin tipo muestran error y no generan ni registran reportes', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const antes = datos.listarBitacora().length;
  const { respuesta, llamadas } = await solicitarFormularioSinGenerar(
    cliente,
    '/reportes?desde=2026-03-03&hasta=2026-01-02'
  );
  const html = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.equal(llamadas, 0);
  assert.match(html, new RegExp(mensajes.FECHAS_INVALIDAS));
  assert.match(html, /id="alerta-reportes"[^>]*role="alert"/);
  assert.match(
    html,
    /name="desde"[^>]*value="2026-03-03"[^>]*aria-invalid="true"[^>]*aria-describedby="ayuda-desde alerta-reportes"/
  );
  assert.match(
    html,
    /name="hasta"[^>]*value="2026-01-02"[^>]*aria-invalid="true"[^>]*aria-describedby="ayuda-hasta alerta-reportes"/
  );
  assert.equal(datos.listarBitacora().length, antes);
});

test('fecha mal escrita sin tipo muestra error y conserva el valor', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  const antes = datos.listarBitacora().length;
  const { respuesta, llamadas } = await solicitarFormularioSinGenerar(
    cliente,
    '/reportes?desde=2026-02-30'
  );
  const html = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.equal(llamadas, 0);
  assert.match(html, new RegExp(mensajes.FECHAS_INVALIDAS));
  assert.match(
    html,
    /name="desde"[^>]*value="2026-02-30"[^>]*aria-invalid="true"[^>]*aria-describedby="ayuda-desde alerta-reportes"/
  );
  assert.equal(datos.listarBitacora().length, antes);
});

test('fechas válidas sin tipo muestran solo el formulario sin generar reporte', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const antes = datos.listarBitacora().length;
  const { respuesta, llamadas } = await solicitarFormularioSinGenerar(
    cliente,
    '/reportes?desde=2026-01-02&hasta=2026-03-03'
  );
  const html = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.equal(llamadas, 0);
  assert.match(html, /value="2026-01-02"/);
  assert.match(html, /value="2026-03-03"/);
  assert.doesNotMatch(html, new RegExp(mensajes.FECHAS_INVALIDAS));
  assert.doesNotMatch(html, /<table\b/);
  assert.doesNotMatch(html, new RegExp(mensajes.BOTON_EXPORTAR_CSV));
  assert.equal(datos.listarBitacora().length, antes);
});

test('sin tipo solo muestra el formulario y generar estados presenta cifras y tasas', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const antes = datos.listarBitacora().length;
  const { formulario } = await formularioReportes(cliente);
  assert.equal(datos.listarBitacora().length, antes);

  const respuesta = await enviarFormulario(cliente, formulario, {
    tipo: 'estados',
    tipoSolicitud: 'Ingreso',
    filtroExtra: 'ignorar',
  });
  const html = await respuesta.text();
  assert.equal(respuesta.status, 200);
  assert.match(html, /Aprobada<\/td>\s*<td>2<\/td>/);
  assert.match(html, /Rechazada<\/td>\s*<td>1<\/td>/);
  assert.match(html, /Pendiente<\/td>\s*<td>1<\/td>/);
  assert.match(html, /En validación<\/td>\s*<td>1<\/td>/);
  assert.match(html, /66,7%/);
  assert.match(html, /33,3%/);
  assert.match(html, new RegExp(mensajes.BOTON_EXPORTAR_CSV));
  assert.doesNotMatch(html, /filtroExtra/);
  const urlExportar = extraerHref(html, mensajes.BOTON_EXPORTAR_CSV);
  assert.match(urlExportar, /^\/reportes\/exportar\?/);
  assert.doesNotMatch(urlExportar, /filtroExtra/);

  const evento = datos
    .listarBitacora()
    .find((registro) => registro.evento === 'REPORTE_GENERADO');
  assert.ok(evento);
  assert.equal(evento.actor, 'personal');
  assert.equal(evento.detalle, 'estados');
  assert.doesNotMatch(evento.detalle, /Ingreso|filtroExtra/);
});

test('volumen muestra períodos mensuales y diarios desde el formulario', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  const { formulario } = await formularioReportes(cliente);
  const respuestaMensual = await enviarFormulario(cliente, formulario, {
    tipo: 'volumen',
  });
  const htmlMensual = await respuestaMensual.text();
  assert.equal(respuestaMensual.status, 200);
  assert.match(htmlMensual, /2026-01<\/td>\s*<td>1<\/td>/);
  assert.match(htmlMensual, /2026-02<\/td>\s*<td>3<\/td>/);
  assert.match(htmlMensual, /2026-03<\/td>\s*<td>2<\/td>/);
  assert.match(htmlMensual, /name="agrupacion"/);

  const formularioVolumen = extraerFormulario(htmlMensual, [
    'tipo',
    'desde',
    'hasta',
    'programa',
    'tipoSolicitud',
    'agrupacion',
  ]);
  assert.equal(formularioVolumen.valores.tipo, 'volumen');
  const respuestaDiaria = await enviarFormulario(cliente, formularioVolumen, {
    agrupacion: 'dia',
  });
  assert.match(respuestaDiaria.url, /tipo=volumen/);
  assert.match(respuestaDiaria.url, /agrupacion=dia/);
  const htmlDiario = await respuestaDiaria.text();
  assert.equal(respuestaDiaria.status, 200);
  assert.match(htmlDiario, /2026-01-02/);
  assert.match(htmlDiario, /2026-02-20/);
  assert.match(htmlDiario, /2026-03-03/);
  assert.doesNotMatch(htmlDiario, /2026-01<\/td>/);
});

test('tiempos muestra promedio, mínimo y máximo formateados', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const { formulario } = await formularioReportes(cliente);
  const respuesta = await enviarFormulario(cliente, formulario, {
    tipo: 'tiempos',
  });
  const html = await respuesta.text();
  assert.equal(respuesta.status, 200);
  assert.match(html, /9 h 25 min/);
  assert.match(html, /45 min/);
  assert.match(html, /1 d 1 h/);
  assert.match(html, new RegExp(mensajes.BOTON_EXPORTAR_CSV));
});

test('sin coincidencias muestra aviso informativo sin resultados ni exportación', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const { formulario } = await formularioReportes(cliente);
  const respuesta = await enviarFormulario(cliente, formulario, {
    tipo: 'estados',
    programa: '6',
    desde: '2026-01-02',
    hasta: '2026-02-20',
  });
  const html = await respuesta.text();
  assert.equal(respuesta.status, 200);
  assert.match(html, new RegExp(mensajes.SIN_DATOS_REPORTE));
  assert.match(html, /id="sin-datos-reporte"[^>]*role="status"/);
  assert.doesNotMatch(html, /<table\b/);
  assert.doesNotMatch(html, new RegExp(mensajes.BOTON_EXPORTAR_CSV));
  assert.match(html, /value="2026-01-02"/);
  assert.match(html, /value="2026-02-20"/);
  assert.match(html, /value="6" selected/);
  assert.equal(extraerHref(html, mensajes.BOTON_LIMPIAR_FILTROS), '/reportes');
});

test('fechas invertidas y tipo inválido muestran alertas accesibles y conservan entradas', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  const { formulario } = await formularioReportes(cliente);

  const fechas = await enviarFormulario(cliente, formulario, {
    tipo: 'estados',
    desde: '2026-03-03',
    hasta: '2026-01-02',
  });
  const htmlFechas = await fechas.text();
  assert.match(htmlFechas, new RegExp(mensajes.FECHAS_INVALIDAS));
  assert.match(htmlFechas, /id="alerta-reportes"[^>]*role="alert"/);
  assert.match(
    htmlFechas,
    /name="desde"[^>]*value="2026-03-03"[^>]*aria-invalid="true"[^>]*aria-describedby="ayuda-desde alerta-reportes"/
  );
  assert.match(
    htmlFechas,
    /name="hasta"[^>]*value="2026-01-02"[^>]*aria-invalid="true"[^>]*aria-describedby="ayuda-hasta alerta-reportes"/
  );

  const tipoInvalido = await enviarFormulario(cliente, formulario, {
    tipo: 'desconocido',
  });
  const htmlTipo = await tipoInvalido.text();
  assert.match(htmlTipo, new RegExp(mensajes.REPORTE_TIPO_INVALIDO));
  assert.match(htmlTipo, /option value="desconocido" selected/);
  assert.match(htmlTipo, /Limpiar filtros/);

  const filtroInvalido = await enviarFormulario(cliente, formulario, {
    tipo: 'estados',
    programa: '999',
  });
  const htmlFiltro = await filtroInvalido.text();
  assert.match(htmlFiltro, new RegExp(mensajes.FILTRO_INVALIDO));
  assert.match(htmlFiltro, /id="alerta-reportes"[^>]*role="alert"/);
  assert.match(htmlFiltro, /option value="999" selected/);
});

test('la exportación responde con CSV, BOM, cabeceras seguras y bitácora sin filtros', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  const { formulario } = await formularioReportes(cliente);
  const pagina = await enviarFormulario(cliente, formulario, {
    tipo: 'estados',
    tipoSolicitud: 'Ingreso',
  });
  const urlExportar = extraerHref(
    await pagina.text(),
    mensajes.BOTON_EXPORTAR_CSV
  );
  const respuesta = await cliente(urlExportar);
  assert.equal(respuesta.status, 200);
  assert.match(
    respuesta.headers.get('content-type'),
    /text\/csv;\s*charset=utf-8/i
  );
  assert.match(
    respuesta.headers.get('content-disposition'),
    /^attachment;\s*filename="reporte-estados-\d{8}\.csv"$/i
  );
  assert.match(respuesta.headers.get('cache-control'), /no-store/i);
  const bytes = Buffer.from(await respuesta.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const contenido = bytes.toString('utf8');
  assert.ok(contenido.includes(';'));
  assert.ok(contenido.includes('\r\n'));
  assert.doesNotMatch(
    contenido,
    /Ana|Torres|Luis|Caicedo|Juan|Pérez|1\.098\.111\.222|1\.113\.456\.789|@correo\.com|@unpa\.edu\.co/i
  );

  const eventos = datos.listarBitacora();
  const generado = eventos.find(
    (registro) => registro.evento === 'REPORTE_GENERADO'
  );
  const exportado = eventos.find(
    (registro) => registro.evento === 'REPORTE_EXPORTADO'
  );
  assert.equal(generado.detalle, 'estados');
  assert.equal(exportado.detalle, 'estados CSV');
  assert.equal(generado.actor, 'admin');
  assert.equal(exportado.actor, 'admin');
  assert.doesNotMatch(
    `${generado.detalle} ${exportado.detalle}`,
    /Ingreso|programa|2026|desde/i
  );
});

test('exportar sin datos o con estudiante nunca descarga CSV', async () => {
  const clientePersonal = crearCliente();
  await iniciarSesion(
    clientePersonal,
    'personal',
    'Personal#2026a'
  );
  const sinDatos = await clientePersonal(
    '/reportes/exportar?tipo=estados&programa=6'
  );
  const htmlSinDatos = await sinDatos.text();
  assert.equal(sinDatos.status, 200);
  assert.doesNotMatch(
    sinDatos.headers.get('content-type') || '',
    /text\/csv/i
  );
  assert.match(htmlSinDatos, new RegExp(mensajes.SIN_DATOS_REPORTE));
  assert.doesNotMatch(htmlSinDatos, /<table\b/);
  assert.doesNotMatch(htmlSinDatos, new RegExp(mensajes.BOTON_EXPORTAR_CSV));

  const estudianteCliente = crearCliente();
  await iniciarSesion(
    estudianteCliente,
    'estudiante',
    'Estudiante#2026a'
  );
  const denegado = await estudianteCliente(
    '/reportes/exportar?tipo=estados'
  );
  assert.equal(denegado.status, 403);
  assert.doesNotMatch(
    denegado.headers.get('content-type') || '',
    /text\/csv/i
  );
  assert.match(await denegado.text(), new RegExp(mensajes.ACCESO_DENEGADO));
});

test('el panel de personal y administrador incluye Reportes', async () => {
  for (const [usuario, password] of [
    ['personal', 'Personal#2026a'],
    ['admin', 'Admin#2026a'],
  ]) {
    const cliente = crearCliente();
    await iniciarSesion(cliente, usuario, password);
    const respuesta = await cliente('/panel-administrativo');
    const html = await respuesta.text();
    assert.equal(respuesta.status, 200);
    assert.equal(
      extraerHref(html, mensajes.TARJETA_REPORTES),
      '/reportes'
    );
  }
});
