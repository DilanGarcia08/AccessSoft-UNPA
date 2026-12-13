const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const raizProyecto = path.resolve(__dirname, '..', '..');
require('dotenv').config({ path: path.join(raizProyecto, '.env') });

const rutaConfigurada = process.env.DB_PATH || 'db/accessoft.db';
const rutaBaseDatos = path.resolve(raizProyecto, rutaConfigurada);

fs.mkdirSync(path.dirname(rutaBaseDatos), { recursive: true });

const db = new DatabaseSync(rutaBaseDatos);
db.exec('PRAGMA foreign_keys = ON;');

module.exports = db;
