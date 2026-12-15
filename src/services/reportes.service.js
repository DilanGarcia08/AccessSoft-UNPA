const datos = require('../repositories/datos');
const mensajes = require('../config/mensajes');
const academusoft = require('./academusoft.service');
const bitacora = require('./bitacora.service');
const {
  normalizarRangoFechas,
  fechaEnRango,
} = require('./consultas.util');
const {
  tipoSolicitudValido,
  resolverPrograma,
} = require('./filtros-solicitudes.util');

const ROLES_AUTORIZADOS = new Set(['personal', 'administrador']);
const ESTADOS_BASE = ['En validación', 'Pendiente', 'Aprobada', 'Rechazada'];
const ESTADOS_DECISION_FINAL = new Set(['Aprobada', 'Rechazada']);

// RF5.1 y D4C-12: registra los rechazos sin incluir información personal.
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

function diaLocal(fecha) {
  const valor = new Date(fecha);
  if (!Number.isFinite(valor.getTime())) {
    return null;
  }
  return [
    String(valor.getFullYear()).padStart(4, '0'),
    String(valor.getMonth() + 1).padStart(2, '0'),
    String(valor.getDate()).padStart(2, '0'),
  ].join('-');
}

function normalizarFiltros(tipoReporte, entrada) {
  const filtrosEntrada =
    entrada && typeof entrada === 'object' && !Array.isArray(entrada)
      ? entrada
      : {};
  const rango = normalizarRangoFechas(
    filtrosEntrada.desde,
    filtrosEntrada.hasta
  );
  if (!rango.ok) {
    return { ok: false, tipo: 'fechas_invalidas' };
  }

  const programas = datos.listarProgramas();
  const programa = resolverPrograma(filtrosEntrada.programa, programas);
  const tipoSolicitud = textoFiltro(filtrosEntrada.tipoSolicitud);
  if (!programa.ok || !tipoSolicitudValido(tipoSolicitud)) {
    return { ok: false, tipo: 'filtro_invalido' };
  }

  let agrupacion = '';
  if (tipoReporte === 'volumen') {
    agrupacion = textoFiltro(filtrosEntrada.agrupacion) || 'mes';
    if (!['dia', 'mes'].includes(agrupacion)) {
      return { ok: false, tipo: 'filtro_invalido' };
    }
  }

  return {
    ok: true,
    programas,
    filtros: {
      desde: rango.desde,
      hasta: rango.hasta,
      programa: programa.valor,
      tipoSolicitud,
      agrupacion,
    },
  };
}

function programaDeSolicitud(solicitud, programas) {
  let idPrograma = solicitud.programa_interes_id;
  if (solicitud.tipo === 'Cuenta') {
    const estudiante = datos.buscarEstudiantePorNumeroDocumento(
      solicitud.numero_documento
    );
    if (!estudiante) {
      throw new Error('No se encontró el estudiante asociado a una solicitud de cuenta.');
    }
    idPrograma = estudiante.programa_id;
  }

  const programa = programas.find(
    (registro) => String(registro.id) === String(idPrograma)
  );
  if (!programa) {
    throw new Error('No se encontró el programa asociado a una solicitud.');
  }
  return programa;
}

function solicitudesFiltradas(filtros, programas) {
  const programaId = filtros.programa ? Number(filtros.programa) : null;
  return datos
    .listarSolicitudes()
    .filter((solicitud) => ['Ingreso', 'Cuenta'].includes(solicitud.tipo))
    .filter((solicitud) => {
      if (
        filtros.tipoSolicitud &&
        solicitud.tipo !== filtros.tipoSolicitud
      ) {
        return false;
      }

      const fecha = solicitud.fecha_solicitud || solicitud.fecha || '';
      if (!diaLocal(fecha) || !fechaEnRango(fecha, filtros.desde, filtros.hasta)) {
        return false;
      }

      if (programaId != null) {
        return programaDeSolicitud(solicitud, programas).id === programaId;
      }
      return true;
    })
    .map((solicitud) => ({
      solicitud,
      programa: programaDeSolicitud(solicitud, programas),
      fecha: solicitud.fecha_solicitud || solicitud.fecha || '',
    }));
}

function calcularEstados(filas, programas) {
  const estadosExistentes = datos
    .listarSolicitudes()
    .map((solicitud) => solicitud.estado)
    .filter((estado) => typeof estado === 'string' && estado.length > 0);
  const estados = [
    ...new Set([...ESTADOS_BASE, ...estadosExistentes]),
  ].sort((a, b) => a.localeCompare(b, 'es'));
  const porEstado = estados.map((estado) => ({
    estado,
    cantidad: filas.filter((fila) => fila.solicitud.estado === estado).length,
  }));
  const aprobadas = porEstado.find(({ estado }) => estado === 'Aprobada')?.cantidad || 0;
  const rechazadas = porEstado.find(({ estado }) => estado === 'Rechazada')?.cantidad || 0;
  const decididas = aprobadas + rechazadas;
  const porcentaje = (cantidad) =>
    decididas ? Number(((cantidad / decididas) * 100).toFixed(1)) : null;
  const programasConSolicitudes = new Set(
    filas.map((fila) => String(fila.programa.id))
  );
  const porPrograma = programas
    .filter((programa) => programasConSolicitudes.has(String(programa.id)))
    .map((programa) => {
      const solicitudesPrograma = filas.filter(
        (fila) => fila.programa.id === programa.id
      );
      const aprobadasPrograma = solicitudesPrograma.filter(
        (fila) => fila.solicitud.estado === 'Aprobada'
      ).length;
      const rechazadasPrograma = solicitudesPrograma.filter(
        (fila) => fila.solicitud.estado === 'Rechazada'
      ).length;
      return {
        programa: programa.nombre,
        total: solicitudesPrograma.length,
        aprobadas: aprobadasPrograma,
        rechazadas: rechazadasPrograma,
        otras:
          solicitudesPrograma.length - aprobadasPrograma - rechazadasPrograma,
      };
    });

  return {
    total: filas.length,
    porEstado,
    decididas,
    tasaAprobacion: porcentaje(aprobadas),
    tasaRechazo: porcentaje(rechazadas),
    porPrograma,
  };
}

function calcularVolumen(filas, agrupacion) {
  const cantidades = new Map();
  for (const fila of filas) {
    const dia = diaLocal(fila.fecha);
    if (!dia) {
      continue;
    }
    const periodo = agrupacion === 'dia' ? dia : dia.slice(0, 7);
    cantidades.set(periodo, (cantidades.get(periodo) || 0) + 1);
  }
  return [...cantidades]
    .sort(([periodoA], [periodoB]) => periodoA.localeCompare(periodoB))
    .map(([periodo, cantidad]) => ({ periodo, cantidad }));
}

function fechaDecision(solicitud) {
  if (!Array.isArray(solicitud.historial)) {
    return null;
  }
  for (let indice = solicitud.historial.length - 1; indice >= 0; indice -= 1) {
    const entrada = solicitud.historial[indice];
    if (entrada?.estado === solicitud.estado && entrada?.fecha) {
      const tiempo = Date.parse(entrada.fecha);
      if (Number.isFinite(tiempo)) {
        return tiempo;
      }
    }
  }
  return null;
}

function formatearDuracion(minutos) {
  const total = Math.max(0, Math.floor(minutos));
  if (total < 60) {
    return `${total} min`;
  }
  if (total < 24 * 60) {
    const horas = Math.floor(total / 60);
    return `${horas} h ${total % 60} min`;
  }
  const dias = Math.floor(total / (24 * 60));
  const horas = Math.floor((total % (24 * 60)) / 60);
  return `${dias} d ${horas} h`;
}

function calcularTiempos(filas) {
  const duraciones = filas
    .filter(({ solicitud }) =>
      solicitud.tipo === 'Ingreso' &&
      ESTADOS_DECISION_FINAL.has(solicitud.estado)
    )
    .map(({ solicitud }) => {
      const inicio = Date.parse(
        solicitud.fecha_solicitud || solicitud.fecha || ''
      );
      const decision = fechaDecision(solicitud);
      if (!Number.isFinite(inicio) || decision == null || decision < inicio) {
        return null;
      }
      return Math.floor((decision - inicio) / 60000);
    })
    .filter((duracion) => duracion != null);

  if (duraciones.length === 0) {
    return { vacio: true };
  }

  const promedioMinutos =
    duraciones.reduce((total, duracion) => total + duracion, 0) /
    duraciones.length;
  const minimoMinutos = Math.min(...duraciones);
  const maximoMinutos = Math.max(...duraciones);
  return {
    decididas: duraciones.length,
    promedioMinutos: Number(promedioMinutos.toFixed(1)),
    minimoMinutos,
    maximoMinutos,
    promedioTexto: formatearDuracion(promedioMinutos),
    minimoTexto: formatearDuracion(minimoMinutos),
    maximoTexto: formatearDuracion(maximoMinutos),
  };
}

function usuarioActor(actor) {
  return typeof actor?.usuario === 'string' && actor.usuario.trim()
    ? actor.usuario.trim()
    : 'sistema';
}

// CU_010, RF5.4 y D4C-11 a D4C-13: genera reportes agregados con filtros validados.
function generarReporte(actor, tipoReporte, filtrosEntrada = {}) {
  if (!ROLES_AUTORIZADOS.has(actor?.rol)) {
    return accesoDenegado(actor);
  }
  if (!['estados', 'volumen', 'tiempos'].includes(tipoReporte)) {
    return { ok: false, tipo: 'tipo_invalido' };
  }

  const normalizados = normalizarFiltros(tipoReporte, filtrosEntrada);
  if (!normalizados.ok) {
    return normalizados;
  }
  const { filtros, programas } = normalizados;
  const filas = solicitudesFiltradas(filtros, programas);
  if (filas.length === 0) {
    return { ok: true, vacio: true, tipoReporte, filtros };
  }

  if (tipoReporte === 'estados') {
    const resultado = calcularEstados(filas, programas);
    bitacora.registrar('REPORTE_GENERADO', usuarioActor(actor), tipoReporte);
    return { ok: true, tipoReporte, ...resultado };
  }
  if (tipoReporte === 'volumen') {
    const periodos = calcularVolumen(filas, filtros.agrupacion);
    bitacora.registrar('REPORTE_GENERADO', usuarioActor(actor), tipoReporte);
    return {
      ok: true,
      tipoReporte,
      agrupacion: filtros.agrupacion,
      total: filas.length,
      periodos,
    };
  }

  const resultado = calcularTiempos(filas);
  if (resultado.vacio) {
    return { ok: true, vacio: true, tipoReporte, filtros };
  }
  bitacora.registrar('REPORTE_GENERADO', usuarioActor(actor), tipoReporte);
  return { ok: true, tipoReporte, ...resultado };
}

function escaparCeldaCsv(valor) {
  let texto = String(valor ?? '');
  if (typeof valor === 'string' && /^[=+\-@]/.test(texto)) {
    texto = `'${texto}`;
  }
  if (/[;"\r\n]/.test(texto)) {
    texto = `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

function valorCsv(valor) {
  if (typeof valor === 'number') {
    return String(valor).replace('.', ',');
  }
  return escaparCeldaCsv(valor);
}

function filaCsv(celdas) {
  return celdas.map(valorCsv).join(';');
}

function metadatosCsv(tipoReporte, filtros) {
  const nombre = mensajes.NOMBRES_REPORTES[tipoReporte];
  const partes = [
    `Reporte: ${nombre}`,
    `Desde: ${filtros.desde || ''}`,
    `Hasta: ${filtros.hasta || ''}`,
    `Programa: ${filtros.programa || ''}`,
    `Tipo de solicitud: ${filtros.tipoSolicitud || ''}`,
  ];
  if (tipoReporte === 'volumen') {
    partes.push(`Agrupación: ${filtros.agrupacion}`);
  }
  return partes.join('; ');
}

function filasReporteCsv(reporte) {
  if (reporte.tipoReporte === 'estados') {
    const filas = [
      ['Indicador', 'Estado', 'Cantidad', 'Programa', 'Total', 'Aprobadas', 'Rechazadas', 'Otras', 'Porcentaje'],
      ...reporte.porEstado.map(({ estado, cantidad }) => [
        'Estado', estado, cantidad, '', '', '', '', '', '',
      ]),
      ['Total', '', reporte.total, '', '', '', '', '', ''],
      ['Decididas', '', reporte.decididas, '', '', '', '', '', ''],
      ['Tasa de aprobación', '', '', '', '', '', '', '', reporte.tasaAprobacion],
      ['Tasa de rechazo', '', '', '', '', '', '', '', reporte.tasaRechazo],
      ...reporte.porPrograma.map((fila) => [
        'Programa', '', '', fila.programa, fila.total, fila.aprobadas,
        fila.rechazadas, fila.otras, '',
      ]),
    ];
    return filas;
  }
  if (reporte.tipoReporte === 'volumen') {
    return [
      ['Periodo', 'Cantidad'],
      ...reporte.periodos.map(({ periodo, cantidad }) => [periodo, cantidad]),
    ];
  }
  return [
    ['Indicador', 'Valor en minutos', 'Duración'],
    ['Solicitudes decididas', reporte.decididas, ''],
    ['Promedio', reporte.promedioMinutos, reporte.promedioTexto],
    ['Mínimo', reporte.minimoMinutos, reporte.minimoTexto],
    ['Máximo', reporte.maximoMinutos, reporte.maximoTexto],
  ];
}

function nombreCsv(tipoReporte, fecha = new Date()) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `reporte-${tipoReporte}-${anio}${mes}${dia}.csv`;
}

// CU_010, D4C-14 y D4C-16: exporta las filas agregadas y registra la descarga.
function exportarCsv(actor, tipoReporte, filtros) {
  const reporte = generarReporte(actor, tipoReporte, filtros);
  if (!reporte.ok || reporte.vacio) {
    return reporte;
  }

  const normalizados = normalizarFiltros(tipoReporte, filtros);
  if (!normalizados.ok) {
    return normalizados;
  }
  const contenido = [
    filaCsv([metadatosCsv(tipoReporte, normalizados.filtros)]),
    ...filasReporteCsv(reporte).map(filaCsv),
  ].join('\r\n') + '\r\n';
  bitacora.registrar(
    'REPORTE_EXPORTADO',
    usuarioActor(actor),
    `${tipoReporte} CSV`
  );
  return {
    ok: true,
    nombreArchivo: nombreCsv(tipoReporte),
    contenido: `\uFEFF${contenido}`,
  };
}

module.exports = {
  generarReporte,
  exportarCsv,
  formatearDuracion,
  escaparCeldaCsv,
};
