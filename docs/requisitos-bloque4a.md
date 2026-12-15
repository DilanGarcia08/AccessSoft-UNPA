# Requisitos del Bloque 4A – AccessSoft UNPA

**Fuente:** *Especificación de requerimientos AIE-ACADEMUSOFT-UNPA, versión 2.0* (documento DisenoSistemasV2).
El texto de CU, RF y RN está copiado del documento. Lo marcado **Decisión** o **PROPUESTO** NO está en el documento y se puede cambiar.
Las decisiones de este bloque usan el prefijo **D4A-** para no chocar con la numeración de los bloques anteriores.

## 1. Alcance del Bloque 4A

| Caso de uso | Nombre | Actor | Requisitos |
|---|---|---|---|
| CU_007 | Gestionar solicitudes | Personal Autorizado (Registro Académico y Personal de Sistemas) | RF5.5 |
| (parte de CU_007) | Creación de credenciales y perfil al aprobar | Sistema | RF3.4, RF3.5 |
| (transversal) | Notificación de la decisión y entrega de credenciales | Sistema | RF4.1, RF4.2, RF4.3 |
| (transversal) | Acceso restringido con niveles de permiso | Sistema | RF5.1 |
| (RN-04) | Desbloqueo manual de cuentas | Administrador | RN-04 (el documento no lo describe como caso de uso) |

Fuera de este bloque (4B y 4C): CU_011 Auditoría, CU_008 Consulta masiva, CU_009 Configurar parámetros y CU_010 Reportes.

## 2. Requisitos y reglas (texto del documento)

| ID | Requisito | Categoría |
|---|---|---|
| RF5.5 | Gestión de Solicitudes: el sistema debe permitir al personal autorizado revisar, aprobar o rechazar solicitudes que requieran intervención manual, con campos para registrar observaciones. | Esencial |
| RF3.4 | Generación Automática de Credenciales: una vez validada la identidad y la solicitud, el sistema debe generar automáticamente las credenciales de acceso (nombre de usuario y una contraseña temporal segura) para el nuevo estudiante. | Esencial |
| RF3.5 | Creación de Perfil de Usuario: el sistema debe crear automáticamente un perfil de usuario para el estudiante en Academusoft, asignándole los roles y permisos correspondientes a su estatus académico. | Esencial |
| RF4.1 | Notificación en Tiempo Real: el sistema debe enviar una notificación en tiempo real al estudiante, confirmando la recepción y el estado de su solicitud a través de los canales configurados. | Esencial |
| RF4.2 | Entrega de Credenciales: el sistema debe enviar las credenciales de acceso generadas al estudiante por un medio seguro, preferiblemente a su correo electrónico institucional o personal registrado. | Esencial |
| RF4.3 | Notificación por Correo Electrónico: el sistema debe integrarse con el servicio de correo electrónico institucional para enviar todas las notificaciones de forma automatizada. (En el prototipo se simula, ver D4.) | Esencial |
| RF5.1 | Autenticación de Administradores: el sistema debe contar con un acceso restringido y seguro para el personal administrativo (Registro, Sistemas) con diferentes niveles de permiso. | Esencial |
| RF5.3 | Registro de Auditoría (Logs): registro detallado y no modificable (bitácora) de cada acción importante. | Esencial |

**RN-04 (texto del documento):** «Si se superan 3 bloqueos en un mismo día, se requiere la intervención del administrador para el desbloqueo manual.»
También aplican RN-02 (nombre de usuario) y RN-03 (contraseña temporal de 72 horas con cambio obligatorio y complejidad), ya implementadas.

## 3. Caso de uso (flujo del documento)

### CU_007 Gestionar solicitudes
- **Descripción:** permite al personal autorizado de la Oficina de Sistemas y del Registro Académico revisar detalladamente las solicitudes recibidas, realizar validaciones manuales cuando sea necesario, aprobar, rechazar o solicitar información adicional, registrando las observaciones correspondientes para mantener la trazabilidad completa del proceso.
- **Precondición:** deben existir solicitudes pendientes.
- **Curso normal:** (1) Selecciona una solicitud → muestra la información registrada. (2) Revisa y analiza los datos de la solicitud. (3) Registra la decisión (aprueba o rechaza) y adjunta las observaciones institucionales → actualiza el estado de la solicitud y desencadena la notificación del resultado al usuario.
- **Cursos alternos:** si la información es insuficiente, deja la solicitud pendiente.
- **Postcondición:** la solicitud queda gestionada.

## 4. Decisiones de implementación (no están en el documento: confírmalas)

- **D4A-1. Roles y niveles de permiso (RF5.1).** Se agrega el rol `personal` (Registro Académico y Oficina de Sistemas unificados en un solo rol para el prototipo). Niveles: `personal` gestiona solicitudes; `administrador` hace lo mismo y además desbloquea cuentas. Un estudiante no entra a ninguna pantalla de gestión (acceso denegado).
- **D4A-2. Bandeja.** Solo se gestionan solicitudes de tipo `Ingreso` (las de tipo `Cuenta` quedan aprobadas automáticamente por RN-01). La lista se filtra por estado (En validación, Pendiente, Aprobada, Rechazada, Todas), por defecto **En validación**, con las más antiguas primero. Los filtros avanzados son CU_008 (4B).
- **D4A-3. Qué se puede decidir.** Solo las solicitudes **En validación**. Las que están Pendiente, Aprobada o Rechazada se ven pero no se vuelven a decidir. Si el aspirante debe completar documentos, envía una nueva solicitud (D22). Una segunda decisión sobre la misma solicitud devuelve «ya gestionada».
- **D4A-4. Observaciones.** Obligatorias al rechazar y al dejar pendiente (máximo 500 caracteres, PROPUESTO); opcionales al aprobar. Se guardan en el historial de la solicitud con el actor, y **no** se copian a la bitácora (pueden contener datos personales).
- **D4A-5. Aprobar (RF3.4, RF3.5, RN-02, RN-03).** Se crea el perfil en `estudiantes` con los datos del aspirante (estado académico `Admitido`, matrícula sin pagar, programa = programa de interés), se genera el usuario y la contraseña temporal con `credenciales.service` (72 horas, cambio obligatorio, rol `estudiante`), se guarda solo el hash y se envía el correo con las credenciales al **correo registrado** del aspirante. Con `DEMO_MOSTRAR_PASSWORD=1`, la pantalla de resultado muestra el usuario y la contraseña temporal una sola vez (D13). Si el documento ya tiene una cuenta, no se aprueba. Se valida todo primero y se escribe al final.
- **D4A-6. Rechazar o dejar pendiente.** No se crea usuario ni perfil. Se cambia el estado, se agrega la entrada al historial y se notifica al aspirante por correo simulado (RF4.1) con el estado y las observaciones.
- **D4A-7. Correo.** Si el envío falla, la decisión se mantiene y la pantalla avisa al personal que no se pudo notificar (mismo comportamiento que CU_001).
- **D4A-8. Bitácora (RF5.3).** Eventos: `SOLICITUD_INGRESO_APROBADA`, `SOLICITUD_INGRESO_RECHAZADA`, `SOLICITUD_INGRESO_PENDIENTE`, `PERFIL_ESTUDIANTE_CREADO`, `CREDENCIALES_GENERADAS`, `ACCESO_DENEGADO` y `CUENTA_DESBLOQUEADA`. Actor = usuario del personal. Detalle = radicado o usuario, nunca observaciones ni contraseñas.
- **D4A-9. Desbloqueo manual (PROPUESTO, resuelve D12).** Solo el administrador. Una pantalla «Cuentas bloqueadas» lista las cuentas con bloqueo manual o con bloqueo temporal vigente. Al desbloquear se limpia el bloqueo, `intentos_fallidos` y `bloqueos_hoy` (así empieza de nuevo el día) y se envía un correo simulado de aviso. Una cuenta sin bloqueo no se puede «desbloquear».
- **D4A-10. Panel.** `/panel-administrativo` lo usan `personal` y `administrador` y muestra tarjetas según el rol: «Gestionar solicitudes» (ambos), «Cuentas bloqueadas» (solo administrador). «Auditoría» y «Consulta masiva» llevan a la pantalla de espera `pendienteBloque('4B')`, y «Parámetros» y «Reportes» a `pendienteBloque('4C')`.
- **D4A-11. Login del personal.** Entra por CU_002 como cualquier usuario y va a `/panel-administrativo`. No usa CU_003 (recuperación), igual que el administrador: el documento define esa recuperación solo para el estudiante.
- **D4A-12. Defensa en los servicios.** Cada servicio recibe el actor `{ usuario, rol }` y rechaza el rol que no corresponde (`sin_permiso`), además del middleware de rutas. Así RF5.1 no depende solo de las pantallas.
- **D4A-13. Navegación de retorno (PROPUESTO).** Todas las pantallas de gestión tienen un botón para volver al panel o a la lista anterior.

## 5. Modelo de datos (adiciones)

- `usuarios`: nuevo valor de `rol`: `personal`.
- `estudiantes`: un registro nuevo por cada aspirante aprobado (estado académico `Admitido`).
- `solicitudes`: las entradas de `historial` llevan además `actor`.

**Datos de ejemplo PROPUESTOS:** usuario `personal`, rol personal, contraseña `Personal#2026a`, sin cambio obligatorio (se crea en `db/init.js`, solo en el README, nunca en las vistas).

## 6. Mensajes nuevos (PROPUESTOS, van en `src/config/mensajes.js`)

| Clave | Texto |
|---|---|
| SOLICITUD_APROBADA_OK | Solicitud aprobada. Se creó el perfil del estudiante y se enviaron las credenciales temporales al correo registrado. |
| SOLICITUD_RECHAZADA_OK | Solicitud rechazada. Se notificó al aspirante. |
| SOLICITUD_PENDIENTE_OK | La solicitud quedó pendiente. Se notificó al aspirante la información adicional requerida. |
| OBSERVACION_OBLIGATORIA | Escribe las observaciones para rechazar la solicitud o dejarla pendiente. |
| OBSERVACION_LARGA | Las observaciones no pueden superar los 500 caracteres. |
| SOLICITUD_YA_GESTIONADA | Esta solicitud ya fue gestionada y no admite más cambios. |
| SIN_SOLICITUDES_GESTION | No hay solicitudes en este estado. |
| CORREO_DECISION_FALLIDO | La decisión se registró, pero no pudimos enviar el correo al aspirante. |
| ACCESO_DENEGADO | No tienes permisos para acceder a esta sección. (Reutiliza el mensaje equivalente si ya existe.) |
| CUENTA_DESBLOQUEADA | La cuenta fue desbloqueada correctamente. |
| SIN_CUENTAS_BLOQUEADAS | No hay cuentas bloqueadas en este momento. |

Los textos de los correos (asunto y cuerpo de cada decisión y del aviso de desbloqueo) también van en `mensajes.js` como funciones.

## 7. Trazabilidad

| Requisito | Ruta | Vista | Controlador / servicio |
|---|---|---|---|
| RF5.5 (lista y filtro) | `GET /gestion-solicitudes?estado=` | `gestion-solicitudes.ejs` | `gestion-solicitudes.controller.js`, `gestion-solicitudes.service.js` |
| RF5.5 (detalle) | `GET /gestion-solicitudes/:radicado` | `detalle-solicitud.ejs` | `gestion-solicitudes.controller.js`, `gestion-solicitudes.service.js` |
| RF5.5 (decisión) | `POST /gestion-solicitudes/:radicado/decision` | `detalle-solicitud.ejs`, `resultado-gestion.ejs` | `gestion-solicitudes.controller.js`, `gestion-solicitudes.service.js` |
| RF3.4, RF3.5 | `GET /gestion-solicitudes/:radicado/resultado` | `resultado-gestion.ejs` | `gestion-solicitudes.controller.js`, `gestion-solicitudes.service.js`, `credenciales.service.js` |
| RF4.1, RF4.2, RF4.3 | Correo simulado tras la decisión | — | `gestion-solicitudes.service.js`, `correo.service.js` |
| RF5.1 | `GET /panel-administrativo`, rutas de gestión | `panel-administrativo.ejs`, `acceso-denegado.ejs` | `sesion.middleware.js`, `auth.controller.js` |
| RN-04 (desbloqueo) | `GET /cuentas-bloqueadas`, `POST /cuentas-bloqueadas/desbloquear` | `cuentas-bloqueadas.ejs` | `cuentas.controller.js`, `cuentas.service.js` |
| D4A-10 (espera 4B y 4C) | `GET /espera-bloque/4B`, `GET /espera-bloque/4C` | `espera-bloque.ejs` | `gestion-solicitudes.controller.js` |
| RF5.3 | Registro de decisiones y desbloqueos; consulta en CU_011 (4B) | — | servicios del Bloque 4A, `bitacora.service.js` |
