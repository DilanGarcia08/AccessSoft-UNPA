const datos = require('../repositories/datos');
const bitacora = require('./bitacora.service');
const credenciales = require('./credenciales.service');
const parametrosService = require('./parametros.service');

// D10 y RF2.5: limita el contador de intentos para usuarios inexistentes.
function siguienteIntentoSesion(intentoSesion, maxIntentos) {
  const intentosPrevios = Number.isFinite(Number(intentoSesion))
    ? Math.trunc(Number(intentoSesion))
    : 0;
  return Math.min(
    Math.max(intentosPrevios + 1, 1),
    maxIntentos
  );
}

// RN-03: considera vencida una contraseña temporal sin fecha ISO válida o ya pasada.
function temporalVencida(venceEn, ahora) {
  const fechaVencimiento = Date.parse(venceEn || '');
  return !Number.isFinite(fechaVencimiento) || fechaVencimiento <= ahora.getTime();
}

// RF2.5 y RN-04: registra el fallo, actualiza intentos y aplica el bloqueo temporizado.
function registrarFallo(usuario, ahora, parametros) {
  const intento = Math.min(
    usuario.intentos_fallidos + 1,
    parametros.maxIntentosFallidos
  );

  if (intento < parametros.maxIntentosFallidos) {
    datos.guardarUsuario({
      ...usuario,
      intentos_fallidos: intento,
    });
    bitacora.registrar(
      'LOGIN_FALLIDO',
      usuario.usuario,
      `Intento fallido ${intento}.`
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
  const bloqueoManual = bloqueosHoy > parametros.maxBloqueosPorDia;
  const hasta = new Date(
    ahora.getTime() + parametros.bloqueoMinutos * 60 * 1000
  ).toISOString();

  datos.guardarUsuario({
    ...usuario,
    intentos_fallidos: 0,
    bloqueado_hasta: hasta,
    bloqueos_hoy: bloqueosHoy,
    fecha_bloqueos: fechaHoy,
    bloqueo_manual: bloqueoManual ? 1 : 0,
  });
  bitacora.registrar(
    'LOGIN_FALLIDO',
    usuario.usuario,
    `Intento fallido ${intento}.`
  );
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

  // D4C-8: las reglas se leen en cada intento, sin cambiar el orden de validación.
  const parametros = parametrosService.obtenerParametros();
  const cuenta = datos.buscarUsuario(usuario.trim());

  if (!cuenta) {
    return {
      ok: false,
      tipo: 'credenciales',
      intento: siguienteIntentoSesion(
        intentoSesion,
        parametros.maxIntentosFallidos
      ),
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

    cuenta.bloqueado_hasta = null;
    cuenta.intentos_fallidos = 0;
    datos.guardarUsuario(cuenta);
  }

  if (!credenciales.verificar(password, cuenta.password_hash)) {
    return registrarFallo(cuenta, ahora, parametros);
  }

  const debeCambiarPassword = cuenta.debe_cambiar_password === 1;
  const contraseñaTemporalExpirada =
    debeCambiarPassword &&
    temporalVencida(cuenta.password_temporal_vence, ahora);

  datos.guardarUsuario({
    ...cuenta,
    intentos_fallidos: 0,
  });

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
}

module.exports = {
  iniciarSesion,
};
