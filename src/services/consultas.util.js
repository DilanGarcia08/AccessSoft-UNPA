// D4B-4 y D4B-6: valida y normaliza fechas de filtro con formato YYYY-MM-DD.
function normalizarRangoFechas(desdeEntrada, hastaEntrada) {
  if (
    (desdeEntrada != null && typeof desdeEntrada !== 'string') ||
    (hastaEntrada != null && typeof hastaEntrada !== 'string')
  ) {
    return { ok: false };
  }

  const desde = typeof desdeEntrada === 'string' ? desdeEntrada.trim() : '';
  const hasta = typeof hastaEntrada === 'string' ? hastaEntrada.trim() : '';
  if (
    (desde && !fechaValida(desde)) ||
    (hasta && !fechaValida(hasta)) ||
    (desde && hasta && desde > hasta)
  ) {
    return { ok: false };
  }

  return { ok: true, desde, hasta };
}

function fechaValida(fecha) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  if (!partes) {
    return false;
  }

  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  const bisiesto = anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0);
  const diasPorMes = [
    31,
    bisiesto ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  return (
    anio > 0 &&
    mes >= 1 &&
    mes <= 12 &&
    dia >= 1 &&
    dia <= diasPorMes[mes - 1]
  );
}

// D4B-4 y D4B-6: compara el día local de una fecha ISO con límites inclusivos.
function fechaEnRango(fecha, desde, hasta) {
  if (!desde && !hasta) {
    return true;
  }
  const dia = diaLocal(fecha);
  return Boolean(
    dia && (!desde || dia >= desde) && (!hasta || dia <= hasta)
  );
}

function diaLocal(fecha) {
  const valor = new Date(fecha);
  if (!Number.isFinite(valor.getTime())) {
    return null;
  }

  const anio = String(valor.getFullYear()).padStart(4, '0');
  const mes = String(valor.getMonth() + 1).padStart(2, '0');
  const dia = String(valor.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

// D4B-5 y D4B-9: limita una lista ordenada a una página válida.
function paginar(registros, paginaEntrada, porPagina) {
  const total = registros.length;
  const paginas = Math.ceil(total / porPagina);
  const numeroEntrada =
    typeof paginaEntrada === 'number'
      ? paginaEntrada
      : typeof paginaEntrada === 'string' && paginaEntrada.trim()
        ? Number(paginaEntrada)
        : Number.NaN;
  const solicitada =
    Number.isSafeInteger(numeroEntrada) && numeroEntrada >= 1
      ? numeroEntrada
      : 1;
  const pagina = paginas > 0 ? Math.min(solicitada, paginas) : 1;
  const inicio = (pagina - 1) * porPagina;

  return {
    registros: registros.slice(inicio, inicio + porPagina),
    total,
    pagina,
    paginas,
    porPagina,
  };
}

module.exports = {
  normalizarRangoFechas,
  fechaEnRango,
  paginar,
};
