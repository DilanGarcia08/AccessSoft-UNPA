# AccessSoft-UNPA

Prototipo del sistema de acceso a Academusoft para la Universidad del Pacífico (UNPA): solicitud de cuenta, inicio de sesión, recuperación de contraseña, solicitud de ingreso de aspirantes y gestión administrativa (solicitudes, cuentas bloqueadas, auditoría, consulta masiva, parámetros y reportes).

## Instalación y ejecución

Requiere Node.js 18 o posterior.

```powershell
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run db:init
npm run dev
```

Abre `http://localhost:3000`.

En PowerShell de Windows, si `npm` falla por la política de scripts, usa `npm.cmd` (por ejemplo `npm.cmd run dev`).

## Configuración (`.env`)

Si `.env` ya existe, conserva sus valores. Antes de iniciar, configura un valor aleatorio propio para `SESSION_SECRET`.

| Variable | Para qué sirve |
|---|---|
| `SESSION_SECRET` | Secreto de la sesión. Debe ser propio y aleatorio. |
| `DATA_PATH` | Ubicación del archivo de datos (por defecto `db/datos.json`). |
| `DEMO_MOSTRAR_PASSWORD` | Con `1` (o sin definir) el prototipo muestra en pantalla la contraseña temporal y el enlace de recuperación, porque no envía correos reales. Con `0` no se muestran. |
| `BLOQUEO_MIN`, `SESION_MIN`, `TOKEN_MIN` | Valores opcionales para minutos de bloqueo, inactividad de sesión y vigencia del enlace de recuperación. |

Los parámetros del sistema también se pueden cambiar desde la pantalla **Parámetros** (solo administrador). Prioridad: valor guardado por el administrador, luego `.env`, luego el valor por defecto.

## Datos y reinicio

`npm run db:init` **recrea** `db/datos.json` con los datos de ejemplo y las cuentas de prueba, y borra lo que hubiera. Úsalo para repetir las pruebas desde cero. `db/datos.json` y `.env` no se suben a Git.

## Pruebas automáticas

```powershell
npm test
```

## Usuarios de prueba

Credenciales solo para desarrollo local.

| Usuario | Contraseña | Rol | Qué puede hacer |
|---|---|---|---|
| `cmejia` | `Cmejia#2026` | Estudiante (Carlos Andrés Mejía) | Panel del estudiante, consultar sus solicitudes |
| `personal` | `Personal#2026a` | Personal autorizado | Gestionar solicitudes, consulta masiva, reportes |
| `admin` | `Admin#2026a` | Administrador | Todo lo anterior, más cuentas bloqueadas, auditoría y parámetros |

## Datos de ejemplo (Academusoft simulado)

| Quién | Documento | Nombre | Correo | Programa | Situación |
|---|---|---|---|---|---|
| Juan | CC 1.113.456.789 | Juan Pérez Gómez | jperez@unpa.edu.co | Ingeniería de Sistemas | Matrícula pagada, sin cuenta |
| María | CC 1.107.222.333 | María Fernanda Ruiz Cárdenas | mruiz@unpa.edu.co | Administración de Negocios Internacionales | Matrícula pendiente |
| Carlos | CC 1.130.987.654 | Carlos Andrés Mejía | cmejia@unpa.edu.co | Ingeniería de Sistemas | Ya tiene cuenta (`cmejia`) |
| Ana (aspirante) | CC 1.098.111.222 | Ana Lucía Torres Rivas | atorres@correo.com | Cualquiera | Cumple requisitos |
| Luis (aspirante) | CC 1.098.333.444 | Luis Fernando Caicedo Mina | lcaicedo@correo.com | Cualquiera | No cumple (puntaje bajo) |

Para pedir cuenta, los datos escritos (documento, nombre, correo y programa) deben coincidir con los de la tabla.

## Escenarios para probar

| Escenario | Cómo probarlo | Resultado esperado |
|---|---|---|
| Solicitar cuenta (CU_001) | Como Juan, en «Solicitar cuenta» | Se crea la cuenta con contraseña temporal (visible con la demo activa); al entrar debe cambiarla |
| Cuenta no permitida | Como María o Carlos | María: rechazada por matrícula pendiente. Carlos: rechazada porque ya tiene cuenta |
| Datos que no coinciden | Un documento, nombre o correo distinto | Rechazo genérico, sin revelar qué dato falló |
| Login y bloqueo (CU_002) | Fallar la clave de `cmejia` 3 veces | Bloqueo temporal de 15 minutos; el administrador puede desbloquear |
| Recuperar contraseña (CU_003) | Como Carlos, por correo o por documento | Enlace de restablecimiento (visible con la demo activa). `admin` y María no pueden recuperar |
| Solicitud de ingreso (CU_005) | Como Ana con los tres documentos requeridos | Queda «En validación» |
| Documentos incompletos | Como Ana con menos documentos | Queda «Pendiente» y lista lo que falta |
| Rechazo por puntaje | Como Luis con los tres documentos | Queda «Rechazada» |
| Consultar estado (CU_006) | Con el radicado y el documento | Estado e historial |
| Gestionar solicitudes (CU_007) | `personal` o `admin`: aprobar, rechazar o dejar pendiente | Al aprobar se crea el usuario y la contraseña temporal (visible con la demo activa) |
| Cuentas bloqueadas | `admin` | Lista de bloqueos y botón «Desbloquear» |
| Consulta masiva (CU_008) | `personal` o `admin`, con filtros | Resultados paginados |
| Auditoría (CU_011) | Solo `admin` | Bitácora de solo lectura con filtros |
| Parámetros (CU_009) | Solo `admin` | Cambiar intentos, bloqueo, vigencias y sesión; restablecer valores por defecto |
| Reportes (CU_010) | `personal` o `admin` | Reportes por estado, volumen y tiempos, con exportación CSV |

Ana y Luis solo pueden solicitar ingreso mientras no tengan una solicitud «En validación» o «Aprobada».

## Estructura

- `src/services`: lógica de negocio
- `src/controllers` y `src/routes`: acceso web
- `src/views`: pantallas (EJS)
- `src/config`: reglas y mensajes
- `src/repositories/datos.js`: acceso al archivo de datos
- `db/init.js`: inicializa los datos de ejemplo y las cuentas
- `docs`: requisitos y trazabilidad por bloque
- `tests`: pruebas automáticas