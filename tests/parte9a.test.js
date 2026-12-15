const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { once } = require('node:events');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte9a-')
);
const variablesEntorno = [
  'DATA_PATH',
  'SESSION_SECRET',
  'NODE_ENV',
  'DEMO_MOSTRAR_PASSWORD',
  'BLOQUEO_MIN',
  'SESION_MIN',
  'TOKEN_MIN',
];
const entornoAnterior = Object.fromEntries(
  variablesEntorno.map((nombre) => [nombre, process.env[nombre]])
);
const directorioAnterior = process.cwd();
const rutaDatos = path.join(directorioTemporal, 'datos.json');

for (const nombre of variablesEntorno) {
  delete process.env[nombre];
}
process.env.DATA_PATH = rutaDatos;
process.env.SESSION_SECRET = 'clave-de-prueba-parte9a';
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

const seed = require('../db/seed.json');
const datos = require('../src/repositories/datos');
datos.inicializarDatos(seed);
const reglas = require('../src/config/reglas');
const credenciales = require('../src/services/credenciales.service');
const parametrosService = require('../src/services/parametros.service');
const authService = require('../src/services/auth.service');
const authController = require('../src/controllers/auth.controller');
const mensajes = require('../src/config/mensajes');
const solicitudCuenta = require('../src/services/solicitud.service');
const solicitudIngreso = require('../src/services/solicitud-ingreso.service');
const gestionSolicitudes = require('../src/services/gestion-solicitudes.service');
const recuperacionService = require('../src/services/recuperacion.service');
const app = require('../app');
const server = app.listen(0);
const servidorListo = once(server, 'listening');
let urlBase;

const actorAdmin = { usuario: 'admin', rol: 'administrador' };
const valoresDefecto = Object.fromEntries(
  reglas.DEFINICION_PARAMETROS.map(({ clave, defecto }) => [clave, defecto])
);

// RF2.3 y RN-03: crea cuentas de prueba con los campos que consume autenticación.
function crearUsuario(usuario, cambios = {}) {
  return datos.guardarUsuario({
    usuario,
    password_hash: credenciales.hashear(cambios.password || 'Correcta#2026'),
    rol: cambios.rol || 'estudiante',
    numero_documento: cambios.numeroDocumento || null,
    estado: 'Activo',
    debe_cambiar_password: cambios.debeCambiarPassword ? 1 : 0,
    password_temporal_vence: cambios.venceEn || null,
    intentos_fallidos: cambios.intentosFallidos || 0,
    bloqueado_hasta: cambios.bloqueadoHasta || null,
    bloqueos_hoy: cambios.bloqueosHoy || 0,
    fecha_bloqueos: cambios.fechaBloqueos || null,
    bloqueo_manual: cambios.bloqueoManual ? 1 : 0,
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

function enviarLogin(cliente, usuario, password) {
  return cliente('/iniciar-sesion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ usuario, password }).toString(),
  });
}

function actualizar(valores) {
  return parametrosService.actualizarParametros(actorAdmin, valores);
}

test.before(async () => {
  await servidorListo;
  urlBase = `http://localhost:${server.address().port}`;
  app.get('/__test/marcar-inactividad', (req, res, next) => {
    const inactividad =
      parametrosService.obtenerParametro('sesionMinutos') * 60 * 1000 + 1;
    req.session.ultimaActividad = Date.now() - inactividad;
    req.session.save((error) => {
      if (error) {
        return next(error);
      }
      return res.status(204).end();
    });
  });
});

test.beforeEach(() => {
  for (const nombre of ['BLOQUEO_MIN', 'SESION_MIN', 'TOKEN_MIN']) {
    delete process.env[nombre];
  }
  datos.inicializarDatos(seed);
});

test.after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  );
  process.chdir(directorioAnterior);
  fs.rmSync(directorioTemporal, { recursive: true, force: true });
  for (const [nombre, valor] of Object.entries(entornoAnterior)) {
    if (valor === undefined) {
      delete process.env[nombre];
    } else {
      process.env[nombre] = valor;
    }
  }
});

test('regresa valores por defecto y lee como vacío un archivo antiguo sin parámetros', () => {
  const archivo = JSON.parse(fs.readFileSync(rutaDatos, 'utf8'));
  delete archivo.parametros;
  fs.writeFileSync(rutaDatos, JSON.stringify(archivo));

  assert.deepEqual(datos.leerParametros(), {});
  const copia = datos.leerParametros();
  copia.vigenciaTemporalHoras = 1;
  assert.deepEqual(parametrosService.obtenerParametros(), valoresDefecto);
});

test('prioriza el valor guardado sobre el entorno y omite variables inválidas', () => {
  process.env.BLOQUEO_MIN = ' 7 ';
  process.env.SESION_MIN = '12';
  process.env.TOKEN_MIN = '60';
  assert.equal(parametrosService.obtenerParametro('bloqueoMinutos'), 7);
  assert.equal(parametrosService.obtenerParametro('sesionMinutos'), 12);
  assert.equal(
    parametrosService.obtenerParametro('tokenRecuperacionMinutos'),
    60
  );
  assert.deepEqual(actualizar({ bloqueoMinutos: '9' }), {
    ok: true,
    cambios: [{ clave: 'bloqueoMinutos', antes: 7, despues: 9 }],
  });
  assert.equal(parametrosService.obtenerParametro('bloqueoMinutos'), 9);

  datos.guardarParametros({});
  for (const valor of ['1.5', '1e2', '1441', '']) {
    process.env.BLOQUEO_MIN = valor;
    assert.equal(parametrosService.obtenerParametro('bloqueoMinutos'), 15);
  }
});

test('restablecer conserva los valores del entorno cuando están vigentes', () => {
  process.env.SESION_MIN = '12';
  actualizar({ sesionMinutos: 20 });
  assert.equal(parametrosService.obtenerParametro('sesionMinutos'), 20);
  assert.deepEqual(parametrosService.restablecerParametros(actorAdmin), {
    ok: true,
  });
  assert.equal(parametrosService.obtenerParametro('sesionMinutos'), 12);
});

test('actualiza varios parámetros como enteros y registra solo claves y números', () => {
  const resultado = actualizar({
    vigenciaTemporalHoras: ' 24 ',
    maxIntentosFallidos: '2',
    tokenRecuperacionMinutos: '45',
    parametroDesconocido: 'se ignora',
  });

  assert.equal(resultado.ok, true);
  assert.deepEqual(
    datos.leerParametros(),
    {
      vigenciaTemporalHoras: 24,
      maxIntentosFallidos: 2,
      tokenRecuperacionMinutos: 45,
    }
  );
  const evento = datos.listarBitacora().at(-1);
  assert.equal(evento.evento, 'PARAMETROS_ACTUALIZADOS');
  assert.equal(evento.actor, 'admin');
  assert.match(evento.detalle, /^vigenciaTemporalHoras: 72 -> 24; maxIntentosFallidos: 3 -> 2; tokenRecuperacionMinutos: 30 -> 45$/);
  assert.doesNotMatch(evento.detalle, /[A-Za-zÁÉÍÓÚáéíóú]+@[A-Za-z]+/);
});

test('rechaza roles distintos del administrador sin cambiar valores', () => {
  const antes = datos.leerParametros();
  for (const actor of [
    { usuario: 'personal', rol: 'personal' },
    { usuario: 'estudiante', rol: 'estudiante' },
  ]) {
    assert.deepEqual(
      parametrosService.actualizarParametros(actor, {
        vigenciaTemporalHoras: 24,
      }),
      { ok: false, tipo: 'sin_permiso' }
    );
  }

  assert.deepEqual(datos.leerParametros(), antes);
  assert.equal(
    datos.listarBitacora().filter((evento) => evento.evento === 'ACCESO_DENEGADO')
      .length,
    2
  );
  assert.ok(datos.listarBitacora().every((evento) => !evento.detalle.includes('24')));
});

test('valida todo el envío y no persiste cambios parciales', () => {
  const resultado = actualizar({
    maxIntentosFallidos: '2',
    bloqueoMinutos: ' ',
    maxBloqueosPorDia: '11',
    sesionMinutos: '1.5',
    tokenRecuperacionMinutos: 'texto',
  });

  assert.deepEqual(resultado, {
    ok: false,
    tipo: 'invalido',
    errores: {
      bloqueoMinutos: 'vacio',
      maxBloqueosPorDia: 'rango',
      sesionMinutos: 'entero',
      tokenRecuperacionMinutos: 'entero',
    },
  });
  assert.deepEqual(datos.leerParametros(), {});
  assert.equal(datos.listarBitacora().length, 0);
});

test('ignora actualizaciones sin cambios y restablece la sección persistida', () => {
  assert.deepEqual(actualizar({ vigenciaTemporalHoras: '72' }), {
    ok: true,
    cambios: [],
  });
  assert.equal(datos.listarBitacora().length, 0);

  actualizar({ vigenciaTemporalHoras: 24 });
  assert.deepEqual(parametrosService.restablecerParametros(actorAdmin), {
    ok: true,
  });
  assert.deepEqual(datos.leerParametros(), {});
  assert.deepEqual(parametrosService.obtenerParametros(), valoresDefecto);
  assert.equal(datos.listarBitacora().at(-1).evento, 'PARAMETROS_RESTABLECIDOS');
});

test('la vigencia temporal nueva aplica a CU_001 y CU_007 sin alterar las ya emitidas', () => {
  const vencimientoAnterior = credenciales.calcularVencimiento();
  crearUsuario('temporal-anterior', {
    password: 'Temporal#2026',
    debeCambiarPassword: true,
    venceEn: vencimientoAnterior,
  });
  actualizar({ vigenciaTemporalHoras: 24 });

  const inicio = Date.now();
  const venceCuenta = solicitudCuenta.solicitarCuenta({
    tipoDocumento: 'CC',
    numeroDocumento: '1.113.456.789',
    nombres: 'Juan Pérez Gómez',
    programa: '1',
    correo: 'jperez@unpa.edu.co',
  });
  const fin = Date.now();
  assert.equal(venceCuenta.ok, true);
  assert.ok(
    Date.parse(venceCuenta.venceEn) >= inicio + 24 * 60 * 60 * 1000 &&
      Date.parse(venceCuenta.venceEn) <= fin + 24 * 60 * 60 * 1000
  );
  assert.match(
    datos.obtenerDatos().correos[0].cuerpo,
    /Contraseña temporal vigente por 24 horas/
  );

  const solicitud = solicitudIngreso.solicitarIngreso({
    tipoDocumento: 'CC',
    numeroDocumento: '1.098.111.222',
    nombres: 'Ana Lucía Torres Rivas',
    correo: 'atorres@correo.com',
    programaInteresId: '1',
    documentos: reglas.DOCUMENTOS_REQUERIDOS.map((tipo, indice) => ({
      tipo,
      nombreArchivo: `ana-${indice}.pdf`,
      tamano: 2048,
    })),
  });
  const ahora = new Date();
  const aprobacion = gestionSolicitudes.decidirSolicitud(
    actorAdmin,
    solicitud.radicado,
    'aprobar',
    'Validación completada.',
    ahora
  );
  assert.equal(
    Date.parse(aprobacion.venceEn),
    ahora.getTime() + 24 * 60 * 60 * 1000
  );

  const inicioAnterior = authService.iniciarSesion(
    'temporal-anterior',
    'Temporal#2026',
    new Date(Date.parse(vencimientoAnterior) - 22 * 60 * 60 * 1000)
  );
  assert.equal(inicioAnterior.ok, true);
  assert.equal(
    datos.buscarUsuario('temporal-anterior').password_temporal_vence,
    vencimientoAnterior
  );
});

test('el segundo fallo bloquea con el umbral vigente y muestra el número actualizado', async () => {
  actualizar({ maxIntentosFallidos: 2, bloqueoMinutos: 5 });
  crearUsuario('fallos', { password: 'Correcta#2026' });
  const cliente = crearCliente();

  const primerFallo = await enviarLogin(cliente, 'fallos', 'Incorrecta#2026');
  assert.equal(primerFallo.status, 303);
  const formulario = await cliente('/iniciar-sesion');
  assert.match(await formulario.text(), /Intento 1 de 2/);

  const segundoFallo = await enviarLogin(cliente, 'fallos', 'Incorrecta#2026');
  assert.equal(segundoFallo.headers.get('location'), '/cuenta-bloqueada');
  const pantallaBloqueo = await cliente('/cuenta-bloqueada');
  const html = await pantallaBloqueo.text();
  assert.match(html, /bloqueada temporalmente por 2 intentos fallidos/);
  assert.match(html, /en 5 minutos/);
});

test('el bloqueo nuevo usa su duración vigente y el bloqueo existente conserva su vencimiento', () => {
  const ahora = new Date('2026-12-15T12:00:00.000Z');
  const venceAnterior = new Date(ahora.getTime() + 15 * 60 * 1000).toISOString();
  crearUsuario('bloqueo-anterior', {
    password: 'Correcta#2026',
    bloqueadoHasta: venceAnterior,
  });
  crearUsuario('bloqueo-nuevo', { password: 'Correcta#2026' });
  actualizar({ maxIntentosFallidos: 1, bloqueoMinutos: 5 });

  const anterior = authService.iniciarSesion(
    'bloqueo-anterior',
    'Correcta#2026',
    new Date(ahora.getTime() + 10 * 60 * 1000)
  );
  assert.deepEqual(anterior, {
    ok: false,
    tipo: 'bloqueado',
    hasta: venceAnterior,
  });

  const nuevo = authService.iniciarSesion(
    'bloqueo-nuevo',
    'Incorrecta#2026',
    ahora
  );
  assert.equal(nuevo.tipo, 'bloqueado');
  assert.equal(
    nuevo.hasta,
    new Date(ahora.getTime() + 5 * 60 * 1000).toISOString()
  );
});

test('el umbral vigente de bloqueos diarios envía a desbloqueo manual', () => {
  const ahora = new Date('2026-12-15T12:00:00.000Z');
  crearUsuario('bloqueos', { password: 'Correcta#2026' });
  actualizar({
    maxIntentosFallidos: 1,
    bloqueoMinutos: 1,
    maxBloqueosPorDia: 1,
  });

  const primero = authService.iniciarSesion(
    'bloqueos',
    'Incorrecta#2026',
    ahora
  );
  assert.equal(primero.tipo, 'bloqueado');
  const segundo = authService.iniciarSesion(
    'bloqueos',
    'Incorrecta#2026',
    new Date(ahora.getTime() + 60 * 1000 + 1)
  );
  assert.deepEqual(segundo, { ok: false, tipo: 'bloqueo_admin' });
  assert.equal(datos.buscarUsuario('bloqueos').bloqueo_manual, 1);

  let locales;
  authController.mostrarCuentaBloqueada(
    { session: { bloqueoLogin: { tipo: 'bloqueo_admin' } } },
    {
      render(_vista, valores) {
        locales = valores;
      },
    }
  );
  assert.equal(locales.notaBloqueos, mensajes.NOTA_BLOQUEOS_DIA(1));
});

test('los enlaces nuevos usan la vigencia actual y los anteriores conservan su fecha', () => {
  crearUsuario('cmejia', {
    password: 'Correcta#2026',
    numeroDocumento: '1.130.987.654',
  });
  const ahora = new Date('2026-12-15T12:00:00.000Z');
  recuperacionService.solicitarRecuperacion('cmejia@unpa.edu.co', ahora);
  const anterior = datos.obtenerDatos().recuperaciones[0];
  actualizar({ tokenRecuperacionMinutos: 10 });

  recuperacionService.solicitarRecuperacion(
    'cmejia@unpa.edu.co',
    new Date(ahora.getTime() + 1000)
  );
  const recuperaciones = datos.obtenerDatos().recuperaciones;
  assert.equal(recuperaciones[0].vence_en, anterior.vence_en);
  assert.equal(recuperaciones[0].usado, true);
  assert.equal(
    Date.parse(recuperaciones[1].vence_en),
    ahora.getTime() + 1000 + 10 * 60 * 1000
  );
  assert.match(
    datos.obtenerDatos().correos.at(-1).cuerpo,
    /El enlace vence en 10 minutos/
  );
});

test('la sesión HTTP expira con el valor vigente y la cookie dura más', async () => {
  actualizar({ sesionMinutos: 5 });
  crearUsuario('admin', { rol: 'administrador', password: 'Admin#2026a' });
  const cliente = crearCliente();
  const ahora = Date.now();
  const ingreso = await enviarLogin(cliente, 'admin', 'Admin#2026a');
  assert.equal(ingreso.headers.get('location'), '/panel-administrativo');
  const cookie = ingreso.headers.get('set-cookie');
  const expiracion = new Date(cookie.match(/Expires=([^;]+)/i)[1]).getTime();
  assert.ok(expiracion - ahora > 5 * 60 * 1000);
  assert.ok(expiracion - ahora < 15 * 60 * 1000);

  const prepararExpiracion = await cliente('/__test/marcar-inactividad');
  assert.equal(prepararExpiracion.status, 204);
  const panel = await cliente('/panel-administrativo');
  assert.equal(panel.status, 302);
  assert.equal(panel.headers.get('location'), '/iniciar-sesion');
  assert.equal(
    datos.listarBitacora().filter((evento) => evento.evento === 'SESION_EXPIRADA')
      .length,
    1
  );
});
