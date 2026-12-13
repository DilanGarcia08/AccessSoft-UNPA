# AccessSoft-UNPA

## Instalación y ejecución

Requiere Node.js con soporte para `node:sqlite`.

```powershell
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run db:init
npm run dev
```

Si `.env` ya existe, conserva sus valores y agrega `DB_PATH` si falta. Antes de iniciar, configura un valor aleatorio propio para `SESSION_SECRET`. El inicializador elimina y vuelve a crear la base de datos configurada en `DB_PATH` (por defecto `db/accessoft.db`) y carga los estudiantes de ejemplo.

Abre `http://localhost:3000` para probar la aplicación.

## Usuarios de prueba

Estas credenciales son únicamente para desarrollo local:

| Usuario | Contraseña | Rol |
|---|---|---|
| `cmejia` | `Cmejia#2026` | Estudiante |
| `admin` | `Admin#2026a` | Administrador |
