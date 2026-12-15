const datos = require('../repositories/datos');
const reglas = require('../config/reglas');
const mensajes = require('../config/mensajes');
const bitacora = require('./bitacora.service');
const correo = require('./correo.service');
const credenciales = require('./credenciales.service');
const parametrosService = require('./parametros.service');

const ROLES_AUTORIZADOS = new Set(['personal', 'administrador']);

// RF5.1 y D4A-12: registra los rechazos de acceso sin incluir datos personales.
function accesoDenegado(actor) {
  const usuario =
    typeof actor?.usuario === 'string' && actor.usuario.trim()
      ? actor.usuario.trim()
      : 'sistema';
  bitacora.registrar('ACCESO_DENEGADO', usuario, 'Acceso denegado.');
  return { ok: false, tipo: 'sin_permiso' };
}

// RF5.1 y D4A-1: personal y administradores pueden gestionar solicitudes.
function puedeGestionar(actor) {
  return ROLES_AUTORIZADOS.has(actor?.rol);
}

// RF5.5 y D4A-2: obtiene los datos de admisiones asociados al documento de la solicitud.
function obtenerAspirante(numeroDocumento) {
  const aspirante = datos.buscarAspirantePorNumeroDocumento(numeroDocumento);
  if (!aspirante) {
    throw new Error('No se encontró el aspirante asociado a la solicitud.');
  }
  return aspirante;
}

// RF2.2 y D4A-5: prepara el nombre completo del aspirante sin alterar el origen.
function nombreCompleto(aspirante) {
  return [
    aspirante.primer_nombre,
    aspirante.segundo_nombre,
    aspirante.primer_apellido,
    aspirante.segundo_apellido,
  ]
    .filter((parte) => typeof parte === 'string' && parte.trim())
    .join(' ');
}

// RF5.5 y D4A-2: lista ingresos por estado, desde la solicitud más antigua.
function listarParaGestion(actor, estado = 'En validación') {
  if (!puedeGestionar(actor)) {
    return accesoDenegado(actor);
  }

  const programas = datos.listarProgramas();
  return datos
    .listarSolicitudes()
    .filter(
      (solicitud) =>
        solicitud.tipo === 'Ingreso' &&
        (estado === 'Todas' || solicitud.estado === estado)
    )
    .sort((a, b) => {
      const fechaA = Date.parse(a.fecha_solicitud || a.fecha || '');
      const fechaB = Date.parse(b.fecha_solicitud || b.fecha || '');
      const tiempoA = Number.isFinite(fechaA) ? fechaA : 0;
      const tiempoB = Number.isFinite(fechaB) ? fechaB : 0;
      return tiempoA - tiempoB || (a.id || 0) - (b.id || 0);
    })
    .map((solicitud) => {
      const aspirante = obtenerAspirante(solicitud.numero_documento);
      const programa = programas.find(
        (registro) =>
          String(registro.id) === String(solicitud.programa_interes_id)
      );
      if (!programa) {
        throw new Error('No se encontró el programa asociado a la solicitud.');
      }

      return {
        radicado: solicitud.radicado,
        fecha: solicitud.fecha_solicitud || solicitud.fecha || '',
        nombre: nombreCompleto(aspirante),
        documento: aspirante.numero_documento,
        programaInteres: programa.nombre,
        estado: solicitud.estado,
      };
    });
}

// RF5.5 y D4A-3: obtiene el detalle sin permitir gestionar solicitudes de cuenta.
function obtenerDetalle(actor, radicado) {
  if (!puedeGestionar(actor)) {
    return accesoDenegado(actor);
  }

  const solicitud = datos.buscarSolicitudPorRadicado(
    typeof radicado === 'string' ? radicado.trim() : ''
  );
  if (!solicitud) {
    return { ok: false, tipo: 'no_existe' };
  }
  if (solicitud.tipo !== 'Ingreso') {
    return { ok: false, tipo: 'no_gestionable' };
  }

  const aspirante = obtenerAspirante(solicitud.numero_documento);
  const programa = datos
    .listarProgramas()
    .find(
      (registro) =>
        String(registro.id) === String(solicitud.programa_interes_id)
    );
  if (!programa) {
    throw new Error('No se encontró el programa asociado a la solicitud.');
  }

  return {
    ok: true,
    solicitud: {
      radicado: solicitud.radicado,
      fecha: solicitud.fecha_solicitud || solicitud.fecha || '',
      estado: solicitud.estado,
      aspirante: {
        nombre: nombreCompleto(aspirante),
        documento: aspirante.numero_documento,
        correo: aspirante.correo,
        estadoAdmision: aspirante.estado_admision,
        puntaje: aspirante.puntaje,
      },
      programaInteres: programa.nombre,
      documentos: (solicitud.documentos || []).map((documento) => ({
        tipo: documento.tipo,
        nombreArchivo: documento.nombre_archivo || documento.nombreArchivo || '',
        tamano: documento.tamano,
      })),
      observaciones: solicitud.observaciones || '',
      historial: structuredClone(solicitud.historial || []),
    },
  };
}

// RF5.5 y D4A-4: valida y registra una decisión con el actor en el historial.
function decidirSolicitud(
  actor,
  radicado,
  decision,
  observaciones,
  ahora = new Date()
) {
  if (!puedeGestionar(actor)) {
    return accesoDenegado(actor);
  }

  const solicitud = datos.buscarSolicitudPorRadicado(
    typeof radicado === 'string' ? radicado.trim() : ''
  );
  if (!solicitud) {
    return { ok: false, tipo: 'no_existe' };
  }
  if (solicitud.tipo !== 'Ingreso') {
    return { ok: false, tipo: 'no_gestionable' };
  }
  if (solicitud.estado !== 'En validación') {
    return { ok: false, tipo: 'ya_gestionada' };
  }
  if (!['aprobar', 'rechazar', 'pendiente'].includes(decision)) {
    return { ok: false, tipo: 'decision_invalida' };
  }

  const observacion =
    typeof observaciones === 'string' ? observaciones.trim() : '';
  if (observacion.length > reglas.MAX_OBSERVACIONES_CARACTERES) {
    return { ok: false, tipo: 'observacion_larga' };
  }
  if (decision !== 'aprobar' && !observacion) {
    return { ok: false, tipo: 'observacion_obligatoria' };
  }
  if (!(ahora instanceof Date) || !Number.isFinite(ahora.getTime())) {
    throw new TypeError('La fecha de decisión debe ser válida.');
  }

  const aspirante = obtenerAspirante(solicitud.numero_documento);
  const programas = datos.listarProgramas();
  const programa = programas.find(
    (registro) =>
      String(registro.id) === String(solicitud.programa_interes_id)
  );
  if (!programa) {
    throw new Error('No se encontró el programa asociado a la solicitud.');
  }

  const estados = {
    aprobar: 'Aprobada',
    rechazar: 'Rechazada',
    pendiente: 'Pendiente',
  };
  const estado = estados[decision];
  const usuarioActor =
    typeof actor.usuario === 'string' && actor.usuario.trim()
      ? actor.usuario.trim()
      : 'sistema';
  const fecha = ahora.toISOString();
  const solicitudActualizada = {
    ...solicitud,
    estado,
    observaciones: observacion,
    historial: [
      ...(Array.isArray(solicitud.historial)
        ? structuredClone(solicitud.historial)
        : []),
      {
        fecha,
        estado,
        observacion,
        actor: usuarioActor,
      },
    ],
  };

  let perfilEstudiante;
  let usuarioNuevo;
  let passwordTemporal;
  let venceEn;

  if (decision === 'aprobar') {
    if (datos.usuarioPorDocumento(aspirante.numero_documento)) {
      return { ok: false, tipo: 'cuenta_existente' };
    }

    perfilEstudiante = {
      tipo_documento: aspirante.tipo_documento,
      numero_documento: aspirante.numero_documento,
      primer_nombre: aspirante.primer_nombre,
      segundo_nombre: aspirante.segundo_nombre,
      primer_apellido: aspirante.primer_apellido,
      segundo_apellido: aspirante.segundo_apellido,
      correo: aspirante.correo,
      programa_id: solicitud.programa_interes_id,
      matricula_pagada: false,
      estado_academico: 'Admitido',
    };
    const nombreUsuario = credenciales.generarUsuario(aspirante, (usuario) =>
      Boolean(datos.buscarUsuario(usuario))
    );
    passwordTemporal = credenciales.generarPasswordTemporal();
    venceEn = new Date(
      ahora.getTime() +
        parametrosService.obtenerParametro('vigenciaTemporalHoras') *
          60 *
          60 *
          1000
    ).toISOString();
    usuarioNuevo = {
      usuario: nombreUsuario,
      password_hash: credenciales.hashear(passwordTemporal),
      rol: 'estudiante',
      numero_documento: aspirante.numero_documento,
      estado: 'Activo',
      debe_cambiar_password: 1,
      password_temporal_vence: venceEn,
      intentos_fallidos: 0,
      bloqueado_hasta: null,
      bloqueos_hoy: 0,
      fecha_bloqueos: null,
      bloqueo_manual: 0,
    };
  }

  if (perfilEstudiante) {
    datos.guardarEstudiante(perfilEstudiante);
    datos.guardarUsuario(usuarioNuevo);
  }
  datos.actualizarSolicitud(solicitudActualizada);

  const eventos = {
    aprobar: 'SOLICITUD_INGRESO_APROBADA',
    rechazar: 'SOLICITUD_INGRESO_RECHAZADA',
    pendiente: 'SOLICITUD_INGRESO_PENDIENTE',
  };
  bitacora.registrar(eventos[decision], usuarioActor, `Radicado ${solicitud.radicado}.`);

  let resultadoCorreo;
  if (decision === 'aprobar') {
    bitacora.registrar(
      'PERFIL_ESTUDIANTE_CREADO',
      usuarioActor,
      `Radicado ${solicitud.radicado}.`
    );
    bitacora.registrar(
      'CREDENCIALES_GENERADAS',
      usuarioActor,
      `Usuario ${usuarioNuevo.usuario}.`
    );
    resultadoCorreo = correo.enviarCredenciales(
      perfilEstudiante,
      usuarioNuevo.usuario,
      passwordTemporal,
      venceEn
    );
  } else {
    resultadoCorreo = correo.enviar(
      aspirante.correo,
      mensajes.asuntoDecision(solicitud.radicado, estado),
      mensajes.cuerpoDecision(estado, observacion)
    );
  }

  return {
    ok: true,
    estado,
    radicado: solicitud.radicado,
    correoEnviado: resultadoCorreo.ok,
    ...(decision === 'aprobar'
      ? {
          usuario: usuarioNuevo.usuario,
          venceEn,
          ...(reglas.MOSTRAR_PASSWORD_DEMO ? { passwordTemporal } : {}),
        }
      : {}),
  };
}

module.exports = {
  listarParaGestion,
  obtenerDetalle,
  decidirSolicitud,
};
