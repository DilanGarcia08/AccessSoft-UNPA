const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const ejs = require('ejs');
const { spawnSync } = require('node:child_process');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte3b-')
);
const rutaAnterior = process.env.DATA_PATH;
const entornoAnterior = process.env.NODE_ENV;
const demoPasswordAnterior = process.env.DEMO_MOSTRAR_PASSWORD;
process.env.DATA_PATH = path.join(directorioTemporal, 'datos.json');
process.env.NODE_ENV = 'test';
process.env.DEMO_MOSTRAR_PASSWORD = '1';

const datos = require('../src/repositories/datos');
const seed = require('../db/seed.json');
const reglas = require('../src/config/reglas');
const mensajes = require('../src/config/mensajes');
const credenciales = require('../src/services/credenciales.service');
const academusoftService = require('../src/services/academusoft.service');
const solicitudService = require('../src/services/solicitud.service');
const authService = require('../src/services/auth.service');
const solicitudController = require('../src/controllers/solicitud.controller');
const hashCarlos = credenciales.hashear('Cmejia#2026');
const programaSistemasId = seed.programas
  .find((programa) => programa.nombre === 'Ingeniería de Sistemas').id;
const programaNegociosId = seed.programas
  .find(
    (programa) =>
      programa.nombre === 'Administración de Negocios Internacionales'
  ).id;

// RF5.3: prepara el archivo temporal de ejemplo para cada caso.
function prepararDatosPrueba() {
  datos.inicializarDatos(seed);
  datos.guardarUsuario({
    usuario: 'cmejia',
    password_hash: hashCarlos,
    rol: 'estudiante',
    numero_documento: '1.130.987.654',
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

// RF1.1: construye datos de formulario para cada caso de prueba.
function datosPara(numeroDocumento, nombres, correo, cambios = {}) {
  return {
    tipoDocumento: 'CC',
    numeroDocumento,
    nombres,
    programa: String(programaSistemasId),
    correo,
    ...cambios,
  };
}

test.beforeEach(prepararDatosPrueba);

// RF5.3: elimina solamente el directorio temporal creado para estas pruebas.
test.after(() => {
  fs.rmSync(directorioTemporal, { recursive: true, force: true });

  if (rutaAnterior === undefined) {
    delete process.env.DATA_PATH;
  } else {
    process.env.DATA_PATH = rutaAnterior;
  }
  if (entornoAnterior === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = entornoAnterior;
  }
  if (demoPasswordAnterior === undefined) {
    delete process.env.DEMO_MOSTRAR_PASSWORD;
  } else {
    process.env.DEMO_MOSTRAR_PASSWORD = demoPasswordAnterior;
  }
});

// D9 y RF3.1: el catálogo se comparte con el formulario y futuros formularios de CU_005.
test('lista el catálogo de programas del seed', () => {
  assert.deepEqual(
    academusoftService.listarProgramas().map((programa) => programa.nombre),
    [
      'Ingeniería de Sistemas',
      'Arquitectura',
      'Administración de Negocios Internacionales',
      'Sociología',
      'Agronomía',
      'Agronomía del Trópico Húmedo',
    ]
  );
});

test('Juan Pérez muestra la clave demo y permite iniciar sesión con cambio obligatorio', async () => {
  assert.equal(reglas.MOSTRAR_PASSWORD_DEMO, true);
  const resultado = solicitudService.solicitarCuenta(
    datosPara(
      '1.113.456.789',
      'Juan Pérez',
      'JPEREZ@UNPA.EDU.CO'
    )
  );

  assert.equal(resultado.ok, true);
  assert.match(resultado.radicado, /^SOL-\d{4}-\d{4}$/);
  assert.equal(resultado.usuario, 'jperez');
  assert.equal(resultado.correo, 'jperez@unpa.edu.co');
  assert.equal(resultado.correoEnviado, true);
  assert.equal(typeof resultado.passwordTemporal, 'string');

  const usuario = datos.buscarUsuario('jperez');
  assert.equal(bcrypt.getRounds(usuario.password_hash), 10);
  assert.equal(
    credenciales.verificar(resultado.passwordTemporal, usuario.password_hash),
    true
  );
  assert.equal(usuario.debe_cambiar_password, 1);
  assert.equal(usuario.password_temporal_vence, resultado.venceEn);
  const estadoInicial = datos.obtenerDatos();
  assert.equal(
    estadoInicial.correos[0].cuerpo.includes(resultado.passwordTemporal),
    true
  );
  assert.equal(
    JSON.stringify(estadoInicial.solicitudes).includes(resultado.passwordTemporal),
    false
  );
  assert.equal(
    JSON.stringify(estadoInicial.bitacora).includes(resultado.passwordTemporal),
    false
  );
  assert.deepEqual(
    estadoInicial.bitacora.map((fila) => fila.evento),
    ['SOLICITUD_REGISTRADA', 'CREDENCIALES_GENERADAS']
  );

  const sesionPrg = {
    resultadoSolicitud: {
      datos: {},
      resultado,
    },
  };
  let vistaResultado;
  solicitudController.mostrarResultado(
    { session: sesionPrg },
    {
      render(vista, locales) {
        vistaResultado = { vista, locales };
      },
    }
  );
  assert.equal(sesionPrg.resultadoSolicitud, undefined);
  assert.equal(vistaResultado.vista, 'pages/solicitud-exitosa');
  assert.equal(
    vistaResultado.locales.resultado.passwordTemporal,
    resultado.passwordTemporal
  );
  const htmlExitoso = await ejs.renderFile(
    path.join(__dirname, '..', 'src', 'views', 'pages', 'solicitud-exitosa.ejs'),
    {
      ...vistaResultado.locales,
      usuarioSesion: null,
      tipoAvisoSesion: null,
      avisoSesion: null,
    }
  );
  assert.ok(htmlExitoso.includes(ejs.escapeXML(resultado.passwordTemporal)));
  assert.ok(htmlExitoso.includes(mensajes.LABEL_PASSWORD_TEMPORAL));
  assert.ok(htmlExitoso.includes(mensajes.NOTA_PASSWORD_TEMPORAL_DEMO));
  assert.ok(
    htmlExitoso.includes(
      mensajes.vigenciaTemporal(
        vistaResultado.locales.fechaVencimiento,
        reglas.VIGENCIA_TEMPORAL_HORAS
      )
    )
  );

  const acceso = authService.iniciarSesion(
    resultado.usuario,
    resultado.passwordTemporal
  );
  assert.equal(acceso.ok, true);
  assert.equal(acceso.debeCambiarPassword, true);

  prepararDatosPrueba();
  const resultadoNombreCompleto = solicitudService.solicitarCuenta(
    datosPara(
      '1.113.456.789',
      '  juan   perez gomez  ',
      'jperez@unpa.edu.co'
    )
  );

  assert.equal(resultadoNombreCompleto.ok, true);
  assert.equal(resultadoNombreCompleto.usuario, 'jperez');
  const estado = datos.obtenerDatos();
  assert.equal(estado.correos[0].destinatario, 'jperez@unpa.edu.co');
  assert.equal(estado.correos[0].estado, 'Enviada');
  assert.equal(estado.solicitudes.length, 1);
  assert.equal(estado.solicitudes[0].tipo, 'Cuenta');
  assert.equal(estado.solicitudes[0].historial[0].estado, 'Aprobada');
});

test('con DEMO_MOSTRAR_PASSWORD=0 no devuelve ni renderiza la clave temporal', () => {
  const rutaDatos = path.join(directorioTemporal, 'datos-demo-desactivado.json');
  const script = `
    const assert = require('node:assert/strict');
    const datos = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'repositories', 'datos'))});
    const seed = require(${JSON.stringify(path.join(__dirname, '..', 'db', 'seed.json'))});
    const servicio = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'services', 'solicitud.service'))});
    const ejs = require('ejs');
    const mensajes = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'config', 'mensajes'))});
    const parametros = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'services', 'parametros.service'))});
    (async () => {
      datos.inicializarDatos(seed);
      const resultado = servicio.solicitarCuenta({
        tipoDocumento: 'CC',
        numeroDocumento: '1.113.456.789',
        nombres: 'Juan Pérez',
        programa: String(seed.programas.find((programa) => programa.nombre === 'Ingeniería de Sistemas').id),
        correo: 'jperez@unpa.edu.co',
      });
      assert.equal(resultado.ok, true);
      assert.equal(resultado.passwordTemporal, undefined);
      assert.equal(
        Object.prototype.hasOwnProperty.call(resultado, 'passwordTemporal'),
        false
      );
      const correo = datos.obtenerDatos().correos[0].cuerpo;
      const password = correo.match(/Contraseña temporal: ([^\\\\r\\\\n]+)/)[1];
      assert.ok(password);
      const html = await ejs.renderFile(
        ${JSON.stringify(path.join(__dirname, '..', 'src', 'views', 'pages', 'solicitud-exitosa.ejs'))},
        {
          mensajes,
          resultado,
          fechaVencimiento: '13/12/2026',
          vigenciaTemporalHoras: parametros.obtenerParametro('vigenciaTemporalHoras'),
          usuarioSesion: null,
          tipoAvisoSesion: null,
          avisoSesion: null,
        }
      );
      assert.equal(html.includes(password), false);
      assert.equal(html.includes('resumen__password-demo'), false);
      assert.equal(html.includes(mensajes.NOTA_PASSWORD_TEMPORAL_DEMO), false);

      const recuperacion = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'services', 'recuperacion.service'))});
      const resultadoRecuperacion = recuperacion.solicitarRecuperacion('jperez@unpa.edu.co');
      assert.equal(resultadoRecuperacion.enlace, undefined);
      const correoRecuperacion = datos.obtenerDatos().correos.at(-1).cuerpo;
      assert.ok(correoRecuperacion.includes('restablecer-contrasena/'));
      const htmlRecuperacion = await ejs.renderFile(
        ${JSON.stringify(path.join(__dirname, '..', 'src', 'views', 'pages', 'recuperacion-enviada.ejs'))},
        {
          mensajes,
          resultado: {
            ...resultadoRecuperacion,
            mensaje: mensajes.RECUPERACION_ENVIADA(
              parametros.obtenerParametro('tokenRecuperacionMinutos')
            ),
          },
          usuarioSesion: null,
          tipoAvisoSesion: null,
          avisoSesion: null,
        }
      );
      assert.equal(htmlRecuperacion.includes('restablecer-contrasena/'), false);
      assert.equal(htmlRecuperacion.includes(password), false);
      assert.equal(htmlRecuperacion.includes('enlace-recuperacion-demo'), false);
    })().catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
  `;
  const ejecucion = spawnSync(process.execPath, ['-e', script], {
    encoding: 'utf8',
    env: {
      ...process.env,
      DATA_PATH: rutaDatos,
      DEMO_MOSTRAR_PASSWORD: '0',
    },
  });

  assert.equal(
    ejecucion.status,
    0,
    `La prueba aislada falló:\n${ejecucion.stdout}\n${ejecucion.stderr}`
  );
});

test('la contraseña temporal se muestra si el interruptor falta o no es 0', () => {
  const script = `
    const assert = require('node:assert/strict');
    const datos = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'repositories', 'datos'))});
    const seed = require(${JSON.stringify(path.join(__dirname, '..', 'db', 'seed.json'))});
    const reglas = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'config', 'reglas'))});
    const servicio = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'services', 'solicitud.service'))});
    const ejs = require('ejs');
    const mensajes = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'config', 'mensajes'))});
    const parametros = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'services', 'parametros.service'))});
    (async () => {
      assert.equal(reglas.MOSTRAR_PASSWORD_DEMO, true);
      datos.inicializarDatos(seed);
      const resultado = servicio.solicitarCuenta({
        tipoDocumento: 'CC',
        numeroDocumento: '1.113.456.789',
        nombres: 'Juan Pérez',
        programa: String(seed.programas.find((programa) => programa.nombre === 'Ingeniería de Sistemas').id),
        correo: 'jperez@unpa.edu.co',
      });
      assert.equal(resultado.ok, true);
      assert.equal(typeof resultado.passwordTemporal, 'string');
      const html = await ejs.renderFile(
        ${JSON.stringify(path.join(__dirname, '..', 'src', 'views', 'pages', 'solicitud-exitosa.ejs'))},
        {
          mensajes,
          resultado,
          fechaVencimiento: '13/12/2026',
          vigenciaTemporalHoras: parametros.obtenerParametro('vigenciaTemporalHoras'),
          usuarioSesion: null,
          tipoAvisoSesion: null,
          avisoSesion: null,
        }
      );
      assert.ok(html.includes(ejs.escapeXML(resultado.passwordTemporal)));

      const recuperacion = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'services', 'recuperacion.service'))});
      const resultadoRecuperacion = recuperacion.solicitarRecuperacion('jperez@unpa.edu.co');
      assert.equal(typeof resultadoRecuperacion.enlace, 'string');
      const htmlRecuperacion = await ejs.renderFile(
        ${JSON.stringify(path.join(__dirname, '..', 'src', 'views', 'pages', 'recuperacion-enviada.ejs'))},
        {
          mensajes,
          resultado: {
            ...resultadoRecuperacion,
            mensaje: mensajes.RECUPERACION_ENVIADA(
              parametros.obtenerParametro('tokenRecuperacionMinutos')
            ),
          },
          usuarioSesion: null,
          tipoAvisoSesion: null,
          avisoSesion: null,
        }
      );
      assert.ok(htmlRecuperacion.includes(resultadoRecuperacion.enlace));
    })().catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
  `;

  for (const [indice, valor] of [undefined, '1', ' 1 '].entries()) {
    const entorno = {
      ...process.env,
      DATA_PATH: path.join(directorioTemporal, `datos-demo-${indice}.json`),
    };
    if (valor === undefined) {
      delete entorno.DEMO_MOSTRAR_PASSWORD;
    } else {
      entorno.DEMO_MOSTRAR_PASSWORD = valor;
    }

    const ejecucion = spawnSync(process.execPath, ['-e', script], {
      encoding: 'utf8',
      env: entorno,
    });
    assert.equal(
      ejecucion.status,
      0,
      `El modo demo no mostró la contraseña para ${String(valor)}:\n${ejecucion.stdout}\n${ejecucion.stderr}`
    );
  }
});

test('DEMO_MOSTRAR_PASSWORD solo se apaga con 0 y recorta espacios', () => {
  const rutaReglas = path.join(__dirname, '..', 'src', 'config', 'reglas.js');
  function consultarConfiguracion(valor) {
    const entorno = { ...process.env };
    if (valor === undefined) {
      delete entorno.DEMO_MOSTRAR_PASSWORD;
    } else {
      entorno.DEMO_MOSTRAR_PASSWORD = valor;
    }
    const ejecucion = spawnSync(
      process.execPath,
      ['-e', `console.log(JSON.stringify(require(${JSON.stringify(rutaReglas)}).MOSTRAR_PASSWORD_DEMO))`],
      {
        encoding: 'utf8',
        env: entorno,
      }
    );
    assert.equal(
      ejecucion.status,
      0,
      `No se pudo leer la configuración:\n${ejecucion.stderr}`
    );
    return JSON.parse(ejecucion.stdout.trim().split(/\r?\n/).at(-1));
  }

  assert.equal(consultarConfiguracion(undefined), true);
  assert.equal(consultarConfiguracion('1'), true);
  assert.equal(consultarConfiguracion(' 0 '), false);
  assert.equal(consultarConfiguracion('0'), false);
  assert.equal(consultarConfiguracion('false'), true);
  assert.equal(consultarConfiguracion(' 1 '), true);
});

test('Juan con un programa distinto se rechaza sin revelar qué dato no coincide', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara(
      '1.113.456.789',
      'Juan Pérez Gómez',
      'jperez@unpa.edu.co',
      { programa: String(programaNegociosId) }
    )
  );

  assert.deepEqual(resultado, { ok: false, tipo: 'no_encontrado' });
  const registro = datos.obtenerDatos().bitacora[0];
  assert.equal(registro.actor, 'solicitante');
  assert.equal(registro.detalle, 'datos no coinciden');
  assert.equal(datos.obtenerDatos().solicitudes.length, 0);
});

test('la segunda solicitud de Juan se rechaza por cuenta existente', () => {
  solicitudService.solicitarCuenta(
    datosPara('1.113.456.789', 'Juan Pérez Gómez', 'jperez@unpa.edu.co')
  );
  const resultado = solicitudService.solicitarCuenta(
    datosPara('1.113.456.789', 'Juan Pérez Gómez', 'jperez@unpa.edu.co')
  );

  assert.deepEqual(
    {
      ok: resultado.ok,
      tipo: resultado.tipo,
      usuario: resultado.usuario,
    },
    {
      ok: false,
      tipo: 'cuenta_existente',
      usuario: 'jperez',
    }
  );
  assert.equal(
    datos.obtenerDatos().bitacora.filter(
      (fila) => fila.evento === 'SOLICITUD_RECHAZADA_CUENTA_EXISTENTE'
    ).length,
    1
  );
});

test('María se rechaza por matrícula pendiente', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara(
      '1.107.222.333',
      'María Fernanda Ruiz Cárdenas',
      'mruiz@unpa.edu.co',
      { programa: String(programaNegociosId) }
    )
  );

  assert.equal(resultado.ok, false);
  assert.equal(resultado.tipo, 'matricula');
  assert.equal(resultado.estudiante.numero_documento, '1.107.222.333');
  assert.equal(
    datos.obtenerDatos().bitacora[0].evento,
    'SOLICITUD_RECHAZADA_MATRICULA'
  );
});

test('Carlos se rechaza porque ya tiene cuenta activa', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('1.130.987.654', 'Carlos Andrés Mejía', 'cmejia@unpa.edu.co')
  );

  assert.equal(resultado.ok, false);
  assert.equal(resultado.tipo, 'cuenta_existente');
  assert.equal(resultado.usuario, 'cmejia');
});

test('un documento inexistente se rechaza y registra el evento correspondiente', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('9.999.999.999', 'Persona Desconocida', 'persona@example.com')
  );

  assert.deepEqual(resultado, { ok: false, tipo: 'no_encontrado' });
  assert.equal(
    datos.obtenerDatos().bitacora[0].evento,
    'SOLICITUD_RECHAZADA_NO_ENCONTRADO'
  );
});

test('un nombre que no coincide se rechaza sin revelar los datos personales', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('1.113.456.789', 'Pedro Gómez', 'jperez@unpa.edu.co')
  );

  assert.deepEqual(resultado, { ok: false, tipo: 'no_encontrado' });
  const registro = datos.obtenerDatos().bitacora[0];
  assert.equal(registro.detalle, 'datos no coinciden');
});

test('un correo que no coincide se rechaza aunque exista el documento', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('1.113.456.789', 'Juan Pérez Gómez', 'otro@example.com')
  );

  assert.deepEqual(resultado, { ok: false, tipo: 'no_encontrado' });
  assert.equal(
    datos.obtenerDatos().bitacora[0].evento,
    'SOLICITUD_RECHAZADA_NO_ENCONTRADO'
  );
});

test('los campos vacíos se devuelven antes de consultar Academusoft', () => {
  const resultado = solicitudService.solicitarCuenta({
    tipoDocumento: '',
    numeroDocumento: '',
    nombres: '',
    programa: '',
    correo: '',
  });

  assert.deepEqual(resultado, {
    ok: false,
    tipo: 'datos',
    camposFaltantes: [
      'tipoDocumento',
      'numeroDocumento',
      'nombres',
      'programa',
      'correo',
    ],
  });
});

test('un nombre vacío se devuelve como dato obligatorio', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('1.113.456.789', '', 'jperez@unpa.edu.co')
  );

  assert.deepEqual(resultado, {
    ok: false,
    tipo: 'datos',
    camposFaltantes: ['nombres'],
  });
});

test('un correo con formato inválido se rechaza antes de registrar una solicitud', () => {
  const resultado = solicitudService.solicitarCuenta(
    datosPara('1.113.456.789', 'Juan Pérez Gómez', 'correo-invalido')
  );

  assert.deepEqual(resultado, {
    ok: false,
    tipo: 'correo_invalido',
    camposInvalidos: ['correo'],
  });
  assert.equal(datos.obtenerDatos().solicitudes.length, 0);
});

test('los rechazos no crean registros de solicitud', () => {
  solicitudService.solicitarCuenta(
    datosPara('1.107.222.333', 'María Fernanda Ruiz Cárdenas', 'mruiz@unpa.edu.co', {
      programa: String(programaNegociosId),
    })
  );

  assert.equal(datos.obtenerDatos().solicitudes.length, 0);
});

test('dos solicitudes distintas reciben radicados consecutivos', () => {
  const estado = datos.obtenerDatos();
  estado.estudiantes.push(
    {
      id: 4,
      tipo_documento: 'CC',
      numero_documento: '9.000.000.001',
      primer_nombre: 'Ana',
      segundo_nombre: null,
      primer_apellido: 'Gómez',
      segundo_apellido: null,
      programa_id: programaSistemasId,
      correo: 'ana@example.com',
      matricula_pagada: 1,
      estado_academico: 'Activo',
    },
    {
      id: 5,
      tipo_documento: 'CC',
      numero_documento: '9.000.000.002',
      primer_nombre: 'Luis',
      segundo_nombre: null,
      primer_apellido: 'Vega',
      segundo_apellido: null,
      programa_id: programaSistemasId,
      correo: 'luis@example.com',
      matricula_pagada: 1,
      estado_academico: 'Activo',
    }
  );
  datos.inicializarDatos(estado);

  const primera = solicitudService.solicitarCuenta(
    datosPara('9.000.000.001', 'Ana Gómez', 'ana@example.com')
  );
  const segunda = solicitudService.solicitarCuenta(
    datosPara('9.000.000.002', 'Luis Vega', 'luis@example.com')
  );

  assert.equal(primera.ok, true);
  assert.equal(segunda.ok, true);
  assert.equal(segunda.radicado.slice(0, 9), primera.radicado.slice(0, 9));
  assert.equal(
    Number(segunda.radicado.slice(-4)),
    Number(primera.radicado.slice(-4)) + 1
  );
});
