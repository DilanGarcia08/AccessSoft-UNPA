const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { once } = require('node:events');

const directorioTemporal = fs.mkdtempSync(
  path.join(os.tmpdir(), 'accesssoft-parte5b-')
);
const directorioTrabajoAnterior = process.cwd();
const variablesAnteriores = {
  DATA_PATH: process.env.DATA_PATH,
  SESSION_SECRET: process.env.SESSION_SECRET,
  NODE_ENV: process.env.NODE_ENV,
  DEMO_MOSTRAR_PASSWORD: process.env.DEMO_MOSTRAR_PASSWORD,
};
process.env.DATA_PATH = path.join(directorioTemporal, 'datos.json');
process.env.SESSION_SECRET = 'clave-de-prueba-sesion-parte5b';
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
const reglas = require('../src/config/reglas');
const mensajes = require('../src/config/mensajes');
const server = app.listen(0);
const servidorListo = once(server, 'listening');

// RF3.1: prepara los datos del aspirante Ana y su programa de interés.
function datosAna(cambios = {}) {
  const ana = seed.aspirantes[0];
  return {
    tipoDocumento: ana.tipo_documento,
    numeroDocumento: ana.numero_documento,
    nombres: 'Ana Lucía Torres Rivas',
    correo: ana.correo,
    programaInteresId: String(seed.programas[0].id),
    ...cambios,
  };
}

// RF3.1: construye adjuntos multipart con el tipo documental asignado a cada campo.
function documentosCompletos() {
  return reglas.DOCUMENTOS_REQUERIDOS.map((_, indice) => ({
    indice,
    nombre: `soporte-${indice + 1}.pdf`,
    mime: 'application/pdf',
    contenido: `Documento de prueba ${indice + 1}`,
  }));
}

// RF2.3 y RN-03: crea el usuario necesario para comprobar el redireccionamiento.
function crearUsuario(usuario, password, numeroDocumento) {
  datos.guardarUsuario({
    usuario,
    password_hash: credenciales.hashear(password),
    rol: 'estudiante',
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

// RF3.1: conserva la cookie entre solicitudes HTTP, igual que un navegador.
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

// RF3.1 y D19: envía el formulario real como multipart con objetos Blob.
function enviarIngreso(cliente, campos, archivos = []) {
  const formulario = new FormData();
  for (const [nombre, valor] of Object.entries(campos)) {
    formulario.append(nombre, valor);
  }
  for (const archivo of archivos) {
    formulario.append(
      `documento_${archivo.indice}`,
      new Blob([archivo.contenido], { type: archivo.mime }),
      archivo.nombre
    );
  }

  return cliente('/nueva-solicitud', {
    method: 'POST',
    body: formulario,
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

test('Ana con los tres documentos llega al resultado En validación', async () => {
  const cliente = crearCliente();
  const envio = await enviarIngreso(cliente, datosAna(), documentosCompletos());
  assert.equal(envio.status, 303);
  assert.equal(envio.headers.get('location'), '/nueva-solicitud/resultado');

  const resultado = await cliente('/nueva-solicitud/resultado');
  const html = await resultado.text();
  assert.equal(resultado.status, 200);
  assert.match(html, /Solicitud registrada\. Está en validación por la Oficina de Sistemas\./);
  assert.match(html, /En validación/);
  assert.match(html, /SOL-\d{4}-\d{4}/);
  assert.match(html, /soporte-1\.pdf/);
  assert.match(html, /soporte-2\.pdf/);
  assert.match(html, /soporte-3\.pdf/);
  assert.match(html, /Programa de interés/);
  assert.match(html, /Fecha/);

  const alRecargar = await cliente('/nueva-solicitud/resultado');
  assert.equal(alRecargar.status, 302);
  assert.equal(alRecargar.headers.get('location'), '/nueva-solicitud');
});

test('el resultado de solicitud duplicada informa el radicado y no muestra formulario', async () => {
  const cliente = crearCliente();
  const primera = await enviarIngreso(cliente, datosAna(), documentosCompletos());
  assert.equal(primera.headers.get('location'), '/nueva-solicitud/resultado');
  await cliente('/nueva-solicitud/resultado');
  const totalAntesDelDuplicado = datos.obtenerDatos().solicitudes.length;

  const duplicada = await enviarIngreso(cliente, datosAna(), documentosCompletos());
  assert.equal(duplicada.status, 303);
  assert.equal(duplicada.headers.get('location'), '/nueva-solicitud/resultado');

  const resultado = await cliente('/nueva-solicitud/resultado');
  const html = await resultado.text();
  assert.equal(resultado.status, 200);
  assert.match(html, new RegExp(mensajes.SOLICITUD_YA_EN_CURSO));
  assert.match(html, /En validación/);
  assert.match(html, /SOL-\d{4}-\d{4}/);
  assert.match(html, /href="\/consultar-estado\?radicado=SOL-\d{4}-\d{4}"/);
  assert.match(html, /href="\/"/);
  assert.doesNotMatch(html, /<form\b/i);
  assert.equal(datos.obtenerDatos().solicitudes.length, totalAntesDelDuplicado);

  const recarga = await cliente('/nueva-solicitud/resultado');
  assert.equal(recarga.status, 302);
  assert.equal(recarga.headers.get('location'), '/nueva-solicitud');
});

test('Ana con dos documentos queda Pendiente y ve el faltante', async () => {
  const cliente = crearCliente();
  const envio = await enviarIngreso(
    cliente,
    datosAna(),
    documentosCompletos().slice(0, 2)
  );
  const resultado = await cliente(envio.headers.get('location'));
  const html = await resultado.text();

  assert.match(html, /Solicitud registrada, pero faltan documentos/);
  assert.match(html, /Pendiente/);
  assert.match(html, /Resultados de las pruebas Saber 11/);
});

test('Luis con tres documentos recibe el estado Rechazada', async () => {
  const luis = seed.aspirantes[1];
  const cliente = crearCliente();
  const envio = await enviarIngreso(
    cliente,
    {
      tipoDocumento: luis.tipo_documento,
      numeroDocumento: luis.numero_documento,
      nombres: 'Luis Fernando Caicedo Mina',
      correo: luis.correo,
      programaInteresId: String(seed.programas[0].id),
    },
    documentosCompletos()
  );
  const resultado = await cliente(envio.headers.get('location'));
  const html = await resultado.text();

  assert.match(html, /Tu solicitud no cumple los requisitos de admisión\./);
  assert.match(html, /Rechazada/);
});

test('un archivo .exe muestra DOCUMENTO_INVALIDO y no registra solicitud', async () => {
  const cliente = crearCliente();
  const envio = await enviarIngreso(cliente, datosAna(), [
    {
      indice: 0,
      nombre: 'programa.exe',
      mime: 'application/octet-stream',
      contenido: 'contenido ejecutable',
    },
  ]);
  assert.equal(envio.status, 303);
  assert.equal(envio.headers.get('location'), '/nueva-solicitud');

  const formulario = await cliente('/nueva-solicitud');
  const html = await formulario.text();
  assert.match(html, new RegExp(mensajes.DOCUMENTO_INVALIDO));
  assert.match(html, new RegExp(mensajes.AVISO_ARCHIVOS_NO_CONSERVADOS));
  assert.match(html, /value="1\.098\.111\.222"/);
  assert.equal(datos.obtenerDatos().solicitudes.length, 0);
});

test('un archivo mayor a 5 MB muestra DOCUMENTO_INVALIDO', async () => {
  const cliente = crearCliente();
  const envio = await enviarIngreso(cliente, datosAna(), [
    {
      indice: 0,
      nombre: 'documento.pdf',
      mime: 'application/pdf',
      contenido: new Uint8Array(reglas.TAMANO_MAXIMO_DOCUMENTO_BYTES + 1),
    },
  ]);
  assert.equal(envio.status, 303);
  assert.equal(envio.headers.get('location'), '/nueva-solicitud');

  const formulario = await cliente('/nueva-solicitud');
  assert.match(await formulario.text(), new RegExp(mensajes.DOCUMENTO_INVALIDO));
  assert.equal(datos.obtenerDatos().solicitudes.length, 0);
});

test('datos que no coinciden muestran ASPIRANTE_NO_ENCONTRADO', async () => {
  const cliente = crearCliente();
  const envio = await enviarIngreso(
    cliente,
    datosAna({ nombres: 'Pedro Gómez' }),
    documentosCompletos()
  );
  assert.equal(envio.headers.get('location'), '/nueva-solicitud');

  const formulario = await cliente('/nueva-solicitud');
  const html = await formulario.text();
  assert.match(html, new RegExp(mensajes.ASPIRANTE_NO_ENCONTRADO));
  assert.match(html, new RegExp(mensajes.AVISO_ARCHIVOS_NO_CONSERVADOS));
  assert.equal(datos.obtenerDatos().solicitudes.length, 0);
});

test('campos vacíos muestran DATOS_OBLIGATORIOS y errores accesibles', async () => {
  const cliente = crearCliente();
  const envio = await enviarIngreso(cliente, {
    tipoDocumento: '',
    numeroDocumento: '',
    nombres: '',
    correo: '',
    programaInteresId: '',
  });
  assert.equal(envio.headers.get('location'), '/nueva-solicitud');

  const formulario = await cliente('/nueva-solicitud');
  const html = await formulario.text();
  assert.match(html, new RegExp(mensajes.DATOS_OBLIGATORIOS));
  assert.equal((html.match(/aria-invalid="true"/g) || []).length, 5);
  assert.equal((html.match(/Campo obligatorio/g) || []).length, 5);
});

test('con sesión de estudiante, Nueva solicitud redirige al panel', async () => {
  crearUsuario('estudiante-ingreso', 'Correcta#2026', '1.098.111.222');
  const cliente = crearCliente();
  const login = await cliente('/iniciar-sesion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      usuario: 'estudiante-ingreso',
      password: 'Correcta#2026',
    }).toString(),
  });
  assert.equal(login.headers.get('location'), '/panel');

  const formulario = await cliente('/nueva-solicitud');
  assert.equal(formulario.status, 302);
  assert.equal(formulario.headers.get('location'), '/panel');
});
