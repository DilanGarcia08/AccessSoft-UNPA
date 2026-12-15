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
  TITULO_SOLICITAR_CUENTA: 'Solicitar cuenta',
  LABEL_TIPO_DOCUMENTO: 'Tipo de documento',
  LABEL_NUMERO_DOCUMENTO: 'Número de documento',
  LABEL_NOMBRES: 'Nombres y apellidos',
  LABEL_PROGRAMA: 'Programa académico',
  // PROPUESTO: etiquetas, ayudas y avisos de pantalla para CU_005 (RF3.1 y D19).
  LABEL_PROGRAMA_INTERES: 'Programa de interés',
  LABEL_CORREO: 'Correo',
  LABEL_DOCUMENTOS_RECIBIDOS: 'Documentos recibidos',
  LABEL_OBSERVACIONES: 'Observaciones',
  LABEL_TAMANO: 'Tamaño',
  UNIDAD_BYTES: 'bytes',
  LABEL_ESTADO_SOLICITUD: 'Estado',
  LABEL_FECHA_SOLICITUD: 'Fecha',
  LABEL_ESTADO_FINANCIERO: 'Estado financiero',
  OPCION_SELECCIONAR: 'Selecciona una opción',
  OPCION_SELECCIONAR_PROGRAMA: 'Selecciona tu programa',
  OPCION_SELECCIONAR_PROGRAMA_INTERES: 'Selecciona un programa',
  AYUDA_TIPO_DOCUMENTO: 'Selecciona el tipo de documento con el que estás registrado.',
  AYUDA_NUMERO_DOCUMENTO: 'Escribe el número tal como está registrado en Academusoft.',
  AYUDA_NOMBRES: 'Ingresa tus nombres y apellidos como aparecen en Academusoft.',
  AYUDA_PROGRAMA: 'Indica tu programa académico.',
  AYUDA_DOCUMENTO: 'PDF, JPG o PNG, máximo 5 MB.',
  TITULO_DOCUMENTOS_SOPORTE: 'Documentos de soporte',
  AVISO_DOCUMENTOS_OPCIONALES: 'Los documentos no son obligatorios para enviar. Si faltan, la solicitud queda pendiente.',
  AVISO_ARCHIVOS_NO_CONSERVADOS: 'Los archivos no se conservaron. Selecciónalos de nuevo antes de enviar.',
  TITULO_CONSULTAR_ESTADO: 'Consultar estado',
  TITULO_MIS_SOLICITUDES: 'Mis solicitudes',
  TITULO_HISTORIAL: 'Historial',
  LABEL_TIPO_SOLICITUD: 'Tipo',
  AYUDA_RADICADO: 'El radicado tiene el formato SOL-2026-0001',
  BOTON_CONSULTAR: 'Consultar',
  AYUDA_CORREO: 'Usa el correo registrado en Academusoft.',
  BOTON_ENVIAR_SOLICITUD: 'Enviar solicitud',
  BOTON_CANCELAR: 'Cancelar',
  TITULO_SOLICITUD_EXITOSA: 'Solicitud registrada',
  LABEL_RADICADO: 'Radicado',
  LABEL_USUARIO: 'Usuario',
  LABEL_PASSWORD_TEMPORAL: 'Contraseña temporal',
  // PROPUESTO: advertencia visible al mostrar credenciales en el prototipo.
  NOTA_PASSWORD_TEMPORAL_DEMO: 'Solo para el prototipo: en el sistema real esta contraseña llega únicamente a tu correo. Cámbiala en tu primer inicio de sesión.',
  BOTON_INICIAR_SESION: 'Iniciar sesión',
  BOTON_VOLVER_INICIO: 'Volver al inicio',
  BOTON_VOLVER_FORMULARIO: 'Volver al formulario',
  BOTON_IR_INICIO: 'Ir al inicio',
  TITULO_SOLICITUD_RECHAZADA: 'No fue posible aprobar la solicitud',
  ESTADO_MATRICULA_PENDIENTE: 'Matrícula pendiente de pago',
  TITULO_CUENTA_EXISTENTE: 'Ya tienes una cuenta',
  ENLACE_OLVIDO_CONTRASENA: '¿Olvidó su contraseña?',
  TITULO_INICIO_SESION: 'Iniciar sesión',
  // PROPUESTO: mensajes de validación y consulta de CU_005/CU_006.
  ASPIRANTE_NO_ENCONTRADO: 'No encontramos un registro de admisión con los datos ingresados. Verifica la información e inténtalo de nuevo.',
  INGRESO_EN_VALIDACION: 'Solicitud registrada. Está en validación por la Oficina de Sistemas.',
  INGRESO_PENDIENTE: 'Solicitud registrada, pero faltan documentos. Tu solicitud queda pendiente.',
  INGRESO_RECHAZADA: 'Tu solicitud no cumple los requisitos de admisión.',
  SOLICITUD_YA_EN_CURSO: 'Ya tienes una solicitud en curso. Consulta su estado con el radicado.',
  DOCUMENTO_INVALIDO: 'El archivo debe ser PDF, JPG o PNG y pesar máximo 5 MB.',
  SOLICITUD_NO_ENCONTRADA: 'No encontramos una solicitud con los datos ingresados.',
  // PROPUESTO: aviso informativo para estudiantes sin solicitudes (RF3.6).
  SIN_SOLICITUDES: 'Aún no tienes solicitudes registradas.',
  // PROPUESTO: mensajes del flujo de recuperación de contraseña CU_003 (D28).
  CUENTA_NO_EXISTE: 'No existe una cuenta asociada al correo o a la identificación ingresados.',
  RECUPERACION_ENVIADA:
    `Hemos enviado un enlace de recuperación a tu correo registrado. El enlace vence en ${reglas.TOKEN_RECUPERACION_MINUTOS} minutos.`,
  ENLACE_EXPIRADO: 'El enlace de recuperación expiró o ya fue utilizado. Inicia el proceso de recuperación nuevamente.',
  RECUPERACION_EXITO: 'Contraseña restablecida correctamente. Ya puedes iniciar sesión con tu nueva contraseña.',
  TITULO_RECUPERAR_CONTRASENA: 'Recuperar contraseña',
  TITULO_RESTABLECER_CONTRASENA: 'Restablecer contraseña',
  TITULO_CONTRASENA_RESTABLECIDA: 'Contraseña restablecida',
  TITULO_ENLACE_EXPIRADO: 'Enlace de recuperación no válido',
  TITULO_ENLACE_DEMO: 'Solo para el prototipo: tu enlace de recuperación',
  LABEL_IDENTIFICADOR_RECUPERACION: 'Correo o número de documento',
  AYUDA_IDENTIFICADOR_RECUPERACION: 'Ingresa el correo registrado o tu número de documento.',
  NOTA_ENLACE_RECUPERACION_DEMO: 'En el sistema real este enlace llega únicamente a tu correo.',
  BOTON_ENVIAR_ENLACE: 'Enviar enlace',
  BOTON_VOLVER_INICIAR_SESION: 'Volver a iniciar sesión',
  BOTON_RESTABLECER_PASSWORD: 'Restablecer contraseña',
  BOTON_SOLICITAR_NUEVO_ENLACE: 'Solicitar un nuevo enlace',
  BOTON_IR_INICIAR_SESION: 'Ir a iniciar sesión',
  ASUNTO_RECUPERACION: 'Recuperación de contraseña',
  ASUNTO_PASSWORD_RESTABLECIDA: 'Contraseña restablecida',
  // PROPUESTO: textos de interfaz para el flujo CU_002 y los paneles.
  LABEL_USUARIO_LOGIN: 'Usuario',
  LABEL_PASSWORD_LOGIN: 'Contraseña',
  AYUDA_USUARIO_LOGIN: 'Escribe el nombre de usuario de tu cuenta.',
  AYUDA_PASSWORD_LOGIN: 'Escribe la contraseña de tu cuenta.',
  BOTON_CANCELAR_LOGIN: 'Cancelar',
  AYUDA_PANEL: 'Selecciona una opción para continuar.',
  bienvenidaUsuario: (usuario) => `Bienvenido, ${usuario}.`,
  TARJETA_NUEVA_SOLICITUD: 'Nueva solicitud',
  TEXTO_NUEVA_SOLICITUD: 'Registra una solicitud de ingreso.',
  TARJETA_CONSULTAR_ESTADO: 'Consultar estado',
  TEXTO_CONSULTAR_ESTADO: 'Consulta el avance de una solicitud existente.',
  TITULO_PANEL_ADMINISTRATIVO: 'Panel administrativo',
  TITULO_PANEL_ESTUDIANTE: 'Panel del estudiante',
  TITULO_CUENTA_BLOQUEADA: 'Cuenta bloqueada',
  TITULO_CAMBIAR_PASSWORD: 'Cambiar contraseña',
  TITULO_PASSWORD_ACTUALIZADA: 'Contraseña actualizada',
  LABEL_PASSWORD_NUEVA: 'Nueva contraseña',
  LABEL_PASSWORD_CONFIRMACION: 'Confirmar contraseña',
  AYUDA_PASSWORD_NUEVA: 'Crea una contraseña que cumpla todos los requisitos.',
  AYUDA_PASSWORD_CONFIRMACION: 'Escribe nuevamente la nueva contraseña.',
  BOTON_CAMBIAR_PASSWORD: 'Cambiar contraseña',
  BOTON_CERRAR_SESION: 'Cerrar sesión',
  BOTON_IR_PANEL: 'Ir al panel',
  PASSWORD_REQUISITO_LONGITUD: (longitud) => `Al menos ${longitud} caracteres`,
  PASSWORD_REQUISITO_MAYUSCULA: 'Al menos una mayúscula',
  PASSWORD_REQUISITO_MINUSCULA: 'Al menos una minúscula',
  PASSWORD_REQUISITO_NUMERO: 'Al menos un número',
  PASSWORD_REQUISITO_ESPECIAL: (caracteres) =>
    `Un carácter especial de ${caracteres}`,
  PASSWORD_CUMPLE: 'Cumple',
  PASSWORD_FALTA: 'Falta',
  // PROPUESTO: aviso cuando las credenciales se registraron pero el correo falló.
  CORREO_FALLIDO: 'La solicitud se registró, pero no pudimos enviar el correo. La Oficina de Sistemas se comunicará contigo para entregarte tus credenciales.',
  // PROPUESTO: validación del formato del correo electrónico.
  CORREO_INVALIDO: 'Ingresa un correo válido.',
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
  // PROPUESTO: evitar reutilizar la contraseña vigente (RN-03, RF1.5 y RF2.4).
  PASSWORD_REPETIDA: 'La nueva contraseña no puede ser igual a la anterior. Elige una diferente.',
  PASSWORD_ACTUALIZADA: 'Contraseña actualizada correctamente.',
  APOYO_PASSWORD_ACTUALIZADA: 'Ya puedes acceder a tu panel en AccessSoft UNPA.',
  // PROPUESTO: mensajes del CU_007 y del desbloqueo manual (D4A-1 a D4A-9).
  SOLICITUD_APROBADA_OK: 'Solicitud aprobada. Se creó el perfil del estudiante y se enviaron las credenciales temporales al correo registrado.',
  SOLICITUD_RECHAZADA_OK: 'Solicitud rechazada. Se notificó al aspirante.',
  SOLICITUD_PENDIENTE_OK: 'La solicitud quedó pendiente. Se notificó al aspirante la información adicional requerida.',
  OBSERVACION_OBLIGATORIA: 'Escribe las observaciones para rechazar la solicitud o dejarla pendiente.',
  OBSERVACION_LARGA: 'Las observaciones no pueden superar los 500 caracteres.',
  SOLICITUD_YA_GESTIONADA: 'Esta solicitud ya fue gestionada y no admite más cambios.',
  SIN_SOLICITUDES_GESTION: 'No hay solicitudes en este estado.',
  CORREO_DECISION_FALLIDO: 'La decisión se registró, pero no pudimos enviar el correo al aspirante.',
  ACCESO_DENEGADO: 'No tienes permisos para acceder a esta sección.',
  CUENTA_DESBLOQUEADA: 'La cuenta fue desbloqueada correctamente.',
  SIN_CUENTAS_BLOQUEADAS: 'No hay cuentas bloqueadas en este momento.',
  asuntoDecision: (radicado, estado) =>
    `Actualización de solicitud ${radicado}: ${estado}`,
  cuerpoDecision: (estado, observaciones) =>
    [
      `El estado de tu solicitud es: ${estado}.`,
      observaciones ? `Observaciones: ${observaciones}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  ASUNTO_CUENTA_DESBLOQUEADA: 'Aviso de desbloqueo de cuenta',
  AVISO_CUENTA_DESBLOQUEADA:
    'Tu cuenta fue desbloqueada. Ya puedes iniciar sesión.',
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
