// Reglas de negocio centralizadas (RN-02, RN-03, RN-04 del documento DisenoSistemasV2).
// Si una regla cambia, se cambia SOLO aquí. Ningún otro archivo debe tener estos números escritos a mano.
// D4C-2 PROPUESTO: valores iniciales, rangos y variables de entorno permitidas.
const DEFINICION_PARAMETROS = [
  {
    clave: 'vigenciaTemporalHoras',
    etiqueta: 'Vigencia de la contraseña temporal',
    unidad: 'horas',
    defecto: 72,
    min: 1,
    max: 168,
    variableEntorno: null,
  },
  {
    clave: 'maxIntentosFallidos',
    etiqueta: 'Intentos fallidos antes del bloqueo',
    unidad: 'intentos',
    defecto: 3,
    min: 1,
    max: 10,
    variableEntorno: null,
  },
  {
    clave: 'bloqueoMinutos',
    etiqueta: 'Duración del bloqueo temporal',
    unidad: 'minutos',
    defecto: 15,
    min: 1,
    max: 1440,
    variableEntorno: 'BLOQUEO_MIN',
  },
  {
    clave: 'maxBloqueosPorDia',
    etiqueta: 'Bloqueos permitidos por día',
    unidad: 'bloqueos',
    defecto: 3,
    min: 1,
    max: 10,
    variableEntorno: null,
  },
  {
    clave: 'sesionMinutos',
    etiqueta: 'Inactividad máxima de sesión',
    unidad: 'minutos',
    defecto: 30,
    min: 5,
    max: 240,
    variableEntorno: 'SESION_MIN',
  },
  {
    clave: 'tokenRecuperacionMinutos',
    etiqueta: 'Vigencia del enlace de recuperación',
    unidad: 'minutos',
    defecto: 30,
    min: 5,
    max: 1440,
    variableEntorno: 'TOKEN_MIN',
  },
];
const valorPorDefecto = (clave) =>
  DEFINICION_PARAMETROS.find((parametro) => parametro.clave === clave).defecto;

const reglas = {
  DEFINICION_PARAMETROS,

  // D17 PROPUESTO: requisitos automáticos de admisión para CU_005.
  DOCUMENTOS_REQUERIDOS: [
    'Documento de identidad',
    'Diploma o acta de grado de bachiller',
    'Resultados de las pruebas Saber 11',
  ],
  // D19 PROPUESTO: los adjuntos de CU_005 solo se procesan en memoria.
  TAMANO_MAXIMO_DOCUMENTO_BYTES: 5 * 1024 * 1024,
  PUNTAJE_MINIMO_ADMISION: 250,
  // D4A-4 PROPUESTO: longitud máxima de las observaciones de gestión.
  MAX_OBSERVACIONES_CARACTERES: 500,
  // D4B-5 PROPUESTO: tamaño de página para auditoría y consulta masiva.
  PAGINA_AUDITORIA: 20,
  PAGINA_CONSULTA: 10,

  // Solo prototipo: en un sistema real la contraseña solo se entrega por correo (RF4.2).
  MOSTRAR_PASSWORD_DEMO:
    (process.env.DEMO_MOSTRAR_PASSWORD || '').trim() !== '0',

  // RN-04: control de intentos fallidos y bloqueo temporizado
  MAX_INTENTOS_FALLIDOS: valorPorDefecto('maxIntentosFallidos'),
  // En desarrollo puedes poner BLOQUEO_MIN=1 en .env para no esperar 15 minutos.
  BLOQUEO_MINUTOS: valorPorDefecto('bloqueoMinutos'),
  // D28 PROPUESTO: vigencia de los enlaces de recuperación de contraseña.
  TOKEN_RECUPERACION_MINUTOS: valorPorDefecto('tokenRecuperacionMinutos'),
  // "Si se superan 3 bloqueos en un mismo día" -> desbloqueo manual por el administrador (ver docs/requisitos.md, decisión D2).
  MAX_BLOQUEOS_POR_DIA: valorPorDefecto('maxBloqueosPorDia'),

  // RN-03: políticas de contraseña y contraseña temporal
  VIGENCIA_TEMPORAL_HORAS: valorPorDefecto('vigenciaTemporalHoras'),
  PASSWORD_MIN_LONGITUD: 8,
  PASSWORD_CARACTERES_ESPECIALES: '!@#$%^&*',

  // RN-02: generación del nombre de usuario
  USUARIO_MIN_LONGITUD: 5,
  USUARIO_MAX_LONGITUD: 30,
  USUARIO_FORMATO: /^[a-z0-9.]+$/, // solo minúsculas, números y puntos

  // Sesión (RF2.6 / CU_004). El documento NO define este valor: es una decisión propuesta (D5).
  SESION_MINUTOS: valorPorDefecto('sesionMinutos'),
};

module.exports = reglas;
