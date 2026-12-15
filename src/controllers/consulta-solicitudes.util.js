const FILTROS_CONSULTA = [
  'desde',
  'hasta',
  'estado',
  'tipo',
  'programa',
  'texto',
];
const PARAMETROS_CONSULTA = [...FILTROS_CONSULTA, 'pagina'];

// D4B-4 y D4B-5: acepta solo filtros escalares permitidos en URL.
function obtenerParametrosConsulta(query = {}) {
  return Object.fromEntries(
    PARAMETROS_CONSULTA.map((parametro) => [
      parametro,
      typeof query[parametro] === 'string' ? query[parametro] : '',
    ])
  );
}

function parametrosActivos(parametros) {
  const resultado = new URLSearchParams();
  for (const parametro of PARAMETROS_CONSULTA) {
    const valor = parametros[parametro];
    if (typeof valor === 'string' && valor.trim()) {
      resultado.set(parametro, valor);
    }
  }
  return resultado;
}

// D4B-10: construye una ruta interna con filtros permitidos, nunca una URL recibida.
function rutaDetalleConsulta(radicado, filtros, pagina) {
  const parametros = new URLSearchParams({ origen: 'consulta' });
  const parametrosFiltro = parametrosActivos({
    ...filtros,
    pagina: pagina > 1 ? String(pagina) : '',
  });
  for (const [clave, valor] of parametrosFiltro) {
    parametros.set(clave, valor);
  }
  return `/gestion-solicitudes/${encodeURIComponent(radicado)}?${parametros.toString()}`;
}

// D4A-13 y D4B-10: conserva solo el contexto de la consulta masiva reconocida.
function contextoNavegacionDetalle(query, estadoRegreso) {
  if (query.origen !== 'consulta') {
    const parametros = new URLSearchParams({ estado: estadoRegreso });
    return {
      rutaRegreso: `/gestion-solicitudes?${parametros.toString()}`,
      queryDecision: parametros.toString(),
    };
  }

  const valores = obtenerParametrosConsulta(query);
  const parametrosConsulta = parametrosActivos(valores);
  const parametrosDecision = new URLSearchParams({ origen: 'consulta' });
  for (const [clave, valor] of parametrosConsulta) {
    parametrosDecision.set(clave, valor);
  }
  const queryDecision = parametrosDecision.toString();
  const queryRegreso = parametrosActivos(valores).toString();

  return {
    rutaRegreso: `/consulta-solicitudes${queryRegreso ? `?${queryRegreso}` : ''}`,
    queryDecision,
  };
}

module.exports = {
  obtenerParametrosConsulta,
  rutaDetalleConsulta,
  contextoNavegacionDetalle,
};
