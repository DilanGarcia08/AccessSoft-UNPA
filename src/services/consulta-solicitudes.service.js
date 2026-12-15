const datos = require('../repositories/datos');
const reglas = require('../config/reglas');
const academusoft = require('./academusoft.service');
const bitacora = require('./bitacora.service');
const {
  normalizarRangoFechas,
  fechaEnRango,
  paginar,
} = require('./consultas.util');

const ROLES_AUTORIZADOS = new Set(['personal', 'administrador']);
const TIPOS_SOLICITUD = new Set(['Ingreso', 'Cuenta']);

// RF5.1 y D4B-2: registra accesos no autorizados sin datos personales.
function accesoDenegado(actor) {
  const usuario =
    typeof actor?.usuario === 'string' && actor.usuario.trim()
      ? actor.usuario.trim()
      : 'sistema';
  bitacora.registrar('ACCESO_DENEGADO', usuario, 'Acceso denegado.');
  return { ok: false, tipo: 'sin_permiso' };
}

function textoFiltro(valor) {
  return valor == null ? '' : String(valor).trim();
}

function nombreCompleto(persona) {
  return [
    persona.primer_nombre,
    persona.segundo_nombre,
    persona.primer_apellido,
    persona.segundo_apellido,
  ]
    .filter((parte) => typeof parte === 'string' && parte.trim())
    .join(' ');
}

function prepararFila(solicitud, programas) {
  const persona =
    solicitud.tipo === 'Ingreso'
      ? datos.buscarAspirantePorNumeroDocumento(solicitud.numero_documento)
      : datos.buscarEstudiantePorNumeroDocumento(solicitud.numero_documento);
  if (!persona) {
    throw new Error('No se encontró la persona asociada a una solicitud de consulta.');
  }

  const idPrograma =
    solicitud.tipo === 'Ingreso'
      ? solicitud.programa_interes_id
      : persona.programa_id;
  const programa = programas.find(
    (registro) => String(registro.id) === String(idPrograma)
  );
  if (!programa) {
    throw new Error('No se encontró el programa asociado a una solicitud de consulta.');
  }

  return {
    radicado: solicitud.radicado,
    fecha: solicitud.fecha_solicitud || solicitud.fecha || '',
    tipo: solicitud.tipo,
    nombre: nombreCompleto(persona),
    documento: persona.numero_documento,
    programa: programa.nombre,
    programaId: programa.id,
    estado: solicitud.estado,
    gestionable: solicitud.tipo === 'Ingreso',
  };
}

// CU_008, RF4.6, D4B-2 a D4B-5, D4B-9 y D4B-10: filtra solicitudes y devuelve campos permitidos.
function consultarSolicitudes(actor, filtros = {}, pagina = 1) {
  if (!ROLES_AUTORIZADOS.has(actor?.rol)) {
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

  const solicitudes = datos
    .listarSolicitudes()
    .filter((solicitud) => TIPOS_SOLICITUD.has(solicitud.tipo));
  const programas = datos.listarProgramas();
  const estadosDisponibles = [
    ...new Set(
      solicitudes
        .map((solicitud) => solicitud.estado)
        .filter((estado) => typeof estado === 'string' && estado.length > 0)
    ),
  ].sort((a, b) => a.localeCompare(b, 'es'));
  const estado = textoFiltro(filtrosEntrada.estado);
  const tipo = textoFiltro(filtrosEntrada.tipo);
  const programaEntrada = filtrosEntrada.programa;
  const programaTexto =
    programaEntrada == null ? '' : String(programaEntrada).trim();
  let programaId = null;

  if (
    (estado && !estadosDisponibles.includes(estado)) ||
    (tipo && !TIPOS_SOLICITUD.has(tipo))
  ) {
    return { ok: false, tipo: 'filtro_invalido' };
  }
  if (programaTexto) {
    programaId = Number(programaTexto);
    if (
      !Number.isSafeInteger(programaId) ||
      !programas.some((programa) => programa.id === programaId)
    ) {
      return { ok: false, tipo: 'filtro_invalido' };
    }
  }

  const texto = academusoft.normalizarTexto(textoFiltro(filtrosEntrada.texto));
  const textoDocumento = texto.replace(/[.\s]/g, '');
  const filtrosNormalizados = {
    desde: rango.desde,
    hasta: rango.hasta,
    estado,
    tipo,
    programa: programaId == null ? '' : String(programaId),
    texto,
  };
  const filasFiltradas = solicitudes
    .map((solicitud, indice) => ({
      fila: prepararFila(solicitud, programas),
      indice,
    }))
    .filter(({ fila }) => {
      if (estado && fila.estado !== estado) {
        return false;
      }
      if (tipo && fila.tipo !== tipo) {
        return false;
      }
      if (programaId != null && fila.programaId !== programaId) {
        return false;
      }
      if (!fechaEnRango(fila.fecha, rango.desde, rango.hasta)) {
        return false;
      }
      if (
        texto &&
        !academusoft.normalizarTexto(fila.nombre).includes(texto) &&
        !(
          textoDocumento &&
          fila.documento.replace(/[.\s]/g, '').includes(textoDocumento)
        )
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const fechaA = Date.parse(a.fila.fecha);
      const fechaB = Date.parse(b.fila.fecha);
      const tiempoA = Number.isFinite(fechaA) ? fechaA : 0;
      const tiempoB = Number.isFinite(fechaB) ? fechaB : 0;
      return tiempoB - tiempoA || b.indice - a.indice;
    })
    .map(({ fila }) => ({
      radicado: fila.radicado,
      fecha: fila.fecha,
      tipo: fila.tipo,
      nombre: fila.nombre,
      documento: fila.documento,
      programa: fila.programa,
      estado: fila.estado,
      gestionable: fila.gestionable,
    }));

  const paginaActual = paginar(
    filasFiltradas,
    pagina,
    reglas.PAGINA_CONSULTA
  );
  return {
    ok: true,
    filas: paginaActual.registros,
    total: paginaActual.total,
    pagina: paginaActual.pagina,
    paginas: paginaActual.paginas,
    porPagina: paginaActual.porPagina,
    filtros: filtrosNormalizados,
    estadosDisponibles,
    programas,
  };
}

module.exports = {
  consultarSolicitudes,
};
