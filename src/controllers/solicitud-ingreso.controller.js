const path = require('node:path');
const reglas = require('../config/reglas');
const mensajes = require('../config/mensajes');
const academusoftService = require('../services/academusoft.service');
const consultaSolicitudService = require('../services/consulta-solicitud.service');
const solicitudIngresoService = require('../services/solicitud-ingreso.service');

// RF2.1 y RF3.1: conserva únicamente los campos textuales del formulario.
function datosFormulario(body) {
  const campos = [
    'tipoDocumento',
    'numeroDocumento',
    'nombres',
    'correo',
    'programaInteresId',
  ];

  return Object.fromEntries(
    campos.map((campo) => [
      campo,
      typeof body?.[campo] === 'string' ? body[campo] : '',
    ])
  );
}

// RF2.1 y RF3.1: muestra el formulario y consume una sola vez sus errores PRG.
function mostrarFormulario(req, res) {
  const estado = req.session.estadoIngreso || {};
  delete req.session.estadoIngreso;

  res.render('pages/solicitar-ingreso', {
    mensajes,
    reglas,
    programas: academusoftService.listarProgramas(),
    datos: estado.datos || {},
    errores: estado.errores || {},
    alerta: estado.alerta || null,
    avisoArchivos: estado.avisoArchivos || null,
  });
}

// D19 y RF3.1: no conserva adjuntos rechazados y mantiene los datos textuales.
function mostrarErrorDocumento(req, res) {
  req.session.estadoIngreso = {
    datos: datosFormulario(req.body),
    errores: {},
    alerta: mensajes.DOCUMENTO_INVALIDO,
    avisoArchivos: mensajes.AVISO_ARCHIVOS_NO_CONSERVADOS,
  };
  return res.redirect(303, '/nueva-solicitud');
}

// D19 y RF3.1: registra metadatos de archivos no vacíos; nunca persiste su contenido.
function documentosEnviados(archivos) {
  return reglas.DOCUMENTOS_REQUERIDOS.flatMap((tipo, indice) => {
    const archivo = archivos?.[`documento_${indice}`]?.[0];
    if (!archivo || archivo.size === 0) {
      return [];
    }

    return [
      {
        tipo,
        nombreArchivo: path.basename(archivo.originalname),
        tamano: archivo.size,
      },
    ];
  });
}

// CU_005, RF2.1, RF2.2, RF3.1, RF3.2 y RF3.3: valida el ingreso y aplica PRG.
function procesarSolicitud(req, res, next) {
  const datos = datosFormulario(req.body);
  const documentos = documentosEnviados(req.files);
  const resultado = solicitudIngresoService.solicitarIngreso({
    ...datos,
    documentos,
  });

  if (!resultado.ok) {
    if (resultado.tipo === 'ya_en_curso') {
      req.session.resultadoIngreso = {
        yaEnCurso: true,
        tipo: 'informacion',
        mensaje: mensajes.SOLICITUD_YA_EN_CURSO,
        radicado: resultado.radicado,
        estado: resultado.estado,
        claseEstado:
          resultado.estado === 'Aprobada'
            ? 'estado--aprobada'
            : 'estado--validacion',
      };
      return res.redirect(303, '/nueva-solicitud/resultado');
    }

    const errores = {};
    for (const campo of resultado.camposFaltantes || []) {
      errores[campo] = 'obligatorio';
    }
    for (const campo of resultado.camposInvalidos || []) {
      errores[campo] = 'invalido';
    }
    if (resultado.tipo === 'programa_no_encontrado') {
      errores.programaInteresId = 'obligatorio';
    }

    const alertas = {
      datos: mensajes.DATOS_OBLIGATORIOS,
      correo_invalido: mensajes.CORREO_INVALIDO,
      no_encontrado: mensajes.ASPIRANTE_NO_ENCONTRADO,
      programa_no_encontrado: mensajes.DATOS_OBLIGATORIOS,
    };
    const alerta = alertas[resultado.tipo];
    if (!alerta) {
      return next(new Error('Se recibió un resultado de ingreso no reconocido.'));
    }

    req.session.estadoIngreso = {
      datos,
      errores,
      alerta,
      avisoArchivos:
        documentos.length > 0 ? mensajes.AVISO_ARCHIVOS_NO_CONSERVADOS : null,
    };
    return res.redirect(303, '/nueva-solicitud');
  }

  const consulta = consultaSolicitudService.consultarPorRadicado(
    resultado.radicado,
    datos.numeroDocumento
  );
  const programa = academusoftService
    .listarProgramas()
    .find((registro) => registro.id === Number(datos.programaInteresId));

  if (!consulta.ok || !programa) {
    return next(new Error('No se pudo preparar el resumen de la solicitud registrada.'));
  }

  const alertas = {
    'En validación': {
      tipo: 'exito',
      mensaje: mensajes.INGRESO_EN_VALIDACION,
      claseEstado: 'estado--validacion',
    },
    Pendiente: {
      tipo: 'advertencia',
      mensaje: mensajes.INGRESO_PENDIENTE,
      claseEstado: 'estado--pendiente',
    },
    Rechazada: {
      tipo: 'error',
      mensaje: mensajes.INGRESO_RECHAZADA,
      claseEstado: 'estado--rechazada',
    },
  };
  const alerta = alertas[resultado.estado];
  if (!alerta) {
    return next(new Error('Se recibió un estado de ingreso no reconocido.'));
  }

  req.session.resultadoIngreso = {
    ...resultado,
    fecha: consulta.solicitud.fecha,
    programaInteres: programa.nombre,
    documentos,
    ...alerta,
  };
  return res.redirect(303, '/nueva-solicitud/resultado');
}

// RF3.3 y RF3.6: consume una sola vez el resultado y sus metadatos de solicitud.
function mostrarResultado(req, res) {
  const resultado = req.session.resultadoIngreso;
  if (!resultado) {
    return res.redirect('/nueva-solicitud');
  }

  delete req.session.resultadoIngreso;
  const fecha = resultado.yaEnCurso
    ? null
    : new Intl.DateTimeFormat('es-CO', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: 'America/Bogota',
      }).format(new Date(resultado.fecha));

  return res.render('pages/resultado-ingreso', {
    mensajes,
    resultado,
    fecha,
  });
}

module.exports = {
  mostrarFormulario,
  mostrarErrorDocumento,
  procesarSolicitud,
  mostrarResultado,
};
