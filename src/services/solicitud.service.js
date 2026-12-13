const db = require('../config/db');
const academusoft = require('./academusoft.service');
const bitacora = require('./bitacora.service');
const correo = require('./correo.service');
const credenciales = require('./credenciales.service');

const CAMPOS_OBLIGATORIOS = [
  'tipoDocumento',
  'numeroDocumento',
  'nombres',
  'programa',
  'correo',
];

// RF1.1: normaliza los campos recibidos y obtiene los que faltan.
function normalizarDatos(datos) {
  const normalizados = {};

  for (const campo of CAMPOS_OBLIGATORIOS) {
    const valor = datos?.[campo];
    normalizados[campo] =
      campo === 'programa' && Number.isSafeInteger(valor)
        ? String(valor)
        : typeof valor === 'string'
          ? valor.trim()
          : '';
  }

  return normalizados;
}

// RF1.1: valida el formato del correo antes de consultar Academusoft.
function correoValido(valor) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor);
}

// RF2.2: comprueba que el nombre y el apellido institucional aparezcan como palabras y en orden.
function contieneNombreInstitucional(nombres, estudiante) {
  const palabrasIngresadas = academusoft
    .normalizarTexto(nombres)
    .split(' ')
    .filter(Boolean);
  const palabrasRequeridas = [
    estudiante.primer_nombre,
    estudiante.primer_apellido,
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

// RF1.1: genera el radicado consecutivo del año dentro de la transacción.
function generarRadicado() {
  const anio = String(new Date().getFullYear()).padStart(4, '0');
  const prefijo = `SOL-${anio}-`;
  const resultado = db
    .prepare(`
      SELECT COALESCE(
        MAX(CAST(SUBSTR(radicado, length(?) + 1) AS INTEGER)),
        0
      ) AS consecutivo
      FROM solicitudes
      WHERE radicado LIKE ?
    `)
    .get(prefijo, `${prefijo}%`);
  const consecutivo = resultado.consecutivo + 1;

  if (consecutivo > 9999) {
    throw new RangeError('Se alcanzó el máximo de radicados disponibles para este año.');
  }

  return `${prefijo}${String(consecutivo).padStart(4, '0')}`;
}

// RF1.1, RF1.2, RF1.3, RF1.4, RF1.5 y D7-D8: procesa CU_001 en el orden de validación acordado.
function solicitarCuenta(datos) {
  const formulario = normalizarDatos(datos);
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

  if (!correoValido(formulario.correo)) {
    return {
      ok: false,
      tipo: 'correo_invalido',
      camposInvalidos: ['correo'],
    };
  }

  const estudiante = academusoft.buscarEstudiante(
    formulario.tipoDocumento,
    formulario.numeroDocumento
  );

  const programaCoincide =
    estudiante && String(estudiante.programa_id) === formulario.programa;
  const nombreCoincide =
    estudiante &&
    contieneNombreInstitucional(formulario.nombres, estudiante);

  if (
    !estudiante ||
    estudiante.correo.trim().toLowerCase() !== formulario.correo.toLowerCase() ||
    !programaCoincide ||
    !nombreCoincide
  ) {
    bitacora.registrar(
      'SOLICITUD_RECHAZADA_NO_ENCONTRADO',
      'solicitante',
      'datos no coinciden'
    );
    return {
      ok: false,
      tipo: 'no_encontrado',
    };
  }

  if (!academusoft.estaHabilitado(estudiante)) {
    bitacora.registrar(
      'SOLICITUD_RECHAZADA_MATRICULA',
      estudiante.numero_documento,
      'La matrícula no está pagada o el estado académico no está activo.'
    );
    return {
      ok: false,
      tipo: 'matricula',
      estudiante,
    };
  }

  if (academusoft.tieneCuentaActiva(estudiante.numero_documento)) {
    const usuarioExistente = db
      .prepare(`
        SELECT usuario
        FROM usuarios
        WHERE numero_documento = ? AND estado = ?
        LIMIT 1
      `)
      .get(estudiante.numero_documento, 'Activo');

    if (!usuarioExistente) {
      throw new Error('No se encontró la cuenta activa que se iba a rechazar.');
    }

    bitacora.registrar(
      'SOLICITUD_RECHAZADA_CUENTA_EXISTENTE',
      estudiante.numero_documento,
      'El estudiante ya tiene una cuenta activa.'
    );
    return {
      ok: false,
      tipo: 'cuenta_existente',
      estudiante,
      usuario: usuarioExistente.usuario,
    };
  }

  let usuario;
  let passwordTemporal;
  let venceEn;
  let radicado;

  db.exec('BEGIN');
  try {
    usuario = credenciales.generarUsuario(estudiante, (nombreUsuario) =>
      Boolean(
        db
          .prepare('SELECT 1 FROM usuarios WHERE usuario = ? LIMIT 1')
          .get(nombreUsuario)
      )
    );
    passwordTemporal = credenciales.generarPasswordTemporal();
    venceEn = credenciales.calcularVencimiento();

    db.prepare(`
      INSERT INTO usuarios (
        usuario,
        password_hash,
        rol,
        numero_documento,
        estado,
        debe_cambiar_password,
        password_temporal_vence
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      usuario,
      credenciales.hashear(passwordTemporal),
      'estudiante',
      estudiante.numero_documento,
      'Activo',
      1,
      venceEn
    );

    radicado = generarRadicado();
    db.prepare(`
      INSERT INTO solicitudes (radicado, numero_documento, estado)
      VALUES (?, ?, ?)
    `).run(radicado, estudiante.numero_documento, 'Aprobada');

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  const resultadoCorreo = correo.enviarCredenciales(
    estudiante,
    usuario,
    passwordTemporal,
    venceEn
  );

  bitacora.registrar(
    'SOLICITUD_REGISTRADA',
    estudiante.numero_documento,
    `Radicado ${radicado}.`
  );
  bitacora.registrar(
    'CREDENCIALES_GENERADAS',
    estudiante.numero_documento,
    `Usuario ${usuario} generado.`
  );

  return {
    ok: true,
    radicado,
    usuario,
    correo: estudiante.correo,
    venceEn,
    correoEnviado: resultadoCorreo.ok,
  };
}

module.exports = {
  solicitarCuenta,
};
