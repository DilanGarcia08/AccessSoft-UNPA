const mensajes = require('../config/mensajes');
const bitacora = require('../services/bitacora.service');
const parametrosService = require('../services/parametros.service');

// D4C-8: actualiza la duración de cookie justo antes de que express-session la envíe.
function configurarDuracionCookie(req, res, next) {
  const finalizar = res.end;
  res.end = function finalizarRespuesta(...argumentos) {
    if (req.session?.cookie) {
      req.session.cookie.maxAge =
        parametrosService.obtenerParametro('sesionMinutos') * 2 * 60 * 1000;
    }
    return finalizar.apply(this, argumentos);
  };
  next();
}

// RF5.1 y D4A-1: presenta una respuesta 403 a sesiones con un rol no autorizado.
function mostrarAccesoDenegado(req, res) {
  const rol = req.session.usuario?.rol;
  return res.status(403).render('pages/acceso-denegado', {
    mensajes,
    rutaPanel:
      rol === 'administrador' || rol === 'personal'
        ? '/panel-administrativo'
        : '/panel',
  });
}

// D11 y RF2.6: vence sesiones inactivas y actualiza la última actividad.
function controlarActividad(req, res, next) {
  const usuario = req.session.usuario;

  if (usuario) {
    const ahora = Date.now();
    const ultimaActividad = Number(req.session.ultimaActividad);
    const tiempoInactivo = ahora - ultimaActividad;

    if (
      !Number.isFinite(ultimaActividad) ||
      tiempoInactivo >
        parametrosService.obtenerParametro('sesionMinutos') * 60 * 1000
    ) {
      bitacora.registrar(
        'SESION_EXPIRADA',
        usuario.usuario,
        'La sesión expiró por inactividad.'
      );

      return req.session.regenerate((error) => {
        if (error) {
          return next(error);
        }

        req.session.avisoSesion = mensajes.SESION_EXPIRADA;
        req.session.tipoAvisoSesion = 'error';
        req.session.save((errorGuardado) => {
          if (errorGuardado) {
            return next(errorGuardado);
          }
          return res.redirect('/iniciar-sesion');
        });
      });
    }

    req.session.ultimaActividad = ahora;
  }

  res.locals.usuarioSesion = usuario || null;
  res.locals.avisoSesion = req.session.avisoSesion || null;
  res.locals.tipoAvisoSesion = req.session.tipoAvisoSesion || null;
  delete req.session.avisoSesion;
  delete req.session.tipoAvisoSesion;
  next();
}

// RN-03: no permite usar funcionalidades mientras se requiera cambiar la clave temporal.
function bloqueaSiDebeCambiar(req, res, next) {
  const rutaRecuperacionPublica =
    req.path === '/recuperar-contrasena' ||
    req.path.startsWith('/recuperar-contrasena/') ||
    req.path.startsWith('/restablecer-contrasena/') ||
    req.path === '/contrasena-restablecida';
  const rutaPublicaConRedireccion =
    req.method === 'GET' &&
    ['/', '/iniciar-sesion', '/solicitar-cuenta'].includes(req.path);

  if (
    req.session.usuario &&
    req.session.debeCambiarPassword &&
    !rutaRecuperacionPublica &&
    !rutaPublicaConRedireccion &&
    req.path !== '/cambiar-password' &&
    req.path !== '/cerrar-sesion'
  ) {
    return res.redirect('/cambiar-password');
  }

  next();
}

// D14 y D4A-11: dirige cada sesión activa a su panel o al cambio obligatorio.
function redirigirSiHaySesion(req, res, next) {
  const usuario = req.session.usuario;
  if (!usuario) {
    return next();
  }

  if (req.session.debeCambiarPassword) {
    return res.redirect('/cambiar-password');
  }

  if (usuario.rol === 'administrador') {
    return res.redirect('/panel-administrativo');
  }

  if (usuario.rol === 'personal') {
    return res.redirect('/panel-administrativo');
  }

  if (usuario.rol === 'estudiante') {
    return res.redirect('/panel');
  }

  return next();
}

// RF2.3: protege rutas que requieren una sesión autenticada.
function requiereSesion(req, res, next) {
  if (!req.session.usuario) {
    return res.redirect('/iniciar-sesion');
  }

  next();
}

// RF5.1 y D4A-1: restringe las rutas al rol indicado y deniega con respuesta 403.
function requiereRol(rol) {
  return function verificarRol(req, res, next) {
    if (!req.session.usuario) {
      return res.redirect('/iniciar-sesion');
    }

    if (req.session.usuario.rol !== rol) {
      return mostrarAccesoDenegado(req, res);
    }

    next();
  };
}

// RF5.1 y D4A-1: permite la gestión solo a personal y administradores.
function requierePersonal(req, res, next) {
  if (!req.session.usuario) {
    return res.redirect('/iniciar-sesion');
  }

  if (!['personal', 'administrador'].includes(req.session.usuario.rol)) {
    return mostrarAccesoDenegado(req, res);
  }

  next();
}

// D4A-11: conserva el acceso de administradores y personal a su panel propio.
function redirigirRolesAdministrativos(req, res, next) {
  if (['personal', 'administrador'].includes(req.session.usuario?.rol)) {
    return res.redirect('/panel-administrativo');
  }

  next();
}

module.exports = {
  configurarDuracionCookie,
  controlarActividad,
  requiereSesion,
  requiereRol,
  requierePersonal,
  redirigirRolesAdministrativos,
  bloqueaSiDebeCambiar,
  redirigirSiHaySesion,
};
