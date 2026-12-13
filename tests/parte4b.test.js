const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { once } = require('node:events');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte4b-')
);
const rutaAnterior = process.env.DB_PATH;
const secretoAnterior = process.env.SESSION_SECRET;
const entornoAnterior = process.env.NODE_ENV;
process.env.DB_PATH = path.join(directorioTemporal, 'pruebas.db');
process.env.SESSION_SECRET = 'clave-de-prueba-sesion-parte4b';
process.env.NODE_ENV = 'test';

const db = require('../src/config/db');
db.exec(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
db.exec(fs.readFileSync(path.join(__dirname, '..', 'db', 'seed.sql'), 'utf8'));

const credenciales = require('../src/services/credenciales.service');
const app = require('../app');
const reglas = require('../src/config/reglas');
const mensajes = require('../src/config/mensajes');
const { controlarActividad } = require('../src/middlewares/sesion.middleware');
const server = app.listen(0);
const servidorListo = once(server, 'listening');

// RF2.3 y RN-03: prepara usuarios con credenciales bcrypt para los flujos HTTP.
function crearUsuario(usuario, password, opciones = {}) {
  db.prepare(`
    INSERT INTO usuarios (
      usuario,
      password_hash,
      rol,
      numero_documento,
      estado,
      debe_cambiar_password,
      password_temporal_vence
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    usuario,
    credenciales.hashear(password),
    opciones.rol || 'estudiante',
    opciones.numeroDocumento || null,
    'Activo',
    opciones.debeCambiarPassword ? 1 : 0,
    opciones.venceEn || null
  );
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

test.before(async () => {
  await servidorListo;
  urlBase = `http://127.0.0.1:${server.address().port}`;
});

// RF5.3: cierra el servidor y elimina únicamente los recursos temporales de esta suite.
test.after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  db.close();
  fs.rmSync(directorioTemporal, { recursive: true, force: true });

  if (rutaAnterior === undefined) {
    delete process.env.DB_PATH;
  } else {
    process.env.DB_PATH = rutaAnterior;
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

test('una contraseña temporal fuerza el cambio antes de mostrar el panel', async () => {
  const cliente = crearCliente();
  const login = await enviarLogin(cliente, 'temporal', 'Temporal#2026');
  assert.equal(login.headers.get('location'), '/cambiar-password');

  const panel = await cliente('/panel');
  assert.equal(panel.status, 302);
  assert.equal(panel.headers.get('location'), '/cambiar-password');

  const cambio = await cliente('/cambiar-password');
  const html = await cambio.text();
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /Al menos 8 caracteres/);
  assert.match(html, /Un carácter especial de !@#\$%\^&amp;\*/);

  const cambioEnviado = await cliente('/cambiar-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      nueva: 'Final#2026a',
      confirmacion: 'Final#2026a',
    }).toString(),
  });
  assert.equal(cambioEnviado.status, 303);
  assert.equal(cambioEnviado.headers.get('location'), '/cambiar-password');

  const confirmacion = await cliente('/cambiar-password');
  assert.match(await confirmacion.text(), /Contraseña actualizada correctamente/);
  const panelTrasCambio = await cliente('/panel');
  assert.equal(panelTrasCambio.status, 200);
});

test('el cierre de sesión destruye la sesión y presenta un aviso de una sola vez', async () => {
  const cliente = crearCliente();
  await enviarLogin(cliente, 'salida', 'Correcta#2026');

  const cierre = await cliente('/cerrar-sesion', { method: 'POST' });
  assert.equal(cierre.status, 303);
  assert.equal(cierre.headers.get('location'), '/');

  const inicio = await cliente('/');
  assert.match(await inicio.text(), /Has cerrado sesión correctamente/);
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
    db.prepare('SELECT COUNT(*) AS cantidad FROM bitacora WHERE evento = ?')
      .get('SESION_EXPIRADA').cantidad,
    1
  );
});
