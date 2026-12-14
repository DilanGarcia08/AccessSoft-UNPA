const mensajes = require('../config/mensajes');
const consultaSolicitudService = require('../services/consulta-solicitud.service');

const estadosVisuales = {
  Pendiente: { clase: 'estado--pendiente', icono: '◷' },
  'En validación': { clase: 'estado--validacion', icono: '⌕' },
  Aprobada: { clase: 'estado--aprobada', icono: '✓' },
  Rechazada: { clase: 'estado--rechazada', icono: '×' },
};

// RF3.6: presenta el tamaño del archivo en una unidad legible.
function formatearTamano(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) {
    throw new TypeError('El tamaño del documento debe ser válido.');
  }

  const megabytes = bytes / (1024 * 1024);
  const numero = new Intl.NumberFormat('es-CO', {
    maximumFractionDigits: 3,
  });
  if (megabytes >= 1) {
    return `${numero.format(megabytes)} MB`;
  }
  return `${numero.format(bytes / 1024)} KB`;
}

// RF3.6: convierte fechas ISO a la presentación requerida en zona horaria institucional.
function formatearFecha(fecha) {
  const fechaValida = new Date(fecha);
  if (!Number.isFinite(fechaValida.getTime())) {
    throw new TypeError('La fecha de la solicitud debe ser válida.');
  }

  const partes = new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'America/Bogota',
  }).formatToParts(fechaValida);
  const valor = (tipo) => partes.find((parte) => parte.type === tipo)?.value;

  return `${valor('day')}/${valor('month')}/${valor('year')} ${valor('hour')}:${valor('minute')}`;
}

// RF3.6: prepara el detalle y ordena el historial cronológicamente sin alterar el servicio.
function prepararSolicitud(solicitud) {
  const historial = Array.isArray(solicitud.historial)
    ? solicitud.historial
        .slice()
        .sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha))
        .map((evento) => ({
          ...evento,
          fechaPresentada: formatearFecha(evento.fecha),
        }))
    : [];

  const presentada = {
    ...solicitud,
    fechaPresentada: formatearFecha(solicitud.fecha),
    estadoVisual: estadosVisuales[solicitud.estado] || {
      clase: 'estado--neutro',
      icono: '•',
    },
    historial,
  };

  if (solicitud.tipo === 'Ingreso') {
    presentada.documentos = solicitud.documentos.map((documento) => ({
      ...documento,
      tamanoLegible: formatearTamano(documento.tamano),
    }));
  }

  return presentada;
}

// RF3.6 y D20/D25: lista solo las solicitudes del documento guardado en la sesión.
function mostrarMisSolicitudes(req, res) {
  const solicitudes = consultaSolicitudService
    .listarMisSolicitudes(req.session.usuario.numeroDocumento)
    .map(prepararSolicitud);

  return res.render('pages/consultar-estado', {
    mensajes,
    modo: 'mis-solicitudes',
    solicitudes,
    alerta: solicitudes.length === 0 ? mensajes.SIN_SOLICITUDES : null,
    alertaTipo: solicitudes.length === 0 ? 'informacion' : null,
  });
}

// RF3.6 y D25: el administrador no consulta; estudiantes usan exclusivamente su sesión.
function mostrarConsulta(req, res) {
  const usuario = req.session.usuario;
  if (usuario?.rol === 'administrador') {
    return res.redirect('/panel-administrativo');
  }
  if (usuario?.rol === 'estudiante') {
    return mostrarMisSolicitudes(req, res);
  }

  const radicado =
    typeof req.query.radicado === 'string' ? req.query.radicado : '';
  return res.render('pages/consultar-estado', {
    mensajes,
    modo: 'busqueda',
    datos: {
      radicado,
      numeroDocumento: '',
    },
    errores: {},
    alerta: null,
    alertaTipo: null,
    solicitud: null,
  });
}

// RF3.6 y D25: busca de forma idempotente y renderiza el resultado sin redirección PRG.
function procesarConsulta(req, res) {
  const usuario = req.session.usuario;
  if (usuario?.rol === 'administrador') {
    return res.redirect('/panel-administrativo');
  }
  if (usuario?.rol === 'estudiante') {
    return mostrarMisSolicitudes(req, res);
  }

  const datos = {
    radicado: typeof req.body.radicado === 'string' ? req.body.radicado : '',
    numeroDocumento:
      typeof req.body.numeroDocumento === 'string'
        ? req.body.numeroDocumento
        : '',
  };
  const errores = {
    radicado: datos.radicado.trim() === '',
    numeroDocumento: datos.numeroDocumento.trim() === '',
  };

  if (errores.radicado || errores.numeroDocumento) {
    return res.status(200).render('pages/consultar-estado', {
      mensajes,
      modo: 'busqueda',
      datos,
      errores,
      alerta: mensajes.DATOS_OBLIGATORIOS,
      alertaTipo: 'error',
      solicitud: null,
    });
  }

  const resultado = consultaSolicitudService.consultarPorRadicado(
    datos.radicado,
    datos.numeroDocumento
  );
  return res.status(200).render('pages/consultar-estado', {
    mensajes,
    modo: 'busqueda',
    datos,
    errores: {},
    alerta: resultado.ok ? null : mensajes.SOLICITUD_NO_ENCONTRADA,
    alertaTipo: resultado.ok ? null : 'informacion',
    solicitud: resultado.ok ? prepararSolicitud(resultado.solicitud) : null,
  });
}

module.exports = {
  mostrarConsulta,
  procesarConsulta,
};
