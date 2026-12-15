const reglas = require('../config/reglas');
const mensajes = require('../config/mensajes');
const recuperacionService = require('../services/recuperacion.service');
const parametrosService = require('../services/parametros.service');

const nombresRequisitos = {
  longitud: () => mensajes.PASSWORD_REQUISITO_LONGITUD(reglas.PASSWORD_MIN_LONGITUD),
  mayuscula: () => mensajes.PASSWORD_REQUISITO_MAYUSCULA,
  minuscula: () => mensajes.PASSWORD_REQUISITO_MINUSCULA,
  numero: () => mensajes.PASSWORD_REQUISITO_NUMERO,
  especial: () =>
    mensajes.PASSWORD_REQUISITO_ESPECIAL(reglas.PASSWORD_CARACTERES_ESPECIALES),
};

// RF2.4: muestra el formulario y consume una sola vez sus errores PRG.
function mostrarFormularioRecuperacion(req, res) {
  const estado = req.session.estadoRecuperacion || {};
  delete req.session.estadoRecuperacion;

  return res.render('pages/recuperar-contrasena', {
    mensajes,
    identificador: estado.identificador || '',
    alerta: estado.alerta || null,
    campoObligatorio: Boolean(estado.campoObligatorio),
  });
}

// RF2.4 y D27: solicita el enlace y conserva solo el resultado necesario para PRG.
function procesarFormularioRecuperacion(req, res) {
  const identificador =
    typeof req.body.identificador === 'string' ? req.body.identificador : '';
  const resultado = recuperacionService.solicitarRecuperacion(identificador);

  if (resultado.tipo === 'datos') {
    req.session.estadoRecuperacion = {
      identificador,
      alerta: mensajes.DATOS_OBLIGATORIOS,
      campoObligatorio: true,
    };
    return res.redirect(303, '/recuperar-contrasena');
  }

  if (resultado.tipo === 'no_existe') {
    req.session.estadoRecuperacion = {
      identificador,
      alerta: mensajes.CUENTA_NO_EXISTE,
      campoObligatorio: false,
    };
    return res.redirect(303, '/recuperar-contrasena');
  }

  if (!resultado.ok) {
    throw new Error('Se recibió un resultado de recuperación no reconocido.');
  }

  req.session.resultadoRecuperacion = {
    correoEnviado: resultado.correoEnviado,
    enlace: resultado.enlace || null,
    mensaje: mensajes.RECUPERACION_ENVIADA(
      parametrosService.obtenerParametro('tokenRecuperacionMinutos')
    ),
  };
  return res.redirect(303, '/recuperar-contrasena/enviado');
}

// RF2.4 y D30: muestra y consume una sola vez el resultado del envío simulado.
function mostrarRecuperacionEnviada(req, res) {
  const resultado = req.session.resultadoRecuperacion;
  if (!resultado) {
    return res.redirect('/recuperar-contrasena');
  }

  delete req.session.resultadoRecuperacion;
  return res.render('pages/recuperacion-enviada', {
    mensajes,
    resultado,
  });
}

// RF2.4 y D31: valida el token y presenta errores PRG sin volver a llenar contraseñas.
function mostrarFormularioRestablecer(req, res) {
  const validacion = recuperacionService.validarToken(req.params.token);
  if (!validacion.ok) {
    delete req.session.erroresRestablecerPassword;
    return res.status(200).render('pages/enlace-expirado', { mensajes });
  }

  const errores = req.session.erroresRestablecerPassword || {
    alertaCampos: false,
    complejidad: false,
    requisitosFaltantes: [],
    contrasenasNoCoinciden: false,
    repetida: false,
    nueva: false,
    confirmacion: false,
  };
  delete req.session.erroresRestablecerPassword;

  return res.render('pages/restablecer-contrasena', {
    mensajes,
    reglas,
    errores,
    accion: `/restablecer-contrasena/${encodeURIComponent(req.params.token)}`,
  });
}

// RF2.4 y RN-03: convierte los errores de dominio en mensajes presentables sin guardar claves.
function prepararErroresRestablecimiento(errores, nueva, confirmacion) {
  const vacio = errores.some((error) => error.tipo === 'vacio');
  const errorComplejidad = errores.find(
    (error) => error.tipo === 'complejidad'
  );
  const noCoinciden = errores.some((error) => error.tipo === 'no_coinciden');
  const repetida = errores.some((error) => error.tipo === 'repetida');
  const requisitosFaltantes = errorComplejidad
    ? Object.entries(errorComplejidad.requisitos)
        .filter(([, cumple]) => !cumple)
        .map(([requisito]) => nombresRequisitos[requisito]())
    : [];

  return {
    alertaCampos: vacio,
    complejidad: Boolean(errorComplejidad && nueva.length > 0),
    requisitosFaltantes,
    contrasenasNoCoinciden: noCoinciden,
    repetida,
    nueva: nueva.length === 0 || Boolean(errorComplejidad) || repetida,
    confirmacion: confirmacion.length === 0 || noCoinciden,
  };
}

// RF2.4, RN-03 y D29: restablece contraseña y usa PRG para errores y éxito.
function procesarRestablecimiento(req, res, next) {
  const nueva = typeof req.body.nueva === 'string' ? req.body.nueva : '';
  const confirmacion =
    typeof req.body.confirmacion === 'string' ? req.body.confirmacion : '';
  const resultado = recuperacionService.restablecerPassword(
    req.params.token,
    nueva,
    confirmacion
  );

  if (resultado.tipo === 'expirado') {
    return res.redirect(
      303,
      `/restablecer-contrasena/${encodeURIComponent(req.params.token)}`
    );
  }

  if (resultado.ok) {
    return req.session.regenerate((error) => {
      if (error) {
        return next(error);
      }

      req.session.passwordRestablecida = true;
      return req.session.save((errorGuardado) => {
        if (errorGuardado) {
          return next(errorGuardado);
        }
        return res.redirect(303, '/contrasena-restablecida');
      });
    });
  }

  if (Array.isArray(resultado.errores)) {
    req.session.erroresRestablecerPassword = prepararErroresRestablecimiento(
      resultado.errores,
      nueva,
      confirmacion
    );
    return res.redirect(
      303,
      `/restablecer-contrasena/${encodeURIComponent(req.params.token)}`
    );
  }

  throw new Error('Se recibió un resultado de restablecimiento no reconocido.');
}

// RF2.4 y D30: consume una sola vez la confirmación de restablecimiento.
function mostrarContrasenaRestablecida(req, res) {
  if (!req.session.passwordRestablecida) {
    return res.redirect('/iniciar-sesion');
  }

  delete req.session.passwordRestablecida;
  return res.render('pages/contrasena-restablecida', { mensajes });
}

module.exports = {
  mostrarFormularioRecuperacion,
  procesarFormularioRecuperacion,
  mostrarRecuperacionEnviada,
  mostrarFormularioRestablecer,
  procesarRestablecimiento,
  mostrarContrasenaRestablecida,
};
