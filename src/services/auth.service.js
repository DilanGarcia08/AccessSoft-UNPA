const db = require('../config/db');
const reglas = require('../config/reglas');
const bitacora = require('./bitacora.service');
const credenciales = require('./credenciales.service');

// RF2.3 y RF2.5: agrupa cambios de autenticación y bitácora en una transacción.
function enTransaccion(operacion) {
  db.exec('BEGIN');
  try {
    const resultado = operacion();
    db.exec('COMMIT');
    return resultado;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

// D10 y RF2.5: limita el contador de intentos para usuarios inexistentes.
function siguienteIntentoSesion(intentoSesion) {
  const intentosPrevios = Number.isFinite(Number(intentoSesion))
    ? Math.trunc(Number(intentoSesion))
    : 0;
  return Math.min(
    Math.max(intentosPrevios + 1, 1),
    reglas.MAX_INTENTOS_FALLIDOS
  );
}

// RN-03: considera vencida una contraseña temporal sin fecha ISO válida o ya pasada.
function temporalVencida(venceEn, ahora) {
  const fechaVencimiento = Date.parse(venceEn || '');
  return !Number.isFinite(fechaVencimiento) || fechaVencimiento <= ahora.getTime();
}

// RF2.5 y RN-04: registra el fallo, actualiza intentos y aplica el bloqueo temporizado.
function registrarFallo(usuario, ahora) {
  const intento = Math.min(
    usuario.intentos_fallidos + 1,
    reglas.MAX_INTENTOS_FALLIDOS
  );

  return enTransaccion(() => {
    bitacora.registrar(
      'LOGIN_FALLIDO',
      usuario.usuario,
      `Intento fallido ${intento}.`
    );

    if (intento < reglas.MAX_INTENTOS_FALLIDOS) {
      db.prepare('UPDATE usuarios SET intentos_fallidos = ? WHERE id = ?').run(
        intento,
        usuario.id
      );
      return {
        ok: false,
        tipo: 'credenciales',
        intento,
      };
    }

    const fechaHoy = ahora.toISOString().slice(0, 10);
    const bloqueosHoy =
      String(usuario.fecha_bloqueos || '').slice(0, 10) === fechaHoy
        ? usuario.bloqueos_hoy + 1
        : 1;
    const bloqueoManual = bloqueosHoy > reglas.MAX_BLOQUEOS_POR_DIA;
    const hasta = new Date(
      ahora.getTime() + reglas.BLOQUEO_MINUTOS * 60 * 1000
    ).toISOString();

    db.prepare(`
      UPDATE usuarios
      SET intentos_fallidos = 0,
          bloqueado_hasta = ?,
          bloqueos_hoy = ?,
          fecha_bloqueos = ?,
          bloqueo_manual = ?
      WHERE id = ?
    `).run(hasta, bloqueosHoy, fechaHoy, bloqueoManual ? 1 : 0, usuario.id);

    bitacora.registrar(
      bloqueoManual ? 'CUENTA_BLOQUEADA_ADMIN' : 'CUENTA_BLOQUEADA',
      usuario.usuario,
      bloqueoManual
        ? 'Se requiere desbloqueo manual por superar los bloqueos diarios.'
        : `Bloqueo temporal hasta ${hasta}.`
    );

    return bloqueoManual
      ? { ok: false, tipo: 'bloqueo_admin' }
      : { ok: false, tipo: 'bloqueado', hasta };
  });
}

// CU_002, RF2.3, RF2.5, RN-03 y RN-04: autentica y actualiza bloqueos con tiempo inyectable.
function iniciarSesion(usuario, password, ahora = new Date(), intentoSesion = 0) {
  if (
    typeof usuario !== 'string' ||
    usuario.trim() === '' ||
    typeof password !== 'string' ||
    password.length === 0
  ) {
    return { ok: false, tipo: 'vacio' };
  }

  if (!(ahora instanceof Date) || !Number.isFinite(ahora.getTime())) {
    throw new TypeError('La fecha de autenticación debe ser una fecha válida.');
  }

  const cuenta = db
    .prepare(`
      SELECT id, usuario, password_hash, rol, numero_documento, estado,
             debe_cambiar_password, password_temporal_vence,
             intentos_fallidos, bloqueado_hasta, bloqueos_hoy,
             fecha_bloqueos, bloqueo_manual
      FROM usuarios
      WHERE usuario = ?
    `)
    .get(usuario.trim());

  if (!cuenta) {
    return {
      ok: false,
      tipo: 'credenciales',
      intento: siguienteIntentoSesion(intentoSesion),
    };
  }

  if (cuenta.bloqueo_manual === 1) {
    return { ok: false, tipo: 'bloqueo_admin' };
  }

  if (cuenta.bloqueado_hasta) {
    const fechaBloqueo = Date.parse(cuenta.bloqueado_hasta);
    if (Number.isFinite(fechaBloqueo) && fechaBloqueo > ahora.getTime()) {
      return {
        ok: false,
        tipo: 'bloqueado',
        hasta: cuenta.bloqueado_hasta,
      };
    }

    enTransaccion(() => {
      db.prepare(`
        UPDATE usuarios
        SET bloqueado_hasta = NULL, intentos_fallidos = 0
        WHERE id = ?
      `).run(cuenta.id);
    });
    cuenta.bloqueado_hasta = null;
    cuenta.intentos_fallidos = 0;
  }

  if (!credenciales.verificar(password, cuenta.password_hash)) {
    return registrarFallo(cuenta, ahora);
  }

  const debeCambiarPassword = cuenta.debe_cambiar_password === 1;
  const contraseñaTemporalExpirada =
    debeCambiarPassword &&
    temporalVencida(cuenta.password_temporal_vence, ahora);

  return enTransaccion(() => {
    db.prepare('UPDATE usuarios SET intentos_fallidos = 0 WHERE id = ?').run(
      cuenta.id
    );

    if (contraseñaTemporalExpirada) {
      bitacora.registrar(
        'LOGIN_TEMPORAL_EXPIRADA',
        cuenta.usuario,
        'La contraseña temporal venció antes del inicio de sesión.'
      );
      return { ok: false, tipo: 'temporal_expirada' };
    }

    bitacora.registrar(
      'LOGIN_EXITOSO',
      cuenta.usuario,
      'Inicio de sesión correcto.'
    );
    return {
      ok: true,
      usuario: {
        id: cuenta.id,
        usuario: cuenta.usuario,
        rol: cuenta.rol,
        numeroDocumento: cuenta.numero_documento,
      },
      debeCambiarPassword,
    };
  });
}

module.exports = {
  iniciarSesion,
};
