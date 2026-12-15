const CAMPOS_FILTRO_PERMITIDOS = [
  'desde',
  'hasta',
  'evento',
  'actor',
  'texto',
  'estado',
  'tipo',
  'programa',
];

// D4B-5: genera enlaces de paginación conservando solo los filtros admitidos.
function crearPaginacion(ruta, filtros, resultado) {
  if (resultado.total === 0) {
    return null;
  }

  const urlPagina = (pagina) => {
    const parametros = new URLSearchParams();
    for (const campo of CAMPOS_FILTRO_PERMITIDOS) {
      const valor = filtros[campo];
      if (typeof valor === 'string' && valor.trim()) {
        parametros.set(campo, valor);
      }
    }
    parametros.set('pagina', String(pagina));
    return `${ruta}?${parametros.toString()}`;
  };
  const primera = Math.max(1, resultado.pagina - 2);
  const ultima = Math.min(resultado.paginas, resultado.pagina + 2);
  const numeros = [];

  for (let pagina = primera; pagina <= ultima; pagina += 1) {
    numeros.push({
      numero: pagina,
      actual: pagina === resultado.pagina,
      href: pagina === resultado.pagina ? null : urlPagina(pagina),
    });
  }

  return {
    desde: (resultado.pagina - 1) * resultado.porPagina + 1,
    hasta: Math.min(resultado.pagina * resultado.porPagina, resultado.total),
    total: resultado.total,
    anterior: resultado.pagina > 1 ? urlPagina(resultado.pagina - 1) : null,
    numeros,
    siguiente:
      resultado.pagina < resultado.paginas
        ? urlPagina(resultado.pagina + 1)
        : null,
  };
}

module.exports = {
  crearPaginacion,
};
