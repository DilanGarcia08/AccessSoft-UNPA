const reglas = require('../config/reglas');
const mensajes = require('../config/mensajes');
const bitacora = require('../services/bitacora.service');

// D11 y RF2.6: vence sesiones inactivas y actualiza la última actividad.
function controlarActividad(req, res, next) {
  const usuario = req.session.usuario;

  if (usuario) {
    const ahora = Date.now();
    const ultimaActividad = Number(req.session.ultimaActividad);
    const tiempoInactivo = ahora - ultimaActividad;

    if (
      !Number.isFinite(ultimaActividad) ||
      tiempoInactivo > reglas.SESION_MINUTOS * 60 * 1000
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

// RF2.6 y CU_004: evita mostrar páginas públicas a usuarios con sesión activa.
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

// D1 y RF2.3: restringe las rutas al rol indicado.
function requiereRol(rol) {
  return function verificarRol(req, res, next) {
    if (req.session.usuario?.rol !== rol) {
      const destino =
        req.session.usuario?.rol === 'administrador'
          ? '/panel-administrativo'
          : '/panel';
      return res.redirect(destino);
    }

    next();
  };
}

module.exports = {
  controlarActividad,
  requiereSesion,
  requiereRol,
  bloqueaSiDebeCambiar,
  redirigirSiHaySesion,
};
