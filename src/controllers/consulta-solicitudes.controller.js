const mensajes = require('../config/mensajes');
const consultaService = require('../services/consulta-solicitudes.service');
const {
  obtenerParametrosConsulta,
  rutaDetalleConsulta,
} = require('./consulta-solicitudes.util');
const { crearPaginacion } = require('./paginacion.util');

function actorDeSesion(req) {
  return {
    usuario: req.session.usuario.usuario,
    rol: req.session.usuario.rol,
  };
}

// D4B-9: formatea la fecha en la zona horaria institucional.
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

// CU_008, RF4.6 y D4B-2 a D4B-5: consulta solicitudes y conserva solo filtros permitidos.
function mostrarConsultaSolicitudes(req, res) {
  const parametros = obtenerParametrosConsulta(req.query);
  const { pagina, ...filtros } = parametros;
  const resultado = consultaService.consultarSolicitudes(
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

  const fechasInvalidas =
    !resultado.ok && resultado.tipo === 'fechas_invalidas';
  const filtroInvalido =
    !resultado.ok && resultado.tipo === 'filtro_invalido';
  if (!resultado.ok && !fechasInvalidas && !filtroInvalido) {
    throw new Error('No se pudo consultar el estado de las solicitudes.');
  }

  const opciones = resultado.ok
    ? resultado
    : consultaService.consultarSolicitudes(actorDeSesion(req), {});
  const alerta = fechasInvalidas
    ? { tipo: 'error', mensaje: mensajes.FECHAS_INVALIDAS }
    : filtroInvalido
      ? { tipo: 'error', mensaje: mensajes.FILTRO_INVALIDO }
      : resultado.total === 0
        ? {
            tipo: 'informacion',
            mensaje: mensajes.SIN_RESULTADOS_CONSULTA,
          }
        : null;
  const filas = resultado.ok
    ? resultado.filas.map((fila) => ({
        ...fila,
        fechaTexto: formatearFecha(fila.fecha),
        detalleUrl: fila.gestionable
          ? rutaDetalleConsulta(fila.radicado, filtros, resultado.pagina)
          : null,
      }))
    : [];
  const estadosDisponibles = opciones.ok
    ? opciones.estadosDisponibles.slice()
    : [];
  if (
    filtros.estado &&
    !estadosDisponibles.includes(filtros.estado)
  ) {
    estadosDisponibles.unshift(filtros.estado);
  }

  return res.render('pages/consulta-solicitudes', {
    mensajes,
    filtros,
    estadosDisponibles,
    programas: opciones.ok ? opciones.programas : [],
    filas,
    alerta,
    fechasInvalidas,
    paginacion:
      resultado.ok && resultado.total > 0
        ? crearPaginacion('/consulta-solicitudes', filtros, resultado)
        : null,
  });
}

module.exports = {
  mostrarConsultaSolicitudes,
};
