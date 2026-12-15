const reglas = require('../config/reglas');
const datos = require('../repositories/datos');
const bitacora = require('./bitacora.service');

const DEFINICIONES = reglas.DEFINICION_PARAMETROS;

function enteroEnRango(valor, definicion) {
  return (
    Number.isSafeInteger(valor) &&
    valor >= definicion.min &&
    valor <= definicion.max
  );
}

function valorEntorno(definicion) {
  if (!definicion.variableEntorno) {
    return null;
  }

  const texto = process.env[definicion.variableEntorno];
  if (typeof texto !== 'string' || !/^[+-]?\d+$/.test(texto.trim())) {
    return null;
  }

  const valor = Number(texto.trim());
  return enteroEnRango(valor, definicion) ? valor : null;
}

// D4C-3 y D4C-8: prioriza el valor guardado, luego .env y finalmente el defecto.
function obtenerParametros() {
  const guardados = datos.leerParametros();
  return Object.fromEntries(
    DEFINICIONES.map((definicion) => {
      const guardado = guardados[definicion.clave];
      const entorno = valorEntorno(definicion);
      const vigente = enteroEnRango(guardado, definicion)
        ? guardado
        : entorno ?? definicion.defecto;
      return [definicion.clave, vigente];
    })
  );
}

// D4C-3: consulta un solo valor vigente.
function obtenerParametro(clave) {
  const definicion = DEFINICIONES.find((parametro) => parametro.clave === clave);
  if (!definicion) {
    throw new RangeError(`El parámetro ${clave} no está definido.`);
  }
  return obtenerParametros()[clave];
}

function analizarValor(valor, definicion) {
  if (valor == null || (typeof valor === 'string' && valor.trim() === '')) {
    return { error: 'vacio' };
  }

  let numero;
  if (typeof valor === 'number') {
    numero = valor;
  } else if (typeof valor === 'string' && /^[+-]?\d+$/.test(valor.trim())) {
    numero = Number(valor.trim());
  } else {
    return { error: 'entero' };
  }

  if (!Number.isSafeInteger(numero)) {
    return { error: 'entero' };
  }
  if (numero < definicion.min || numero > definicion.max) {
    return { error: 'rango' };
  }
  return { valor: numero };
}

function usuarioActor(actor) {
  return typeof actor?.usuario === 'string' && actor.usuario.trim()
    ? actor.usuario.trim()
    : 'sistema';
}

// CU_009, RF5.1, RF5.2, RF5.3 y D4C-1 a D4C-7: valida y guarda todo el envío atómicamente.
function actualizarParametros(actor, valores) {
  if (actor?.rol !== 'administrador') {
    bitacora.registrar(
      'ACCESO_DENEGADO',
      usuarioActor(actor),
      'Acceso denegado.'
    );
    return { ok: false, tipo: 'sin_permiso' };
  }

  const entrada =
    valores && typeof valores === 'object' && !Array.isArray(valores)
      ? valores
      : {};
  const actuales = obtenerParametros();
  const cambiosPropuestos = [];
  const errores = {};

  for (const definicion of DEFINICIONES) {
    if (!Object.hasOwn(entrada, definicion.clave)) {
      continue;
    }

    const analisis = analizarValor(entrada[definicion.clave], definicion);
    if (analisis.error) {
      errores[definicion.clave] = analisis.error;
    } else if (analisis.valor !== actuales[definicion.clave]) {
      cambiosPropuestos.push({
        clave: definicion.clave,
        antes: actuales[definicion.clave],
        despues: analisis.valor,
      });
    }
  }

  if (Object.keys(errores).length > 0) {
    return { ok: false, tipo: 'invalido', errores };
  }
  if (cambiosPropuestos.length === 0) {
    return { ok: true, cambios: [] };
  }

  const guardados = datos.leerParametros();
  for (const cambio of cambiosPropuestos) {
    guardados[cambio.clave] = cambio.despues;
  }
  datos.guardarParametros(guardados);
  bitacora.registrar(
    'PARAMETROS_ACTUALIZADOS',
    usuarioActor(actor),
    cambiosPropuestos
      .map((cambio) => `${cambio.clave}: ${cambio.antes} -> ${cambio.despues}`)
      .join('; ')
  );
  return { ok: true, cambios: cambiosPropuestos };
}

// CU_009, RF5.1, RF5.2, RF5.3 y D4C-6: vacía la configuración persistida.
function restablecerParametros(actor) {
  if (actor?.rol !== 'administrador') {
    bitacora.registrar(
      'ACCESO_DENEGADO',
      usuarioActor(actor),
      'Acceso denegado.'
    );
    return { ok: false, tipo: 'sin_permiso' };
  }

  datos.guardarParametros({});
  bitacora.registrar(
    'PARAMETROS_RESTABLECIDOS',
    usuarioActor(actor),
    ''
  );
  return { ok: true };
}

module.exports = {
  obtenerParametros,
  obtenerParametro,
  actualizarParametros,
  restablecerParametros,
};
