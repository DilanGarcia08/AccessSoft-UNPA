const crypto = require('node:crypto');
const datos = require('../repositories/datos');
const reglas = require('../config/reglas');
const mensajes = require('../config/mensajes');
const bitacora = require('./bitacora.service');
const correo = require('./correo.service');
const credenciales = require('./credenciales.service');
const passwordService = require('./password.service');
const parametrosService = require('./parametros.service');

// D28 y RF2.4: convierte el token de un solo uso en el hash almacenado.
function hashearToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// RF2.4 y D28: comprueba vigencia, uso único y fecha inyectable del enlace.
function validarFecha(ahora) {
  if (!(ahora instanceof Date) || !Number.isFinite(ahora.getTime())) {
    throw new TypeError('La fecha de recuperación debe ser válida.');
  }
}

// RF2.4 y D27: recupera la cuenta de estudiante por correo institucional o documento.
function buscarCuentaEstudiante(identificador) {
  const estudiante = identificador.includes('@')
    ? datos.buscarEstudiantePorCorreo(identificador)
    : datos.buscarEstudiantePorDocumentoRecuperacion(identificador);
  if (!estudiante) {
    return null;
  }

  const usuario = datos.usuarioPorDocumento(estudiante.numero_documento);
  return usuario?.rol === 'estudiante' ? { estudiante, usuario } : null;
}

// CU_003, RF2.4, RN-03 y RN-04: emite un enlace de recuperación sin almacenar el token.
function solicitarRecuperacion(identificador, ahora = new Date()) {
  validarFecha(ahora);
  const valor = typeof identificador === 'string' ? identificador.trim() : '';
  if (!valor) {
    return { ok: false, tipo: 'datos' };
  }

  const cuenta = buscarCuentaEstudiante(valor);
  if (!cuenta) {
    bitacora.registrar(
      'RECUPERACION_CUENTA_NO_EXISTE',
      'sistema',
      'No se encontró una cuenta de estudiante para recuperación.'
    );
    return { ok: false, tipo: 'no_existe' };
  }

  const vigenciaMinutos = parametrosService.obtenerParametro(
    'tokenRecuperacionMinutos'
  );
  datos.invalidarRecuperaciones(cuenta.usuario.usuario);
  const token = crypto.randomBytes(32).toString('hex');
  const enlace = `/restablecer-contrasena/${token}`;
  const venceEn = new Date(
    ahora.getTime() + vigenciaMinutos * 60 * 1000
  ).toISOString();
  datos.guardarRecuperacion({
    usuario: cuenta.usuario.usuario,
    token_hash: hashearToken(token),
    creado_en: ahora.toISOString(),
    vence_en: venceEn,
    usado: false,
  });

  const envio = correo.enviar(
    cuenta.estudiante.correo,
    mensajes.ASUNTO_RECUPERACION,
    `${mensajes.RECUPERACION_ENVIADA(vigenciaMinutos)}\n${enlace}`
  );
  bitacora.registrar(
    'RECUPERACION_SOLICITADA',
    'sistema',
    'Se solicitó el envío de un enlace de recuperación.'
  );

  const resultado = {
    ok: true,
    correoEnviado: envio.ok,
  };
  if (reglas.MOSTRAR_PASSWORD_DEMO) {
    resultado.enlace = enlace;
  }
  return resultado;
}

// CU_003 y RF2.4: valida el hash, estado de uso y fecha de vencimiento del enlace.
function validarToken(token, ahora = new Date()) {
  validarFecha(ahora);
  const hash = hashearToken(typeof token === 'string' ? token : '');
  const recuperacion = datos.buscarRecuperacionPorHash(hash);
  const vencimiento = Date.parse(recuperacion?.vence_en || '');
  if (
    !recuperacion ||
    recuperacion.usado ||
    !Number.isFinite(vencimiento) ||
    vencimiento <= ahora.getTime()
  ) {
    bitacora.registrar(
      'RECUPERACION_ENLACE_EXPIRADO',
      'sistema',
      'Se intentó usar un enlace de recuperación inválido, usado o vencido.'
    );
    return { ok: false, tipo: 'expirado' };
  }
  return { ok: true };
}

// CU_003, RF2.4, RN-03 y D29: restablece la contraseña sin modificar bloqueos existentes.
function restablecerPassword(token, nueva, confirmacion, ahora = new Date()) {
  const validacion = validarToken(token, ahora);
  if (!validacion.ok) {
    return validacion;
  }

  const nuevaTexto = typeof nueva === 'string' ? nueva : '';
  const confirmacionTexto =
    typeof confirmacion === 'string' ? confirmacion : '';
  const errores = [];

  if (!nuevaTexto || !confirmacionTexto) {
    errores.push({ tipo: 'vacio' });
  }

  const requisitos = passwordService.evaluarRequisitos(nuevaTexto);
  if (!Object.values(requisitos).every(Boolean)) {
    errores.push({ tipo: 'complejidad', requisitos });
  }

  if (nuevaTexto !== confirmacionTexto) {
    errores.push({ tipo: 'no_coinciden' });
  }

  const tokenHash = hashearToken(token);
  const recuperacion = datos.buscarRecuperacionPorHash(tokenHash);
  const usuario = datos.buscarUsuario(recuperacion.usuario);
  if (
    usuario?.rol === 'estudiante' &&
    nuevaTexto.length > 0 &&
    credenciales.verificar(nuevaTexto, usuario.password_hash)
  ) {
    errores.push({ tipo: 'repetida' });
    bitacora.registrar(
      'PASSWORD_REPETIDA_RECHAZADA',
      'sistema',
      'Se rechazó una contraseña igual a la vigente.'
    );
  }

  if (errores.length > 0) {
    return { ok: false, errores };
  }

  if (!usuario || usuario.rol !== 'estudiante') {
    throw new Error('No se encontró la cuenta de estudiante asociada al enlace.');
  }
  const estudiante = datos.buscarEstudiantePorDocumentoRecuperacion(
    usuario.numero_documento
  );
  if (!estudiante) {
    throw new Error('No se encontró el estudiante asociado a la cuenta.');
  }

  datos.guardarUsuario({
    ...usuario,
    password_hash: credenciales.hashear(nuevaTexto),
    debe_cambiar_password: 0,
    password_temporal_vence: null,
    intentos_fallidos: 0,
  });
  datos.marcarRecuperacionUsada(tokenHash);
  correo.enviar(
    estudiante.correo,
    mensajes.ASUNTO_PASSWORD_RESTABLECIDA,
    mensajes.RECUPERACION_EXITO
  );
  bitacora.registrar(
    'PASSWORD_RESTABLECIDA',
    'sistema',
    'Se restableció una contraseña mediante recuperación.'
  );
  return { ok: true };
}

module.exports = {
  solicitarRecuperacion,
  validarToken,
  restablecerPassword,
};
