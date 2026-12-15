const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { once } = require('node:events');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte6b-')
);
const directorioTrabajoAnterior = process.cwd();
const variablesAnteriores = {
  DATA_PATH: process.env.DATA_PATH,
  SESSION_SECRET: process.env.SESSION_SECRET,
  DEMO_MOSTRAR_PASSWORD: process.env.DEMO_MOSTRAR_PASSWORD,
  NODE_ENV: process.env.NODE_ENV,
};
process.env.DATA_PATH = path.join(directorioTemporal, 'datos.json');
process.env.SESSION_SECRET = 'clave-de-prueba-sesion-parte6b';
process.env.DEMO_MOSTRAR_PASSWORD = '0';
process.env.NODE_ENV = 'test';
fs.writeFileSync(
  path.join(directorioTemporal, '.env'),
  [
    `DATA_PATH=${process.env.DATA_PATH.replace(/\\/g, '/')}`,
    `SESSION_SECRET=${process.env.SESSION_SECRET}`,
    'NODE_ENV=test',
    'DEMO_MOSTRAR_PASSWORD=1',
  ].join('\n')
);
process.chdir(directorioTemporal);
const app = require('../app');
assert.equal(process.env.DEMO_MOSTRAR_PASSWORD, '1');

const datos = require('../src/repositories/datos');
const seed = require('../db/seed.json');
const reglas = require('../src/config/reglas');
const mensajes = require('../src/config/mensajes');
const credenciales = require('../src/services/credenciales.service');
const server = app.listen(0);
const servidorListo = once(server, 'listening');
let urlBase;

assert.equal(reglas.MOSTRAR_PASSWORD_DEMO, true);

// RF2.3 y RF2.4: prepara usuarios para probar recuperación por HTTP.
function crearUsuario(usuario, password, opciones = {}) {
  return datos.guardarUsuario({
    usuario,
    password_hash: credenciales.hashear(password),
    rol: opciones.rol || 'estudiante',
    numero_documento: opciones.numeroDocumento || null,
    estado: 'Activo',
    debe_cambiar_password: opciones.debeCambiarPassword ? 1 : 0,
    password_temporal_vence: opciones.venceEn || null,
    intentos_fallidos: 0,
    bloqueado_hasta: opciones.bloqueadoHasta || null,
    bloqueos_hoy: 0,
    fecha_bloqueos: null,
    bloqueo_manual: opciones.bloqueoManual ? 1 : 0,
  });
}

// RF5.3: inicializa los datos temporales y una cuenta asociada a Carlos.
function prepararDatos() {
  reglas.MOSTRAR_PASSWORD_DEMO = true;
  datos.inicializarDatos(seed);
  crearUsuario('cmejia', 'Cmejia#2026', {
    numeroDocumento: '1.130.987.654',
  });
}

// RF2.4: conserva la cookie entre peticiones para simular una sesión de navegador.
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

// RF2.4 y RN-03: extrae action, method y nombres del formulario renderizado.
function extraerFormulario(html, nombresRequeridos) {
  let formulariosAbiertos = 0;
  for (const [etiqueta] of html.matchAll(/<\/?form\b[^>]*>/gi)) {
    if (/^<\/form/i.test(etiqueta)) {
      formulariosAbiertos -= 1;
      assert.ok(formulariosAbiertos >= 0, 'Hay un cierre de formulario sin apertura.');
    } else {
      assert.equal(formulariosAbiertos, 0, 'No debe haber formularios anidados.');
      formulariosAbiertos += 1;
    }
  }
  assert.equal(formulariosAbiertos, 0, 'Todos los formularios deben estar cerrados.');
  assert.doesNotMatch(html, /<button\b[^>]*\bformaction\s*=/i);

  const formularios = [...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)];
  const formulario = formularios.find(([, , contenido]) => {
    const nombresInputs = [...contenido.matchAll(/<input\b([^>]*)>/gi)]
      .map(([, atributos]) => atributos.match(/\bname="([^"]+)"/i)?.[1])
      .filter(Boolean);
    const nombresSelects = [...contenido.matchAll(/<select\b([^>]*)>/gi)]
      .map(([, atributos]) => atributos.match(/\bname="([^"]+)"/i)?.[1])
      .filter(Boolean);
    const nombres = [...nombresInputs, ...nombresSelects];
    return nombresRequeridos.every((nombre) => nombres.includes(nombre));
  });
  assert.ok(formulario, 'No se encontró el formulario esperado.');

  const [, atributos, contenido] = formulario;
  const action = atributos.match(/\baction="([^"]*)"/i)?.[1];
  const method = atributos.match(/\bmethod="([^"]*)"/i)?.[1];
  const namesInputs = [...contenido.matchAll(/<input\b([^>]*)>/gi)]
    .map(([, inputAtributos]) => inputAtributos.match(/\bname="([^"]+)"/i)?.[1])
    .filter(Boolean);
  const namesSelects = [...contenido.matchAll(/<select\b([^>]*)>/gi)]
    .map(([, selectAtributos]) => selectAtributos.match(/\bname="([^"]+)"/i)?.[1])
    .filter(Boolean);
  assert.ok(action, 'El formulario debe indicar su acción.');
  assert.ok(method, 'El formulario debe indicar su método.');
  return { action, method, names: [...namesInputs, ...namesSelects] };
}

// RF2.4: publica únicamente los campos descubiertos en el formulario HTML.
function enviarFormulario(cliente, formulario, valores) {
  const body = new URLSearchParams(
    formulario.names.map((name) => [name, valores[name] || ''])
  ).toString();
  return cliente(formulario.action, {
    method: formulario.method.toUpperCase(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
}

// RF2.4 y D30: inicia recuperación usando los controles reales de la vista.
async function solicitarEnlace(cliente, identificador) {
  const pagina = await cliente('/recuperar-contrasena');
  const formulario = extraerFormulario(
    await pagina.text(),
    ['identificador']
  );
  return enviarFormulario(cliente, formulario, { identificador });
}

// RF2.4 y D30: obtiene la ruta de recuperación del vínculo mostrado en modo demo.
async function obtenerEnlaceDemo(cliente) {
  const resultado = await cliente('/recuperar-contrasena/enviado');
  const html = await resultado.text();
  const enlace = html.match(/href="(\/restablecer-contrasena\/[a-f0-9]{64})"/);
  assert.ok(enlace, 'El resultado demo debe mostrar el enlace de recuperación.');
  return { html, ruta: enlace[1] };
}

test.before(async () => {
  await servidorListo;
  urlBase = `http://localhost:${server.address().port}`;
});

test.beforeEach(prepararDatos);
test.afterEach(() => {
  reglas.MOSTRAR_PASSWORD_DEMO = true;
});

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

test('GET /recuperar-contrasena muestra el formulario público', async () => {
  const respuesta = await crearCliente()('/recuperar-contrasena');

  assert.equal(respuesta.status, 200);
  assert.match(await respuesta.text(), /Correo o número de documento/);
});

test('formulario vacío muestra DATOS_OBLIGATORIOS y el campo obligatorio', async () => {
  const cliente = crearCliente();
  const formulario = extraerFormulario(
    await (await cliente('/recuperar-contrasena')).text(),
    ['identificador']
  );
  const envio = await enviarFormulario(cliente, formulario, {
    identificador: '',
  });
  assert.equal(envio.status, 303);
  assert.equal(envio.headers.get('location'), '/recuperar-contrasena');

  const respuesta = await cliente('/recuperar-contrasena');
  const html = await respuesta.text();
  assert.equal(respuesta.status, 200);
  assert.match(html, new RegExp(mensajes.DATOS_OBLIGATORIOS));
  assert.match(html, new RegExp(mensajes.CAMPO_OBLIGATORIO));
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /role="alert"/);
});

test('correo inexistente muestra CUENTA_NO_EXISTE y conserva el identificador', async () => {
  const cliente = crearCliente();
  await solicitarEnlace(cliente, 'nadie@unpa.edu.co');
  const respuesta = await cliente('/recuperar-contrasena');
  const html = await respuesta.text();

  assert.match(html, new RegExp(mensajes.CUENTA_NO_EXISTE));
  assert.match(html, /value="nadie@unpa\.edu\.co"/);
});

test('recuperar por correo redirige y muestra el enlace en modo demo', async () => {
  const cliente = crearCliente();
  const envio = await solicitarEnlace(cliente, 'cmejia@unpa.edu.co');

  assert.equal(envio.status, 303);
  assert.equal(envio.headers.get('location'), '/recuperar-contrasena/enviado');
  const { html, ruta } = await obtenerEnlaceDemo(cliente);
  assert.match(
    html,
    new RegExp(mensajes.RECUPERACION_ENVIADA(reglas.TOKEN_RECUPERACION_MINUTOS))
  );
  assert.match(html, /Solo para el prototipo: tu enlace de recuperación/);
  assert.match(html, new RegExp(mensajes.NOTA_ENLACE_RECUPERACION_DEMO));
  assert.match(ruta, /^\/restablecer-contrasena\/[a-f0-9]{64}$/);

  const recarga = await cliente('/recuperar-contrasena/enviado');
  assert.equal(recarga.status, 302);
  assert.equal(recarga.headers.get('location'), '/recuperar-contrasena');
});

test('con DEMO_MOSTRAR_PASSWORD=0 el enlace no aparece en el HTML', async () => {
  reglas.MOSTRAR_PASSWORD_DEMO = false;
  const cliente = crearCliente();
  await solicitarEnlace(cliente, 'cmejia@unpa.edu.co');
  const respuesta = await cliente('/recuperar-contrasena/enviado');
  const html = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.match(
    html,
    new RegExp(mensajes.RECUPERACION_ENVIADA(reglas.TOKEN_RECUPERACION_MINUTOS))
  );
  assert.doesNotMatch(html, /restablecer-contrasena\/[a-f0-9]{64}/);
  assert.doesNotMatch(html, /Solo para el prototipo: tu enlace de recuperación/);
});

test('el enlace válido responde sin Referer ni caché y el inventado expira', async () => {
  const cliente = crearCliente();
  await solicitarEnlace(cliente, 'cmejia@unpa.edu.co');
  const { ruta } = await obtenerEnlaceDemo(cliente);
  const respuesta = await cliente(ruta);

  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.headers.get('referrer-policy'), 'no-referrer');
  assert.match(respuesta.headers.get('cache-control'), /no-store/);
  assert.match(await respuesta.text(), /Nueva contraseña/);

  const inventado = await cliente(`/restablecer-contrasena/${'f'.repeat(64)}`);
  assert.equal(inventado.status, 200);
  assert.equal(inventado.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(inventado.headers.get('cache-control'), 'no-store');
  assert.match(await inventado.text(), new RegExp(mensajes.ENLACE_EXPIRADO));
});

test('contraseña débil mantiene vigente el enlace; una válida se restablece y permite login', async () => {
  const cliente = crearCliente();
  await solicitarEnlace(cliente, 'cmejia@unpa.edu.co');
  const { ruta } = await obtenerEnlaceDemo(cliente);
  const formularioInicial = extraerFormulario(
    await (await cliente(ruta)).text(),
    ['nueva', 'confirmacion']
  );
  const envioDebil = await enviarFormulario(cliente, formularioInicial, {
    nueva: 'juan123',
    confirmacion: 'juan123',
  });

  assert.equal(envioDebil.status, 303);
  assert.equal(envioDebil.headers.get('location'), ruta);
  assert.equal(envioDebil.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(envioDebil.headers.get('cache-control'), 'no-store');
  const paginaErrores = await cliente(ruta);
  const htmlErrores = await paginaErrores.text();
  assert.match(htmlErrores, new RegExp(mensajes.PASSWORD_NO_CUMPLE));
  assert.match(htmlErrores, /Al menos 8 caracteres/);
  assert.match(htmlErrores, /Al menos una mayúscula/);
  assert.doesNotMatch(
    htmlErrores,
    /name="(?:nueva|confirmacion)"[^>]*value=/,
    'Los campos de contraseña no deben volver a llenarse.'
  );
  const enlaceSigueValido = await cliente(ruta);
  assert.equal(enlaceSigueValido.status, 200);
  assert.equal(enlaceSigueValido.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(enlaceSigueValido.headers.get('cache-control'), 'no-store');
  const htmlFormulario = await enlaceSigueValido.text();
  assert.match(htmlFormulario, /data-password-requisitos/);
  const formularioNuevo = extraerFormulario(htmlFormulario, [
    'nueva',
    'confirmacion',
  ]);
  const envioNuevo = await enviarFormulario(cliente, formularioNuevo, {
    nueva: 'Unpa#2026a',
    confirmacion: 'Unpa#2026a',
  });
  assert.equal(envioNuevo.status, 303);
  assert.equal(envioNuevo.headers.get('location'), '/contrasena-restablecida');
});

test('la contraseña actual muestra PASSWORD_REPETIDA y deja disponible el enlace', async () => {
  const cliente = crearCliente();
  await solicitarEnlace(cliente, 'cmejia@unpa.edu.co');
  const { ruta } = await obtenerEnlaceDemo(cliente);
  const formulario = extraerFormulario(
    await (await cliente(ruta)).text(),
    ['nueva', 'confirmacion']
  );
  const envioRepetido = await enviarFormulario(cliente, formulario, {
    nueva: 'Cmejia#2026',
    confirmacion: 'Cmejia#2026',
  });
  assert.equal(envioRepetido.status, 303);
  assert.equal(envioRepetido.headers.get('location'), ruta);

  const respuestaRepetida = await cliente(ruta);
  const htmlRepetida = await respuestaRepetida.text();
  assert.ok(htmlRepetida.includes(mensajes.PASSWORD_REPETIDA));
  assert.match(htmlRepetida, /aria-invalid="true"/);
  assert.match(htmlRepetida, /aria-describedby="[^"]*errores-password/);
  assert.doesNotMatch(
    htmlRepetida,
    /name="(?:nueva|confirmacion)"[^>]*value=/,
    'Los campos de contraseña no deben volver a llenarse.'
  );

  const enlaceSigueValido = await cliente(ruta);
  assert.equal(enlaceSigueValido.status, 200);
  assert.equal(enlaceSigueValido.headers.get('cache-control'), 'no-store');
  const htmlEnlaceValido = await enlaceSigueValido.text();
  assert.match(htmlEnlaceValido, /data-password-requisitos/);
  const formularioNuevo = extraerFormulario(htmlEnlaceValido, [
    'nueva',
    'confirmacion',
  ]);
  const envioNuevo = await enviarFormulario(cliente, formularioNuevo, {
    nueva: 'Unpa#2026a',
    confirmacion: 'Unpa#2026a',
  });
  assert.equal(envioNuevo.status, 303);
  assert.equal(envioNuevo.headers.get('location'), '/contrasena-restablecida');
});

test('una contraseña válida completa el PRG y el token usado queda expirado', async () => {
  const cliente = crearCliente();
  await solicitarEnlace(cliente, 'cmejia@unpa.edu.co');
  const { ruta } = await obtenerEnlaceDemo(cliente);
  const formulario = extraerFormulario(
    await (await cliente(ruta)).text(),
    ['nueva', 'confirmacion']
  );
  const envio = await enviarFormulario(cliente, formulario, {
    nueva: 'Unpa#2026a',
    confirmacion: 'Unpa#2026a',
  });

  assert.equal(envio.status, 303);
  assert.equal(envio.headers.get('location'), '/contrasena-restablecida');
  const exito = await cliente('/contrasena-restablecida');
  assert.match(await exito.text(), new RegExp(mensajes.RECUPERACION_EXITO));

  const recarga = await cliente('/contrasena-restablecida');
  assert.equal(recarga.status, 302);
  assert.equal(recarga.headers.get('location'), '/iniciar-sesion');
  const reutilizado = await cliente(ruta);
  assert.match(await reutilizado.text(), new RegExp(mensajes.ENLACE_EXPIRADO));
  assert.equal(reutilizado.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(reutilizado.headers.get('cache-control'), 'no-store');

  const loginPagina = await cliente('/iniciar-sesion');
  const loginFormulario = extraerFormulario(
    await loginPagina.text(),
    ['usuario', 'password']
  );
  const login = await enviarFormulario(cliente, loginFormulario, {
    usuario: 'cmejia',
    password: 'Unpa#2026a',
  });
  assert.equal(login.status, 303);
  assert.equal(login.headers.get('location'), '/panel');
});

test('una contraseña temporal vencida se recupera y permite entrar sin cambio obligatorio', async () => {
  const usuario = datos.buscarUsuario('cmejia');
  datos.guardarUsuario({
    ...usuario,
    debe_cambiar_password: 1,
    password_temporal_vence: '2026-12-10T00:00:00.000Z',
  });
  const cliente = crearCliente();
  await solicitarEnlace(cliente, 'cmejia@unpa.edu.co');
  const { ruta } = await obtenerEnlaceDemo(cliente);
  const formulario = extraerFormulario(
    await (await cliente(ruta)).text(),
    ['nueva', 'confirmacion']
  );
  await enviarFormulario(cliente, formulario, {
    nueva: 'Unpa#2026a',
    confirmacion: 'Unpa#2026a',
  });
  await cliente('/contrasena-restablecida');

  const loginPagina = await cliente('/iniciar-sesion');
  const loginFormulario = extraerFormulario(
    await loginPagina.text(),
    ['usuario', 'password']
  );
  const login = await enviarFormulario(cliente, loginFormulario, {
    usuario: 'cmejia',
    password: 'Unpa#2026a',
  });

  assert.equal(login.status, 303);
  assert.equal(login.headers.get('location'), '/panel');
});

test('el formulario de recuperación aplica D14 y el enlace de restablecimiento sigue siendo público', async () => {
  const clientePublico = crearCliente();
  await solicitarEnlace(clientePublico, 'cmejia@unpa.edu.co');
  const { ruta } = await obtenerEnlaceDemo(clientePublico);

  const clienteAutenticado = crearCliente();
  const usuario = datos.buscarUsuario('cmejia');
  datos.guardarUsuario({
    ...usuario,
    debe_cambiar_password: 1,
    password_temporal_vence: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  const formularioLogin = extraerFormulario(
    await (await clienteAutenticado('/iniciar-sesion')).text(),
    ['usuario', 'password']
  );
  const login = await enviarFormulario(clienteAutenticado, formularioLogin, {
    usuario: 'cmejia',
    password: 'Cmejia#2026',
  });
  assert.equal(login.headers.get('location'), '/cambiar-password');

  const recuperacionConSesion = await clienteAutenticado(ruta);
  assert.equal(recuperacionConSesion.status, 200);
  assert.equal(
    recuperacionConSesion.headers.get('referrer-policy'),
    'no-referrer'
  );
  assert.match(await recuperacionConSesion.text(), /data-password-requisitos/);

  const recuperacionPublica = await clienteAutenticado('/recuperar-contrasena');
  assert.equal(recuperacionPublica.status, 302);
  assert.equal(recuperacionPublica.headers.get('location'), '/cambiar-password');
});

test('los cuatro accesos de recuperación funcionan y el bloqueo manual no los ofrece', async () => {
  const clienteInicio = crearCliente();
  const inicio = await clienteInicio('/iniciar-sesion');
  assert.match(
    await inicio.text(),
    new RegExp(`<a href="/recuperar-contrasena">${mensajes.ENLACE_OLVIDO_CONTRASENA}`)
  );

  crearUsuario('bloqueable', 'Correcta#2026');
  const clienteBloqueo = crearCliente();
  const loginBloqueo = await clienteBloqueo('/iniciar-sesion');
  const formularioLoginBloqueo = extraerFormulario(
    await loginBloqueo.text(),
    ['usuario', 'password']
  );
  let bloqueo;
  for (let intento = 0; intento < reglas.MAX_INTENTOS_FALLIDOS; intento += 1) {
    bloqueo = await enviarFormulario(clienteBloqueo, formularioLoginBloqueo, {
      usuario: 'bloqueable',
      password: 'incorrecta',
    });
  }
  assert.equal(bloqueo.headers.get('location'), '/cuenta-bloqueada');
  const paginaBloqueo = await clienteBloqueo('/cuenta-bloqueada');
  assert.match(
    await paginaBloqueo.text(),
    new RegExp(`<a href="/recuperar-contrasena">${mensajes.ENLACE_OLVIDO_CONTRASENA}`)
  );

  crearUsuario('manual', 'Correcta#2026', { bloqueoManual: true });
  const clienteManual = crearCliente();
  const formularioManual = extraerFormulario(
    await (await clienteManual('/iniciar-sesion')).text(),
    ['usuario', 'password']
  );
  await enviarFormulario(clienteManual, formularioManual, {
    usuario: 'manual',
    password: 'Correcta#2026',
  });
  const paginaManual = await clienteManual('/cuenta-bloqueada');
  assert.doesNotMatch(
    await paginaManual.text(),
    new RegExp(mensajes.ENLACE_OLVIDO_CONTRASENA)
  );

  crearUsuario('temporal-vencida', 'Temporal#2026', {
    numeroDocumento: '1.113.456.789',
    debeCambiarPassword: true,
    venceEn: '2026-12-10T00:00:00.000Z',
  });
  const clienteTemporal = crearCliente();
  const formularioTemporal = extraerFormulario(
    await (await clienteTemporal('/iniciar-sesion')).text(),
    ['usuario', 'password']
  );
  await enviarFormulario(clienteTemporal, formularioTemporal, {
    usuario: 'temporal-vencida',
    password: 'Temporal#2026',
  });
  const paginaTemporal = await clienteTemporal('/iniciar-sesion');
  const htmlTemporal = await paginaTemporal.text();
  assert.ok(htmlTemporal.includes(mensajes.TEMPORAL_EXPIRADA));
  assert.match(
    htmlTemporal,
    new RegExp(`<a href="/recuperar-contrasena">${mensajes.ENLACE_OLVIDO_CONTRASENA}`)
  );

  const clienteRechazo = crearCliente();
  const formularioCuenta = extraerFormulario(
    await (await clienteRechazo('/solicitar-cuenta')).text(),
    ['tipoDocumento', 'numeroDocumento', 'nombres', 'programa', 'correo']
  );
  const solicitud = await enviarFormulario(clienteRechazo, formularioCuenta, {
    tipoDocumento: 'CC',
    numeroDocumento: '1.130.987.654',
    nombres: 'Carlos Andrés Mejía',
    programa: '1',
    correo: 'cmejia@unpa.edu.co',
  });
  assert.equal(solicitud.headers.get('location'), '/solicitar-cuenta/resultado');
  const rechazo = await clienteRechazo('/solicitar-cuenta/resultado');
  assert.match(
    await rechazo.text(),
    new RegExp(`<a href="/recuperar-contrasena">${mensajes.ENLACE_OLVIDO_CONTRASENA}`)
  );
});
