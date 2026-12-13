const db = require('../config/db');
const mensajes = require('../config/mensajes');
const bitacora = require('./bitacora.service');

// RF4.2 y RF4.3: simula el envío y registra explícitamente los fallos.
function enviar(destinatario, asunto, cuerpo) {
  try {
    db.prepare(`
      INSERT INTO correos_simulados (destinatario, asunto, cuerpo, estado)
      VALUES (?, ?, ?, ?)
    `).run(destinatario, asunto, cuerpo, 'Enviada');

    return { ok: true };
  } catch (error) {
    db.prepare(`
      INSERT INTO correos_simulados (destinatario, asunto, cuerpo, estado)
      VALUES (?, ?, ?, ?)
    `).run(destinatario, asunto, cuerpo, 'Fallida');
    bitacora.registrar(
      'Correo fallido',
      'sistema',
      `No se pudo enviar correo a ${destinatario}: ${error.message}`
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
    mensajes.cuerpoCredenciales(usuario, passwordTemporal, venceEn)
  );
}

module.exports = {
  enviar,
  enviarCredenciales,
};
