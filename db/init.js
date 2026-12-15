const fs = require('node:fs');
const path = require('node:path');
require('../src/config/env');
const datos = require('../src/repositories/datos');
const credenciales = require('../src/services/credenciales.service');

const rutaSeed = path.join(__dirname, 'seed.json');

// RF5.3: recrea las colecciones de ejemplo y crea las cuentas de prueba hasheadas.
function inicializar() {
  let seed;
  try {
    seed = JSON.parse(fs.readFileSync(rutaSeed, 'utf8'));
  } catch (error) {
    throw new Error(`No se pudo cargar el archivo seed ${rutaSeed}.`, {
      cause: error,
    });
  }

  if (!Array.isArray(seed.aspirantes)) {
    throw new TypeError('El archivo seed debe incluir la sección aspirantes.');
  }
  if (!Array.isArray(seed.recuperaciones)) {
    seed.recuperaciones = [];
  }

  datos.inicializarDatos({
    ...seed,
    parametros: {},
  });
  datos.guardarUsuario({
    usuario: 'cmejia',
    password_hash: credenciales.hashear('Cmejia#2026'),
    rol: 'estudiante',
    numero_documento: '1.130.987.654',
    estado: 'Activo',
    debe_cambiar_password: 0,
    password_temporal_vence: null,
    intentos_fallidos: 0,
    bloqueado_hasta: null,
    bloqueos_hoy: 0,
    fecha_bloqueos: null,
    bloqueo_manual: 0,
  });
  datos.guardarUsuario({
    usuario: 'admin',
    password_hash: credenciales.hashear('Admin#2026a'),
    rol: 'administrador',
    numero_documento: null,
    estado: 'Activo',
    debe_cambiar_password: 0,
    password_temporal_vence: null,
    intentos_fallidos: 0,
    bloqueado_hasta: null,
    bloqueos_hoy: 0,
    fecha_bloqueos: null,
    bloqueo_manual: 0,
  });
  datos.guardarUsuario({
    usuario: 'personal',
    password_hash: credenciales.hashear('Personal#2026a'),
    rol: 'personal',
    numero_documento: null,
    estado: 'Activo',
    debe_cambiar_password: 0,
    password_temporal_vence: null,
    intentos_fallidos: 0,
    bloqueado_hasta: null,
    bloqueos_hoy: 0,
    fecha_bloqueos: null,
    bloqueo_manual: 0,
  });

  const colecciones = datos.obtenerDatos();
  for (const [seccion, registros] of Object.entries(colecciones)) {
    const cantidad = Array.isArray(registros)
      ? registros.length
      : Object.keys(registros).length;
    console.log(`${seccion}: ${cantidad} registro(s)`);
  }
}

inicializar();
