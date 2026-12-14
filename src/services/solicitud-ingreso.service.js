const datos = require('../repositories/datos');
const reglas = require('../config/reglas');
const mensajes = require('../config/mensajes');
const academusoft = require('./academusoft.service');
const bitacora = require('./bitacora.service');

const CAMPOS_OBLIGATORIOS = [
  'tipoDocumento',
  'numeroDocumento',
  'nombres',
  'correo',
  'programaInteresId',
];

// RF2.1 y RF3.1: normaliza los campos de la solicitud pública de ingreso.
function normalizarDatos(datosEntrada) {
  const normalizados = {};

  for (const campo of CAMPOS_OBLIGATORIOS) {
    const valor = datosEntrada?.[campo];
    normalizados[campo] =
      typeof valor === 'string'
        ? valor.trim()
        : campo === 'programaInteresId' && Number.isSafeInteger(valor)
          ? String(valor)
          : '';
  }

  const documentos = Array.isArray(datosEntrada?.documentos)
    ? datosEntrada.documentos
    : [];
  normalizados.documentos = documentos
    .filter((documento) => documento && typeof documento === 'object')
    .map((documento) => ({
      tipo: typeof documento.tipo === 'string' ? documento.tipo.trim() : '',
      nombre_archivo:
        typeof documento.nombreArchivo === 'string'
          ? documento.nombreArchivo.trim()
          : '',
      tamano: documento.tamano,
    }));

  return normalizados;
}

// RF2.2: comprueba nombre y apellido institucionales normalizados y en orden.
function contieneNombreAspirante(nombres, aspirante) {
  const palabrasIngresadas = academusoft
    .normalizarTexto(nombres)
    .split(' ')
    .filter(Boolean);
  const palabrasRequeridas = [
    aspirante.primer_nombre,
    aspirante.primer_apellido,
  ].map((texto) =>
    academusoft.normalizarTexto(texto).split(' ').filter(Boolean)
  );
  let posicion = 0;

  for (const frase of palabrasRequeridas) {
    for (const palabra of frase) {
      const encontrada = palabrasIngresadas.indexOf(palabra, posicion);
      if (encontrada === -1) {
        return false;
      }
      posicion = encontrada + 1;
    }
  }

  return palabrasRequeridas.every((frase) => frase.length > 0);
}

// CU_005, RF2.1, RF2.2, RF3.1, RF3.2 y RF3.3: valida y registra el ingreso del aspirante.
function solicitarIngreso(datosEntrada) {
  const formulario = normalizarDatos(datosEntrada);
  const camposFaltantes = CAMPOS_OBLIGATORIOS.filter(
    (campo) => !formulario[campo]
  );

  if (camposFaltantes.length > 0) {
    return {
      ok: false,
      tipo: 'datos',
      camposFaltantes,
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formulario.correo)) {
    return {
      ok: false,
      tipo: 'correo_invalido',
      camposInvalidos: ['correo'],
    };
  }

  const aspirante = datos.buscarAspirante(
    formulario.tipoDocumento,
    formulario.numeroDocumento
  );
  if (
    !aspirante ||
    aspirante.correo.trim().toLowerCase() !== formulario.correo.toLowerCase() ||
    !contieneNombreAspirante(formulario.nombres, aspirante)
  ) {
    bitacora.registrar(
      'INGRESO_RECHAZADO_NO_ENCONTRADO',
      'aspirante',
      'datos no coinciden'
    );
    return {
      ok: false,
      tipo: 'no_encontrado',
    };
  }

  // D24 y RF2.2: evita duplicar ingresos en validación o ya aprobados.
  const solicitudEnCurso = datos
    .listarSolicitudesPorDocumento(aspirante.numero_documento)
    .find(
      (solicitud) =>
        solicitud.tipo === 'Ingreso' &&
        ['En validación', 'Aprobada'].includes(solicitud.estado)
    );
  if (solicitudEnCurso) {
    bitacora.registrar(
      'INGRESO_DUPLICADO_BLOQUEADO',
      'aspirante',
      `Radicado ${solicitudEnCurso.radicado}.`
    );
    return {
      ok: false,
      tipo: 'ya_en_curso',
      radicado: solicitudEnCurso.radicado,
      estado: solicitudEnCurso.estado,
    };
  }

  const programaInteresId = Number(formulario.programaInteresId);
  const programaExiste =
    Number.isSafeInteger(programaInteresId) &&
    datos.listarProgramas().some((programa) => programa.id === programaInteresId);
  if (!programaExiste) {
    return {
      ok: false,
      tipo: 'programa_no_encontrado',
    };
  }

  const puntaje = Number(aspirante.puntaje);
  if (!Number.isFinite(puntaje)) {
    throw new TypeError('El aspirante debe tener un puntaje numérico.');
  }

  const tiposDocumentos = new Set(
    formulario.documentos.map((documento) => documento.tipo)
  );
  const faltantes = reglas.DOCUMENTOS_REQUERIDOS.filter(
    (tipo) => !tiposDocumentos.has(tipo)
  );

  let estado;
  let observaciones;
  if (puntaje < reglas.PUNTAJE_MINIMO_ADMISION) {
    estado = 'Rechazada';
    observaciones = mensajes.INGRESO_RECHAZADA;
  } else if (faltantes.length > 0) {
    estado = 'Pendiente';
    observaciones = faltantes.join(', ');
  } else {
    estado = 'En validación';
    observaciones = mensajes.INGRESO_EN_VALIDACION;
  }

  const fecha = new Date().toISOString();
  const radicado = datos.siguienteRadicado(new Date().getFullYear());
  datos.guardarSolicitud({
    radicado,
    numero_documento: aspirante.numero_documento,
    tipo: 'Ingreso',
    programa_interes_id: programaInteresId,
    documentos: formulario.documentos,
    estado,
    fecha_solicitud: fecha,
    observaciones,
    historial: [
      {
        fecha,
        estado,
        observacion: observaciones,
      },
    ],
  });
  bitacora.registrar(
    'INGRESO_REGISTRADO',
    'aspirante',
    `Radicado ${radicado}; estado ${estado}.`
  );

  return {
    ok: true,
    radicado,
    estado,
    observaciones,
    faltantes,
    estadoAdmision: aspirante.estado_admision,
  };
}

module.exports = {
  solicitarIngreso,
};
