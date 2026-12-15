const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { once } = require('node:events');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte9b-')
);
const nombresVariables = [
  'DATA_PATH',
  'SESSION_SECRET',
  'NODE_ENV',
  'DEMO_MOSTRAR_PASSWORD',
  'BLOQUEO_MIN',
  'SESION_MIN',
  'TOKEN_MIN',
];
const variablesAnteriores = Object.fromEntries(
  nombresVariables.map((nombre) => [nombre, process.env[nombre]])
);
const directorioAnterior = process.cwd();
const rutaDatos = path.join(directorioTemporal, 'datos.json');

for (const nombre of nombresVariables) {
  delete process.env[nombre];
}
process.env.DATA_PATH = rutaDatos;
process.env.SESSION_SECRET = 'clave-de-prueba-parte9b';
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
const parametrosService = require('../src/services/parametros.service');
const server = app.listen(0);
const servidorListo = once(server, 'listening');
let urlBase;

const actorAdmin = { usuario: 'admin', rol: 'administrador' };

// RF2.3 y D4C-1: prepara las cuentas de prueba para las rutas protegidas.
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

// RF2.3: encuentra el formulario real por sus campos o por el texto de su botón.
function extraerFormulario(html, camposRequeridos = [], textoBoton = '') {
  const formularios = [...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)];
  const encontrado = formularios.find(([, atributos, contenido]) => {
    const campos = [
      ...contenido.matchAll(/<(?:input|select|textarea)\b([^>]*)>/gi),
    ]
      .map(([, atributosCampo]) =>
        atributosCampo.match(/\bname="([^"]+)"/i)?.[1]
      )
      .filter(Boolean);
    const action = atributos.match(/\baction="([^"]*)"/i)?.[1];
    const tieneCampos = camposRequeridos.every((campo) =>
      campos.includes(campo)
    );
    const tieneBoton = textoBoton
      ? [...contenido.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/gi)].some(
          ([, texto]) =>
            texto.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim() ===
            textoBoton
        )
      : true;
    return tieneCampos && tieneBoton && Boolean(action);
  });
  assert.ok(encontrado, 'No se encontró el formulario solicitado.');

  const [, atributos, contenido] = encontrado;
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
  assert.ok(action, 'El formulario debe indicar su acción.');
  assert.ok(method, 'El formulario debe indicar su método.');
  return { action, method, campos, valores };
}

// RF2.3 y D4C-5: envía los campos descubiertos en el formulario renderizado.
function enviarFormulario(cliente, formulario, valores = {}) {
  const cuerpo = new URLSearchParams();
  for (const nombre of new Set(formulario.campos)) {
    cuerpo.set(
      nombre,
      Object.hasOwn(valores, nombre)
        ? String(valores[nombre])
        : formulario.valores[nombre] || ''
    );
  }
  return cliente(formulario.action, {
    method: formulario.method.toUpperCase(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: cuerpo.toString(),
  });
}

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

async function iniciarSesion(cliente, usuario, password) {
  const pagina = await cliente('/iniciar-sesion');
  const formulario = extraerFormulario(await pagina.text(), [
    'usuario',
    'password',
  ]);
  return enviarFormulario(cliente, formulario, { usuario, password });
}

async function obtenerFormularioParametros(cliente) {
  const respuesta = await cliente('/parametros');
  const html = await respuesta.text();
  assert.equal(respuesta.status, 200);
  const claves = reglas.DEFINICION_PARAMETROS.map(({ clave }) => clave);
  return { respuesta, html, formulario: extraerFormulario(html, claves) };
}

test.before(async () => {
  await servidorListo;
  urlBase = `http://localhost:${server.address().port}`;
});

test.beforeEach(() => {
  for (const nombre of ['BLOQUEO_MIN', 'SESION_MIN', 'TOKEN_MIN']) {
    delete process.env[nombre];
  }
  datos.inicializarDatos(seed);
  reglas.MOSTRAR_PASSWORD_DEMO = true;
  crearUsuario('admin', 'Admin#2026a', 'administrador');
  crearUsuario('personal', 'Personal#2026a', 'personal');
  crearUsuario('estudiante', 'Estudiante#2026a', 'estudiante');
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

test('el administrador ve los seis parámetros vigentes; los demás roles no acceden', async () => {
  const clienteAdmin = crearCliente();
  await iniciarSesion(clienteAdmin, 'admin', 'Admin#2026a');
  const { html, formulario } = await obtenerFormularioParametros(clienteAdmin);
  assert.equal(formulario.action, '/parametros');
  assert.equal(formulario.method.toLowerCase(), 'post');

  const vigentes = parametrosService.obtenerParametros();
  for (const definicion of reglas.DEFINICION_PARAMETROS) {
    assert.ok(
      formulario.campos.includes(definicion.clave),
      `Falta el campo ${definicion.clave}.`
    );
    assert.equal(formulario.valores[definicion.clave], String(vigentes[definicion.clave]));
    assert.match(html, new RegExp(definicion.etiqueta));
    assert.match(html, new RegExp(`\\(${definicion.unidad}\\)`));
    assert.match(
      html,
      new RegExp(
        mensajes.AYUDA_RANGO_PARAMETRO(
          definicion.min,
          definicion.max,
          definicion.defecto,
          definicion.unidad
        )
      )
    );
  }
  assert.equal(formulario.campos.length, 6);

  for (const [usuario, password] of [
    ['personal', 'Personal#2026a'],
    ['estudiante', 'Estudiante#2026a'],
  ]) {
    const cliente = crearCliente();
    await iniciarSesion(cliente, usuario, password);
    const respuesta = await cliente('/parametros');
    assert.equal(respuesta.status, 403);
    assert.match(await respuesta.text(), new RegExp(mensajes.ACCESO_DENEGADO));
  }

  const anonimo = await crearCliente()('/parametros');
  assert.equal(anonimo.status, 302);
  assert.equal(anonimo.headers.get('location'), '/iniciar-sesion');
});

test('guarda por PRG, muestra el éxito de una vez y el login usa el umbral guardado', async () => {
  const admin = crearCliente();
  await iniciarSesion(admin, 'admin', 'Admin#2026a');
  const { formulario } = await obtenerFormularioParametros(admin);
  const guardado = await enviarFormulario(admin, formulario, {
    maxIntentosFallidos: '2',
  });
  assert.equal(guardado.status, 303);
  assert.equal(guardado.headers.get('location'), formulario.action);
  assert.equal(parametrosService.obtenerParametro('maxIntentosFallidos'), 2);

  const paginaResultado = await admin(guardado.headers.get('location'));
  const htmlResultado = await paginaResultado.text();
  assert.match(htmlResultado, new RegExp(mensajes.PARAMETROS_ACTUALIZADOS));
  assert.match(htmlResultado, /value="2"/);
  assert.doesNotMatch(await (await admin('/parametros')).text(), new RegExp(mensajes.PARAMETROS_ACTUALIZADOS));

  const usuario = datos.guardarUsuario({
    usuario: 'fallos',
    password_hash: credenciales.hashear('Correcta#2026'),
    rol: 'estudiante',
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
  assert.ok(usuario);
  const clienteFallos = crearCliente();
  await iniciarSesion(clienteFallos, 'fallos', 'Incorrecta#2026');
  const login = await clienteFallos('/iniciar-sesion');
  assert.match(await login.text(), /Intento 1 de 2/);
});

test('guardar sin cambios muestra el mensaje informativo', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  const { formulario } = await obtenerFormularioParametros(cliente);
  const respuesta = await enviarFormulario(cliente, formulario);
  assert.equal(respuesta.status, 303);
  const resultado = await cliente(respuesta.headers.get('location'));
  assert.match(
    await resultado.text(),
    new RegExp(mensajes.PARAMETROS_SIN_CAMBIOS)
  );
  assert.deepEqual(datos.leerParametros(), {});
});

test('cada entrada inválida conserva el campo y bloquea todos los cambios', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  const intentos = [
    { clave: 'vigenciaTemporalHoras', valor: '24.5', mensaje: mensajes.PARAMETRO_ENTERO },
    { clave: 'maxBloqueosPorDia', valor: '', mensaje: mensajes.PARAMETRO_ENTERO },
    { clave: 'tokenRecuperacionMinutos', valor: 'texto', mensaje: mensajes.PARAMETRO_ENTERO },
    {
      clave: 'bloqueoMinutos',
      valor: '1441',
      mensaje: mensajes.PARAMETRO_RANGO(
        reglas.DEFINICION_PARAMETROS.find(
          ({ clave }) => clave === 'bloqueoMinutos'
        ).min,
        reglas.DEFINICION_PARAMETROS.find(
          ({ clave }) => clave === 'bloqueoMinutos'
        ).max
      ),
    },
  ];

  for (const intento of intentos) {
    const { formulario } = await obtenerFormularioParametros(cliente);
    const respuesta = await enviarFormulario(cliente, formulario, {
      [intento.clave]: intento.valor,
      sesionMinutos: '20',
    });
    assert.equal(respuesta.status, 303);
    const pagina = await cliente(respuesta.headers.get('location'));
    const html = await pagina.text();
    assert.match(html, new RegExp(mensajes.PARAMETROS_INVALIDOS));

    const control = html.match(
      new RegExp(`<input\\b(?=[^>]*\\bname="${intento.clave}")[^>]*>`, 'i')
    )?.[0];
    assert.ok(control, `No se encontró el campo ${intento.clave}.`);
    assert.match(control, /aria-invalid="true"/);
    assert.match(
      control,
      new RegExp(`aria-describedby="[^"]*ayuda-${intento.clave}[^"]*error-${intento.clave}`)
    );
    assert.match(control, new RegExp(`value="${intento.valor}"`));
    assert.match(html, new RegExp(intento.mensaje));
    assert.match(html, new RegExp(`id="error-${intento.clave}" role="alert"`));
    assert.deepEqual(datos.leerParametros(), {});
  }
});

test('la confirmación no cambia valores; cancelar vuelve y confirmar restablece', async () => {
  const cliente = crearCliente();
  await iniciarSesion(cliente, 'admin', 'Admin#2026a');
  let formularioPrincipal = (await obtenerFormularioParametros(cliente)).formulario;
  const actualizacion = await enviarFormulario(cliente, formularioPrincipal, {
    vigenciaTemporalHoras: '24',
  });
  await cliente(actualizacion.headers.get('location'));
  assert.equal(parametrosService.obtenerParametro('vigenciaTemporalHoras'), 24);

  const confirmacion = await cliente('/parametros/restablecer');
  const htmlConfirmacion = await confirmacion.text();
  assert.equal(confirmacion.status, 200);
  assert.match(htmlConfirmacion, new RegExp(mensajes.CONFIRMAR_RESTABLECER));
  assert.equal(parametrosService.obtenerParametro('vigenciaTemporalHoras'), 24);

  const cancelacion = extraerHrefPorTexto(
    htmlConfirmacion,
    mensajes.BOTON_CANCELAR
  );
  assert.equal(cancelacion, '/parametros');
  assert.equal((await cliente(cancelacion)).status, 200);
  assert.equal(parametrosService.obtenerParametro('vigenciaTemporalHoras'), 24);

  const segundaConfirmacion = await cliente('/parametros/restablecer');
  const formularioConfirmacion = extraerFormulario(
    await segundaConfirmacion.text(),
    [],
    mensajes.BOTON_CONFIRMAR_RESTABLECER
  );
  assert.equal(formularioConfirmacion.method.toLowerCase(), 'post');
  const restablecimiento = await enviarFormulario(
    cliente,
    formularioConfirmacion
  );
  assert.equal(restablecimiento.status, 303);
  const resultado = await cliente(restablecimiento.headers.get('location'));
  assert.match(
    await resultado.text(),
    new RegExp(mensajes.PARAMETROS_RESTABLECIDOS)
  );
  assert.deepEqual(datos.leerParametros(), {});
  assert.equal(
    parametrosService.obtenerParametro('vigenciaTemporalHoras'),
    reglas.DEFINICION_PARAMETROS.find(
      ({ clave }) => clave === 'vigenciaTemporalHoras'
    ).defecto
  );
});

test('el panel y el POST de parámetros son exclusivos del administrador', async () => {
  const personal = crearCliente();
  await iniciarSesion(personal, 'personal', 'Personal#2026a');
  const htmlPersonal = await (await personal('/panel-administrativo')).text();
  assert.doesNotMatch(htmlPersonal, new RegExp(mensajes.TARJETA_PARAMETROS));

  const admin = crearCliente();
  await iniciarSesion(admin, 'admin', 'Admin#2026a');
  const htmlAdmin = await (await admin('/panel-administrativo')).text();
  assert.equal(
    extraerHrefPorTexto(htmlAdmin, mensajes.TARJETA_PARAMETROS),
    '/parametros'
  );
  const formulario = (
    await obtenerFormularioParametros(admin)
  ).formulario;
  const respuestaNoAutorizada = await enviarFormulario(
    personal,
    formulario,
    {}
  );
  assert.equal(respuestaNoAutorizada.status, 403);
  assert.match(
    await respuestaNoAutorizada.text(),
    new RegExp(mensajes.ACCESO_DENEGADO)
  );
  assert.deepEqual(datos.leerParametros(), {});
});
