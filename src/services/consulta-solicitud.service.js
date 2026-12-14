const datos = require('../repositories/datos');

// RF3.6: limita la información consultada a la solicitud y el documento propietario.
function presentarSolicitud(solicitud) {
  return {
    radicado: solicitud.radicado,
    tipo: solicitud.tipo,
    fecha: solicitud.fecha_solicitud,
    estado: solicitud.estado,
    observaciones: solicitud.observaciones || '',
    historial: structuredClone(solicitud.historial || []),
  };
}

// CU_006 y RF3.6: consulta un radicado solo si pertenece al documento indicado.
function consultarPorRadicado(radicado, numeroDocumento) {
  const radicadoNormalizado =
    typeof radicado === 'string' ? radicado.trim() : '';
  const documentoNormalizado =
    typeof numeroDocumento === 'string' ? numeroDocumento.trim() : '';
  const solicitud = datos
    .listarSolicitudesPorDocumento(documentoNormalizado)
    .find((registro) => registro.radicado === radicadoNormalizado);

  if (!solicitud) {
    return {
      ok: false,
      tipo: 'no_encontrada',
    };
  }

  return {
    ok: true,
    solicitud: presentarSolicitud(solicitud),
  };
}

// CU_006 y RF3.6: devuelve las solicitudes del documento en orden cronológico inverso.
function listarMisSolicitudes(numeroDocumento) {
  const documentoNormalizado =
    typeof numeroDocumento === 'string' ? numeroDocumento.trim() : '';

  return datos
    .listarSolicitudesPorDocumento(documentoNormalizado)
    .map(presentarSolicitud);
}

module.exports = {
  consultarPorRadicado,
  listarMisSolicitudes,
};
