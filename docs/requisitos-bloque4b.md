# Requisitos del Bloque 4B – AccessSoft UNPA

**Fuente:** *Especificación de requerimientos AIE-ACADEMUSOFT-UNPA, versión 2.0* (documento DisenoSistemasV2).
El texto de CU, RF y RNF está copiado del documento. Lo marcado **Decisión** o **PROPUESTO** NO está en el documento y se puede cambiar.
Las decisiones de este bloque usan el prefijo **D4B-** para no chocar con las de los bloques anteriores.

## 1. Alcance del Bloque 4B

| Caso de uso | Nombre | Actor | Requisitos |
|---|---|---|---|
| CU_011 | Consultar auditoría y trazabilidad | Administrador | RF5.3, RNF-AUD-01 |
| CU_008 | Consulta masiva de solicitudes | Personal Autorizado (Registro Académico y Personal de Sistemas) | RF4.6 |

Fuera de este bloque (4C): CU_009 Configurar parámetros y CU_010 Reportes gerenciales (aquí está la exportación).

## 2. Requisitos y reglas (texto del documento)

| ID | Requisito | Categoría |
|---|---|---|
| RF5.3 | Registro de Auditoría (Logs): el sistema debe generar un registro detallado y no modificable (bitácora) de cada acción importante (solicitudes, validaciones, generación de credenciales, envíos, etc.) para garantizar la trazabilidad y seguridad del proceso. | Esencial |
| RF4.6 | Consulta Masiva de Estado: el personal de la Oficina de Sistemas y de Registro Académico debe poder consultar el estado de las solicitudes de ingreso de manera agregada y filtrar por diferentes criterios. | Opcional |
| RNF-AUD-01 | Bitácora de Auditoría Inalterable: el sistema debe registrar todas las actividades e interacciones críticas en registros (logs) de auditoría no modificables para garantizar trazabilidad legal e institucional. | No funcional |
| RNF-LEG-01 | Protección de Datos Personales: el sistema debe cumplir con la legislación colombiana vigente de protección de datos personales (Ley 1581 de 2012 / Habeas Data). | No funcional |

También aplican RF5.1 (niveles de permiso, Bloque 4A) y RNF-ACC-01 (WCAG 2.1 AA).

## 3. Casos de uso (texto del documento)

### CU_011 Consultar auditoría y trazabilidad
- **Actores:** Administrador. **Tipo:** Administrativo. **Referencias cruzadas:** RF5.3.
- **Descripción:** permite al administrador y personal autorizado consultar el registro completo y detallado de todas las acciones realizadas en el sistema (solicitudes, validaciones, generación de credenciales, cambios de estado, notificaciones, accesos, etc.), con el fin de cumplir con los requisitos de auditoría interna, control de seguridad y cumplimiento normativo de protección de datos.
- **Precondición:** el administrador debe encontrarse autenticado.
- **Curso normal:** (1) Accede al módulo de auditoría → muestra filtros de búsqueda. (2) Define criterios de consulta. (3) Ejecuta la búsqueda → recupera los registros y presenta los resultados.
- **Cursos alternos:** si no existen registros, muestra mensaje informativo. Si no posee permisos suficientes, deniega el acceso.
- **Postcondición:** la información de auditoría queda disponible para consulta.

### CU_008 Consulta masiva de solicitudes
- **Actores:** Personal Autorizado (Registro Académico y Personal de Sistemas). **Tipo:** Administrativo. **Referencias cruzadas:** RF4.6.
- **Descripción:** permite al personal autorizado (Oficina de Sistemas y Registro Académico) realizar consultas avanzadas y masivas de todas las solicitudes registradas en el sistema, aplicando múltiples filtros (por fecha, estado, programa, estudiante, etc.) con el objetivo de generar seguimiento operativo y reportes de gestión.
- **Precondición:** el usuario debe tener permisos autorizados.
- **Curso normal:** (1) Accede al módulo de consultas → muestra filtros disponibles. (2) Define criterios de búsqueda. (3) Ejecuta la consulta → presenta los resultados.
- **Cursos alternos:** si no existen resultados, informa la novedad.
- **Postcondición:** se muestran las solicitudes consultadas.

## 4. Inconsistencias del documento (para tenerlas a la mano en la sustentación)

1. **CU_011, quién consulta:** la tabla dice Actor = *Administrador* y la precondición dice «el administrador debe encontrarse autenticado», pero la descripción dice «administrador y personal autorizado». Se resuelve con D4B-1.
2. **RF4.6 vs CU_008, qué solicitudes:** RF4.6 habla de «solicitudes de ingreso» y CU_008 de «todas las solicitudes registradas». Se resuelve con D4B-3.
3. **CU_008 menciona «reportes de gestión»,** pero los reportes y su exportación son de CU_010 (4C). CU_008 solo consulta y muestra.
4. **RF4.6 es Opcional** en el documento. Se implementa igual porque ya hay datos y pantallas para reutilizar.

## 5. Decisiones de implementación (no están en el documento: confírmalas)

- **D4B-1. Quién consulta la auditoría (PROPUESTO).** Solo el administrador, porque la tabla de CU_011 y su precondición lo dicen y la bitácora contiene actividad de todo el personal. El personal y el estudiante reciben acceso denegado (curso alterno de CU_011) y queda `ACCESO_DENEGADO` en la bitácora, sin datos personales. Si el equipo decide que el personal también puede, se cambia el rol permitido en `auditoria.service` y en la ruta.
- **D4B-2. Quién usa la consulta masiva.** Personal y administrador (RF5.1, D4A-1). El estudiante recibe acceso denegado. Los servicios validan el rol además de las rutas (D4A-12).
- **D4B-3. Qué solicitudes incluye la consulta masiva (PROPUESTO).** Las dos clases: `Ingreso` y `Cuenta`, con un filtro «Tipo» (por defecto, todas). Así se cubre el texto de CU_008 («todas») sin perder el foco de RF4.6.
- **D4B-4. Filtros de la consulta masiva.** Fecha desde y hasta (ambas inclusive), estado (los existentes en el sistema), tipo, programa (desplegable del catálogo) y «Estudiante» (texto que busca en nombre o en número de documento; ignora tildes, mayúsculas, y puntos y espacios en el documento, igual que CU_003). Los filtros se combinan con «y». Un filtro vacío no filtra.
- **D4B-5. Orden y paginación (PROPUESTO).** Más reciente primero. La consulta masiva muestra 10 por página y la auditoría 20, definidos en `reglas.js`. Una página inválida va a la primera y una página mayor al total va a la última. Se muestra el total de resultados.
- **D4B-6. Filtros de la auditoría.** Fecha desde y hasta (inclusive), evento (desplegable con los eventos que existen en la bitácora), actor (texto que contiene) y texto del detalle (contiene, sin tildes ni mayúsculas). Si «desde» es posterior a «hasta», o una fecha tiene formato inválido, se muestra `FECHAS_INVALIDAS` y no se consulta.
- **D4B-7. Auditar la consulta (PROPUESTO).** Consultar la bitácora deja el evento `AUDITORIA_CONSULTADA` (actor = administrador, detalle = `consulta`, sin los filtros usados), registrado **después** de leer, para que no aparezca en su propio resultado. La consulta masiva no deja evento (solo lee solicitudes; el acceso denegado sí se registra).
- **D4B-8. Solo lectura (RF5.3, RNF-AUD-01).** El repositorio agrega una función de lectura de la bitácora que devuelve una copia. No se agrega ninguna función para editar ni borrar registros, y una prueba verifica que el repositorio no las expone.
- **D4B-9. Qué se muestra.** Auditoría: fecha y hora, evento, actor y detalle. Consulta masiva: radicado, fecha, tipo, nombre, documento, programa y estado. Nunca se muestran hashes, contraseñas, tokens, correos ni observaciones (RNF-LEG-01).
- **D4B-10. Enlace al detalle.** Las solicitudes de tipo `Ingreso` llevan un enlace «Ver detalle» a la pantalla de CU_007 (`/gestion-solicitudes/:radicado`), que ya valida el rol. Las de tipo `Cuenta` no tienen enlace porque no son gestionables (D4A-2).
- **D4B-11. Sin exportación.** CU_008 y CU_011 no piden exportar. La exportación aparece en CU_010 y queda para 4C.
- **D4B-12. Pantallas de espera.** Al terminar este bloque, las tarjetas «Auditoría» y «Consulta masiva» del panel dejan de usar `pendienteBloque('4B')`. «Parámetros» y «Reportes» siguen en `pendienteBloque('4C')`. Todas las pantallas llevan el botón de volver (D4A-13).

## 6. Modelo de datos (adiciones)

Sin tablas nuevas. Se agrega una función de lectura de la bitácora en `src/repositories/datos.js` (D4B-8). Los archivos de datos antiguos siguen funcionando.

## 7. Mensajes nuevos (PROPUESTOS, van en `src/config/mensajes.js`)

| Clave | Texto |
|---|---|
| SIN_REGISTROS_AUDITORIA | No se encontraron registros de auditoría con los criterios indicados. |
| SIN_RESULTADOS_CONSULTA | No se encontraron solicitudes con los criterios indicados. |
| FECHAS_INVALIDAS | Revisa las fechas: deben tener un formato válido y la fecha inicial no puede ser posterior a la final. |
| FILTRO_INVALIDO | Alguno de los filtros no es válido. Revisa los criterios e inténtalo de nuevo. |
| ACCESO_DENEGADO | (ya existe, se reutiliza) |

Los textos de etiquetas y ayudas de los formularios de filtro van en las vistas o en `mensajes.js`, marcados PROPUESTO.

## 8. Trazabilidad

| Requisito | Ruta | Vista | Controlador / servicio / archivo |
|---|---|---|---|
| CU_011 / RF5.3 (consulta de solo lectura) | `GET /auditoria` | `pages/auditoria.ejs`, `partials/paginacion.ejs`, `partials/volver.ejs` | `routes/auditoria.routes.js`, `controllers/auditoria.controller.js`, `services/auditoria.service.js`, `controllers/paginacion.util.js` |
| CU_011 curso alterno (sin permisos) | `GET /auditoria` | `pages/acceso-denegado.ejs` | `middlewares/sesion.middleware.js`, `routes/auditoria.routes.js` |
| RNF-AUD-01 (bitácora inalterable) | — | — | `repositories/datos.js` (lectura mediante `listarBitacora` y escritura mediante `agregarBitacora`) |
| CU_008 / RF4.6 (consulta masiva) | `GET /consulta-solicitudes` | `pages/consulta-solicitudes.ejs`, `partials/paginacion.ejs`, `partials/volver.ejs` | `routes/consulta-masiva.routes.js`, `controllers/consulta-solicitudes.controller.js`, `controllers/consulta-solicitudes.util.js`, `services/consulta-solicitudes.service.js`, `controllers/paginacion.util.js` |
| CU_008 (detalle de una solicitud de ingreso) | `GET /gestion-solicitudes/:radicado?origen=consulta` | `pages/detalle-solicitud.ejs` | `routes/gestion-solicitudes.routes.js`, `controllers/gestion-solicitudes.controller.js`, `services/gestion-solicitudes.service.js` |
| RF5.1 (acceso por rol) | `GET /auditoria`, `GET /consulta-solicitudes` | `pages/acceso-denegado.ejs`, `pages/panel-administrativo.ejs` | `middlewares/sesion.middleware.js`, rutas del bloque, `controllers/auth.controller.js` |
