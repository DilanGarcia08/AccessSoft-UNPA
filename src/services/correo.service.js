const datos = require('../repositories/datos');
const mensajes = require('../config/mensajes');
const bitacora = require('./bitacora.service');
const parametrosService = require('./parametros.service');

// RF4.2 y RF4.3: simula el envío y registra explícitamente los fallos.
function enviar(destinatario, asunto, cuerpo) {
  try {
    datos.guardarCorreo({
      destinatario,
      asunto,
      cuerpo,
      estado: 'Enviada',
    });

    return { ok: true };
  } catch {
    datos.guardarCorreo({
      destinatario,
      asunto,
      cuerpo,
      estado: 'Fallida',
    });
    bitacora.registrar(
      'Correo fallido',
      'sistema',
      'No se pudo completar el envío simulado.'
    );

    return { ok: false };
  }
}

// RF4.2, RF4.3 y D4: simula el envío de credenciales al correo institucional registrado.
function enviarCredenciales(estudiante, usuario, passwordTemporal, venceEn) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('El envío simulado de credenciales solo se permite en desarrollo.');
  }

  return enviar(
    estudiante.correo,
    mensajes.ASUNTO_CREDENCIALES,
    mensajes.cuerpoCredenciales(
      usuario,
      passwordTemporal,
      venceEn,
      parametrosService.obtenerParametro('vigenciaTemporalHoras')
    )
  );
}

module.exports = {
  enviar,
  enviarCredenciales,
};
