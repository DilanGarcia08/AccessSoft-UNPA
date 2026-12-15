const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { once } = require('node:events');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte7b-')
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
process.env.SESSION_SECRET = 'clave-de-prueba-sesion-parte7b';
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
const gestionSolicitudes = require('../src/services/gestion-solicitudes.service');
const server = app.listen(0);
const servidorListo = once(server, 'listening');
let urlBase;

// RF2.3 y RN-03: prepara usuarios de prueba con credenciales hasheadas.
function crearUsuario(usuario, password, opciones = {}) {
  return datos.guardarUsuario({
    usuario,
    password_hash: credenciales.hashear(password),
    rol: opciones.rol || 'estudiante',
    numero_documento: opciones.numeroDocumento || null,
    estado: 'Activo',
    debe_cambiar_password: opciones.debeCambiarPassword ? 1 : 0,
    password_temporal_vence: opciones.debeCambiarPassword
      ? new Date(Date.now() + 60 * 60 * 1000).toISOString()
      : null,
    intentos_fallidos: opciones.intentosFallidos || 0,
    bloqueado_hasta: opciones.bloqueadoHasta || null,
    bloqueos_hoy: opciones.bloqueosHoy || 0,
    fecha_bloqueos: null,
    bloqueo_manual: opciones.bloqueoManual ? 1 : 0,
  });
}

// RF5.3 y D4A-1: crea datos limpios y cuentas para cada prueba HTTP.
function prepararDatos() {
  datos.inicializarDatos(seed);
  reglas.MOSTRAR_PASSWORD_DEMO = true;
  crearUsuario('personal', 'Personal#2026a', { rol: 'personal' });
  crearUsuario('admin', 'Admin#2026a', { rol: 'administrador' });
  crearUsuario('estudiante', 'Estudiante#2026a');
}

// RF3.1 y D4A-2: registra una solicitud de ingreso completa para Ana.
function solicitarAna() {
  const ana = seed.aspirantes[0];
  return solicitudIngreso.solicitarIngreso({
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
}

// RF2.3: conserva la cookie entre peticiones para simular una sesión.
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

// RF5.5 y D4A-9: extrae action, method y campos de un formulario renderizado.
function extraerFormulario(html, nombresRequeridos) {
  const formularios = [...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)];
  const formulario = formularios.find(([, , contenido]) => {
    const campos = [...contenido.matchAll(/<(?:input|select|textarea)\b([^>]*)>/gi)]
      .map(([, atributos]) => atributos.match(/\bname="([^"]+)"/i)?.[1])
      .filter(Boolean);
    return nombresRequeridos.every((nombre) => campos.includes(nombre));
  });
  assert.ok(formulario, `No se encontró un formulario con: ${nombresRequeridos.join(', ')}`);

  const [, atributos, contenido] = formulario;
  const action = atributos.match(/\baction="([^"]*)"/i)?.[1];
  const method = atributos.match(/\bmethod="([^"]*)"/i)?.[1];
  const campos = [...contenido.matchAll(/<(?:input|select|textarea)\b([^>]*)>/gi)]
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
  assert.ok(action, 'El formulario debe indicar su acción.');
  assert.ok(method, 'El formulario debe indicar su método.');
  return { action, method, campos, valores };
}

// RF5.5 y D4A-9: envía los campos descubiertos en el formulario HTML.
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

// RNF-ACC-01 y D4A-13: obtiene el destino de un enlace visible del HTML.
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

// RF2.3: inicia sesión usando action, method y campos del formulario real.
async function iniciarSesion(cliente, usuario, password) {
  const pagina = await cliente('/iniciar-sesion');
  const formulario = extraerFormulario(await pagina.text(), ['usuario', 'password']);
  return enviarFormulario(cliente, formulario, { usuario, password });
}

test.before(async () => {
  await servidorListo;
  urlBase = `http://localhost:${server.address().port}`;
});
test.beforeEach(prepararDatos);

// RF5.3: cierra el servidor y limpia solo el directorio temporal de esta suite.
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

test('personal y administrador ven tarjetas según su rol y el personal llega a su panel', async () => {
  const clientePersonal = crearCliente();
  const loginPersonal = await iniciarSesion(
    clientePersonal,
    'personal',
    'Personal#2026a'
  );
  assert.equal(loginPersonal.status, 303);
  assert.equal(loginPersonal.headers.get('location'), '/panel-administrativo');
  const panelPersonal = await clientePersonal('/panel-administrativo');
  const htmlPersonal = await panelPersonal.text();
  assert.equal(panelPersonal.status, 200);
  assert.match(htmlPersonal, /Gestionar solicitudes/);
  assert.doesNotMatch(htmlPersonal, /Cuentas bloqueadas/);
  assert.doesNotMatch(htmlPersonal, new RegExp(mensajes.TARJETA_PARAMETROS));
  assert.equal(
    (await clientePersonal('/panel')).headers.get('location'),
    '/panel-administrativo'
  );
  assert.equal(
    extraerHrefPorTexto(htmlPersonal, mensajes.TARJETA_CONSULTA_MASIVA),
    '/consulta-solicitudes'
  );
  assert.doesNotMatch(htmlPersonal, new RegExp(mensajes.TARJETA_AUDITORIA));
  assert.equal(
    extraerHrefPorTexto(htmlPersonal, mensajes.TARJETA_REPORTES),
    '/reportes'
  );

  const clienteAdmin = crearCliente();
  await iniciarSesion(clienteAdmin, 'admin', 'Admin#2026a');
  const panelAdmin = await clienteAdmin('/panel-administrativo');
  const htmlAdmin = await panelAdmin.text();
  assert.match(htmlAdmin, /Cuentas bloqueadas/);
  assert.equal(
    extraerHrefPorTexto(htmlAdmin, mensajes.TARJETA_PARAMETROS),
    '/parametros'
  );
  assert.equal(
    extraerHrefPorTexto(htmlAdmin, mensajes.TARJETA_AUDITORIA),
    '/auditoria'
  );
  assert.equal(
    extraerHrefPorTexto(htmlAdmin, mensajes.TARJETA_CONSULTA_MASIVA),
    '/consulta-solicitudes'
  );
  assert.equal(
    extraerHrefPorTexto(htmlAdmin, mensajes.TARJETA_REPORTES),
    '/reportes'
  );
});

test('las rutas protegidas redirigen sin sesión y responden 403 a roles no autorizados', async () => {
  const clienteSinSesion = crearCliente();
  for (const ruta of ['/gestion-solicitudes', '/cuentas-bloqueadas']) {
    const respuesta = await clienteSinSesion(ruta);
    assert.equal(respuesta.status, 302);
    assert.equal(respuesta.headers.get('location'), '/iniciar-sesion');
  }

  const clienteEstudiante = crearCliente();
  await iniciarSesion(clienteEstudiante, 'estudiante', 'Estudiante#2026a');
  for (const ruta of ['/gestion-solicitudes', '/cuentas-bloqueadas']) {
    const respuesta = await clienteEstudiante(ruta);
    assert.equal(respuesta.status, 403);
    assert.match(await respuesta.text(), new RegExp(mensajes.ACCESO_DENEGADO));
  }

  const clientePersonal = crearCliente();
  await iniciarSesion(clientePersonal, 'personal', 'Personal#2026a');
  const respuesta = await clientePersonal('/cuentas-bloqueadas');
  assert.equal(respuesta.status, 403);
  assert.match(await respuesta.text(), new RegExp(mensajes.BOTON_VOLVER_PANEL));
});

test('las pantallas administrativas enlazan al panel o conservan el filtro de lista', async () => {
  const solicitud = solicitarAna();
  const clientePersonal = crearCliente();
  await iniciarSesion(clientePersonal, 'personal', 'Personal#2026a');

  const bandeja = await clientePersonal('/gestion-solicitudes?estado=Todas');
  const htmlBandeja = await bandeja.text();
  assert.equal(
    extraerHrefPorTexto(htmlBandeja, mensajes.BOTON_VOLVER_PANEL_ADMIN),
    '/panel-administrativo'
  );
  const hrefDetalle = extraerHrefPorTexto(htmlBandeja, mensajes.BOTON_REVISAR);
  assert.match(hrefDetalle, /\?estado=Todas$/);
  const detalle = await clientePersonal(hrefDetalle);
  const htmlDetalle = await detalle.text();
  const hrefLista = extraerHrefPorTexto(
    htmlDetalle,
    mensajes.BOTON_VOLVER_LISTA_GESTION
  );
  assert.equal(hrefLista, '/gestion-solicitudes?estado=Todas');
  assert.equal(
    extraerHrefPorTexto(htmlDetalle, mensajes.BOTON_CANCELAR_GESTION),
    hrefLista
  );
  const listaRetorno = await clientePersonal(hrefLista);
  assert.match(
    await listaRetorno.text(),
    /<option value="Todas" selected/
  );

  const formularioDecision = extraerFormulario(htmlDetalle, [
    'decision',
    'observaciones',
  ]);
  const decision = await enviarFormulario(
    clientePersonal,
    formularioDecision,
    { decision: 'aprobar', observaciones: '' }
  );
  const resultado = await clientePersonal(decision.headers.get('location'));
  const htmlResultado = await resultado.text();
  assert.equal(
    extraerHrefPorTexto(htmlResultado, mensajes.BOTON_VOLVER_BANDEJA),
    '/gestion-solicitudes'
  );
  assert.equal(
    extraerHrefPorTexto(htmlResultado, mensajes.BOTON_VOLVER_PANEL_ADMIN),
    '/panel-administrativo'
  );

  for (const bloque of ['4B', '4C']) {
    const espera = await clientePersonal(`/espera-bloque/${bloque}`);
    assert.equal(
      extraerHrefPorTexto(
        await espera.text(),
        mensajes.BOTON_VOLVER_PANEL_ADMINISTRATIVO
      ),
      '/panel-administrativo'
    );
  }

  const clienteAdmin = crearCliente();
  await iniciarSesion(clienteAdmin, 'admin', 'Admin#2026a');
  const cuentas = await clienteAdmin('/cuentas-bloqueadas');
  assert.equal(
    extraerHrefPorTexto(
      await cuentas.text(),
      mensajes.BOTON_VOLVER_PANEL_ADMIN
    ),
    '/panel-administrativo'
  );

  const clienteEstudiante = crearCliente();
  await iniciarSesion(clienteEstudiante, 'estudiante', 'Estudiante#2026a');
  const denegado = await clienteEstudiante('/gestion-solicitudes');
  assert.equal(
    extraerHrefPorTexto(
      await denegado.text(),
      mensajes.BOTON_VOLVER_PANEL
    ),
    '/panel'
  );
});

test('la bandeja muestra a Ana, filtra por estado y usa el estado por defecto si es inválido', async () => {
  const solicitud = solicitarAna();
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');

  const pagina = await cliente('/gestion-solicitudes');
  const html = await pagina.text();
  assert.equal(pagina.status, 200);
  assert.match(html, /Ana Lucía Torres Rivas/);
  const formulario = extraerFormulario(html, ['estado']);

  gestionSolicitudes.decidirSolicitud(
    { usuario: 'personal', rol: 'personal' },
    solicitud.radicado,
    'pendiente',
    'Falta información'
  );
  const filtro = await enviarFormulario(cliente, formulario, {
    estado: mensajes.ESTADO_PENDIENTE,
  });
  const htmlPendiente = await filtro.text();
  assert.equal(filtro.status, 200);
  assert.match(htmlPendiente, /Ana Lucía Torres Rivas/);

  const invalido = await cliente('/gestion-solicitudes?estado=otro');
  assert.equal(invalido.status, 200);
  assert.match(await invalido.text(), /<option value="En validación" selected/);
});

test('el detalle presenta al aspirante y conserva observaciones al devolver un error', async () => {
  const solicitud = solicitarAna();
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const pagina = await cliente(
    `/gestion-solicitudes/${encodeURIComponent(solicitud.radicado)}`
  );
  const html = await pagina.text();
  assert.equal(pagina.status, 200);
  assert.match(html, /Ana Lucía Torres Rivas/);
  assert.match(html, /atorres@correo\.com/);
  assert.match(html, /320/);
  const formulario = extraerFormulario(html, ['decision', 'observaciones']);

  const envio = await enviarFormulario(cliente, formulario, {
    decision: 'rechazar',
    observaciones: '   ',
  });
  assert.equal(envio.status, 303);
  const destinoError = new URL(
    envio.headers.get('location'),
    'http://localhost'
  );
  assert.equal(
    destinoError.pathname,
    `/gestion-solicitudes/${encodeURIComponent(solicitud.radicado)}`
  );
  assert.equal(
    destinoError.searchParams.get('estado'),
    mensajes.ESTADO_EN_VALIDACION
  );
  const paginaError = await cliente(destinoError.pathname + destinoError.search);
  const htmlError = await paginaError.text();
  assert.match(htmlError, new RegExp(mensajes.OBSERVACION_OBLIGATORIA));
  assert.match(htmlError, /aria-invalid="true"[^>]*aria-describedby="ayuda-observaciones alerta-decision"/);
  assert.match(htmlError, /<textarea[^>]*>   <\/textarea>/);
});

test('aprobar redirige al resultado de un solo uso y Ana puede iniciar sesión con la temporal', async () => {
  const solicitud = solicitarAna();
  const clientePersonal = crearCliente();
  await iniciarSesion(clientePersonal, 'personal', 'Personal#2026a');
  const pagina = await clientePersonal(
    `/gestion-solicitudes/${encodeURIComponent(solicitud.radicado)}`
  );
  const formulario = extraerFormulario(await pagina.text(), [
    'decision',
    'observaciones',
  ]);
  const envio = await enviarFormulario(clientePersonal, formulario, {
    decision: 'aprobar',
    observaciones: '',
  });

  assert.equal(envio.status, 303);
  assert.equal(
    envio.headers.get('location'),
    `/gestion-solicitudes/${encodeURIComponent(solicitud.radicado)}/resultado`
  );
  const resultado = await clientePersonal(envio.headers.get('location'));
  const htmlResultado = await resultado.text();
  assert.equal(resultado.status, 200);
  assert.match(htmlResultado, new RegExp(mensajes.SOLICITUD_APROBADA_OK));
  assert.match(htmlResultado, /Solo para el prototipo/);
  assert.match(htmlResultado, /atorres/);
  assert.match(htmlResultado, new RegExp(mensajes.NOTA_CREDENCIALES_GESTION_DEMO));

  const recarga = await clientePersonal(envio.headers.get('location'));
  assert.equal(recarga.status, 302);
  assert.equal(recarga.headers.get('location'), '/gestion-solicitudes');

  const correoCredenciales = datos
    .obtenerDatos()
    .correos.find((correo) => correo.destinatario === 'atorres@correo.com');
  const passwordTemporal = correoCredenciales.cuerpo.match(
    /Contraseña temporal: (.+)/
  )?.[1];
  assert.ok(passwordTemporal);
  const clienteAna = crearCliente();
  const loginAna = await iniciarSesion(
    clienteAna,
    'atorres',
    passwordTemporal
  );
  assert.equal(loginAna.status, 303);
  assert.equal(loginAna.headers.get('location'), '/cambiar-password');
  assert.match(
    await (await clienteAna('/cambiar-password')).text(),
    new RegExp(mensajes.CAMBIO_OBLIGATORIO)
  );
});

test('con la demo apagada el resultado no muestra el usuario ni la contraseña temporal', async () => {
  reglas.MOSTRAR_PASSWORD_DEMO = false;
  const solicitud = solicitarAna();
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const pagina = await cliente(
    `/gestion-solicitudes/${encodeURIComponent(solicitud.radicado)}`
  );
  const formulario = extraerFormulario(await pagina.text(), [
    'decision',
    'observaciones',
  ]);
  const envio = await enviarFormulario(cliente, formulario, {
    decision: 'aprobar',
    observaciones: '',
  });
  const resultado = await cliente(envio.headers.get('location'));
  const html = await resultado.text();

  assert.equal(resultado.status, 200);
  assert.doesNotMatch(html, /Solo para el prototipo/);
  assert.doesNotMatch(html, /atorres/);
  assert.doesNotMatch(html, /Contraseña temporal/);
});

test('una segunda decisión informa que la solicitud ya fue gestionada y los errores de detalle no rompen la app', async () => {
  const solicitud = solicitarAna();
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const rutaDetalle = `/gestion-solicitudes/${encodeURIComponent(solicitud.radicado)}`;
  const detalle = await cliente(rutaDetalle);
  const formulario = extraerFormulario(await detalle.text(), [
    'decision',
    'observaciones',
  ]);
  await enviarFormulario(cliente, formulario, {
    decision: 'rechazar',
    observaciones: 'Documento incompleto',
  });

  const segundoEnvio = await enviarFormulario(cliente, formulario, {
    decision: 'aprobar',
    observaciones: '',
  });
  assert.equal(segundoEnvio.status, 303);
  const respuestaGestionada = await cliente(segundoEnvio.headers.get('location'));
  const htmlGestionada = await respuestaGestionada.text();
  assert.match(htmlGestionada, new RegExp(mensajes.SOLICITUD_YA_GESTIONADA));

  const inexistente = await cliente('/gestion-solicitudes/SOL-2026-9999');
  assert.equal(inexistente.status, 200);
  assert.match(
    await inexistente.text(),
    new RegExp(mensajes.SOLICITUD_NO_ENCONTRADA)
  );

  const solicitudCuentaCreada = solicitudCuentaService();
  const noGestionable = await cliente(
    `/gestion-solicitudes/${encodeURIComponent(solicitudCuentaCreada.radicado)}`
  );
  assert.equal(noGestionable.status, 200);
  assert.match(
    await noGestionable.text(),
    new RegExp(mensajes.SOLICITUD_NO_GESTIONABLE)
  );
});

test('el administrador desbloquea desde la lista y la cuenta vuelve a iniciar sesión', async () => {
  crearUsuario('bloqueada', 'Bloqueada#2026', {
    bloqueoManual: true,
    bloqueosHoy: 4,
    intentosFallidos: 3,
  });
  const clienteAdmin = crearCliente();
  await iniciarSesion(clienteAdmin, 'admin', 'Admin#2026a');
  const pagina = await clienteAdmin('/cuentas-bloqueadas');
  const html = await pagina.text();
  assert.equal(pagina.status, 200);
  assert.match(html, /bloqueada/);
  const formulario = extraerFormulario(html, ['usuario']);
  const envio = await enviarFormulario(clienteAdmin, formulario);
  assert.equal(envio.status, 303);
  assert.equal(envio.headers.get('location'), '/cuentas-bloqueadas');

  const resultado = await clienteAdmin('/cuentas-bloqueadas');
  assert.match(await resultado.text(), new RegExp(mensajes.CUENTA_DESBLOQUEADA));
  const segundaLectura = await clienteAdmin('/cuentas-bloqueadas');
  assert.doesNotMatch(await segundaLectura.text(), new RegExp(mensajes.CUENTA_DESBLOQUEADA));

  const clienteCuenta = crearCliente();
  const login = await iniciarSesion(
    clienteCuenta,
    'bloqueada',
    'Bloqueada#2026'
  );
  assert.equal(login.status, 303);
  assert.equal(login.headers.get('location'), '/panel');
});

test('personal no puede desbloquear mediante POST', async () => {
  crearUsuario('bloqueada', 'Bloqueada#2026', {
    bloqueoManual: true,
    bloqueosHoy: 4,
  });
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'personal', 'Personal#2026a');
  const respuesta = await cliente('/cuentas-bloqueadas/desbloquear', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'usuario=bloqueada',
  });
  assert.equal(respuesta.status, 403);
  assert.match(await respuesta.text(), new RegExp(mensajes.ACCESO_DENEGADO));
});

test('el cambio obligatorio de personal lleva al panel administrativo', async () => {
  crearUsuario('personal-temporal', 'Temporal#2026a', {
    rol: 'personal',
    debeCambiarPassword: true,
  });
  const cliente = crearCliente();
  const login = await iniciarSesion(
    cliente,
    'personal-temporal',
    'Temporal#2026a'
  );
  assert.equal(login.status, 303);
  assert.equal(login.headers.get('location'), '/cambiar-password');

  const pagina = await cliente('/cambiar-password');
  const formulario = extraerFormulario(await pagina.text(), [
    'nueva',
    'confirmacion',
  ]);
  const cambio = await enviarFormulario(cliente, formulario, {
    nueva: 'Nueva#2026a',
    confirmacion: 'Nueva#2026a',
  });
  assert.equal(cambio.status, 303);
  const confirmacion = await cliente(cambio.headers.get('location'));
  const htmlConfirmacion = await confirmacion.text();
  assert.match(htmlConfirmacion, /href="\/panel-administrativo"/);

  const panel = await cliente('/cambiar-password');
  assert.equal(panel.status, 302);
  assert.equal(panel.headers.get('location'), '/panel-administrativo');
});

function solicitudCuentaService() {
  return solicitudCuenta.solicitarCuenta({
    tipoDocumento: 'CC',
    numeroDocumento: '1.113.456.789',
    nombres: 'Juan Pérez',
    programa: String(seed.programas[0].id),
    correo: 'jperez@unpa.edu.co',
  });
}
