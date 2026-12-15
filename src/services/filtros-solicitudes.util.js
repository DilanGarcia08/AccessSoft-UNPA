const TIPOS_SOLICITUD = new Set(['Ingreso', 'Cuenta']);

// D4B-4 y D4C-13: valida los tipos y resuelve el programa con un criterio compartido.
function tipoSolicitudValido(tipo) {
  return !tipo || TIPOS_SOLICITUD.has(tipo);
}

function tipoSolicitudConocido(tipo) {
  return TIPOS_SOLICITUD.has(tipo);
}

function resolverPrograma(programaEntrada, programas) {
  const texto =
    programaEntrada == null ? '' : String(programaEntrada).trim();
  if (!texto) {
    return { ok: true, id: null, valor: '' };
  }

  const id = Number(texto);
  if (
    !Number.isSafeInteger(id) ||
    !programas.some((programa) => programa.id === id)
  ) {
    return { ok: false };
  }
  return { ok: true, id, valor: String(id) };
}

module.exports = {
  tipoSolicitudValido,
  tipoSolicitudConocido,
  resolverPrograma,
};
