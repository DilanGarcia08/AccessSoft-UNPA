const academusoft = require('../services/academusoft.service');
const mensajes = require('../config/mensajes');
const reportesService = require('../services/reportes.service');
const { normalizarRangoFechas } = require('../services/consultas.util');

const PARAMETROS_URL = [
  'tipo',
  'desde',
  'hasta',
  'programa',
  'tipoSolicitud',
  'agrupacion',
];
const PARAMETROS_FILTRO = [
  'desde',
  'hasta',
  'programa',
  'tipoSolicitud',
  'agrupacion',
];

function actorDeSesion(req) {
  return {
    usuario: req.session.usuario.usuario,
    rol: req.session.usuario.rol,
  };
}

// D4C-17: conserva solo los parámetros permitidos en la URL de los reportes.
function parametrosPermitidos(query) {
  return Object.fromEntries(
    PARAMETROS_URL.map((parametro) => [
      parametro,
      typeof query[parametro] === 'string' ? query[parametro] : '',
    ])
  );
}

function filtrosDelServicio(parametros) {
  return Object.fromEntries(
    PARAMETROS_FILTRO.map((parametro) => [parametro, parametros[parametro]])
  );
}

function urlExportacion(parametros) {
  const query = new URLSearchParams();
  for (const parametro of PARAMETROS_URL) {
    if (parametros[parametro]) {
      query.set(parametro, parametros[parametro]);
    }
  }
  return `/reportes/exportar?${query.toString()}`;
}

function mostrarAccesoDenegado(res) {
  return res.status(403).render('pages/acceso-denegado', {
    mensajes,
    rutaPanel: '/panel-administrativo',
  });
}

function alertaParaResultado(resultado) {
  if (!resultado) {
    return null;
  }
  if (!resultado.ok) {
    const mensajesError = {
      tipo_invalido: mensajes.REPORTE_TIPO_INVALIDO,
      fechas_invalidas: mensajes.FECHAS_INVALIDAS,
      filtro_invalido: mensajes.FILTRO_INVALIDO,
    };
    const mensaje = mensajesError[resultado.tipo];
    if (!mensaje) {
      throw new Error('No se pudo generar el reporte solicitado.');
    }
    return { tipo: 'error', mensaje };
  }
  return resultado.vacio
    ? { tipo: 'informacion', mensaje: mensajes.SIN_DATOS_REPORTE }
    : null;
}

function renderizarReportes(res, parametros, resultado) {
  if (!resultado?.ok && resultado?.tipo === 'sin_permiso') {
    return mostrarAccesoDenegado(res);
  }

  const alerta = alertaParaResultado(resultado);
  const reporteConDatos = resultado?.ok && !resultado.vacio;
  return res.render('pages/reportes', {
    mensajes,
    parametros,
    tipoReporte: parametros.tipo,
    programas: academusoft.listarProgramas(),
    resultado: reporteConDatos ? resultado : null,
    alerta,
    fechasInvalidas:
      !resultado?.ok && resultado?.tipo === 'fechas_invalidas',
    exportUrl: reporteConDatos ? urlExportacion(parametros) : null,
    porcentajes: {
      aprobacion:
        resultado?.ok && resultado.tasaAprobacion != null
          ? `${resultado.tasaAprobacion.toFixed(1).replace('.', ',')}%`
          : mensajes.TEXTO_SIN_DECISIONES_REPORTE,
      rechazo:
        resultado?.ok && resultado.tasaRechazo != null
          ? `${resultado.tasaRechazo.toFixed(1).replace('.', ',')}%`
          : mensajes.TEXTO_SIN_DECISIONES_REPORTE,
    },
  });
}

// CU_010, RF5.4 y D4C-12/D4C-17: muestra formulario o genera el reporte por GET.
function mostrarReportes(req, res) {
  const parametros = parametrosPermitidos(req.query);
  if (!parametros.tipo) {
    if (parametros.desde || parametros.hasta) {
      const rango = normalizarRangoFechas(
        parametros.desde,
        parametros.hasta
      );
      if (!rango.ok) {
        return renderizarReportes(res, parametros, {
          ok: false,
          tipo: 'fechas_invalidas',
        });
      }
    }
    return renderizarReportes(res, parametros, null);
  }

  const resultado = reportesService.generarReporte(
    actorDeSesion(req),
    parametros.tipo,
    filtrosDelServicio(parametros)
  );
  return renderizarReportes(res, parametros, resultado);
}

// CU_010, D4C-14 y D4C-17: responde CSV solo cuando el servicio lo genera.
function exportarReporte(req, res) {
  const parametros = parametrosPermitidos(req.query);
  const resultado = reportesService.exportarCsv(
    actorDeSesion(req),
    parametros.tipo,
    filtrosDelServicio(parametros)
  );
  if (!resultado.ok || resultado.vacio) {
    return renderizarReportes(res, parametros, resultado);
  }

  return res
    .status(200)
    .set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${resultado.nombreArchivo}"`,
      'Cache-Control': 'no-store',
    })
    .send(resultado.contenido);
}

module.exports = {
  mostrarReportes,
  exportarReporte,
};
