const mensajes = require('../config/mensajes');
const cuentasService = require('../services/cuentas.service');

function actorDeSesion(req) {
  return {
    usuario: req.session.usuario.usuario,
    rol: req.session.usuario.rol,
  };
}

function formatearHora(fecha) {
  return new Intl.DateTimeFormat('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Bogota',
  }).format(new Date(fecha));
}

function mensajeDeError(tipo) {
  const errores = {
    no_existe: mensajes.CUENTA_NO_EXISTE_DESBLOQUEO,
    no_bloqueada: mensajes.CUENTA_NO_BLOQUEADA,
  };
  return errores[tipo];
}

// RN-04 y D4A-9: lista cuentas bloqueadas y consume una sola vez los avisos PRG.
function mostrarCuentasBloqueadas(req, res) {
  const estado = req.session.estadoDesbloqueo || null;
  delete req.session.estadoDesbloqueo;
  const resultado = cuentasService.listarBloqueadas(actorDeSesion(req));

  if (!Array.isArray(resultado)) {
    if (resultado.tipo === 'sin_permiso') {
      return res.status(403).render('pages/acceso-denegado', {
        mensajes,
        rutaPanel: '/panel-administrativo',
      });
    }
    throw new Error('No se pudo obtener la lista de cuentas bloqueadas.');
  }

  const cuentas = resultado.map((cuenta) => ({
    ...cuenta,
    hastaTexto: cuenta.hasta ? formatearHora(cuenta.hasta) : null,
  }));
  return res.render('pages/cuentas-bloqueadas', {
    mensajes,
    cuentas,
    alerta: estado || null,
  });
}

// RN-04 y D4A-9: desbloquea con autorización del servicio y aplica PRG.
function procesarDesbloqueo(req, res) {
  const usuario =
    typeof req.body.usuario === 'string' ? req.body.usuario : '';
  const resultado = cuentasService.desbloquear(actorDeSesion(req), usuario);

  if (resultado.ok) {
    req.session.estadoDesbloqueo = {
      tipo: 'exito',
      mensaje: mensajes.CUENTA_DESBLOQUEADA,
    };
    return res.redirect(303, '/cuentas-bloqueadas');
  }

  if (resultado.tipo === 'sin_permiso') {
    return res.status(403).render('pages/acceso-denegado', {
      mensajes,
      rutaPanel: '/panel-administrativo',
    });
  }
  const mensaje = mensajeDeError(resultado.tipo);
  if (!mensaje) {
    throw new Error('No se pudo completar el desbloqueo de la cuenta.');
  }
  req.session.estadoDesbloqueo = { tipo: 'error', mensaje };
  return res.redirect(303, '/cuentas-bloqueadas');
}

module.exports = {
  mostrarCuentasBloqueadas,
  procesarDesbloqueo,
};
