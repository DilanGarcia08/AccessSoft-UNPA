const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { once } = require('node:events');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte4b-')
);
const directorioTrabajoAnterior = process.cwd();
const rutaAnterior = process.env.DATA_PATH;
const secretoAnterior = process.env.SESSION_SECRET;
const entornoAnterior = process.env.NODE_ENV;
const demoAnterior = process.env.DEMO_MOSTRAR_PASSWORD;
process.env.DATA_PATH = path.join(directorioTemporal, 'datos.json');
process.env.SESSION_SECRET = 'clave-de-prueba-sesion-parte4b';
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

const datos = require('../src/repositories/datos');
datos.inicializarDatos(require('../db/seed.json'));
const credenciales = require('../src/services/credenciales.service');
const reglas = require('../src/config/reglas');
const mensajes = require('../src/config/mensajes');
const { controlarActividad } = require('../src/middlewares/sesion.middleware');
const server = app.listen(0);
const servidorListo = once(server, 'listening');

// RF2.3 y RN-03: prepara usuarios con credenciales bcrypt para los flujos HTTP.
function crearUsuario(usuario, password, opciones = {}) {
  datos.guardarUsuario({
    usuario,
    password_hash: credenciales.hashear(password),
    rol: opciones.rol || 'estudiante',
    numero_documento: opciones.numeroDocumento || null,
    estado: 'Activo',
    debe_cambiar_password: opciones.debeCambiarPassword ? 1 : 0,
    password_temporal_vence: opciones.venceEn || null,
    intentos_fallidos: 0,
    bloqueado_hasta: null,
    bloqueos_hoy: 0,
    fecha_bloqueos: null,
    bloqueo_manual: 0,
  });
}

crearUsuario('cmejia', 'Cmejia#2026', {
  numeroDocumento: '1.130.987.654',
});
crearUsuario('admin', 'Admin#2026a', { rol: 'administrador' });
crearUsuario('fallos', 'Correcta#2026');
crearUsuario('bloqueos', 'Correcta#2026');
crearUsuario('temporal', 'Temporal#2026', {
  debeCambiarPassword: true,
  venceEn: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
});
crearUsuario('salida', 'Correcta#2026');
crearUsuario('estudiante', 'Correcta#2026');

let urlBase;

// RF2.3: conserva manualmente la cookie de sesión entre peticiones HTTP.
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

// RF2.3: simula el envío del formulario de inicio de sesión.
function enviarLogin(cliente, usuario, password) {
  return cliente('/iniciar-sesion', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ usuario, password }).toString(),
  });
}

// RN-03: obtiene acción, método y campos del formulario HTML que se renderiza.
function extraerFormularioCambio(html) {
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
  const formularioCambio = formularios.find(([, , contenido]) => {
    const nombres = [...contenido.matchAll(/<input\b([^>]*)>/gi)]
      .map(([, atributos]) => atributos.match(/\bname="([^"]+)"/i)?.[1])
      .filter(Boolean);
    return nombres.includes('nueva') && nombres.includes('confirmacion');
  });
  assert.ok(formularioCambio, 'No se encontró el formulario de cambio de contraseña.');

  const [, atributos, contenido] = formularioCambio;
  const accion = atributos.match(/\baction="([^"]*)"/i)?.[1];
  const metodo = atributos.match(/\bmethod="([^"]*)"/i)?.[1];
  const nombres = [...contenido.matchAll(/<input\b([^>]*)>/gi)]
    .map(([, inputAtributos]) => inputAtributos.match(/\bname="([^"]+)"/i)?.[1])
    .filter(Boolean);
  const botonCambio = [...contenido.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)]
    .some(([, botonAtributos, texto]) =>
      texto.replace(/<[^>]*>/g, '').trim() === mensajes.BOTON_CAMBIAR_PASSWORD &&
      !/\bformaction\s*=/i.test(botonAtributos)
    );

  assert.ok(accion, 'El formulario debe indicar su acción.');
  assert.ok(metodo, 'El formulario debe indicar su método.');
  assert.ok(botonCambio, 'El botón de cambio debe enviar este formulario.');
  return { accion, metodo, nombres };
}

// RN-03: envía los campos descubiertos en el formulario HTML, no una ruta fija.
function enviarCambioDesdeHtml(cliente, formulario, nueva, confirmacion) {
  const valores = { nueva, confirmacion };
  const cuerpo = new URLSearchParams(
    formulario.nombres.map((nombre) => [nombre, valores[nombre] || ''])
  ).toString();

  return cliente(formulario.accion, {
    method: formulario.metodo.toUpperCase(),
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: cuerpo,
  });
}

test.before(async () => {
  await servidorListo;
  urlBase = `http://localhost:${server.address().port}`;
});

// RF5.3: cierra el servidor y elimina únicamente los recursos temporales de esta suite.
test.after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  process.chdir(directorioTrabajoAnterior);
  fs.rmSync(directorioTemporal, { recursive: true, force: true });

  if (rutaAnterior === undefined) {
    delete process.env.DATA_PATH;
  } else {
    process.env.DATA_PATH = rutaAnterior;
  }
  if (secretoAnterior === undefined) {
    delete process.env.SESSION_SECRET;
  } else {
    process.env.SESSION_SECRET = secretoAnterior;
  }
  if (entornoAnterior === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = entornoAnterior;
  }
  if (demoAnterior === undefined) {
    delete process.env.DEMO_MOSTRAR_PASSWORD;
  } else {
    process.env.DEMO_MOSTRAR_PASSWORD = demoAnterior;
  }
});

test('el estudiante inicia sesión y accede al panel', async () => {
  const cliente = crearCliente();
  const respuesta = await enviarLogin(cliente, 'cmejia', 'Cmejia#2026');

  assert.equal(respuesta.status, 303);
  assert.equal(respuesta.headers.get('location'), '/panel');
  const panel = await cliente('/panel');
  assert.equal(panel.status, 200);
  assert.match(await panel.text(), /Bienvenido, cmejia/);
});

test('una contraseña incorrecta muestra el intento y conserva el usuario', async () => {
  const cliente = crearCliente();
  const respuesta = await enviarLogin(cliente, 'fallos', 'incorrecta');
  assert.equal(respuesta.headers.get('location'), '/iniciar-sesion');

  const pagina = await cliente('/iniciar-sesion');
  const html = await pagina.text();
  assert.match(html, /Intento 1 de 3/);
  assert.match(html, /value="fallos"/);
  assert.match(html, /type="password"[\s\S]*?required/);
  assert.doesNotMatch(html, /value="incorrecta"/);

  await enviarLogin(cliente, 'fallos', 'incorrecta');
  const ultimoIntento = await cliente('/iniciar-sesion');
  const htmlUltimoIntento = await ultimoIntento.text();
  assert.match(htmlUltimoIntento, /Intento 2 de 3/);
  assert.match(htmlUltimoIntento, /Un intento más y tu cuenta se bloqueará temporalmente/);
});

test('campos vacíos muestran el aviso y marcan ambos controles como obligatorios', async () => {
  const cliente = crearCliente();
  await enviarLogin(cliente, '', '');

  const pagina = await cliente('/iniciar-sesion');
  const html = await pagina.text();
  assert.match(html, /Ingrese usuario y contraseña/);
  assert.equal((html.match(/aria-invalid="true"/g) || []).length, 2);
  assert.equal((html.match(/Campo obligatorio/g) || []).length, 2);
});

test('tres fallos consecutivos presentan la pantalla de cuenta bloqueada', async () => {
  const cliente = crearCliente();

  await enviarLogin(cliente, 'bloqueos', 'incorrecta');
  await enviarLogin(cliente, 'bloqueos', 'incorrecta');
  const ultimo = await enviarLogin(cliente, 'bloqueos', 'incorrecta');
  assert.equal(ultimo.headers.get('location'), '/cuenta-bloqueada');

  const pagina = await cliente('/cuenta-bloqueada');
  const html = await pagina.text();
  assert.match(html, /Cuenta bloqueada temporalmente/);
  assert.match(html, /Desbloqueo automático a las \d{2}:\d{2}/);
});

test('el panel requiere autenticación', async () => {
  const cliente = crearCliente();
  const respuesta = await cliente('/panel');

  assert.equal(respuesta.status, 302);
  assert.equal(respuesta.headers.get('location'), '/iniciar-sesion');
});

test('sin sesión se muestra el inicio público con sus cuatro opciones', async () => {
  const cliente = crearCliente();
  const respuesta = await cliente('/');
  const html = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.match(html, /Iniciar sesión/);
  assert.match(html, /Solicitar cuenta/);
  assert.match(html, /Nueva solicitud/);
  assert.match(html, /Consultar estado/);
});

test('las páginas públicas redirigen según el rol de la sesión', async () => {
  const clienteEstudiante = crearCliente();
  await enviarLogin(clienteEstudiante, 'estudiante', 'Correcta#2026');

  for (const ruta of ['/', '/iniciar-sesion', '/solicitar-cuenta']) {
    const respuesta = await clienteEstudiante(ruta);
    assert.equal(respuesta.status, 302);
    assert.equal(respuesta.headers.get('location'), '/panel');
  }

  const clienteAdmin = crearCliente();
  await enviarLogin(clienteAdmin, 'admin', 'Admin#2026a');

  for (const ruta of ['/', '/iniciar-sesion', '/solicitar-cuenta']) {
    const respuesta = await clienteAdmin(ruta);
    assert.equal(respuesta.status, 302);
    assert.equal(respuesta.headers.get('location'), '/panel-administrativo');
  }

  const clienteTemporal = crearCliente();
  await enviarLogin(clienteTemporal, 'temporal', 'Temporal#2026');

  for (const ruta of ['/', '/iniciar-sesion', '/solicitar-cuenta']) {
    const respuesta = await clienteTemporal(ruta);
    assert.equal(respuesta.status, 302);
    assert.equal(respuesta.headers.get('location'), '/cambiar-password');
  }
});

test('el formulario HTML vacío conserva la sesión y muestra errores', async () => {
  crearUsuario('temporal-vacio', 'Temporal#2026', {
    debeCambiarPassword: true,
    venceEn: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  const cliente = crearCliente();
  const login = await enviarLogin(cliente, 'temporal-vacio', 'Temporal#2026');
  assert.equal(login.headers.get('location'), '/cambiar-password');

  const cambio = await cliente('/cambiar-password');
  const html = await cambio.text();
  const formulario = extraerFormularioCambio(html);
  const envio = await enviarCambioDesdeHtml(cliente, formulario, '', '');
  assert.equal(envio.status, 303);
  assert.equal(envio.headers.get('location'), '/cambiar-password');

  const paginaErrores = await cliente(envio.headers.get('location'));
  const htmlErrores = await paginaErrores.text();
  assert.equal(paginaErrores.status, 200);
  assert.match(htmlErrores, new RegExp(mensajes.CAMPO_OBLIGATORIO));
  assert.equal((htmlErrores.match(/aria-invalid="true"/g) || []).length, 2);

  const panel = await cliente('/panel');
  assert.equal(panel.status, 302);
  assert.equal(panel.headers.get('location'), '/cambiar-password');
});

test('el formulario HTML real cambia la contraseña y permite entrar al panel', async () => {
  crearUsuario('temporal-formulario', 'Temporal#2026', {
    debeCambiarPassword: true,
    venceEn: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  const cliente = crearCliente();
  const login = await enviarLogin(cliente, 'temporal-formulario', 'Temporal#2026');
  assert.equal(login.headers.get('location'), '/cambiar-password');

  const cambio = await cliente('/cambiar-password');
  const html = await cambio.text();
  const formulario = extraerFormularioCambio(html);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /Al menos 8 caracteres/);
  assert.match(html, /Un carácter especial de !@#\$%\^&amp;\*/);

  const passwordRepetida = await enviarCambioDesdeHtml(
    cliente,
    formulario,
    'Temporal#2026',
    'Temporal#2026'
  );
  assert.equal(passwordRepetida.status, 303);
  assert.equal(passwordRepetida.headers.get('location'), '/cambiar-password');
  const repetida = await cliente('/cambiar-password');
  const htmlRepetida = await repetida.text();
  assert.ok(htmlRepetida.includes(mensajes.PASSWORD_REPETIDA));
  assert.match(htmlRepetida, /aria-invalid="true"/);
  assert.match(htmlRepetida, /aria-describedby="[^"]*error-cambio-0/);
  assert.doesNotMatch(
    htmlRepetida,
    /name="(?:nueva|confirmacion)"[^>]*value=/,
    'Los campos de contraseña no deben volver a llenarse.'
  );

  const cambioEnviado = await enviarCambioDesdeHtml(
    cliente,
    formulario,
    'Unpa#2026a',
    'Unpa#2026a'
  );
  assert.equal(cambioEnviado.status, 303);
  assert.equal(cambioEnviado.headers.get('location'), '/cambiar-password');

  const confirmacion = await cliente('/cambiar-password');
  assert.match(
    await confirmacion.text(),
    new RegExp(mensajes.PASSWORD_ACTUALIZADA)
  );
  const panelTrasCambio = await cliente('/panel');
  assert.equal(panelTrasCambio.status, 200);
  assert.match(await panelTrasCambio.text(), /Bienvenido, temporal-formulario/);
});

test('el cierre de sesión destruye la sesión y presenta un aviso de una sola vez', async () => {
  const cliente = crearCliente();
  await enviarLogin(cliente, 'salida', 'Correcta#2026');

  const cierre = await cliente('/cerrar-sesion', { method: 'POST' });
  assert.equal(cierre.status, 303);
  assert.equal(cierre.headers.get('location'), '/');

  const inicio = await cliente('/');
  const htmlInicio = await inicio.text();
  assert.equal(inicio.status, 200);
  assert.match(htmlInicio, /Has cerrado sesión correctamente/);
  assert.match(htmlInicio, /Iniciar sesión/);
  assert.match(htmlInicio, /Solicitar cuenta/);
  assert.match(htmlInicio, /Nueva solicitud/);
  assert.match(htmlInicio, /Consultar estado/);
  const inicioSiguiente = await cliente('/');
  assert.doesNotMatch(await inicioSiguiente.text(), /Has cerrado sesión correctamente/);

  const panel = await cliente('/panel');
  assert.equal(panel.status, 302);
  assert.equal(panel.headers.get('location'), '/iniciar-sesion');
});

test('el administrador va a su panel y un estudiante no puede entrar allí', async () => {
  const clienteAdmin = crearCliente();
  const loginAdmin = await enviarLogin(clienteAdmin, 'admin', 'Admin#2026a');
  assert.equal(loginAdmin.headers.get('location'), '/panel-administrativo');
  const panelAdmin = await clienteAdmin('/panel-administrativo');
  assert.equal(panelAdmin.status, 200);
  assert.match(await panelAdmin.text(), /Esta pantalla se conecta en el Bloque 4/);

  const clienteEstudiante = crearCliente();
  await enviarLogin(clienteEstudiante, 'estudiante', 'Correcta#2026');
  const rechazo = await clienteEstudiante('/panel-administrativo');
  assert.equal(rechazo.status, 302);
  assert.equal(rechazo.headers.get('location'), '/panel');
});

test('la inactividad registra la expiración y prepara el aviso en una sesión nueva', () => {
  const ahora = Date.now();
  const ahoraOriginal = Date.now;
  let redireccion;
  let errorMiddleware;
  const req = {
    session: {
      usuario: { usuario: 'expirado' },
      ultimaActividad: ahora - reglas.SESION_MINUTOS * 60 * 1000 - 1,
      regenerate(callback) {
        req.session = {
          save(callbackGuardado) {
            callbackGuardado();
          },
        };
        callback();
      },
    },
  };
  const res = {
    locals: {},
    redirect(ruta) {
      redireccion = ruta;
    },
  };

  Date.now = () => ahora;
  try {
    controlarActividad(req, res, (error) => {
      errorMiddleware = error;
    });
  } finally {
    Date.now = ahoraOriginal;
  }

  assert.equal(errorMiddleware, undefined);
  assert.equal(redireccion, '/iniciar-sesion');
  assert.equal(req.session.avisoSesion, mensajes.SESION_EXPIRADA);
  assert.equal(req.session.tipoAvisoSesion, 'error');
  assert.equal(
    datos.obtenerDatos().bitacora.filter(
      (fila) => fila.evento === 'SESION_EXPIRADA'
    ).length,
    1
  );
});
