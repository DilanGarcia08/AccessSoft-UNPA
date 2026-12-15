const reglas = require('../config/reglas');
const mensajes = require('../config/mensajes');
const parametrosService = require('../services/parametros.service');

const DEFINICIONES = reglas.DEFINICION_PARAMETROS;

function actorDeSesion(req) {
  return {
    usuario: req.session.usuario.usuario,
    rol: req.session.usuario.rol,
  };
}

function valoresDeFormulario(body) {
  return Object.fromEntries(
    DEFINICIONES.map(({ clave }) => [
      clave,
      typeof body?.[clave] === 'string' ? body[clave] : '',
    ])
  );
}

function mostrarAccesoDenegado(res) {
  return res.status(403).render('pages/acceso-denegado', {
    mensajes,
    rutaPanel: '/panel-administrativo',
  });
}

// CU_009, RF5.2 y D4C-2 a D4C-5: muestra valores vigentes y consume el resultado PRG.
function mostrarParametros(req, res) {
  const resultado = req.session.resultadoParametros || null;
  delete req.session.resultadoParametros;

  return res.render('pages/parametros', {
    mensajes,
    definiciones: DEFINICIONES,
    valores: resultado?.valores || parametrosService.obtenerParametros(),
    errores: resultado?.errores || {},
    alerta: resultado?.alerta || null,
  });
}

// CU_009, RF5.1, RF5.2 y D4C-5: actualiza parámetros y conserva entradas inválidas mediante PRG.
function procesarParametros(req, res) {
  const valores = valoresDeFormulario(req.body);
  const resultado = parametrosService.actualizarParametros(
    actorDeSesion(req),
    valores
  );

  if (!resultado.ok && resultado.tipo === 'sin_permiso') {
    return mostrarAccesoDenegado(res);
  }

  if (!resultado.ok && resultado.tipo === 'invalido') {
    req.session.resultadoParametros = {
      valores,
      errores: resultado.errores,
      alerta: {
        tipo: 'error',
        mensaje: mensajes.PARAMETROS_INVALIDOS,
      },
    };
    return res.redirect(303, '/parametros');
  }

  if (!resultado.ok) {
    throw new Error('No se pudo actualizar la configuración del sistema.');
  }

  req.session.resultadoParametros = {
    alerta:
      resultado.cambios.length > 0
        ? {
            tipo: 'exito',
            mensaje: mensajes.PARAMETROS_ACTUALIZADOS,
          }
        : {
            tipo: 'informacion',
            mensaje: mensajes.PARAMETROS_SIN_CAMBIOS,
          },
  };
  return res.redirect(303, '/parametros');
}

// CU_009 y D4C-6: solicita confirmación explícita antes de restablecer valores.
function mostrarConfirmacionRestablecer(_req, res) {
  return res.render('pages/confirmar-restablecer', { mensajes });
}

// CU_009, RF5.2, RF5.3 y D4C-6: restablece y presenta el resultado mediante PRG.
function procesarRestablecimiento(req, res) {
  const resultado = parametrosService.restablecerParametros(actorDeSesion(req));
  if (!resultado.ok && resultado.tipo === 'sin_permiso') {
    return mostrarAccesoDenegado(res);
  }
  if (!resultado.ok) {
    throw new Error('No se pudo restablecer la configuración del sistema.');
  }

  req.session.resultadoParametros = {
    alerta: {
      tipo: 'exito',
      mensaje: mensajes.PARAMETROS_RESTABLECIDOS,
    },
  };
  return res.redirect(303, '/parametros');
}

module.exports = {
  mostrarParametros,
  procesarParametros,
  mostrarConfirmacionRestablecer,
  procesarRestablecimiento,
};
