# Requisitos del Bloque 4C – AccessSoft UNPA

**Fuente:** *Especificación de requerimientos AIE-ACADEMUSOFT-UNPA, versión 2.0* (documento DisenoSistemasV2).
El texto de CU, RF, RN y tarjetas CRC está copiado del documento. Lo marcado **Decisión** o **PROPUESTO** NO está en el documento y se puede cambiar.
Las decisiones de este bloque usan el prefijo **D4C-**.

## 1. Alcance del Bloque 4C

Los dos casos de uso son **Opcionales** en el documento (RF5.2 y RF5.4). Se hacen en este orden, cada uno con su lógica y sus pantallas:

| Parte | Caso de uso | Actor | Requisitos |
|---|---|---|---|
| 9A (lógica) y 9B (pantallas) | CU_009 Configurar parámetros | Administrador | RF5.2 |
| 9C (lógica) y 9D (pantallas) | CU_010 Generar reportes gerenciales | Administrador / Personal Autorizado | RF5.4 |

## 2. Requisitos y reglas (texto del documento)

| ID | Requisito | Categoría |
|---|---|---|
| RF5.2 | Configuración de Parámetros: el sistema debe permitir a los administradores configurar parámetros del proceso de solicitud, como los tiempos de expiración de la contraseña temporal o los requisitos de validación de identidad. | Opcional |
| RF5.4 | Reportes Gerenciales: el sistema debe generar reportes sobre el flujo del proceso (solicitudes recibidas, aprobadas, rechazadas, tiempos de respuesta, etc.) para la toma de decisiones. | Opcional |

**Reglas que hoy están fijas en `reglas.js` y que CU_009 vuelve configurables:**
- **RN-03:** «La contraseña temporal tendrá una validez máxima de 72 horas a partir de su emisión.»
- **RN-04:** «Tras ingresar la contraseña de forma errónea tres (3) veces consecutivas, la cuenta quedará bloqueada automáticamente.» «El bloqueo temporal tendrá una duración de 15 minutos.» «Si se superan 3 bloqueos en un mismo día, se requerirá la intervención del administrador para el desbloqueo manual.»
- **RF2.6 / D11:** cierre de sesión por inactividad.

**Tarjeta CRC «ParametroConfiguracion» (texto del documento):** definir tiempos de expiración de contraseña temporal (colabora con Credenciales); configurar umbral de intentos fallidos (colabora con SistemaAutenticacion); establecer requisitos de validación de identidad (colabora con ValidadorIdentidad); guardar y actualizar reglas de negocio; permitir modificación de parámetros por el administrador; validar que los valores configurados sean correctos.

**Tarjeta CRC «Reporte» (texto del documento):** generar reportes de solicitudes recibidas; calcular tiempos promedio de respuesta; calcular tasas de aprobación y rechazo; permitir exportación de reportes; aplicar filtros por fecha, estado y programa; presentar indicadores de desempeño.

## 3. Casos de uso (texto del documento)

### CU_009 Configurar parámetros
- **Actores:** Administrador. **Tipo:** Administrativo. **Referencias cruzadas:** RF5.2.
- **Descripción:** permite al administrador del sistema definir, modificar y guardar los parámetros de configuración del proceso de solicitudes, tales como tiempos de expiración de contraseñas temporales, umbrales de intentos fallidos, requisitos de validación y reglas de negocio, garantizando flexibilidad y adaptabilidad del sistema a las necesidades institucionales.
- **Precondición:** el administrador debe haber iniciado sesión.
- **Curso normal:** (1) Accede al módulo de configuración → muestra parámetros configurables. (2) Modifica los valores requeridos. (3) Guarda los cambios → valida y actualiza la configuración.
- **Cursos alternos:** si un valor es inválido, solicita corrección.
- **Postcondición:** la configuración queda actualizada.

### CU_010 Generar reportes gerenciales
- **Actores:** Administrador / Personal Autorizado. **Tipo:** Administrativo. **Referencias cruzadas:** RF5.4.
- **Descripción:** permite al administrador y directivos generar reportes estadísticos y analíticos sobre el comportamiento del proceso de solicitudes de acceso, incluyendo volumen de solicitudes por período, tiempos promedio de respuesta, tasa de aprobación/rechazo y otros indicadores de desempeño para apoyar la toma de decisiones estratégicas.
- **Precondición:** deben existir registros en el sistema.
- **Curso normal:** (1) Selecciona el tipo de reporte → solicita parámetros y filtros. (2) Define los criterios. (3) Ejecuta la generación → genera el reporte solicitado. (4) El sistema permite exportarlo.
- **Cursos alternos:** si no existen datos, informa al usuario.
- **Postcondición:** el reporte queda generado.

## 4. Observaciones sobre el documento (para la sustentación)

1. **CU_010, quién:** la tabla dice «Administrador / Personal Autorizado» y la descripción dice «administrador y directivos». «Directivos» no es un rol del sistema. Se resuelve con D4C-12. Si prefieres, ajusta la descripción a «administrador y personal autorizado», como hiciste con CU_011.
2. **CU_009 habla de «requisitos de validación de identidad» y «reglas de negocio»,** sin decir cuáles. Se resuelve con D4C-2 (parámetros numéricos) y D4C-9 (lo que queda fijo).
3. **«Exportar»** solo aparece en CU_010. Se implementa allí (D4C-14).

## 5. Decisiones de implementación: CU_009 Configurar parámetros

- **D4C-1. Quién (RF5.1).** Solo el administrador. El personal y el estudiante reciben acceso denegado (`ACCESO_DENEGADO`, con bitácora). El servicio valida el rol además de la ruta (D4A-12).
- **D4C-2. Parámetros configurables (PROPUESTO: el documento no los enumera).** Todos son números enteros con rango válido. Los valores por defecto son los del documento.

| Clave | Parámetro | Defecto | Rango | Origen |
|---|---|---|---|---|
| vigenciaTemporalHoras | Vigencia de la contraseña temporal (horas) | 72 | 1 a 168 | RN-03 |
| maxIntentosFallidos | Intentos fallidos antes del bloqueo | 3 | 1 a 10 | RN-04 |
| bloqueoMinutos | Duración del bloqueo temporal (minutos) | 15 | 1 a 1440 | RN-04 |
| maxBloqueosPorDia | Bloqueos permitidos por día antes del bloqueo manual («superar» = más de este número, D2) | 3 | 1 a 10 | RN-04 |
| sesionMinutos | Inactividad antes de cerrar la sesión (minutos) | 30 | 5 a 240 | RF2.6, D11 |
| tokenRecuperacionMinutos | Vigencia del enlace de recuperación (minutos) | 30 | 5 a 1440 | D26 a D32 (Bloque 3) |

- **D4C-3. De dónde sale cada valor.** Orden de prioridad: (1) el valor guardado por el administrador, (2) la variable del `.env` si existe (`BLOQUEO_MIN`, `SESION_MIN`, `TOKEN_MIN`), (3) el valor por defecto de `reglas.js`. `reglas.js` sigue siendo la fuente de los valores por defecto y de los rangos.
- **D4C-4. Cuándo se aplican.** De inmediato, a las operaciones **nuevas**. No cambian lo ya emitido: una contraseña temporal ya enviada conserva su vencimiento, un bloqueo vigente conserva su hora de fin y los enlaces de recuperación ya enviados conservan su vigencia. La inactividad de sesión se evalúa en cada petición, así que aplica a todos desde la siguiente.
- **D4C-5. Validación (curso alterno de CU_009).** Cada valor debe ser un entero dentro de su rango. Si alguno es inválido o está vacío, no se guarda **nada** (todo o nada), se muestra el error junto a cada campo y se conservan los valores escritos. Guardar sin cambios no registra evento.
- **D4C-6. Restablecer valores por defecto (PROPUESTO).** Un botón que vuelve todos los parámetros a los valores por defecto de `reglas.js`, con una pantalla de confirmación dentro de la propia página (sin ventanas emergentes).
- **D4C-7. Bitácora (RF5.3).** Eventos `PARAMETROS_ACTUALIZADOS` y `PARAMETROS_RESTABLECIDOS`. Actor = administrador. Detalle = clave y valor anterior y nuevo de cada parámetro que cambió (son números, no datos personales).
- **D4C-8. Almacenamiento y consumo.** Sección `parametros` en `db/datos.json`, que si no existe se trata como vacía. Los servicios que hoy leen constantes de `reglas.js` (inicio de sesión, contraseña temporal, recuperación y expiración de sesión) pasan a leer el valor vigente en cada operación, no al arrancar. Los mensajes que incluyen estos números («Intento 1 de 3», «si se superan 3 bloqueos», «15 minutos», «72 horas») se arman con el valor vigente.
- **D4C-9. Lo que queda fijo (RN-02, RN-03).** El formato del nombre de usuario (RN-02) y la complejidad de la contraseña (RN-03: 8 caracteres, mayúscula, minúscula, número y especial) no se configuran: la pantalla en vivo, el servidor y las pruebas dependen de ellos. Los «requisitos de validación de identidad» de RF5.2 (documento, correo, programa y nombre, D7) tampoco se configuran en el prototipo. Queda anotado como alcance reducido y se puede ampliar.
- **D4C-10. Pantalla.** `/parametros`, solo administrador: formulario con los seis parámetros (etiqueta, unidad, texto de ayuda con el rango y el valor por defecto), botones «Guardar cambios», «Restablecer valores por defecto» y «Cancelar» (vuelve al panel), y el aviso de que los cambios aplican a las operaciones nuevas (D4C-4). Resultado con PRG.

## 6. Decisiones de implementación: CU_010 Reportes gerenciales

- **D4C-11. Precondición del documento.** «Deben existir registros en el sistema.» Si no hay solicitudes, se informa y no se genera ni se exporta nada (curso alterno).
- **D4C-12. Quién (PROPUESTO).** Administrador y personal (RF5.1, D4A-1), como dice la tabla de actores. Los «directivos» de la descripción no son un rol del prototipo. El estudiante recibe acceso denegado.
- **D4C-13. Tipos de reporte (PROPUESTO, a partir de RF5.4, CU_010 y la tarjeta Reporte).** El actor primero elige el tipo y luego define los criterios:
  1. **Solicitudes por estado:** recibidas, y cuántas hay En validación, Pendiente, Aprobada y Rechazada, con **tasa de aprobación** y **tasa de rechazo** sobre las ya decididas (aprobadas más rechazadas), y un desglose por programa.
  2. **Volumen por período:** cantidad de solicitudes recibidas agrupadas por día o por mes (a elegir).
  3. **Tiempos de respuesta:** tiempo promedio, mínimo y máximo entre la fecha de la solicitud y su decisión final (Aprobada o Rechazada), solo para solicitudes de tipo Ingreso ya decididas (las de tipo Cuenta se aprueban automáticamente por RN-01).
  Filtros comunes (tarjeta Reporte): fecha desde y hasta (inclusive), programa y tipo de solicitud (Todas, Ingreso, Cuenta). Las fechas inválidas se rechazan igual que en CU_008.
- **D4C-14. Exportación (CU_010: «permite exportarlo»).** Un botón «Exportar CSV» después de generar el reporte, con exactamente lo que se ve en pantalla, en UTF-8 con BOM para que Excel respete las tildes. El separador es `;` y los decimales usan coma, por compatibilidad con Excel en español. Por seguridad, cualquier celda de texto que empiece por `=`, `+`, `-` o `@` se antepone con un apóstrofe (evita inyección de fórmulas en Excel). Los reportes son agregados: no llevan nombres, documentos ni correos (RNF-LEG-01).
- **D4C-15. Sin datos.** Si los filtros no dejan ninguna solicitud, mensaje informativo (`SIN_DATOS_REPORTE`, `role="status"`), sin tablas y sin botón de exportar, conservando los filtros escritos y con «Limpiar filtros».
- **D4C-16. Bitácora (RF5.3).** `REPORTE_GENERADO` (detalle = tipo de reporte) y `REPORTE_EXPORTADO` (detalle = tipo y formato `CSV`). Sin los filtros ni datos personales.
- **D4C-17. Pantallas.** `/reportes` (selector de tipo y filtros, GET), resultado en la misma ruta con los criterios en la URL, y `/reportes/exportar` (GET, descarga el CSV con `Content-Disposition: attachment`). Botón «Volver al panel» en todas (D4A-13). Con esto «Parámetros» y «Reportes» del panel dejan de apuntar a la pantalla de espera `pendienteBloque('4C')`.

## 7. Modelo de datos (adiciones)

- Sección `parametros` en `datos.json` (objeto con las seis claves; las ausentes toman el valor por defecto).
- Funciones de datos: leer y guardar parámetros. La bitácora sigue siendo solo agregar y leer (D4B-8).
- Los reportes se calculan al vuelo sobre `solicitudes` y su `historial`; no se guardan.

## 8. Mensajes nuevos (PROPUESTOS, van en `src/config/mensajes.js`)

| Clave | Texto |
|---|---|
| PARAMETROS_ACTUALIZADOS | La configuración se actualizó correctamente. Los cambios aplican a las operaciones nuevas. |
| PARAMETROS_SIN_CAMBIOS | No hay cambios por guardar. |
| PARAMETROS_RESTABLECIDOS | Se restablecieron los valores por defecto. |
| PARAMETROS_INVALIDOS | Revisa los valores marcados: no se guardó ningún cambio. |
| PARAMETRO_ENTERO | Ingresa un número entero. |
| PARAMETRO_RANGO(min, max) | El valor debe estar entre {min} y {max}. |
| CONFIRMAR_RESTABLECER | ¿Restablecer todos los parámetros a sus valores por defecto? |
| SIN_DATOS_REPORTE | No hay solicitudes para generar el reporte con los criterios indicados. |
| REPORTE_TIPO_INVALIDO | Selecciona un tipo de reporte válido. |

Los mensajes de login, bloqueo, vigencia y recuperación que hoy tienen el número escrito (3, 15, 72) pasan a construirse con el valor vigente (D4C-8). Se reutilizan `FECHAS_INVALIDAS`, `FILTRO_INVALIDO` y `ACCESO_DENEGADO`.

## 9. Trazabilidad

| Requisito | Ruta | Vista | Controlador / servicio / archivo |
|---|---|---|---|
| CU_009 / RF5.2 | `GET /parametros`, `POST /parametros` | `pages/parametros.ejs`, `partials/volver.ejs`, `partials/alerta.ejs` | `routes/parametros.routes.js`, `controllers/parametros.controller.js`, `services/parametros.service.js`, `config/reglas.js`, `config/mensajes.js` |
| CU_009 curso alterno (valor inválido, todo o nada) | `POST /parametros` | `pages/parametros.ejs` (errores por campo) | `controllers/parametros.controller.js`, `services/parametros.service.js` |
| CU_009 restablecer valores (D4C-6) | `GET /parametros/restablecer`, `POST /parametros/restablecer` | `pages/confirmar-restablecer.ejs`, `pages/parametros.ejs` | `routes/parametros.routes.js`, `controllers/parametros.controller.js`, `services/parametros.service.js` |
| RN-03 (vigencia) | (sin vista) | credenciales.service y flujos de CU_001, CU_005 y CU_007 vía parametros.service |
| RN-04 (intentos, bloqueo, bloqueos por día) | (sin vista) | auth.service vía parametros.service |
| RF2.6 (sesión) | (sin vista) | middleware de sesión vía parametros.service |
| CU_003 (vigencia del enlace) | (sin vista) | recuperacion.service vía parametros.service |
| CU_010 / RF5.4 (formularios y resultados GET) | `GET /reportes` | `pages/reportes.ejs`, `partials/volver.ejs`, `partials/alerta.ejs` | `routes/reportes.routes.js`, `controllers/reportes.controller.js`, `services/reportes.service.js`, `config/mensajes.js` |
| CU_010 (exportar, D4C-14) | `GET /reportes/exportar` | Descarga CSV desde `pages/reportes.ejs` | `routes/reportes.routes.js`, `controllers/reportes.controller.js`, `services/reportes.service.js` |
| CU_010 curso alterno (sin datos, D4C-15) | `GET /reportes` | `pages/reportes.ejs` (mensaje informativo) | `controllers/reportes.controller.js`, `services/reportes.service.js` |
| RF5.1 / D4C-12 (acceso por rol) | `GET /reportes`, `GET /reportes/exportar` | `pages/acceso-denegado.ejs`, `pages/reportes.ejs` | `middlewares/sesion.middleware.js`, `routes/reportes.routes.js`, `controllers/reportes.controller.js` |
| RF5.3 | (se consulta en CU_011) | bitacora.service |
