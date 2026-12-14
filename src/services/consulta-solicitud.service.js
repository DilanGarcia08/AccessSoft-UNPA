const datos = require('../repositories/datos');

// RF3.6: limita la información consultada a la solicitud y el documento propietario.
function presentarSolicitud(solicitud, programas = []) {
  const presentada = {
    radicado: solicitud.radicado,
    tipo: solicitud.tipo,
    fecha: solicitud.fecha_solicitud,
    estado: solicitud.estado,
    observaciones: solicitud.observaciones || '',
    historial: structuredClone(solicitud.historial || []),
  };

  if (solicitud.tipo !== 'Ingreso') {
    return presentada;
  }

  const programa = programas.find(
    (registro) => String(registro.id) === String(solicitud.programa_interes_id)
  );
  if (!programa) {
    throw new Error('No se encontró el programa asociado a la solicitud de ingreso.');
  }

  return {
    ...presentada,
    programaInteres: programa.nombre,
    documentos: (solicitud.documentos || []).map((documento) => ({
      tipo: documento.tipo,
      nombreArchivo: documento.nombre_archivo,
      tamano: documento.tamano,
    })),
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

  const programas =
    solicitud.tipo === 'Ingreso' ? datos.listarProgramas() : [];
  return {
    ok: true,
    solicitud: presentarSolicitud(solicitud, programas),
  };
}

// CU_006 y RF3.6: devuelve las solicitudes del documento en orden cronológico inverso.
function listarMisSolicitudes(numeroDocumento) {
  const documentoNormalizado =
    typeof numeroDocumento === 'string' ? numeroDocumento.trim() : '';

  const solicitudes = datos.listarSolicitudesPorDocumento(documentoNormalizado);
  const programas = solicitudes.some((solicitud) => solicitud.tipo === 'Ingreso')
    ? datos.listarProgramas()
    : [];
  return solicitudes.map((solicitud) =>
    presentarSolicitud(solicitud, programas)
  );
}

module.exports = {
  consultarPorRadicado,
  listarMisSolicitudes,
};
