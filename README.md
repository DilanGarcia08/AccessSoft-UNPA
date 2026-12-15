# AccessSoft-UNPA

## Instalación y ejecución

Requiere Node.js 18 o posterior.

```powershell
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run db:init
npm run dev
```

Si `.env` ya existe, conserva sus valores y configura `DATA_PATH` si deseas cambiar la ubicación del archivo local (por defecto `db/datos.json`). Antes de iniciar, configura un valor aleatorio propio para `SESSION_SECRET`. El inicializador recrea el archivo JSON con los datos de ejemplo y las cuentas de prueba. `db/datos.json` no se sube a Git.

Abre `http://localhost:3000` para probar la aplicación.

## Pruebas

```powershell
npm test
```

## Usuarios de prueba

Estas credenciales son únicamente para desarrollo local:

| Usuario | Contraseña | Rol |
|---|---|---|
| `cmejia` | `Cmejia#2026` | Estudiante |
| `admin` | `Admin#2026a` | Administrador |
| `personal` | `Personal#2026a` | Personal autorizado |
