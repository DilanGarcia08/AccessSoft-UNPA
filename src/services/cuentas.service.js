const datos = require('../repositories/datos');
const bitacora = require('./bitacora.service');
const correo = require('./correo.service');
const mensajes = require('../config/mensajes');

// RN-04 y D4A-9: registra intentos no autorizados sin datos personales.
function accesoDenegado(actor) {
  const usuario =
    typeof actor?.usuario === 'string' && actor.usuario.trim()
      ? actor.usuario.trim()
      : 'sistema';
  bitacora.registrar('ACCESO_DENEGADO', usuario, 'Acceso denegado.');
  return { ok: false, tipo: 'sin_permiso' };
}

// RN-04 y D4A-9: verifica que la fecha inyectada sea válida para evaluar bloqueos.
function validarFecha(ahora) {
  if (!(ahora instanceof Date) || !Number.isFinite(ahora.getTime())) {
    throw new TypeError('La fecha de desbloqueo debe ser válida.');
  }
}

// RN-04 y D4A-9: usa un actor válido para los registros de desbloqueo.
function usuarioActor(actor) {
  return typeof actor.usuario === 'string' && actor.usuario.trim()
    ? actor.usuario.trim()
    : 'sistema';
}

// RN-04 y D4A-9: lista cuentas bloqueadas sin devolver hashes de contraseña.
function listarBloqueadas(actor, ahora = new Date()) {
  if (actor?.rol !== 'administrador') {
    return accesoDenegado(actor);
  }
  validarFecha(ahora);

  return datos
    .listarUsuarios()
    .filter((cuenta) => {
      const vencimiento = Date.parse(cuenta.bloqueado_hasta || '');
      return (
        cuenta.bloqueo_manual === 1 ||
        (Number.isFinite(vencimiento) && vencimiento > ahora.getTime())
      );
    })
    .map((cuenta) => {
      const manual = cuenta.bloqueo_manual === 1;
      return {
        usuario: cuenta.usuario,
        rol: cuenta.rol,
        tipo: manual ? 'manual' : 'temporal',
        ...(manual ? {} : { hasta: cuenta.bloqueado_hasta }),
        bloqueos_hoy: cuenta.bloqueos_hoy,
      };
    });
}

// RN-04 y D4A-9: limpia un bloqueo y notifica al correo asociado al estudiante.
function desbloquear(actor, usuario, ahora = new Date()) {
  if (actor?.rol !== 'administrador') {
    return accesoDenegado(actor);
  }
  validarFecha(ahora);

  const cuenta = datos.buscarUsuario(
    typeof usuario === 'string' ? usuario.trim() : ''
  );
  if (!cuenta) {
    return { ok: false, tipo: 'no_existe' };
  }

  const vencimiento = Date.parse(cuenta.bloqueado_hasta || '');
  const bloqueoTemporalVigente =
    Number.isFinite(vencimiento) && vencimiento > ahora.getTime();
  if (cuenta.bloqueo_manual !== 1 && !bloqueoTemporalVigente) {
    return { ok: false, tipo: 'no_bloqueada' };
  }

  datos.guardarUsuario({
    ...cuenta,
    bloqueo_manual: 0,
    bloqueado_hasta: null,
    intentos_fallidos: 0,
    bloqueos_hoy: 0,
  });
  bitacora.registrar(
    'CUENTA_DESBLOQUEADA',
    usuarioActor(actor),
    `Usuario ${cuenta.usuario}.`
  );

  const estudiante =
    typeof cuenta.numero_documento === 'string'
      ? datos.buscarEstudiantePorNumeroDocumento(cuenta.numero_documento)
      : null;
  if (estudiante && typeof estudiante.correo === 'string' && estudiante.correo) {
    correo.enviar(
      estudiante.correo,
      mensajes.ASUNTO_CUENTA_DESBLOQUEADA,
      mensajes.AVISO_CUENTA_DESBLOQUEADA
    );
  }

  return { ok: true };
}

module.exports = {
  listarBloqueadas,
  desbloquear,
};
