const datos = require('../repositories/datos');
const reglas = require('../config/reglas');
const academusoft = require('./academusoft.service');
const bitacora = require('./bitacora.service');
const {
  normalizarRangoFechas,
  fechaEnRango,
  paginar,
} = require('./consultas.util');

// RF5.1 y D4B-1: registra accesos no autorizados sin datos personales.
function accesoDenegado(actor) {
  const usuario =
    typeof actor?.usuario === 'string' && actor.usuario.trim()
      ? actor.usuario.trim()
      : 'sistema';
  bitacora.registrar('ACCESO_DENEGADO', usuario, 'Acceso denegado.');
  return { ok: false, tipo: 'sin_permiso' };
}

function textoFiltro(valor) {
  return typeof valor === 'string' ? valor.trim() : '';
}

// CU_011, RF5.3, D4B-1, D4B-6, D4B-7 y D4B-9: consulta y pagina una copia de auditoría.
function consultarAuditoria(actor, filtros = {}, pagina = 1) {
  if (actor?.rol !== 'administrador') {
    return accesoDenegado(actor);
  }

  const filtrosEntrada =
    filtros && typeof filtros === 'object' && !Array.isArray(filtros)
      ? filtros
      : {};
  const rango = normalizarRangoFechas(
    filtrosEntrada.desde,
    filtrosEntrada.hasta
  );
  if (!rango.ok) {
    return { ok: false, tipo: 'fechas_invalidas' };
  }

  const filtrosNormalizados = {
    desde: rango.desde,
    hasta: rango.hasta,
    evento: textoFiltro(filtrosEntrada.evento),
    actor: academusoft.normalizarTexto(textoFiltro(filtrosEntrada.actor)),
    texto: academusoft.normalizarTexto(textoFiltro(filtrosEntrada.texto)),
  };
  const bitacoraCompleta = datos.listarBitacora();
  const eventosDisponibles = [
    ...new Set(
      bitacoraCompleta
        .map((registro) => registro.evento)
        .filter((evento) => typeof evento === 'string' && evento.length > 0)
    ),
  ].sort((a, b) => a.localeCompare(b, 'es'));

  const registrosFiltrados = bitacoraCompleta
    .map((registro, indice) => ({ registro, indice }))
    .filter(({ registro }) => {
      if (
        filtrosNormalizados.evento &&
        registro.evento !== filtrosNormalizados.evento
      ) {
        return false;
      }
      if (
        filtrosNormalizados.actor &&
        !academusoft
          .normalizarTexto(registro.actor)
          .includes(filtrosNormalizados.actor)
      ) {
        return false;
      }
      if (
        filtrosNormalizados.texto &&
        !academusoft
          .normalizarTexto(registro.detalle)
          .includes(filtrosNormalizados.texto)
      ) {
        return false;
      }
      return fechaEnRango(registro.fecha, rango.desde, rango.hasta);
    })
    .sort((a, b) => {
      const fechaA = Date.parse(a.registro.fecha);
      const fechaB = Date.parse(b.registro.fecha);
      const tiempoA = Number.isFinite(fechaA) ? fechaA : 0;
      const tiempoB = Number.isFinite(fechaB) ? fechaB : 0;
      return tiempoB - tiempoA || b.indice - a.indice;
    })
    .map(({ registro }) => ({
      fecha: registro.fecha,
      evento: registro.evento,
      actor: registro.actor,
      detalle: registro.detalle,
    }));

  const paginaActual = paginar(
    registrosFiltrados,
    pagina,
    reglas.PAGINA_AUDITORIA
  );
  bitacora.registrar(
    'AUDITORIA_CONSULTADA',
    actor.usuario,
    'consulta'
  );

  return {
    ok: true,
    registros: paginaActual.registros,
    total: paginaActual.total,
    pagina: paginaActual.pagina,
    paginas: paginaActual.paginas,
    porPagina: paginaActual.porPagina,
    filtros: filtrosNormalizados,
    eventosDisponibles,
  };
}

module.exports = {
  consultarAuditoria,
};
