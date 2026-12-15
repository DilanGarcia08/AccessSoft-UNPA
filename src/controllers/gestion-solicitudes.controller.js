const reglas = require('../config/reglas');
const mensajes = require('../config/mensajes');
const gestionSolicitudes = require('../services/gestion-solicitudes.service');
const {
  contextoNavegacionDetalle,
} = require('./consulta-solicitudes.util');

const estadosValidos = [
  mensajes.ESTADO_EN_VALIDACION,
  mensajes.ESTADO_PENDIENTE,
  mensajes.ESTADO_APROBADA,
  mensajes.ESTADO_RECHAZADA,
  mensajes.ESTADO_TODAS,
];

function actorDeSesion(req) {
  return {
    usuario: req.session.usuario.usuario,
    rol: req.session.usuario.rol,
  };
}

function formatearFecha(fecha) {
  const fechaParsed = new Date(fecha);
  if (!Number.isFinite(fechaParsed.getTime())) {
    return fecha || '—';
  }

  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Bogota',
  }).format(fechaParsed);
}

function mensajeDeError(tipo) {
  const mensajesError = {
    no_existe: mensajes.SOLICITUD_NO_ENCONTRADA,
    no_gestionable: mensajes.SOLICITUD_NO_GESTIONABLE,
    observacion_obligatoria: mensajes.OBSERVACION_OBLIGATORIA,
    observacion_larga: mensajes.OBSERVACION_LARGA,
    ya_gestionada: mensajes.SOLICITUD_YA_GESTIONADA,
    cuenta_existente: mensajes.GESTION_CUENTA_EXISTENTE,
    decision_invalida: mensajes.DECISION_INVALIDA,
  };
  return mensajesError[tipo];
}

function estadoDeRetorno(estado) {
  return estadosValidos.includes(estado)
    ? estado
    : mensajes.ESTADO_EN_VALIDACION;
}

// RF5.5 y D4A-2: lista solicitudes de ingreso con un estado permitido.
function mostrarLista(req, res) {
  const estadoSolicitado =
    typeof req.query.estado === 'string' ? req.query.estado : '';
  const estado = estadoDeRetorno(estadoSolicitado);
  const resultado = gestionSolicitudes.listarParaGestion(actorDeSesion(req), estado);

  if (!Array.isArray(resultado)) {
    if (resultado.tipo === 'sin_permiso') {
      return res.status(403).render('pages/acceso-denegado', {
        mensajes,
        rutaPanel: '/panel',
      });
    }
    throw new Error('No se pudo obtener la bandeja de solicitudes.');
  }

  return res.render('pages/gestion-solicitudes', {
    mensajes,
    solicitudes: resultado.map((solicitud) => ({
      ...solicitud,
      fechaTexto: formatearFecha(solicitud.fecha),
    })),
    estado,
    estados: estadosValidos,
  });
}

// RF5.5 y D4A-3: presenta el detalle y consume una sola vez los errores PRG.
function mostrarDetalle(req, res) {
  const radicado = req.params.radicado;
  const estadoRegreso = estadoDeRetorno(
    typeof req.query.estado === 'string' ? req.query.estado : ''
  );
  const contexto = contextoNavegacionDetalle(req.query, estadoRegreso);
  const estadoDecision = req.session.estadoDecision || null;
  delete req.session.estadoDecision;
  const estadoFormulario =
    estadoDecision?.radicado === radicado ? estadoDecision : {};
  const resultado = gestionSolicitudes.obtenerDetalle(actorDeSesion(req), radicado);

  if (!resultado.ok) {
    if (resultado.tipo === 'sin_permiso') {
      return res.status(403).render('pages/acceso-denegado', {
        mensajes,
        rutaPanel: '/panel',
      });
    }
    const mensaje = mensajeDeError(resultado.tipo);
    if (!mensaje) {
      throw new Error('No se pudo obtener el detalle de la solicitud.');
    }
    return res.render('pages/detalle-solicitud', {
      mensajes,
      reglas,
      solicitud: null,
      alerta: { tipo: 'error', mensaje },
      estadoFormulario,
      estadoRegreso,
      rutaRegreso: contexto.rutaRegreso,
      rutaAccionDecision: `/gestion-solicitudes/${encodeURIComponent(radicado)}/decision?${contexto.queryDecision}`,
      formatearFecha,
    });
  }

  const solicitud = {
    ...resultado.solicitud,
    fechaTexto: formatearFecha(resultado.solicitud.fecha),
    historial: resultado.solicitud.historial.map((evento) => ({
      ...evento,
      fechaTexto: formatearFecha(evento.fecha),
    })),
  };
  return res.render('pages/detalle-solicitud', {
    mensajes,
    reglas,
    solicitud,
    alerta: estadoFormulario.alerta
      ? { tipo: 'error', mensaje: estadoFormulario.alerta }
      : null,
    estadoFormulario,
    estadoRegreso,
    rutaRegreso: contexto.rutaRegreso,
    rutaAccionDecision: `/gestion-solicitudes/${encodeURIComponent(radicado)}/decision?${contexto.queryDecision}`,
    formatearFecha,
  });
}

// RF5.5 y D4A-4: valida y registra la decisión usando PRG sin conservar datos sensibles.
function procesarDecision(req, res) {
  const decision =
    typeof req.body.decision === 'string' ? req.body.decision : '';
  const observaciones =
    typeof req.body.observaciones === 'string' ? req.body.observaciones : '';
  const radicado = req.params.radicado;
  const estadoRegreso = estadoDeRetorno(
    typeof req.query.estado === 'string' ? req.query.estado : ''
  );
  const contexto = contextoNavegacionDetalle(req.query, estadoRegreso);
  const resultado = gestionSolicitudes.decidirSolicitud(
    actorDeSesion(req),
    radicado,
    decision,
    observaciones
  );

  if (!resultado.ok) {
    if (resultado.tipo === 'sin_permiso') {
      return res.status(403).render('pages/acceso-denegado', {
        mensajes,
        rutaPanel: '/panel',
      });
    }
    const alerta = mensajeDeError(resultado.tipo);
    if (!alerta) {
      throw new Error('No se pudo registrar la decisión de la solicitud.');
    }

    req.session.estadoDecision = {
      radicado,
      decision,
      observaciones,
      alerta,
      tipoError: resultado.tipo,
    };
    return res.redirect(
      303,
      `/gestion-solicitudes/${encodeURIComponent(radicado)}?${contexto.queryDecision}`
    );
  }

  req.session.resultadoGestion = {
    ...resultado,
    decision,
  };
  return res.redirect(
    303,
    `/gestion-solicitudes/${encodeURIComponent(radicado)}/resultado`
  );
}

// RF3.4, RF3.5 y D13: consume una sola vez el resultado y las credenciales de demo.
function mostrarResultado(req, res) {
  const resultado = req.session.resultadoGestion;
  if (!resultado || resultado.radicado !== req.params.radicado) {
    return res.redirect('/gestion-solicitudes');
  }
  delete req.session.resultadoGestion;

  const alertas = {
    Aprobada: mensajes.SOLICITUD_APROBADA_OK,
    Rechazada: mensajes.SOLICITUD_RECHAZADA_OK,
    Pendiente: mensajes.SOLICITUD_PENDIENTE_OK,
  };
  const alerta = alertas[resultado.estado];
  if (!alerta) {
    throw new Error('Se recibió un estado de decisión no reconocido.');
  }

  return res.render('pages/resultado-gestion', {
    mensajes,
    resultado,
    alerta,
  });
}

// D4A-10: dirige a las páginas de espera de los Bloques 4B y 4C.
function mostrarEsperaBloque(req, res) {
  const bloques = new Set(['4B', '4C']);
  if (!bloques.has(req.params.bloque)) {
    return res.redirect('/panel-administrativo');
  }

  return res.render('pages/espera-bloque', {
    mensajes,
    bloque: req.params.bloque,
    mensaje: mensajes.pendienteBloque(req.params.bloque),
  });
}

module.exports = {
  mostrarLista,
  mostrarDetalle,
  procesarDecision,
  mostrarResultado,
  mostrarEsperaBloque,
};
