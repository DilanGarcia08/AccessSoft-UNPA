// Mensajes del sistema. Se usan TAL CUAL, sin reescribirlos (paquete Figma Bloque 1, sección 2).
// Los marcados "PROPUESTO" no están en el documento DisenoSistemasV2 ni en el paquete Figma: confírmalos o cámbialos aquí.
const reglas = require('./reglas');

const mensajes = {
  // ---- CU_001 Solicitar creación de cuenta ----
  EXITO_SOLICITUD: 'Solicitud registrada y procesada. Hemos enviado tus credenciales temporales a tu correo registrado.',
  MATRICULA_NO_PAGADA: 'No pudimos procesar tu solicitud: la matrícula no se encuentra pagada. Comunícate con la Oficina de Registro Académico.',
  CUENTA_EXISTENTE: 'Ya existe una cuenta activa asociada a este estudiante. Si olvidaste tu contraseña, usa la opción ¿Olvidó su contraseña?',
  DATOS_OBLIGATORIOS: 'Faltan datos obligatorios. Completa los campos marcados.',
  CAMPO_OBLIGATORIO: 'Campo obligatorio',
  AVISO_SOLO_ACTIVOS: 'Solo para estudiantes con matrícula pagada y estado activo',
  // PROPUESTO: el documento exige validar identidad (RF2.2) pero no define este texto.
  ESTUDIANTE_NO_ENCONTRADO: 'No encontramos un estudiante con los datos ingresados. Verifica la información e inténtalo de nuevo.',
  vigenciaTemporal: (fechaTexto) =>
    `Contraseña temporal vigente por ${reglas.VIGENCIA_TEMPORAL_HORAS} horas (hasta ${fechaTexto}). Debes cambiarla en tu primer inicio de sesión.`,

  // ---- CU_002 Iniciar sesión ----
  LOGIN_VACIO: 'Ingrese usuario y contraseña.',
  credencialesIncorrectas: (intento) =>
    `Usuario o contraseña incorrectos. Intento ${intento} de ${reglas.MAX_INTENTOS_FALLIDOS}.`,
  AVISO_ULTIMO_INTENTO: 'Un intento más y tu cuenta se bloqueará temporalmente.',
  BLOQUEO:
    `Cuenta bloqueada temporalmente por ${reglas.MAX_INTENTOS_FALLIDOS} intentos fallidos. ` +
    `Podrás intentarlo de nuevo en ${reglas.BLOQUEO_MINUTOS} minutos.`,
  desbloqueoAutomatico: (horaTexto) => `Desbloqueo automático a las ${horaTexto}`,
  NOTA_BLOQUEOS_DIA: `Si se superan ${reglas.MAX_BLOQUEOS_POR_DIA} bloqueos en un mismo día, se requiere la intervención del administrador`,
  // PROPUESTO: bloqueo manual por exceso de bloqueos en el día (RN-04).
  BLOQUEO_ADMINISTRADOR: 'Tu cuenta fue bloqueada por exceder los bloqueos permitidos en un día. Comunícate con el administrador para desbloquearla.',
  // PROPUESTO: contraseña temporal vencida (RN-03: "deberá iniciar el proceso de recuperación de contraseña").
  TEMPORAL_EXPIRADA: 'Tu contraseña temporal expiró. Usa la opción ¿Olvidó su contraseña? para restablecerla.',

  // ---- RF1.5 / RN-03 Cambio obligatorio de contraseña ----
  CAMBIO_OBLIGATORIO: 'Tu contraseña es temporal. Debes cambiarla para continuar.',
  PASSWORD_NO_CUMPLE: 'La contraseña no cumple los requisitos de complejidad.',
  PASSWORDS_NO_COINCIDEN: 'Las contraseñas no coinciden.',
  PASSWORD_ACTUALIZADA: 'Contraseña actualizada correctamente.',
  APOYO_PASSWORD_ACTUALIZADA: 'Ya puedes acceder a tu panel en AccessSoft UNPA.',
  // RF4.2 y RF4.3: contenido del correo simulado con las credenciales temporales.
  ASUNTO_CREDENCIALES: 'Credenciales de acceso a Academusoft',
  cuerpoCredenciales: (usuario, passwordTemporal, venceEn) =>
    [
      `Usuario: ${usuario}`,
      `Contraseña temporal: ${passwordTemporal}`,
      mensajes.vigenciaTemporal(venceEn),
    ].join('\n'),

  // ---- CU_004 Cerrar sesión ----
  SESION_CERRADA: 'Has cerrado sesión correctamente.',
  SESION_EXPIRADA: 'Tu sesión expiró. Inicia sesión nuevamente.',

  // ---- Páginas de otros bloques (marcadores) ----
  pendienteBloque: (n) => `Esta pantalla se conecta en el Bloque ${n}.`,
};

module.exports = mensajes;
