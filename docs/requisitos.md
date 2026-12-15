# Requisitos del Bloque 1 – AccessSoft UNPA

**Fuente:** *Especificación de requerimientos AIE-ACADEMUSOFT-UNPA, versión 2.0* (documento DisenoSistemasV2).
El texto de los requisitos y reglas está copiado del documento. Lo marcado como **Decisión** o **PROPUESTO** NO está en el documento y se puede cambiar.

## 1. Alcance del Bloque 1

| Caso de uso | Nombre | Actor | Requisitos |
|---|---|---|---|
| CU_001 | Solicitar creación de cuenta | Estudiante Activo | RF1.1, RF1.2, RF1.3, RF1.4, RF1.5 |
| CU_002 | Iniciar sesión | Estudiante y Administrador | RF2.3, RF2.5 |
| CU_004 | Cerrar sesión | Estudiante / Administrador | RF2.6 |

Además, por ser transversales a estos casos de uso: RF5.3 (bitácora), RF4.2 y RF4.3 (envío de credenciales por correo) y los RNF indicados en la sección 5.

**Bloques siguientes (propuesta):**
- Bloque 2: CU_005 Capturar solicitud de ingreso (aspirante, RF2.1, RF2.2, RF3.1–3.3) y CU_006 Consultar estado de solicitud (RF3.6).
- Bloque 3: CU_003 Recuperar contraseña (RF2.4).
- Bloque 4A: CU_007 Gestionar solicitudes y desbloqueo manual (RN-04): [Requisitos del Bloque 4A](./requisitos-bloque4a.md).
- Bloque 4B: CU_008 Consulta masiva (RF4.6), CU_011 Auditoría (RF5.3): [Requisitos del Bloque 4B](./requisitos-bloque4b.md).
- Bloque 4C: CU_009 Configurar parámetros (RF5.2), CU_010 Reportes (RF5.4): [Requisitos del Bloque 4C](./requisitos-bloque4c.md).

## 2. Reglas de negocio (texto del documento)

**RN-01: Condición del Solicitante (Aspirante vs. Estudiante Activo)**
- Aspirante (En proceso de admisión): usuario registrado en el módulo de Admisiones que aún no cuenta con matrícula pagada o activa. Su solicitud está condicionada a la verificación de sus documentos y estado de admisión.
- Estudiante Activo: usuario con matrícula financiera pagada y estado académico activo en el sistema institucional. Es elegible para la generación automática de credenciales de acceso.

**RN-02: Generación de nombre de usuario**
- Se genera automáticamente a partir del primer nombre y primer apellido, agregando un sufijo numérico en caso de colisión (ejemplo: jperez, jperez2).
- Longitud mínima: 5 caracteres. Máxima: 30. Formato: únicamente letras minúsculas, números y puntos, sin caracteres especiales ni espacios.

**RN-03: Contraseña y contraseña temporal**
- La contraseña inicial es TEMPORAL.
- Vigencia: máximo 72 horas desde su emisión. Pasado ese tiempo expira y el estudiante deberá iniciar el proceso de recuperación de contraseña.
- Cambio obligatorio: en el primer inicio de sesión con la temporal, el sistema obliga a cambiarla por una definitiva antes de permitir el acceso a cualquier funcionalidad.
- Complejidad: toda contraseña debe tener al menos 8 caracteres, con una mayúscula, una minúscula, un número y un carácter especial (!@#$%^&*).

**RN-04: Intentos fallidos y bloqueo temporizado**
- Se registran los intentos fallidos de inicio de sesión consecutivos.
- Umbral: tres (3) contraseñas erróneas consecutivas bloquean la cuenta automáticamente.
- Duración: 15 minutos; luego se desbloquea sola. Si se superan 3 bloqueos en un mismo día, se requiere la intervención del administrador para el desbloqueo manual.

## 3. Requisitos funcionales del bloque (texto del documento)

| ID | Requisito | Categoría |
|---|---|---|
| RF1.1 | El sistema debe proporcionar un formulario o interfaz web para que el estudiante inicie una solicitud de creación de cuenta de usuario. | Esencial |
| RF1.2 | El sistema debe validar que el estudiante tenga la matrícula pagada y su estado activo antes de procesar la solicitud. | Esencial |
| RF1.3 | El sistema debe verificar en Academusoft que el estudiante no posea ya una cuenta activa; si existe, rechazar la solicitud e informar. | Esencial |
| RF1.4 | El sistema debe generar nombre de usuario y contraseña (o permitir definirlos) cumpliendo condiciones de formato, longitud y caracteres permitidos. | Esencial |
| RF1.5 | El sistema debe asignar una contraseña inicial temporal con vigencia de 72 horas, exigiendo de forma obligatoria al estudiante cambiarla por una contraseña definitiva en su primer inicio de sesión. | Esencial |
| RF2.3 | Autenticación de Usuarios Existentes: para estudiantes ya matriculados, el sistema debe solicitar credenciales de acceso (usuario y contraseña) para verificar su identidad antes de procesar cualquier solicitud. | Esencial |
| RF2.5 | Bloqueo por Intentos Fallidos: por seguridad, el sistema debe bloquear temporalmente una cuenta después de un número determinado de intentos fallidos de inicio de sesión. | Esencial |
| RF2.6 | Cierre de Sesión: el sistema debe permitir al estudiante finalizar su sesión de forma segura. | Esencial |
| RF4.2 | Entrega de Credenciales: enviar las credenciales generadas por un medio seguro, preferiblemente al correo registrado. | Esencial |
| RF4.3 | Notificación por correo electrónico: integrarse con el servicio de correo institucional para enviar las notificaciones. En el prototipo se simula (ver D4). | Esencial |
| RF5.3 | Registro de Auditoría (bitácora): registro detallado y no modificable de cada acción importante (solicitudes, validaciones, generación de credenciales, envíos, etc.). | Esencial |

## 4. Casos de uso (flujos del documento)

### CU_001 Solicitar creación de cuenta
- **Precondición:** el usuario debe encontrarse registrado en los sistemas institucionales.
- **Curso normal:** (1) Da clic en «Solicitar cuenta» → muestra el formulario. (2) Diligencia la información → valida matrícula y estado académico. (3) Verifica que no exista una cuenta activa. (4) Registra la solicitud y genera credenciales temporales. (5) Envía confirmación al usuario.
- **Cursos alternos:** matrícula no pagada → mensaje de rechazo. Cuenta activa existente → el sistema informa. Faltan datos obligatorios → solicita completarlos.
- **Postcondición:** la solicitud queda registrada y procesada.

### CU_002 Iniciar sesión
- **Precondición:** el usuario debe tener una cuenta activa.
- **Curso normal:** (1) Selecciona «Iniciar sesión» → muestra el formulario. (2) Ingresa usuario y contraseña → valida credenciales. (3) Permite el acceso al sistema.
- **Cursos alternos:** credenciales incorrectas → mensaje de error. Tras varios intentos fallidos → bloqueo temporal.
- **Postcondición:** el usuario accede al sistema.

### CU_004 Cerrar sesión
- **Precondición:** debe existir una sesión activa.
- **Curso normal:** (1) Selecciona «Cerrar sesión» → finaliza la sesión activa. (2) Redirecciona al inicio.
- **Cursos alternos:** si la sesión expiró previamente, informa al usuario.
- **Postcondición:** la sesión queda cerrada.

## 5. Requisitos no funcionales que aplican al Bloque 1

| ID | Qué exige | Cómo se cumple en el prototipo |
|---|---|---|
| RNF-USA-01 | Completar la solicitud en máximo 5 pasos claros | Inicio → formulario → resultado (3 pasos) |
| RNF-ACC-01 | WCAG 2.1 AA | Contraste, etiquetas visibles, foco visible, `lang="es"`, textos alternativos |
| RNF-CMP-01 | Diseño responsive (escritorio, tableta, móvil) | CSS fluido con media queries. **Ojo:** el paquete Figma asumía solo 1440x1024; en código se hace responsive |
| RNF-SEG-01 | Credenciales cifradas (AES-256 / SHA-256) | Contraseñas con hash bcrypt (con sal): nunca en texto plano |
| RNF-AUD-01 / RF5.3 | Bitácora inalterable | La entidad `bitacora` solo permite agregar registros mediante `agregarBitacora`; no se edita ni se borra |
| RNF-MNT-01 | Arquitectura modular y desacoplada | MVC con capas (config, services, repositories, controllers) |
| RNF-LEG-01 | Habeas Data (Ley 1581 de 2012) | No mostrar datos innecesarios; no mostrar la contraseña completa; no guardar claves en claro |

## 6. Decisiones de implementación (no están en el documento: confírmalas)

- **D1. Roles en el login.** CU_002 lo usan Estudiante y Administrador. La entidad `usuarios` lleva el campo `rol`. En el Bloque 1 el estudiante va al panel; el administrador va a una página «Panel administrativo» marcada para el Bloque 4. Se crea un usuario administrador de ejemplo.
- **D2. «Si se superan 3 bloqueos en un mismo día» (frase literal de RN-04).** «Superar 3» significa más que el valor vigente de `maxBloqueosPorDia`: el siguiente bloqueo del día ya no se libera solo y queda en desbloqueo manual (`bloqueo_manual = 1`). El valor por defecto es 3 y es configurable por el administrador (D4C-8).
- **D3. Nombre de usuario.** Se genera con la **inicial del primer nombre + primer apellido**, sin tildes, en minúsculas (Juan Pérez → `jperez`, como el ejemplo del documento), tomando los datos del registro de `estudiantes_academusoft` en el repositorio JSON (que guarda nombres y apellidos por separado), no del texto del formulario. Si hay colisión: `jperez2`, `jperez3`… Si queda de menos de 5 caracteres, se usa el primer nombre completo + primer apellido y, si aún es corto, se agrega sufijo numérico.
- **D4. Correo.** No hay SMTP real. Cada envío se guarda como registro de la entidad `correos_simulados` en `db/datos.json`, con estado `Enviada` o `Fallida` (el documento pide marcar la notificación como «Fallida» y alertar si el envío falla). Solo en desarrollo ese registro contiene la contraseña temporal en claro, porque es lo que se «entrega».
- **D5. Expiración de sesión.** El documento no da el tiempo: se propone 30 minutos (`SESION_MINUTOS`).
- **D6. Contraseña temporal vencida.** Si alguien ingresa con la temporal después de 72 horas, no entra y ve el mensaje `TEMPORAL_EXPIRADA`. La recuperación completa llega con CU_003 (Bloque 3).
- **D7. Validación de identidad (RF2.2 en el formulario de CU_001).** Se valida que el documento exista en la colección `estudiantes_academusoft`, que el nombre ingresado contenga el primer nombre y el primer apellido registrados como palabras completas y en ese orden, que el correo ingresado coincida con el registrado y que el programa elegido corresponda al almacenado. Las credenciales se envían siempre al correo **registrado**, no al digitado.
- **D8. Orden de validaciones en CU_001:** campos obligatorios → estudiante existe → matrícula pagada y activa (RF1.2) → no tiene cuenta activa (RF1.3) → se crea usuario y contraseña temporal → se registra la solicitud (radicado `SOL-AAAA-NNNN` consecutivo) → se «envía» el correo → se escribe la bitácora.
- **D9. Catálogo de programas.** La colección `programas` se reutilizará en CU_005 como catálogo del programa de interés (RF3.1).
- **D10. Usuario inexistente en el inicio de sesión.** Se devuelve el mismo resultado de credenciales incorrectas que para un usuario existente, sin revelar si la cuenta está registrada. El contador de intentos para usuarios inexistentes se conserva en la sesión y no supera `MAX_INTENTOS_FALLIDOS`.
- **D11. Expiración de sesión por inactividad.** La última actividad se guarda en `ultimaActividad` dentro de la sesión. El valor vigente de `sesionMinutos` determina el tiempo de inactividad y la cookie dura más que ese valor para permitir detectar y avisar que la sesión expiró. Su valor por defecto es 30 minutos y el administrador puede configurarlo (D4C-8).
- **D12. Desbloqueo manual.** El documento no define un caso de uso para el desbloqueo manual de cuentas; queda propuesto para el Bloque 4.
- **D13. Contraseña temporal visible en el prototipo.** Se muestra en la pantalla de solicitud exitosa para facilitar las pruebas, salvo que `DEMO_MOSTRAR_PASSWORD=0` en `.env`. Solo se devuelve en el resultado PRG de una sola vez; se guarda hasheada en `usuarios` y en texto claro únicamente en `correos_simulados` (D4), nunca en solicitudes ni en bitácora. En un sistema real se entrega solo por correo (RF4.2).
- **D14. Inicio público y sesión activa.** El inicio público solo se muestra a usuarios sin sesión. Con sesión activa se redirige al panel correspondiente según el rol; con contraseña temporal pendiente se redirige al cambio obligatorio de contraseña.
- **D33. Contraseña nueva distinta de la actual (PROPUESTO).** La nueva contraseña no puede ser igual a la actual, en el cambio obligatorio y en el restablecimiento; no se guarda historial; RN-03 no lo exige, es una mejora propuesta.

## 7. Modelo de datos en repositorio JSON (Bloque 1)

Los datos se guardan en el archivo local `db/datos.json`, que contiene una colección por entidad. El acceso y las modificaciones se realizan exclusivamente desde `src/repositories/datos.js`; los servicios no leen ni escriben el archivo directamente. El archivo no se sube a Git y se crea con `npm run db:init`.

- `programas`: objetos con `id` y `nombre`. El nombre es único; catálogo compartido con CU_005 (D9, RF3.1).
- `estudiantes_academusoft`: objetos con `id`, `tipo_documento`, `numero_documento`, `primer_nombre`, `segundo_nombre`, `primer_apellido`, `segundo_apellido`, `programa_id`, `correo`, `matricula_pagada` (0/1) y `estado_academico`. `numero_documento` es único; `programa_id` identifica el programa. Simula Academusoft (RF1.2, RF1.3).
- `usuarios`: objetos con `id`, `usuario`, `password_hash`, `rol`, `numero_documento`, `estado`, `debe_cambiar_password`, `password_temporal_vence`, `intentos_fallidos`, `bloqueado_hasta`, `bloqueos_hoy`, `fecha_bloqueos` y `bloqueo_manual`. `usuario` es único; `numero_documento` asocia la cuenta con el estudiante cuando corresponde.
- `solicitudes`: objetos con `id`, `radicado`, `numero_documento`, `estado`, `fecha_solicitud` y `observaciones`. `radicado` es único.
- `correos_simulados`: objetos con `id`, `destinatario`, `asunto`, `cuerpo`, `estado` (`Enviada`/`Fallida`) y `fecha`.
- `bitacora`: objetos con `id`, `fecha`, `evento`, `actor` y `detalle`. Solo se agregan registros mediante `agregarBitacora`; no se editan ni se borran.

**Datos de ejemplo:** Juan Pérez Gómez (CC 1.113.456.789, matrícula pagada, sin cuenta), María Fernanda Ruiz Cárdenas (CC 1.107.222.333, matrícula pendiente), Carlos Andrés Mejía (CC 1.130.987.654, matrícula pagada, con cuenta `cmejia`) y un usuario administrador. Son datos locales de ejemplo, no pantallas con datos quemados.

## 8. Trazabilidad (requisito → dónde se cumple)

| Requisito | Vista | Servicio / archivo |
|---|---|---|
| RF1.1 | solicitar-cuenta | solicitud.controller |
| RF1.2, RN-01 | solicitud-rechazada (motivo matrícula) | academusoft.service, solicitud.service |
| RF1.3 | solicitud-rechazada (motivo cuenta existente) | academusoft.service, solicitud.service |
| RF1.4, RN-02 | solicitud-exitosa | credenciales.service |
| RF1.5, RN-03, D33 | solicitud-exitosa, cambiar-password, password-actualizada | password.service, credenciales.service, auth.service, auth.controller, bitacora.service |
| RF2.3 | iniciar-sesion, panel, panel-administrativo | auth.service, auth.controller, auth.routes |
| RF2.5, RN-04 | iniciar-sesion, cuenta-bloqueada | auth.service, auth.controller, reglas.js |
| RF2.6, CU_004, D11 | inicio (aviso), iniciar-sesion (aviso), encabezado (botón de cierre) | auth.controller, controlarActividad |
| RF4.2, RF4.3 | (sin vista) | correo.service |
| RF5.3 | (sin vista; se consulta en CU_011) | `agregarBitacora` en src/repositories/datos.js |
| D33 | cambiar-password, restablecer-contrasena | password.service, recuperacion.service, credenciales.service |

Requisitos del Bloque 2: [docs/requisitos-bloque2.md](./requisitos-bloque2.md).
Requisitos del Bloque 3: [docs/requisitos-bloque3.md](./requisitos-bloque3.md).
Requisitos del Bloque 4A: [docs/requisitos-bloque4a.md](./requisitos-bloque4a.md).
