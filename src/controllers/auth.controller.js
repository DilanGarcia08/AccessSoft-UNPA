const reglas = require('../config/reglas');
const mensajes = require('../config/mensajes');
const authService = require('../services/auth.service');
const passwordService = require('../services/password.service');
const bitacora = require('../services/bitacora.service');
const parametrosService = require('../services/parametros.service');

// RF2.3: muestra el formulario y consume una sola vez el resultado PRG.
function mostrarInicioSesion(req, res) {
  const estado = req.session.estadoLogin || {};
  delete req.session.estadoLogin;

  res.render('pages/iniciar-sesion', {
    mensajes,
    estado,
  });
}

// RF2.3, RF2.5 y D10: autentica y conserva únicamente los avisos no sensibles.
function procesarInicioSesion(req, res, next) {
  const usuario = typeof req.body.usuario === 'string' ? req.body.usuario : '';
  const password =
    typeof req.body.password === 'string' ? req.body.password : '';
  const resultado = authService.iniciarSesion(
    usuario,
    password,
    new Date(),
    req.session.intentoLogin || 0
  );

  if (resultado.tipo === 'vacio') {
    req.session.estadoLogin = {
      tipo: 'error',
      alerta: mensajes.LOGIN_VACIO,
      usuario,
      errores: {
        usuario: usuario.trim() === '',
        password: password.length === 0,
        passwordVacio: password.length === 0,
      },
    };
    return res.redirect(303, '/iniciar-sesion');
  }

  if (resultado.tipo === 'credenciales') {
    const maxIntentos = parametrosService.obtenerParametro(
      'maxIntentosFallidos'
    );
    req.session.intentoLogin = resultado.intento;
    req.session.estadoLogin = {
      tipo: 'error',
      alerta: mensajes.credencialesIncorrectas(
        resultado.intento,
        maxIntentos
      ),
      advertencia:
        resultado.intento === maxIntentos - 1
          ? mensajes.AVISO_ULTIMO_INTENTO
          : null,
      usuario,
      errores: {
        usuario: true,
        password: true,
        passwordVacio: false,
      },
    };
    return res.redirect(303, '/iniciar-sesion');
  }

  if (resultado.tipo === 'bloqueado' || resultado.tipo === 'bloqueo_admin') {
    delete req.session.intentoLogin;
    req.session.bloqueoLogin = {
      tipo: resultado.tipo,
      hasta: resultado.hasta || null,
    };
    return res.redirect(303, '/cuenta-bloqueada');
  }

  if (resultado.tipo === 'temporal_expirada') {
    delete req.session.intentoLogin;
    req.session.estadoLogin = {
      tipo: 'error',
      alerta: mensajes.TEMPORAL_EXPIRADA,
      usuario,
      errores: {},
      enlaceRecuperacion: true,
    };
    return res.redirect(303, '/iniciar-sesion');
  }

  if (!resultado.ok) {
    return next(new Error('Se recibió un resultado de autenticación no reconocido.'));
  }

  delete req.session.intentoLogin;
  return req.session.regenerate((error) => {
    if (error) {
      return next(error);
    }

    req.session.usuario = {
      id: resultado.usuario.id,
      usuario: resultado.usuario.usuario,
      rol: resultado.usuario.rol,
      numeroDocumento: resultado.usuario.numeroDocumento,
    };
    req.session.debeCambiarPassword = resultado.debeCambiarPassword;
    req.session.ultimaActividad = Date.now();

    const destino = resultado.debeCambiarPassword
      ? '/cambiar-password'
      : ['administrador', 'personal'].includes(resultado.usuario.rol)
        ? '/panel-administrativo'
        : '/panel';

    return req.session.save((errorGuardado) => {
      if (errorGuardado) {
        return next(errorGuardado);
      }
      return res.redirect(303, destino);
    });
  });
}

// RF2.5 y RN-04: consume una sola vez los detalles del bloqueo.
function mostrarCuentaBloqueada(req, res) {
  const bloqueo = req.session.bloqueoLogin;
  if (!bloqueo) {
    return res.redirect('/iniciar-sesion');
  }

  delete req.session.bloqueoLogin;
  const manual = bloqueo.tipo === 'bloqueo_admin';
  const maxIntentos = parametrosService.obtenerParametro('maxIntentosFallidos');
  const bloqueoMinutos = parametrosService.obtenerParametro('bloqueoMinutos');
  const maxBloqueos = parametrosService.obtenerParametro('maxBloqueosPorDia');
  const horaDesbloqueo = bloqueo.hasta
    ? new Intl.DateTimeFormat('es-CO', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'America/Bogota',
      }).format(new Date(bloqueo.hasta))
    : null;

  return res.render('pages/cuenta-bloqueada', {
    mensajes,
    alerta: manual
      ? mensajes.BLOQUEO_ADMINISTRADOR
      : mensajes.BLOQUEO(maxIntentos, bloqueoMinutos),
    horaDesbloqueo,
    notaBloqueos: mensajes.NOTA_BLOQUEOS_DIA(maxBloqueos),
    recuperacionDisponible: !manual,
  });
}

// RN-03 y D4A-11: muestra el cambio obligatorio y dirige al panel según el rol.
function mostrarCambioPassword(req, res) {
  if (req.session.passwordActualizada) {
    delete req.session.passwordActualizada;
    const rutaPanel =
      req.session.usuario.rol === 'administrador' ||
      req.session.usuario.rol === 'personal'
        ? '/panel-administrativo'
        : '/panel';
    return res.render('pages/password-actualizada', {
      mensajes,
      rutaPanel,
    });
  }

  if (!req.session.debeCambiarPassword) {
    const destino =
      ['administrador', 'personal'].includes(req.session.usuario.rol)
        ? '/panel-administrativo'
        : '/panel';
    return res.redirect(destino);
  }

  const errores = req.session.erroresCambioPassword || {};
  delete req.session.erroresCambioPassword;

  return res.render('pages/cambiar-password', {
    mensajes,
    reglas,
    errores,
  });
}

// RF1.5 y RN-03: valida en el servicio, conserva errores en PRG y nunca vuelve a llenar claves.
function procesarCambioPassword(req, res) {
  const nueva =
    typeof req.body.nueva === 'string' ? req.body.nueva : '';
  const confirmacion =
    typeof req.body.confirmacion === 'string' ? req.body.confirmacion : '';
  const resultado = passwordService.cambiarPasswordObligatorio(
    req.session.usuario.id,
    nueva,
    confirmacion
  );

  if (resultado.ok) {
    req.session.debeCambiarPassword = false;
    req.session.passwordActualizada = true;
    return res.redirect(303, '/cambiar-password');
  }

  const alertas = [];
  let complejidadInvalida = false;
  let contrasenasNoCoinciden = false;
  let passwordRepetida = false;
  for (const error of resultado.errores) {
    if (error.tipo === 'complejidad') {
      alertas.push(mensajes.PASSWORD_NO_CUMPLE);
      complejidadInvalida = true;
    } else if (error.tipo === 'no_coinciden') {
      alertas.push(mensajes.PASSWORDS_NO_COINCIDEN);
      contrasenasNoCoinciden = true;
    } else if (error.tipo === 'repetida') {
      alertas.push(mensajes.PASSWORD_REPETIDA);
      passwordRepetida = true;
    }
  }

  const alertaIds = alertas.map((_, indice) => `error-cambio-${indice}`);
  req.session.erroresCambioPassword = {
    alertas,
    alertaIds,
    nueva: nueva.length === 0 || complejidadInvalida || passwordRepetida,
    nuevaVacia: nueva.length === 0,
    confirmacion: confirmacion.length === 0 || contrasenasNoCoinciden,
    confirmacionVacia: confirmacion.length === 0,
  };
  return res.redirect(303, '/cambiar-password');
}

// RF2.3: muestra el panel del estudiante con el usuario autenticado.
function mostrarPanel(req, res) {
  res.render('pages/panel', {
    mensajes,
    usuario: req.session.usuario,
  });
}

// D4A-10: presenta las opciones administrativas disponibles para el rol.
function mostrarPanelAdministrativo(req, res) {
  res.render('pages/panel-administrativo', {
    mensajes,
    usuario: req.session.usuario,
  });
}

// RF2.6 y RF5.3: registra y destruye la sesión, dejando un aviso de un solo uso.
function cerrarSesion(req, res, next) {
  bitacora.registrar(
    'SESION_CERRADA',
    req.session.usuario.usuario,
    'Cierre de sesión solicitado por el usuario.'
  );

  return req.session.regenerate((error) => {
    if (error) {
      return next(error);
    }

    req.session.avisoSesion = mensajes.SESION_CERRADA;
    req.session.tipoAvisoSesion = 'exito';
    return req.session.save((errorGuardado) => {
      if (errorGuardado) {
        return next(errorGuardado);
      }
      return res.redirect(303, '/');
    });
  });
}

module.exports = {
  mostrarInicioSesion,
  procesarInicioSesion,
  mostrarCuentaBloqueada,
  mostrarCambioPassword,
  procesarCambioPassword,
  mostrarPanel,
  mostrarPanelAdministrativo,
  cerrarSesion,
};
