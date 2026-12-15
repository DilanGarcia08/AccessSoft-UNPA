const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { once } = require('node:events');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte8b-')
);
const directorioTrabajoAnterior = process.cwd();
const variablesAnteriores = {
  DATA_PATH: process.env.DATA_PATH,
  SESSION_SECRET: process.env.SESSION_SECRET,
  NODE_ENV: process.env.NODE_ENV,
  DEMO_MOSTRAR_PASSWORD: process.env.DEMO_MOSTRAR_PASSWORD,
};
const rutaDatos = path.join(directorioTemporal, 'datos.json');
process.env.DATA_PATH = rutaDatos;
process.env.SESSION_SECRET = 'clave-de-prueba-sesion-parte8b';
process.env.NODE_ENV = 'test';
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
const solicitudIngreso = require('../src/services/solicitud-ingreso.service');
const solicitudCuenta = require('../src/services/solicitud.service');
const server = app.listen(0);
const servidorListo = once(server, 'listening');
let urlBase;
let radicadosBase;

// RF2.3 y RN-03: prepara usuarios de prueba con credenciales hasheadas.
function crearUsuario(usuario, password, rol, numeroDocumento = null) {
  return datos.guardarUsuario({
    usuario,
    password_hash: credenciales.hashear(password),
    rol,
    numero_documento: numeroDocumento,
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

// D4B-2 y D4B-3: prepara solicitudes de tipo Cuenta e Ingreso.
function prepararDatos() {
  datos.inicializarDatos(seed);
  reglas.MOSTRAR_PASSWORD_DEMO = true;
  crearUsuario('personal', 'Personal#2026a', 'personal');
  crearUsuario('admin', 'Admin#2026a', 'administrador');
  crearUsuario('estudiante', 'Estudiante#2026a', 'estudiante');

  const juan = seed.estudiantes[0];
  const resultadoJuan = solicitudCuenta.solicitarCuenta({
    tipoDocumento: juan.tipo_documento,
    numeroDocumento: juan.numero_documento,
    nombres: 'Juan Pérez',
    programa: String(juan.programa_id),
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
  radicadosBase = {
    juan: resultadoJuan.radicado,
    ana: resultadoAna.radicado,
  };
}

// D4B-5: conserva la cookie de sesión entre solicitudes HTTP.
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

// D4B-4 y D4B-6: obtiene action, method, nombres y opciones desde el HTML.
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
    .map(([, atributosCampo]) => atributosCampo.match(/\bname="([^"]+)"/i)?.[1])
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
  const opciones = {};
  for (const [, atributosSelect, contenidoSelect] of contenido.matchAll(
    /<select\b([^>]*)>([\s\S]*?)<\/select>/gi
  )) {
    const nombre = atributosSelect.match(/\bname="([^"]+)"/i)?.[1];
    if (!nombre) {
      continue;
    }
    opciones[nombre] = [...contenidoSelect.matchAll(/<option\b([^>]*)>/gi)].map(
      ([, atributosOpcion]) => ({
        valor: atributosOpcion.match(/\bvalue="([^"]*)"/i)?.[1] || '',
        seleccionado: /\bselected(?:\s|>)/i.test(atributosOpcion),
      })
    );
    const seleccionada = opciones[nombre].find((opcion) => opcion.seleccionado);
    valores[nombre] = seleccionada?.valor || '';
  }
  assert.ok(action, 'El formulario debe indicar su acción.');
  assert.ok(method, 'El formulario debe indicar su método.');
  return { action, method, campos, valores, opciones };
}

// D4B-4 y D4B-6: envía los campos descubiertos en el formulario renderizado.
function enviarFormulario(cliente, formulario, valores = {}) {
  const parametros = new URLSearchParams();
  for (const nombre of new Set(formulario.campos)) {
    parametros.set(
      nombre,
      Object.hasOwn(valores, nombre)
        ? String(valores[nombre])
        : formulario.valores[nombre] || ''
    );
  }

  if (formulario.method.toLowerCase() === 'get') {
    const separador = formulario.action.includes('?') ? '&' : '?';
    return cliente(`${formulario.action}${separador}${parametros}`, {
      method: 'GET',
    });
  }
  return cliente(formulario.action, {
    method: formulario.method.toUpperCase(),
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: parametros.toString(),
  });
}

// D4B-10 y D4A-13: obtiene un enlace por su texto visible.
function extraerHrefPorTexto(html, texto) {
  const enlace = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].find(
    ([, , contenido]) =>
      contenido.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim() === texto
  );
  assert.ok(enlace, `No se encontró el enlace "${texto}".`);
  const href = enlace[1].match(/\bhref="([^"]+)"/i)?.[1];
  assert.ok(href, `El enlace "${texto}" debe tener href.`);
  return href.replace(/&amp;/g, '&');
}

// RF2.3: inicia sesión a través del formulario real.
async function iniciarSesion(cliente, usuario, password) {
  const pagina = await cliente('/iniciar-sesion');
  const formulario = extraerFormulario(await pagina.text(), [
    'usuario',
    'password',
  ]);
  return enviarFormulario(cliente, formulario, { usuario, password });
}

test.before(async () => {
  await servidorListo;
  urlBase = `http://localhost:${server.address().port}`;
});
test.beforeEach(prepararDatos);

// D4B-5: cierra el servidor y limpia solo el directorio temporal de esta suite.
test.after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  process.chdir(directorioTrabajoAnterior);
  fs.rmSync(directorioTemporal, { recursive: true, force: true });

  for (const [nombre, valor] of Object.entries(variablesAnteriores)) {
    if (valor === undefined) {
      delete process.env[nombre];
    } else {
      process.env[nombre] = valor;
    }
  }
});

test('auditoría permite al administrador, deniega otros roles y requiere sesión', async () => {
  const clienteAdmin = crearCliente();
  await iniciarSesion(clienteAdmin, 'admin', 'Admin#2026a');
  const auditoriaAdmin = await clienteAdmin('/auditoria');
  const htmlAdmin = await auditoriaAdmin.text();
  assert.equal(auditoriaAdmin.status, 200);
  assert.match(htmlAdmin, /<table\b/);

  const clientePersonal = crearCliente();
  await iniciarSesion(clientePersonal, 'personal', 'Personal#2026a');
  const auditoriaPersonal = await clientePersonal('/auditoria');
  assert.equal(auditoriaPersonal.status, 403);
  assert.match(await auditoriaPersonal.text(), new RegExp(mensajes.ACCESO_DENEGADO));

  const clienteEstudiante = crearCliente();
  await iniciarSesion(clienteEstudiante, 'estudiante', 'Estudiante#2026a');
  const auditoriaEstudiante = await clienteEstudiante('/auditoria');
  assert.equal(auditoriaEstudiante.status, 403);
  assert.match(
    await auditoriaEstudiante.text(),
    new RegExp(mensajes.ACCESO_DENEGADO)
  );

  const clienteAnonimo = crearCliente();
  const auditoriaAnonima = await clienteAnonimo('/auditoria');
  assert.equal(auditoriaAnonima.status, 302);
  assert.equal(auditoriaAnonima.headers.get('location'), '/iniciar-sesion');
});

test('el filtro de evento se envía con el formulario GET leído del HTML', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  const pagina = await cliente('/auditoria');
  const html = await pagina.text();
  const formulario = extraerFormulario(html, [
    'desde',
    'hasta',
    'evento',
    'actor',
    'texto',
  ]);
  assert.equal(formulario.action, '/auditoria');
  assert.equal(formulario.method.toLowerCase(), 'get');
  const evento = formulario.opciones.evento.find(
    (opcion) => opcion.valor === 'INGRESO_REGISTRADO'
  );
  assert.ok(evento, 'El formulario debe incluir eventos disponibles.');

  const respuesta = await enviarFormulario(cliente, formulario, {
    evento: evento.valor,
  });
  const htmlFiltrado = await respuesta.text();
  assert.equal(respuesta.status, 200);
  assert.match(htmlFiltrado, /INGRESO_REGISTRADO/);
  const cuerpoTabla = htmlFiltrado.match(/<tbody>([\s\S]*?)<\/tbody>/i)?.[1];
  assert.ok(cuerpoTabla);
  assert.doesNotMatch(cuerpoTabla, /SOLICITUD_REGISTRADA/);
});

test('fechas invertidas muestran alerta accesible y conservan los valores', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  const pagina = await cliente('/auditoria');
  const formulario = extraerFormulario(await pagina.text(), [
    'desde',
    'hasta',
    'evento',
    'actor',
    'texto',
  ]);
  const respuesta = await enviarFormulario(cliente, formulario, {
    desde: '2026-12-10',
    hasta: '2026-12-01',
  });
  const html = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.match(html, new RegExp(mensajes.FECHAS_INVALIDAS));
  assert.match(html, /role="alert"/);
  const campoDesde = html.match(/<input\s+id="desde"[\s\S]*?>/i)?.[0];
  const campoHasta = html.match(/<input\s+id="hasta"[\s\S]*?>/i)?.[0];
  assert.match(campoDesde, /value="2026-12-10"/);
  assert.match(campoDesde, /aria-invalid="true"/);
  assert.match(campoDesde, /aria-describedby="ayuda-desde alerta-filtros"/);
  assert.match(campoHasta, /value="2026-12-01"/);
  assert.match(campoHasta, /aria-invalid="true"/);
  assert.match(campoHasta, /aria-describedby="ayuda-hasta alerta-filtros"/);
});

test('auditoría sin coincidencias presenta estado informativo, sin tabla y con limpieza', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  const pagina = await cliente('/auditoria');
  const formulario = extraerFormulario(await pagina.text(), [
    'desde',
    'hasta',
    'evento',
    'actor',
    'texto',
  ]);
  const respuesta = await enviarFormulario(cliente, formulario, {
    actor: 'usuario-inexistente',
  });
  const html = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.match(html, new RegExp(mensajes.SIN_REGISTROS_AUDITORIA));
  assert.match(html, /role="status"/);
  assert.doesNotMatch(html, /<table\b/);
  assert.match(html, /value="usuario-inexistente"/);
  assert.equal(
    extraerHrefPorTexto(html, mensajes.BOTON_LIMPIAR_FILTROS),
    '/auditoria'
  );
});

test('paginación de auditoría conserva filtros y sirve la segunda página', async () => {
  for (let indice = 1; indice <= 25; indice += 1) {
    datos.agregarBitacora(`PAGINA_${indice}`, 'auditor', `registro ${indice}`);
  }
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  const paginaInicial = await cliente('/auditoria');
  const formulario = extraerFormulario(await paginaInicial.text(), [
    'desde',
    'hasta',
    'evento',
    'actor',
    'texto',
  ]);
  const respuestaPrimera = await enviarFormulario(cliente, formulario, {
    actor: 'auditor',
  });
  const htmlPrimera = await respuestaPrimera.text();
  assert.match(htmlPrimera, /Mostrando 1–20 de 25/);
  const hrefSegunda = extraerHrefPorTexto(htmlPrimera, '2');
  const urlSegunda = new URL(hrefSegunda, urlBase);
  assert.equal(urlSegunda.searchParams.get('actor'), 'auditor');
  assert.equal(urlSegunda.searchParams.get('pagina'), '2');

  const respuestaSegunda = await cliente(
    `${urlSegunda.pathname}${urlSegunda.search}`
  );
  const htmlSegunda = await respuestaSegunda.text();
  assert.equal(respuestaSegunda.status, 200);
  assert.match(htmlSegunda, /aria-current="page">2</);
  assert.match(htmlSegunda, /Mostrando 21–25 de 25/);
  assert.equal(urlSegunda.searchParams.get('actor'), 'auditor');
});

test('abrir auditoría registra AUDITORIA_CONSULTADA después de leer y no expone secretos', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  const antes = datos.listarBitacora().filter(
    (registro) => registro.evento === 'AUDITORIA_CONSULTADA'
  ).length;
  const respuesta = await cliente('/auditoria');
  const html = await respuesta.text();
  const despues = datos.listarBitacora().filter(
    (registro) => registro.evento === 'AUDITORIA_CONSULTADA'
  );
  const temporal = datos
    .obtenerDatos()
    .correos.find((correo) => correo.destinatario === 'jperez@unpa.edu.co')
    .cuerpo.match(/Contraseña temporal: (.+)/)?.[1];

  assert.equal(respuesta.status, 200);
  assert.equal(despues.length, antes + 1);
  assert.equal(despues.at(-1).actor, 'admin');
  assert.equal(despues.at(-1).detalle, 'consulta');
  assert.equal(html.includes(datos.buscarUsuario('admin').password_hash), false);
  assert.doesNotMatch(html, /Admin#2026a/);
  assert.ok(temporal);
  assert.doesNotMatch(html, new RegExp(temporal));
  assert.doesNotMatch(html, /@/);
});

test('consulta masiva permite personal y administrador y deniega estudiante y anónimo', async () => {
  const clientePersonal = crearCliente();
  await iniciarSesion(clientePersonal, 'personal', 'Personal#2026a');
  const respuestaPersonal = await clientePersonal('/consulta-solicitudes');
  assert.equal(respuestaPersonal.status, 200);
  assert.match(await respuestaPersonal.text(), /<table\b/);

  const clienteAdmin = crearCliente();
  await iniciarSesion(clienteAdmin, 'admin', 'Admin#2026a');
  const respuestaAdmin = await clienteAdmin('/consulta-solicitudes');
  assert.equal(respuestaAdmin.status, 200);

  const clienteEstudiante = crearCliente();
  await iniciarSesion(clienteEstudiante, 'estudiante', 'Estudiante#2026a');
  const respuestaEstudiante = await clienteEstudiante('/consulta-solicitudes');
  assert.equal(respuestaEstudiante.status, 403);

  const clienteAnonimo = crearCliente();
  const respuestaAnonima = await clienteAnonimo('/consulta-solicitudes');
  assert.equal(respuestaAnonima.status, 302);
  assert.equal(respuestaAnonima.headers.get('location'), '/iniciar-sesion');
});

test('la consulta filtra y enlaza solo ingresos con retorno a los mismos filtros', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const pagina = await cliente('/consulta-solicitudes');
  const htmlInicial = await pagina.text();
  const formulario = extraerFormulario(htmlInicial, [
    'desde',
    'hasta',
    'estado',
    'tipo',
    'programa',
    'texto',
  ]);
  assert.equal(formulario.action, '/consulta-solicitudes');
  assert.equal(formulario.method.toLowerCase(), 'get');
  const programa = formulario.opciones.programa.find(
    (opcion) => opcion.valor === String(seed.programas[0].id)
  );
  assert.ok(programa);

  const respuesta = await enviarFormulario(cliente, formulario, {
    estado: mensajes.ESTADO_EN_VALIDACION,
    tipo: mensajes.TIPO_INGRESO,
    programa: programa.valor,
    texto: 'Ana Lucía',
  });
  const htmlFiltrado = await respuesta.text();
  assert.equal(respuesta.status, 200);
  assert.match(htmlFiltrado, /Ana Lucía Torres Rivas/);
  assert.doesNotMatch(htmlFiltrado, /Juan Pérez/);
  assert.match(htmlFiltrado, /aria-label="Ver detalle de la solicitud SOL-/);
  assert.doesNotMatch(htmlFiltrado, /atorres@correo\.com|password_hash|observaciones/i);

  const hrefDetalle = extraerHrefPorTexto(
    htmlFiltrado,
    mensajes.BOTON_VER_DETALLE
  );
  const urlDetalle = new URL(hrefDetalle, urlBase);
  assert.equal(urlDetalle.searchParams.get('origen'), 'consulta');
  assert.equal(
    urlDetalle.searchParams.get('estado'),
    mensajes.ESTADO_EN_VALIDACION
  );
  assert.equal(urlDetalle.searchParams.get('tipo'), mensajes.TIPO_INGRESO);
  assert.equal(urlDetalle.searchParams.get('programa'), programa.valor);
  assert.equal(urlDetalle.searchParams.get('texto'), 'Ana Lucía');

  const detalle = await cliente(`${urlDetalle.pathname}${urlDetalle.search}`);
  const htmlDetalle = await detalle.text();
  const rutaRegreso = extraerHrefPorTexto(
    htmlDetalle,
    mensajes.BOTON_VOLVER_LISTA_GESTION
  );
  assert.equal(
    rutaRegreso,
    '/consulta-solicitudes?estado=En+validaci%C3%B3n&tipo=Ingreso&programa=1&texto=Ana+Luc%C3%ADa'
  );
  assert.equal(
    extraerHrefPorTexto(htmlDetalle, mensajes.BOTON_CANCELAR_GESTION),
    rutaRegreso
  );
});

test('consulta masiva filtra por documento y las solicitudes Cuenta no tienen acción', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const pagina = await cliente('/consulta-solicitudes');
  const html = await pagina.text();
  const tbody = html.match(/<tbody>([\s\S]*?)<\/tbody>/i)?.[1];
  assert.ok(tbody);
  const filas = [...tbody.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(
    ([, contenido]) => contenido
  );
  const filaJuan = filas.find((fila) => fila.includes(radicadosBase.juan));
  const filaAna = filas.find((fila) => fila.includes(radicadosBase.ana));
  assert.ok(filaJuan);
  assert.ok(filaAna);
  assert.doesNotMatch(filaJuan, /href=/);
  assert.match(filaAna, /Ver detalle/);

  const formulario = extraerFormulario(html, [
    'desde',
    'hasta',
    'estado',
    'tipo',
    'programa',
    'texto',
  ]);
  const documento = await enviarFormulario(cliente, formulario, {
    texto: '1 098 111 222',
  });
  assert.match(await documento.text(), /Ana Lucía Torres Rivas/);
});

test('la consulta sin resultados conserva filtros y muestra el estado informativo', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const pagina = await cliente('/consulta-solicitudes');
  const formulario = extraerFormulario(await pagina.text(), [
    'desde',
    'hasta',
    'estado',
    'tipo',
    'programa',
    'texto',
  ]);
  const respuesta = await enviarFormulario(cliente, formulario, {
    texto: 'persona-no-existe',
  });
  const html = await respuesta.text();
  assert.match(html, new RegExp(mensajes.SIN_RESULTADOS_CONSULTA));
  assert.match(html, /role="status"/);
  assert.doesNotMatch(html, /<table\b/);
  assert.match(html, /value="persona-no-existe"/);
  assert.equal(
    extraerHrefPorTexto(html, mensajes.BOTON_LIMPIAR_FILTROS),
    '/consulta-solicitudes'
  );
});

test('el origen de retorno manipulado nunca crea enlaces externos', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const rutaDetalle = `/gestion-solicitudes/${encodeURIComponent(radicadosBase.ana)}`;
  const respuestaConsulta = await cliente(
    `${rutaDetalle}?origen=consulta&texto=Ana&url=https%3A%2F%2Fejemplo.invalid`
  );
  const htmlConsulta = await respuestaConsulta.text();
  const regresoConsulta = extraerHrefPorTexto(
    htmlConsulta,
    mensajes.BOTON_VOLVER_LISTA_GESTION
  );
  assert.match(regresoConsulta, /^\/consulta-solicitudes\?/);
  assert.doesNotMatch(regresoConsulta, /ejemplo\.invalid|url=/);

  const respuestaManipulada = await cliente(
    `${rutaDetalle}?origen=https%3A%2F%2Fejemplo.invalid`
  );
  const htmlManipulado = await respuestaManipulada.text();
  const regresoGestion = extraerHrefPorTexto(
    htmlManipulado,
    mensajes.BOTON_VOLVER_LISTA_GESTION
  );
  assert.match(regresoGestion, /^\/gestion-solicitudes\?/);
  assert.doesNotMatch(regresoGestion, /https?:|ejemplo\.invalid/);
});

test('el panel enlaza a CU_011 solo para administrador y a CU_008 para ambos roles', async () => {
  const clientePersonal = crearCliente();
  await iniciarSesion(clientePersonal, 'personal', 'Personal#2026a');
  const respuestaPersonal = await clientePersonal('/panel-administrativo');
  const htmlPersonal = await respuestaPersonal.text();
  assert.equal(respuestaPersonal.status, 200);
  assert.equal(
    extraerHrefPorTexto(htmlPersonal, mensajes.TARJETA_CONSULTA_MASIVA),
    '/consulta-solicitudes'
  );
  assert.doesNotMatch(htmlPersonal, new RegExp(mensajes.TARJETA_AUDITORIA));
  assert.doesNotMatch(htmlPersonal, new RegExp(mensajes.TARJETA_PARAMETROS));
  assert.equal(
    extraerHrefPorTexto(htmlPersonal, mensajes.TARJETA_REPORTES),
    '/reportes'
  );

  const clienteAdmin = crearCliente();
  await iniciarSesion(clienteAdmin, 'admin', 'Admin#2026a');
  const respuestaAdmin = await clienteAdmin('/panel-administrativo');
  const htmlAdmin = await respuestaAdmin.text();
  assert.equal(
    extraerHrefPorTexto(htmlAdmin, mensajes.TARJETA_AUDITORIA),
    '/auditoria'
  );
  assert.equal(
    extraerHrefPorTexto(htmlAdmin, mensajes.TARJETA_CONSULTA_MASIVA),
    '/consulta-solicitudes'
  );
  assert.equal(
    extraerHrefPorTexto(htmlAdmin, mensajes.TARJETA_PARAMETROS),
    '/parametros'
  );
  assert.equal(
    extraerHrefPorTexto(htmlAdmin, mensajes.TARJETA_REPORTES),
    '/reportes'
  );
});
