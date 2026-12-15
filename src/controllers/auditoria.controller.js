const mensajes = require('../config/mensajes');
const auditoriaService = require('../services/auditoria.service');
const { crearPaginacion } = require('./paginacion.util');

const PARAMETROS_FILTRO = ['desde', 'hasta', 'evento', 'actor', 'texto'];

function actorDeSesion(req) {
  return {
    usuario: req.session.usuario.usuario,
    rol: req.session.usuario.rol,
  };
}

// D4B-6: descarta parámetros de URL no pertenecientes al formulario.
function filtrosPermitidos(query) {
  return Object.fromEntries(
    PARAMETROS_FILTRO.map((parametro) => [
      parametro,
      typeof query[parametro] === 'string' ? query[parametro] : '',
    ])
  );
}

// D4B-9: usa la misma fecha y hora institucional que las demás consultas.
function formatearFecha(fecha) {
  const fechaValida = new Date(fecha);
  if (!Number.isFinite(fechaValida.getTime())) {
    return fecha || '—';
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

// CU_011, RF5.3, D4B-1 y D4B-6: consulta y muestra auditoría en modo de solo lectura.
function mostrarAuditoria(req, res) {
  const filtros = filtrosPermitidos(req.query);
  const pagina =
    typeof req.query.pagina === 'string' ? req.query.pagina : undefined;
  const resultado = auditoriaService.consultarAuditoria(
    actorDeSesion(req),
    filtros,
    pagina
  );

  if (!resultado.ok && resultado.tipo === 'sin_permiso') {
    return res.status(403).render('pages/acceso-denegado', {
      mensajes,
      rutaPanel: '/panel-administrativo',
    });
  }

  const fechaInvalida =
    !resultado.ok && resultado.tipo === 'fechas_invalidas';
  if (!resultado.ok && !fechaInvalida) {
    throw new Error('No se pudo consultar la bitácora de auditoría.');
  }

  const alerta = fechaInvalida
    ? { tipo: 'error', mensaje: mensajes.FECHAS_INVALIDAS }
    : resultado.total === 0
      ? {
          tipo: 'informacion',
          mensaje: mensajes.SIN_REGISTROS_AUDITORIA,
        }
      : null;
  const eventosBase = resultado.ok
    ? resultado.eventosDisponibles
    : filtros.evento
      ? [filtros.evento]
      : [];
  const eventosDisponibles =
    filtros.evento && !eventosBase.includes(filtros.evento)
      ? [filtros.evento, ...eventosBase]
      : eventosBase;
  const registros = resultado.ok
    ? resultado.registros.map((registro) => ({
        ...registro,
        fechaTexto: formatearFecha(registro.fecha),
      }))
    : [];

  return res.render('pages/auditoria', {
    mensajes,
    filtros,
    eventosDisponibles,
    registros,
    alerta,
    fechaInvalida,
    paginacion:
      resultado.ok && resultado.total > 0
        ? crearPaginacion('/auditoria', filtros, resultado)
        : null,
  });
}

module.exports = {
  mostrarAuditoria,
};
