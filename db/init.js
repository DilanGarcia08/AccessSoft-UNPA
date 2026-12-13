const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');

const raizProyecto = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.join(raizProyecto, '.env') });

const rutaConfigurada = process.env.DB_PATH || 'db/accessoft.db';
const rutaBaseDatos = path.resolve(raizProyecto, rutaConfigurada);

fs.mkdirSync(path.dirname(rutaBaseDatos), { recursive: true });

if (fs.existsSync(rutaBaseDatos)) {
  fs.unlinkSync(rutaBaseDatos);
}

const db = require('../src/config/db');
const rutaSchema = path.join(__dirname, 'schema.sql');
const rutaSeed = path.join(__dirname, 'seed.sql');

try {
  db.exec(fs.readFileSync(rutaSchema, 'utf8'));
  db.exec(fs.readFileSync(rutaSeed, 'utf8'));

  const insertarUsuario = db.prepare(`
    INSERT INTO usuarios (
      usuario,
      password_hash,
      rol,
      numero_documento,
      estado,
      debe_cambiar_password
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertarUsuario.run(
    'cmejia',
    bcrypt.hashSync('Cmejia#2026', 10),
    'estudiante',
    '1.130.987.654',
    'Activo',
    0
  );
  insertarUsuario.run(
    'admin',
    bcrypt.hashSync('Admin#2026a', 10),
    'administrador',
    null,
    'Activo',
    0
  );

  const conteos = {
    programas: 'SELECT COUNT(*) AS cantidad FROM programas',
    estudiantes_academusoft: 'SELECT COUNT(*) AS cantidad FROM estudiantes_academusoft',
    usuarios: 'SELECT COUNT(*) AS cantidad FROM usuarios',
    solicitudes: 'SELECT COUNT(*) AS cantidad FROM solicitudes',
    correos_simulados: 'SELECT COUNT(*) AS cantidad FROM correos_simulados',
    bitacora: 'SELECT COUNT(*) AS cantidad FROM bitacora',
  };

  for (const [tabla, consulta] of Object.entries(conteos)) {
    const resultado = db.prepare(consulta).get();
    console.log(`${tabla}: ${resultado.cantidad} fila(s)`);
  }
} finally {
  db.close();
}
