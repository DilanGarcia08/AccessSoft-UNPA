const mensajes = require('../config/mensajes');
const academusoftService = require('../services/academusoft.service');
const solicitudService = require('../services/solicitud.service');

// RF1.1: prepara un formulario vacío para iniciar la solicitud.
function mostrarFormulario(req, res) {
  res.render('pages/solicitar-cuenta', {
    mensajes,
    programas: academusoftService.listarProgramas(),
    datos: {},
    errores: {},
    alerta: null,
  });
}

// RF1.1: limita los datos conservados en la sesión a los campos del formulario.
function datosFormulario(datos) {
  const campos = [
    'tipoDocumento',
    'numeroDocumento',
    'nombres',
    'programa',
    'correo',
  ];

  return Object.fromEntries(
    campos.map((campo) => [
      campo,
      typeof datos?.[campo] === 'string' ? datos[campo] : '',
    ])
  );
}

// RF1.1: guarda una sola respuesta para el patrón POST/Redirect/GET.
function procesarSolicitud(req, res) {
  const datos = datosFormulario(req.body);
  const resultado = solicitudService.solicitarCuenta(datos);

  req.session.resultadoSolicitud = {
    datos,
    resultado,
  };
  res.redirect(303, '/solicitar-cuenta/resultado');
}

// RF1.1: consume el resultado PRG una sola vez y muestra la vista correspondiente.
function mostrarResultado(req, res) {
  const estado = req.session.resultadoSolicitud;

  if (!estado) {
    return res.redirect('/solicitar-cuenta');
  }

  delete req.session.resultadoSolicitud;
  const { datos, resultado } = estado;

  if (resultado.ok) {
    const fechaVencimiento = new Intl.DateTimeFormat('es-CO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(resultado.venceEn));

    return res.render('pages/solicitud-exitosa', {
      mensajes,
      resultado,
      fechaVencimiento,
    });
  }

  if (
    resultado.tipo === 'datos' ||
    resultado.tipo === 'correo_invalido' ||
    resultado.tipo === 'no_encontrado'
  ) {
    const errores = {};
    for (const campo of resultado.camposFaltantes || []) {
      errores[campo] = 'obligatorio';
    }
    for (const campo of resultado.camposInvalidos || []) {
      errores[campo] = 'invalido';
    }

    const alertas = {
      datos: mensajes.DATOS_OBLIGATORIOS,
      correo_invalido: mensajes.CORREO_INVALIDO,
      no_encontrado: mensajes.ESTUDIANTE_NO_ENCONTRADO,
    };

    return res.render('pages/solicitar-cuenta', {
      mensajes,
      programas: academusoftService.listarProgramas(),
      datos,
      errores,
      alerta: alertas[resultado.tipo],
    });
  }

  if (resultado.tipo === 'matricula' || resultado.tipo === 'cuenta_existente') {
    return res.render('pages/solicitud-rechazada', {
      mensajes,
      resultado,
    });
  }

  throw new Error('Se recibió un resultado de solicitud no reconocido.');
}

// TODO Parte 4: reemplazar esta página temporal por el flujo real de autenticación (RF2.3).
function mostrarInicioSesionTemporal(req, res) {
  res.render('pages/iniciar-sesion', { mensajes });
}

// RF2.4: mantiene el marcador del Bloque 3 para recuperación de contraseña.
function mostrarRecuperacionPendiente(req, res) {
  res.render('pages/pendiente', {
    mensaje: mensajes.pendienteBloque(3),
  });
}

module.exports = {
  mostrarFormulario,
  procesarSolicitud,
  mostrarResultado,
  mostrarInicioSesionTemporal,
  mostrarRecuperacionPendiente,
};
