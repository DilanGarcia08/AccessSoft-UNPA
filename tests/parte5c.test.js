const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { once } = require('node:events');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte5c-')
);
const directorioTrabajoAnterior = process.cwd();
const variablesAnteriores = {
  DATA_PATH: process.env.DATA_PATH,
  SESSION_SECRET: process.env.SESSION_SECRET,
  NODE_ENV: process.env.NODE_ENV,
  DEMO_MOSTRAR_PASSWORD: process.env.DEMO_MOSTRAR_PASSWORD,
};
process.env.DATA_PATH = path.join(directorioTemporal, 'datos.json');
process.env.SESSION_SECRET = 'clave-de-prueba-sesion-parte5c';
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
const seed = require('../db/seed.json');
datos.inicializarDatos(seed);
const credenciales = require('../src/services/credenciales.service');
const mensajes = require('../src/config/mensajes');
const reglas = require('../src/config/reglas');
const solicitudCuentaService = require('../src/services/solicitud.service');
const solicitudIngresoService = require('../src/services/solicitud-ingreso.service');
const passwordService = require('../src/services/password.service');
const server = app.listen(0);
const servidorListo = once(server, 'listening');

// RF3.1 y RF3.3: crea una solicitud En validación para Ana.
function crearSolicitudAna() {
  const ana = seed.aspirantes[0];
  const documentos = reglas.DOCUMENTOS_REQUERIDOS.map((tipo, indice) => ({
    tipo,
    nombreArchivo: `ana-documento-${indice + 1}.pdf`,
    tamano: 2048 + indice,
  }));
  return solicitudIngresoService.solicitarIngreso({
    tipoDocumento: ana.tipo_documento,
    numeroDocumento: ana.numero_documento,
    nombres: 'Ana Lucía Torres Rivas',
    correo: ana.correo,
    programaInteresId: seed.programas[0].id,
    documentos,
  });
}

// RF2.3: crea una cuenta de prueba con un hash bcrypt.
function crearUsuario(usuario, password, rol, numeroDocumento = null) {
  datos.guardarUsuario({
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

let urlBase;

// RF3.6: conserva la cookie entre peticiones para simular una sesión del navegador.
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

// RF3.6: envía el formulario público sin PRG.
function enviarBusqueda(cliente, radicado, numeroDocumento) {
  return cliente('/consultar-estado', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ radicado, numeroDocumento }).toString(),
  });
}

// RF2.3: autentica con el usuario de prueba y conserva la cookie resultante.
function iniciarSesion(cliente, usuario, password) {
  return cliente('/iniciar-sesion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ usuario, password }).toString(),
  });
}

test.before(async () => {
  await servidorListo;
  urlBase = `http://localhost:${server.address().port}`;
});

test.beforeEach(() => {
  datos.inicializarDatos(seed);
});

// RF5.3: cierra el servidor y limpia solo los recursos temporales de esta suite.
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

test('la búsqueda pública muestra estado e historial con radicado y documento válidos', async () => {
  const ingreso = crearSolicitudAna();
  const cliente = crearCliente();
  const respuesta = await enviarBusqueda(
    cliente,
    ingreso.radicado,
    seed.aspirantes[0].numero_documento
  );
  const html = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.headers.get('location'), null);
  assert.match(html, /En validación/);
  assert.match(html, /Historial/);
  assert.match(html, /Ingreso/);
  assert.match(html, /\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/);
  assert.match(html, new RegExp(mensajes.INGRESO_EN_VALIDACION));
  assert.match(html, new RegExp(seed.programas[0].nombre));
  assert.match(html, /Programa de interés/);
  assert.match(html, /Documentos recibidos/);
  for (let indice = 1; indice <= reglas.DOCUMENTOS_REQUERIDOS.length; indice += 1) {
    assert.match(html, new RegExp(`ana-documento-${indice}\\.pdf`));
  }
  assert.match(html, /\d+(?:,\d+)? KB/);
});

test('otro documento y un radicado inexistente muestran el mismo mensaje', async () => {
  const ingreso = crearSolicitudAna();
  const cliente = crearCliente();
  const otroDocumento = await enviarBusqueda(
    cliente,
    ingreso.radicado,
    '9.999.999.999'
  );
  const htmlOtroDocumento = await otroDocumento.text();
  const inexistente = await enviarBusqueda(
    cliente,
    'SOL-1900-0001',
    seed.aspirantes[0].numero_documento
  );
  const htmlInexistente = await inexistente.text();

  assert.match(htmlOtroDocumento, new RegExp(mensajes.SOLICITUD_NO_ENCONTRADA));
  assert.match(htmlInexistente, new RegExp(mensajes.SOLICITUD_NO_ENCONTRADA));
  assert.doesNotMatch(htmlOtroDocumento, /class="detalle-solicitud"/);
});

test('campos vacíos muestran DATOS_OBLIGATORIOS y errores accesibles', async () => {
  const cliente = crearCliente();
  const respuesta = await enviarBusqueda(cliente, '', '');
  const html = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.match(html, new RegExp(mensajes.DATOS_OBLIGATORIOS));
  assert.equal((html.match(/aria-invalid="true"/g) || []).length, 2);
  assert.equal((html.match(/Campo obligatorio/g) || []).length, 2);
  assert.equal((html.match(/role="alert"/g) || []).length >= 3, true);
});

test('el parámetro radicado se precarga sin tomar el documento de la URL', async () => {
  const cliente = crearCliente();
  const respuesta = await cliente(
    '/consultar-estado?radicado=SOL-2026-0042&numeroDocumento=1.098.111.222'
  );
  const html = await respuesta.text();
  const entradaDocumento = html.match(/<input\b[^>]*id="numeroDocumento"[^>]*>/);

  assert.equal(respuesta.status, 200);
  assert.match(html, /id="radicado"[\s\S]*?value="SOL-2026-0042"/);
  assert.ok(entradaDocumento);
  assert.match(entradaDocumento[0], /value=""/);
});

test('Juan autenticado ve su solicitud Cuenta Aprobada, pero no la de Ana', async () => {
  const ana = seed.aspirantes[0];
  const anaRadicado = datos.siguienteRadicado(new Date().getFullYear());
  const fechaAna = new Date().toISOString();
  datos.guardarSolicitud({
    radicado: anaRadicado,
    numero_documento: ana.numero_documento,
    tipo: 'Ingreso',
    programa_interes_id: seed.programas[0].id,
    documentos: [
      {
        tipo: reglas.DOCUMENTOS_REQUERIDOS[0],
        nombre_archivo: 'archivo-privado-ana.pdf',
        tamano: 2048,
      },
    ],
    estado: 'En validación',
    fecha_solicitud: fechaAna,
    observaciones: 'OBSERVACION_PRIVADA_ANA',
    historial: [
      {
        fecha: fechaAna,
        estado: 'En validación',
        observacion: 'OBSERVACION_PRIVADA_ANA',
      },
    ],
  });

  const resultadoCuenta = solicitudCuentaService.solicitarCuenta({
    tipoDocumento: 'CC',
    numeroDocumento: '1.113.456.789',
    nombres: 'Juan Pérez',
    programa: String(seed.programas[0].id),
    correo: 'jperez@unpa.edu.co',
  });
  assert.equal(resultadoCuenta.ok, true);

  const cuentaJuan = datos.usuarioPorDocumento('1.113.456.789');
  assert.ok(cuentaJuan);
  assert.equal(
    passwordService.cambiarPasswordObligatorio(
      cuentaJuan.id,
      'Unpa#2026a',
      'Unpa#2026a'
    ).ok,
    true
  );

  const cliente = crearCliente();
  const login = await iniciarSesion(cliente, resultadoCuenta.usuario, 'Unpa#2026a');
  assert.equal(login.headers.get('location'), '/panel');

  const respuesta = await cliente('/consultar-estado?numeroDocumento=1.098.111.222');
  const html = await respuesta.text();
  assert.equal(respuesta.status, 200);
  assert.match(html, /Mis solicitudes/);
  assert.match(html, new RegExp(resultadoCuenta.radicado));
  assert.match(html, /Cuenta/);
  assert.match(html, /Aprobada/);
  assert.doesNotMatch(html, /Programa de interés|Documentos recibidos/);
  assert.doesNotMatch(html, new RegExp(anaRadicado));
  assert.doesNotMatch(html, /archivo-privado-ana\.pdf/);
  assert.doesNotMatch(html, /OBSERVACION_PRIVADA_ANA/);
  assert.doesNotMatch(html, /1\.098\.111\.222/);
});

test('cmejia sin solicitudes ve SIN_SOLICITUDES', async () => {
  crearUsuario('cmejia', 'Cmejia#2026', 'estudiante', '1.130.987.654');
  const cliente = crearCliente();
  const login = await iniciarSesion(cliente, 'cmejia', 'Cmejia#2026');
  assert.equal(login.headers.get('location'), '/panel');

  const respuesta = await cliente('/consultar-estado');
  const html = await respuesta.text();
  assert.equal(respuesta.status, 200);
  assert.match(html, /Mis solicitudes/);
  assert.match(html, new RegExp(mensajes.SIN_SOLICITUDES));
});

test('el administrador es redirigido a su panel', async () => {
  crearUsuario('admin', 'Admin#2026a', 'administrador');
  const cliente = crearCliente();
  const login = await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  assert.equal(login.headers.get('location'), '/panel-administrativo');

  const respuesta = await cliente('/consultar-estado');
  assert.equal(respuesta.status, 302);
  assert.equal(respuesta.headers.get('location'), '/panel-administrativo');
});
