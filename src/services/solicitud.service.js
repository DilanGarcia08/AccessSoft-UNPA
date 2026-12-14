const datosRepositorio = require('../repositories/datos');
const academusoft = require('./academusoft.service');
const bitacora = require('./bitacora.service');
const correo = require('./correo.service');
const credenciales = require('./credenciales.service');
const reglas = require('../config/reglas');

const CAMPOS_OBLIGATORIOS = [
  'tipoDocumento',
  'numeroDocumento',
  'nombres',
  'programa',
  'correo',
];

// RF1.1: normaliza los campos recibidos y obtiene los que faltan.
function normalizarDatos(datos) {
  const normalizados = {};

  for (const campo of CAMPOS_OBLIGATORIOS) {
    const valor = datos?.[campo];
    normalizados[campo] =
      campo === 'programa' && Number.isSafeInteger(valor)
        ? String(valor)
        : typeof valor === 'string'
          ? valor.trim()
          : '';
  }

  return normalizados;
}

// RF1.1: valida el formato del correo antes de consultar Academusoft.
function correoValido(valor) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor);
}

// RF2.2: comprueba que el nombre y el apellido institucional aparezcan como palabras y en orden.
function contieneNombreInstitucional(nombres, estudiante) {
  const palabrasIngresadas = academusoft
    .normalizarTexto(nombres)
    .split(' ')
    .filter(Boolean);
  const palabrasRequeridas = [
    estudiante.primer_nombre,
    estudiante.primer_apellido,
  ].map((texto) =>
    academusoft.normalizarTexto(texto).split(' ').filter(Boolean)
  );
  let posicion = 0;

  for (const frase of palabrasRequeridas) {
    for (const palabra of frase) {
      const encontrada = palabrasIngresadas.indexOf(palabra, posicion);
      if (encontrada === -1) {
        return false;
      }
      posicion = encontrada + 1;
    }
  }

  return palabrasRequeridas.every((frase) => frase.length > 0);
}

// RF1.1, RF1.2, RF1.3, RF1.4, RF1.5 y D7-D8: procesa CU_001 en el orden de validación acordado.
function solicitarCuenta(datos) {
  const formulario = normalizarDatos(datos);
  const camposFaltantes = CAMPOS_OBLIGATORIOS.filter(
    (campo) => !formulario[campo]
  );

  if (camposFaltantes.length > 0) {
    return {
      ok: false,
      tipo: 'datos',
      camposFaltantes,
    };
  }

  if (!correoValido(formulario.correo)) {
    return {
      ok: false,
      tipo: 'correo_invalido',
      camposInvalidos: ['correo'],
    };
  }

  const estudiante = academusoft.buscarEstudiante(
    formulario.tipoDocumento,
    formulario.numeroDocumento
  );

  const programaCoincide =
    estudiante && String(estudiante.programa_id) === formulario.programa;
  const nombreCoincide =
    estudiante &&
    contieneNombreInstitucional(formulario.nombres, estudiante);

  if (
    !estudiante ||
    estudiante.correo.trim().toLowerCase() !== formulario.correo.toLowerCase() ||
    !programaCoincide ||
    !nombreCoincide
  ) {
    bitacora.registrar(
      'SOLICITUD_RECHAZADA_NO_ENCONTRADO',
      'solicitante',
      'datos no coinciden'
    );
    return {
      ok: false,
      tipo: 'no_encontrado',
    };
  }

  if (!academusoft.estaHabilitado(estudiante)) {
    bitacora.registrar(
      'SOLICITUD_RECHAZADA_MATRICULA',
      estudiante.numero_documento,
      'La matrícula no está pagada o el estado académico no está activo.'
    );
    return {
      ok: false,
      tipo: 'matricula',
      estudiante,
    };
  }

  if (academusoft.tieneCuentaActiva(estudiante.numero_documento)) {
    const usuarioExistente = datosRepositorio.usuarioPorDocumento(
      estudiante.numero_documento
    );

    if (!usuarioExistente) {
      throw new Error('No se encontró la cuenta activa que se iba a rechazar.');
    }

    bitacora.registrar(
      'SOLICITUD_RECHAZADA_CUENTA_EXISTENTE',
      estudiante.numero_documento,
      'El estudiante ya tiene una cuenta activa.'
    );
    return {
      ok: false,
      tipo: 'cuenta_existente',
      estudiante,
      usuario: usuarioExistente.usuario,
    };
  }

  const usuario = credenciales.generarUsuario(estudiante, (nombreUsuario) =>
    Boolean(datosRepositorio.buscarUsuario(nombreUsuario))
  );
  const passwordTemporal = credenciales.generarPasswordTemporal();
  const passwordHash = credenciales.hashear(passwordTemporal);
  const venceEn = credenciales.calcularVencimiento();
  const radicado = datosRepositorio.siguienteRadicado(new Date().getFullYear());

  const nuevoUsuario = {
    usuario,
    password_hash: passwordHash,
    rol: 'estudiante',
    numero_documento: estudiante.numero_documento,
    estado: 'Activo',
    debe_cambiar_password: 1,
    password_temporal_vence: venceEn,
    intentos_fallidos: 0,
    bloqueado_hasta: null,
    bloqueos_hoy: 0,
    fecha_bloqueos: null,
    bloqueo_manual: 0,
  };
  const fechaSolicitud = new Date().toISOString();
  const nuevaSolicitud = {
    radicado,
    numero_documento: estudiante.numero_documento,
    tipo: 'Cuenta',
    estado: 'Aprobada',
    fecha_solicitud: fechaSolicitud,
    observaciones: '',
    historial: [
      {
        fecha: fechaSolicitud,
        estado: 'Aprobada',
        observacion: '',
      },
    ],
  };

  datosRepositorio.guardarUsuario(nuevoUsuario);
  datosRepositorio.guardarSolicitud(nuevaSolicitud);

  const resultadoCorreo = correo.enviarCredenciales(
    estudiante,
    usuario,
    passwordTemporal,
    venceEn
  );

  bitacora.registrar(
    'SOLICITUD_REGISTRADA',
    estudiante.numero_documento,
    `Radicado ${radicado}.`
  );
  bitacora.registrar(
    'CREDENCIALES_GENERADAS',
    estudiante.numero_documento,
    `Usuario ${usuario} generado.`
  );

  return {
    ok: true,
    radicado,
    usuario,
    correo: estudiante.correo,
    venceEn,
    correoEnviado: resultadoCorreo.ok,
    ...(reglas.MOSTRAR_PASSWORD_DEMO ? { passwordTemporal } : {}),
  };
}

module.exports = {
  solicitarCuenta,
};
