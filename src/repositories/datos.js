const fs = require('node:fs');
const path = require('node:path');

const raizProyecto = path.resolve(__dirname, '..', '..');

const rutaDatos = path.resolve(
  raizProyecto,
  process.env.DATA_PATH || path.join('db', 'datos.json')
);
const SECCIONES = [
  'programas',
  'estudiantes',
  'aspirantes',
  'usuarios',
  'solicitudes',
  'correos',
  'bitacora',
  'recuperaciones',
];

// RF5.3: valida que el archivo contenga todas las colecciones requeridas.
function validarDatos(datos) {
  if (
    !datos ||
    typeof datos !== 'object' ||
    SECCIONES.some((seccion) => !Array.isArray(datos[seccion]))
  ) {
    throw new TypeError('El archivo de datos debe contener todas las colecciones JSON requeridas.');
  }
  if (
    !datos.parametros ||
    typeof datos.parametros !== 'object' ||
    Array.isArray(datos.parametros)
  ) {
    throw new TypeError('La sección de parámetros debe ser un objeto JSON.');
  }
}

// RF5.3: lee el archivo JSON local y propaga explícitamente errores de lectura o formato.
function leerDatos() {
  let contenido;
  try {
    contenido = fs.readFileSync(rutaDatos, 'utf8');
  } catch (error) {
    throw new Error(`No se pudo leer el archivo de datos ${rutaDatos}.`, {
      cause: error,
    });
  }

  let datos;
  try {
    datos = JSON.parse(contenido);
  } catch (error) {
    throw new Error(`El archivo de datos ${rutaDatos} no contiene JSON válido.`, {
      cause: error,
    });
  }

  if (!Array.isArray(datos.recuperaciones)) {
    datos.recuperaciones = [];
  }
  if (
    !datos.parametros ||
    typeof datos.parametros !== 'object' ||
    Array.isArray(datos.parametros)
  ) {
    datos.parametros = {};
  }
  validarDatos(datos);
  return datos;
}

// RF5.3: cada cambio persiste el archivo JSON completo.
function guardarDatos(datos) {
  if (
    !datos.parametros ||
    typeof datos.parametros !== 'object' ||
    Array.isArray(datos.parametros)
  ) {
    datos.parametros = {};
  }
  validarDatos(datos);
  fs.mkdirSync(path.dirname(rutaDatos), { recursive: true });
  fs.writeFileSync(rutaDatos, `${JSON.stringify(datos, null, 2)}\n`, 'utf8');
}

// RF5.3: inicializa las colecciones desde los datos suministrados por db/init.js.
function inicializarDatos(datos) {
  const inicializados = Object.fromEntries(
    SECCIONES.map((seccion) => [
      seccion,
      Array.isArray(datos?.[seccion]) ? datos[seccion] : [],
    ])
  );
  inicializados.parametros =
    datos?.parametros &&
    typeof datos.parametros === 'object' &&
    !Array.isArray(datos.parametros)
      ? structuredClone(datos.parametros)
      : {};
  guardarDatos(inicializados);
}

// RF5.3: entrega una copia del estado para inspecciones de lectura sin exponer mutaciones.
function obtenerDatos() {
  return structuredClone(leerDatos());
}

// RF1.1 y D9: lista los programas en su orden institucional.
function listarProgramas() {
  return leerDatos().programas
    .slice()
    .sort((a, b) => a.id - b.id)
    .map((programa) => ({ ...programa }));
}

// RF1.2 y RF2.2: busca un estudiante por tipo y número de documento.
function buscarEstudiante(tipo, numero) {
  const datos = leerDatos();
  const estudiante = datos.estudiantes.find(
    (registro) =>
      registro.tipo_documento === tipo && registro.numero_documento === numero
  );

  if (!estudiante) {
    return null;
  }

  const programa = datos.programas.find(
    (registro) => registro.id === estudiante.programa_id
  );

  return {
    ...estudiante,
    programa: programa?.nombre || null,
  };
}

// RF2.4 y D27: busca un estudiante por correo sin distinguir mayúsculas.
function buscarEstudiantePorCorreo(correo) {
  const correoNormalizado =
    typeof correo === 'string' ? correo.trim().toLocaleLowerCase('en') : '';
  const estudiante = leerDatos().estudiantes.find(
    (registro) =>
      typeof registro.correo === 'string' &&
      registro.correo.trim().toLocaleLowerCase('en') === correoNormalizado
  );
  return estudiante ? { ...estudiante } : null;
}

// RF2.4 y D27: normaliza puntos y espacios únicamente en la búsqueda de recuperación.
function buscarEstudiantePorDocumentoRecuperacion(numero) {
  const normalizarDocumento = (valor) =>
    typeof valor === 'string' ? valor.replace(/[.\s]/g, '') : '';
  const documentoNormalizado = normalizarDocumento(numero);
  const estudiante = leerDatos().estudiantes.find(
    (registro) =>
      normalizarDocumento(registro.numero_documento) === documentoNormalizado
  );
  return estudiante ? { ...estudiante } : null;
}

// RF3.5 y D4A-9: busca el perfil de estudiante asociado al documento de la cuenta.
function buscarEstudiantePorNumeroDocumento(numero) {
  const estudiante = leerDatos().estudiantes.find(
    (registro) => registro.numero_documento === numero
  );
  return estudiante ? { ...estudiante } : null;
}

// RF2.2 y RF3.3: busca el registro simulado de Admisiones por documento.
function buscarAspirante(tipo, numero) {
  const aspirante = leerDatos().aspirantes.find(
    (registro) =>
      registro.tipo_documento === tipo && registro.numero_documento === numero
  );
  return aspirante ? { ...aspirante } : null;
}

// RF5.5 y D4A-2: busca un aspirante por su documento, que es lo guardado en la solicitud.
function buscarAspirantePorNumeroDocumento(numero) {
  const aspirante = leerDatos().aspirantes.find(
    (registro) => registro.numero_documento === numero
  );
  return aspirante ? { ...aspirante } : null;
}

// RF2.3: busca una cuenta por su nombre de usuario.
function buscarUsuario(usuario) {
  const cuenta = leerDatos().usuarios.find(
    (registro) => registro.usuario === usuario
  );
  return cuenta ? { ...cuenta } : null;
}

// RF5.1 y D4A-9: lista copias de las cuentas sin permitir mutar el repositorio en memoria.
function listarUsuarios() {
  return leerDatos().usuarios.map((cuenta) => ({ ...cuenta }));
}

// RF1.3: busca la cuenta asociada al número de documento.
function usuarioPorDocumento(numero) {
  const cuenta = leerDatos().usuarios.find(
    (registro) => registro.numero_documento === numero
  );
  return cuenta ? { ...cuenta } : null;
}

// RF1.5 y RF2.3: obtiene una cuenta por su identificador interno.
function usuarioPorId(id) {
  const cuenta = leerDatos().usuarios.find((registro) => registro.id === id);
  return cuenta ? { ...cuenta } : null;
}

// RF1.4 y RF2.5: crea una cuenta nueva o reemplaza la existente por id.
function guardarUsuario(usuario) {
  if (!usuario || typeof usuario.usuario !== 'string' || !usuario.usuario) {
    throw new TypeError('La cuenta debe tener un nombre de usuario.');
  }

  const datos = leerDatos();
  const indice = Number.isSafeInteger(usuario.id)
    ? datos.usuarios.findIndex((registro) => registro.id === usuario.id)
    : -1;

  if (Number.isSafeInteger(usuario.id) && indice === -1) {
    throw new Error('No se encontró la cuenta que se iba a actualizar.');
  }

  const colisionUsuario = datos.usuarios.some(
    (registro, posicion) =>
      posicion !== indice && registro.usuario === usuario.usuario
  );
  const colisionDocumento =
    usuario.numero_documento != null &&
    datos.usuarios.some(
      (registro, posicion) =>
        posicion !== indice &&
        registro.numero_documento === usuario.numero_documento
    );

  if (colisionUsuario || colisionDocumento) {
    throw new Error('La cuenta ya existe o el documento está asociado a otra cuenta.');
  }

  const guardado = {
    ...usuario,
    id:
      indice === -1
        ? Math.max(0, ...datos.usuarios.map((registro) => registro.id || 0)) + 1
        : usuario.id,
  };

  if (indice === -1) {
    datos.usuarios.push(guardado);
  } else {
    datos.usuarios[indice] = guardado;
  }

  guardarDatos(datos);
  return { ...guardado };
}

// RF3.5 y D4A-5: agrega el perfil del aspirante aprobado a estudiantes.
function guardarEstudiante(estudiante) {
  if (
    !estudiante ||
    typeof estudiante.tipo_documento !== 'string' ||
    typeof estudiante.numero_documento !== 'string' ||
    !estudiante.numero_documento
  ) {
    throw new TypeError('El perfil requiere tipo y número de documento.');
  }

  const datos = leerDatos();
  const indice = Number.isSafeInteger(estudiante.id)
    ? datos.estudiantes.findIndex((registro) => registro.id === estudiante.id)
    : -1;

  if (Number.isSafeInteger(estudiante.id) && indice === -1) {
    throw new Error('No se encontró el perfil de estudiante que se iba a actualizar.');
  }

  const colisionDocumento = datos.estudiantes.some(
    (registro, posicion) =>
      posicion !== indice &&
      registro.numero_documento === estudiante.numero_documento
  );
  if (colisionDocumento) {
    throw new Error('Ya existe un perfil asociado al documento.');
  }

  const guardado = {
    ...estudiante,
    id:
      indice === -1
        ? Math.max(0, ...datos.estudiantes.map((registro) => registro.id || 0)) + 1
        : estudiante.id,
  };
  if (indice === -1) {
    datos.estudiantes.push(guardado);
  } else {
    datos.estudiantes[indice] = guardado;
  }
  guardarDatos(datos);
  return { ...guardado };
}

// RF1.1 y D8: calcula el siguiente radicado sin modificar las colecciones.
function siguienteRadicado(anio) {
  const anioTexto = String(anio);
  if (!/^\d{4}$/.test(anioTexto)) {
    throw new TypeError('El año del radicado debe tener cuatro dígitos.');
  }

  const prefijo = `SOL-${anioTexto}-`;
  const mayorConsecutivo = leerDatos().solicitudes.reduce(
    (mayor, solicitud) => {
      if (!solicitud.radicado?.startsWith(prefijo)) {
        return mayor;
      }

      const consecutivo = Number(solicitud.radicado.slice(prefijo.length));
      return Number.isInteger(consecutivo) ? Math.max(mayor, consecutivo) : mayor;
    },
    0
  );
  const consecutivo = mayorConsecutivo + 1;

  if (consecutivo > 9999) {
    throw new RangeError('Se alcanzó el máximo de radicados disponibles para este año.');
  }

  return `${prefijo}${String(consecutivo).padStart(4, '0')}`;
}

// D8: registra una solicitud exitosa y asigna su identificador.
function guardarSolicitud(solicitud) {
  if (!solicitud || typeof solicitud.radicado !== 'string') {
    throw new TypeError('La solicitud debe tener un radicado.');
  }

  const datos = leerDatos();
  if (
    datos.solicitudes.some(
      (registro) => registro.radicado === solicitud.radicado
    )
  ) {
    throw new Error('El radicado de la solicitud ya existe.');
  }

  const registrosPersona =
    solicitud.tipo === 'Ingreso' ? datos.aspirantes : datos.estudiantes;
  if (
    !registrosPersona.some(
      (persona) => persona.numero_documento === solicitud.numero_documento
    )
  ) {
    throw new Error('No existe la persona asociada a la solicitud.');
  }

  const guardada = {
    ...solicitud,
    id:
      Math.max(0, ...datos.solicitudes.map((registro) => registro.id || 0)) + 1,
  };
  datos.solicitudes.push(guardada);
  guardarDatos(datos);
  return { ...guardada };
}

// RF5.5 y D4A-2: devuelve copias de todas las solicitudes para los filtros de gestión.
function listarSolicitudes() {
  return leerDatos().solicitudes.map((solicitud) => structuredClone(solicitud));
}

// RF5.5 y D4A-3: localiza una solicitud sin exponer referencias mutables.
function buscarSolicitudPorRadicado(radicado) {
  const solicitud = leerDatos().solicitudes.find(
    (registro) => registro.radicado === radicado
  );
  return solicitud ? structuredClone(solicitud) : null;
}

// RF5.5 y D4A-4: reemplaza una solicitud existente conservando su identificador.
function actualizarSolicitud(solicitud) {
  if (!solicitud || typeof solicitud.radicado !== 'string') {
    throw new TypeError('La solicitud requiere un radicado.');
  }

  const datos = leerDatos();
  const indice = datos.solicitudes.findIndex(
    (registro) => registro.radicado === solicitud.radicado
  );
  if (indice === -1) {
    throw new Error('No se encontró la solicitud que se iba a actualizar.');
  }

  const actualizada = {
    ...datos.solicitudes[indice],
    ...structuredClone(solicitud),
    id: datos.solicitudes[indice].id,
  };
  datos.solicitudes[indice] = actualizada;
  guardarDatos(datos);
  return structuredClone(actualizada);
}

// RF3.6: lista únicamente las solicitudes del documento indicado, de más reciente a más antigua.
function listarSolicitudesPorDocumento(numero) {
  return leerDatos()
    .solicitudes
    .filter((solicitud) => solicitud.numero_documento === numero)
    .sort((a, b) => {
      const fechaA = Date.parse(a.fecha_solicitud || a.fecha || '');
      const fechaB = Date.parse(b.fecha_solicitud || b.fecha || '');
      const tiempoA = Number.isFinite(fechaA) ? fechaA : 0;
      const tiempoB = Number.isFinite(fechaB) ? fechaB : 0;
      return tiempoB - tiempoA;
    })
    .map((solicitud) => structuredClone(solicitud));
}

// RF4.2 y RF4.3: guarda un correo simulado completo.
function guardarCorreo(correo) {
  if (
    !correo ||
    typeof correo.destinatario !== 'string' ||
    !['Enviada', 'Fallida'].includes(correo.estado)
  ) {
    throw new TypeError('El correo requiere destinatario y un estado permitido.');
  }

  const datos = leerDatos();
  const guardado = {
    ...correo,
    id: Math.max(0, ...datos.correos.map((registro) => registro.id || 0)) + 1,
    fecha: correo.fecha || new Date().toISOString(),
  };
  datos.correos.push(guardado);
  guardarDatos(datos);
  return { ...guardado };
}

// RF2.4 y D28: guarda únicamente el hash del token y sus fechas de vigencia.
function guardarRecuperacion(recuperacion) {
  if (
    !recuperacion ||
    typeof recuperacion.usuario !== 'string' ||
    !recuperacion.usuario ||
    typeof recuperacion.token_hash !== 'string' ||
    !recuperacion.token_hash ||
    typeof recuperacion.creado_en !== 'string' ||
    typeof recuperacion.vence_en !== 'string'
  ) {
    throw new TypeError('La recuperación requiere usuario, hash y fechas válidas.');
  }

  const datos = leerDatos();
  if (
    datos.recuperaciones.some(
      (registro) => registro.token_hash === recuperacion.token_hash
    )
  ) {
    throw new Error('El hash del token de recuperación ya existe.');
  }

  const guardada = {
    usuario: recuperacion.usuario,
    token_hash: recuperacion.token_hash,
    creado_en: recuperacion.creado_en,
    vence_en: recuperacion.vence_en,
    usado: Boolean(recuperacion.usado),
  };
  datos.recuperaciones.push(guardada);
  guardarDatos(datos);
  return { ...guardada };
}

// RF2.4 y D28: localiza el registro de recuperación usando el hash del token.
function buscarRecuperacionPorHash(tokenHash) {
  const recuperacion = leerDatos().recuperaciones.find(
    (registro) => registro.token_hash === tokenHash
  );
  return recuperacion ? { ...recuperacion } : null;
}

// RF2.4 y D28: marca como usado el token sin eliminar ni alterar el historial.
function marcarRecuperacionUsada(tokenHash) {
  const datos = leerDatos();
  const recuperacion = datos.recuperaciones.find(
    (registro) => registro.token_hash === tokenHash
  );
  if (!recuperacion) {
    throw new Error('No se encontró el token de recuperación.');
  }
  recuperacion.usado = true;
  guardarDatos(datos);
  return { ...recuperacion };
}

// RF2.4 y D28: invalida los enlaces anteriores de una cuenta.
function invalidarRecuperaciones(usuario) {
  const datos = leerDatos();
  let cambios = false;
  for (const recuperacion of datos.recuperaciones) {
    if (recuperacion.usuario === usuario && !recuperacion.usado) {
      recuperacion.usado = true;
      cambios = true;
    }
  }
  if (cambios) {
    guardarDatos(datos);
  }
}

// RF5.3: agrega una entrada a la bitácora; no existe operación de edición o borrado.
function agregarBitacora(evento, actor, detalle) {
  if (typeof evento !== 'string' || typeof actor !== 'string') {
    throw new TypeError('El evento y el actor de la bitácora deben ser texto.');
  }

  const datos = leerDatos();
  const registro = {
    id: Math.max(0, ...datos.bitacora.map((fila) => fila.id || 0)) + 1,
    fecha: new Date().toISOString(),
    evento,
    actor,
    detalle: detalle == null ? '' : String(detalle),
  };
  datos.bitacora.push(registro);
  guardarDatos(datos);
  return { ...registro };
}

// D4B-8, RF5.3 y RNF-AUD-01: entrega copias de lectura sin exponer la bitácora mutable.
function listarBitacora() {
  return leerDatos().bitacora.map((registro) => structuredClone(registro));
}

// D4C-8, RF5.2: devuelve una copia de la configuración persistida.
function leerParametros() {
  return structuredClone(leerDatos().parametros);
}

// D4C-8, RF5.2: reemplaza únicamente la sección de parámetros.
function guardarParametros(parametros) {
  if (
    !parametros ||
    typeof parametros !== 'object' ||
    Array.isArray(parametros)
  ) {
    throw new TypeError('Los parámetros deben recibirse como un objeto.');
  }
  const datos = leerDatos();
  datos.parametros = structuredClone(parametros);
  guardarDatos(datos);
  return structuredClone(datos.parametros);
}

module.exports = {
  inicializarDatos,
  obtenerDatos,
  listarProgramas,
  buscarEstudiante,
  buscarEstudiantePorCorreo,
  buscarEstudiantePorDocumentoRecuperacion,
  buscarEstudiantePorNumeroDocumento,
  buscarAspirante,
  buscarAspirantePorNumeroDocumento,
  buscarUsuario,
  listarUsuarios,
  usuarioPorDocumento,
  usuarioPorId,
  guardarUsuario,
  guardarEstudiante,
  siguienteRadicado,
  guardarSolicitud,
  listarSolicitudes,
  buscarSolicitudPorRadicado,
  actualizarSolicitud,
  listarSolicitudesPorDocumento,
  guardarCorreo,
  guardarRecuperacion,
  buscarRecuperacionPorHash,
  marcarRecuperacionUsada,
  invalidarRecuperaciones,
  agregarBitacora,
  listarBitacora,
  leerParametros,
  guardarParametros,
};
