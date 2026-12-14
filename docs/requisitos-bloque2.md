# Requisitos del Bloque 2 – AccessSoft UNPA

**Fuente:** *Especificación de requerimientos AIE-ACADEMUSOFT-UNPA, versión 2.0* (documento DisenoSistemasV2).
El texto de CU y RF está copiado del documento. Lo marcado **Decisión** o **PROPUESTO** NO está en el documento y se puede cambiar.

## 1. Alcance del Bloque 2

| Caso de uso | Nombre | Actor | Requisitos |
|---|---|---|---|
| CU_005 | Capturar solicitud de ingreso | Aspirante / Estudiante Nuevo | RF2.1, RF2.2, RF3.1, RF3.2, RF3.3 |
| CU_006 | Consultar estado de solicitud | Estudiante (y aspirante, según RF3.6) | RF3.6 |

Las tarjetas «Nueva solicitud» y «Consultar estado» (Inicio y panel del estudiante) dejan de mostrar «Esta pantalla se conecta en el Bloque 2» y pasan a CU_005 y CU_006.
Fuera de este bloque: aprobar o rechazar manualmente (CU_007, Bloque 4), crear el usuario del aspirante aprobado (RF3.4 y RF3.5, Bloque 4) y notificar cambios de estado por correo (Bloque 4).

## 2. Requisitos funcionales (texto del documento)

| ID | Requisito | Categoría |
|---|---|---|
| RF2.1 | Solicitud de Ingreso: el sistema debe permitir a los aspirantes o estudiantes nuevos iniciar el proceso de solicitud de acceso a Academusoft a través de un formulario web seguro. | Esencial |
| RF2.2 | Validación de Identidad: el sistema debe verificar la identidad del solicitante (por ejemplo, mediante el cruce de su número de identificación y datos personales con las bases de datos de la Oficina de Admisiones y Registro Académico). | Esencial |
| RF3.1 | Captura de Datos de Solicitud: el sistema debe presentar un formulario para que el estudiante ingrese la información requerida para su solicitud (datos personales, programa de interés, etc.). | Esencial |
| RF3.2 | Verificación de Requisitos de Admisión: el sistema debe verificar automáticamente si el aspirante cumple con los requisitos de admisión definidos por la universidad (por ejemplo, documentos cargados, notas mínimas). | Esencial |
| RF3.3 | Integración Académico-Administrativa: el sistema debe interactuar con el núcleo de Academusoft para consultar el estado del estudiante (activo, inactivo, admitido, etc.) para el proceso de solicitud. | Esencial |
| RF3.6 | Consulta de Estado de Solicitud: el sistema debe permitir al estudiante o aspirante consultar en cualquier momento y de forma autónoma el estado actual y el historial de su solicitud de acceso a Academusoft. | Esencial |

## 3. Casos de uso (flujos del documento)

### CU_005 Capturar solicitud de ingreso
- **Descripción:** permite al aspirante o estudiante nuevo radicar una solicitud de acceso adjuntando documentos de soporte (diplomas, documentos de identidad, etc.) para que pase a revisión administrativa previa a la aprobación y creación de perfil.
- **Precondición:** el usuario debe acceder al formulario de solicitud.
- **Curso normal:** (1) Selecciona «Nueva solicitud» → muestra el formulario de solicitud. (2) Ingresa los datos requeridos. (3) Adjunta toda la documentación. (4) Envía la solicitud → verifica identidad y requisitos. (5) Registra la solicitud.
- **Cursos alternos:** si faltan documentos, la solicitud queda **pendiente**. Si no cumple requisitos, la solicitud es **rechazada**.
- **Postcondición:** la solicitud queda registrada.

### CU_006 Consultar estado de solicitud
- **Descripción:** permite al estudiante consultar en cualquier momento y de forma autónoma el estado actual de una o todas sus solicitudes de acceso a Academusoft, visualizando información detallada como fecha de solicitud, estado (pendiente, en validación, aprobada, rechazada) y observaciones realizadas por la Oficina de Sistemas.
- **Precondición:** debe existir una solicitud registrada.
- **Curso normal:** (1) Accede a consulta de solicitudes → solicita datos de búsqueda. (2) Ingresa la información requerida → busca la solicitud. (3) Muestra el estado actual.
- **Cursos alternos:** si la solicitud no existe, muestra mensaje informativo.
- **Postcondición:** el estado de la solicitud es visualizado.

## 4. Decisiones de implementación (no están en el documento: confírmalas)

- **D15. CU_005 es público.** El aspirante todavía no tiene usuario (se crea al aprobar la solicitud, RF3.4 y RF3.5, Bloque 4). La ruta no requiere sesión.
- **D16. Admisiones simulado.** Una sección `aspirantes` del repositorio de datos simula la Oficina de Admisiones (tipo y número de documento, nombres y apellidos separados, correo, estado de admisión y puntaje). RF2.2 se cruza por documento + correo + nombre normalizado (igual que D7 de CU_001). Si no coincide: mensaje genérico, sin decir qué dato falló. RF3.3: el estado de admisión (Admitido, En proceso…) se consulta de ahí.
- **D17. Requisitos de admisión (RF3.2).** El documento solo da ejemplos («documentos cargados, notas mínimas»). **PROPUESTO** en `reglas.js`: `DOCUMENTOS_REQUERIDOS` = Documento de identidad; Diploma o acta de grado de bachiller; Resultados de las pruebas Saber 11. `PUNTAJE_MINIMO_ADMISION` = 250 (escala 0-500). Ambos se confirman con el equipo.
- **D18. Estados y orden de evaluación.** (1) Si el puntaje es menor al mínimo → **Rechazada** (no cumple requisitos). (2) Si cumple pero faltan documentos → **Pendiente**. (3) Si cumple y están todos → **En validación** (queda para revisión del personal, CU_007). **Aprobada** solo la pone el personal (Bloque 4) o la aprobación automática de CU_001. Cada solicitud guarda un `historial` de cambios de estado con fecha y observación; las observaciones automáticas dicen qué documentos faltan o qué requisito no se cumplió.
- **D19. Adjuntos.** El prototipo NO guarda los archivos: se lee el formulario con `multer` en memoria, se validan tipo (PDF, JPG o PNG) y tamaño (máximo 5 MB por archivo, **PROPUESTO**) y se registra solo nombre, tipo de documento y tamaño. Se avisa antes de instalar la librería.
- **D20. Consulta (CU_006).** Sin sesión: se busca con **radicado + número de documento**. Con sesión de estudiante: se listan **todas** sus solicitudes (por su número de documento). Si no existe: mensaje informativo. No se muestran datos de otras personas.
- **D21. Radicado y tipos.** Mismo formato `SOL-AAAA-NNNN` y misma secuencia que CU_001. Cada solicitud lleva `tipo`: `Cuenta` (CU_001, queda Aprobada por RN-01) o `Ingreso` (CU_005). La de CU_001 también tiene `historial`.
- **D22. Qué NO hay todavía.** No se pueden agregar documentos a una solicitud pendiente ya registrada. Según D24, para corregirla se envía una nueva solicitud con todos los documentos.
- **D23. Navegación de CU_005 y CU_006.** Las tarjetas «Nueva solicitud» y «Consultar estado» del Inicio llevan a CU_005 y CU_006, respectivamente. El panel del estudiante conserva únicamente «Consultar estado», ya que CU_005 está dirigido a aspirantes.
- **D24. Solicitudes de ingreso duplicadas.** Después de validar la identidad, si el mismo documento ya tiene una solicitud `Ingreso` en estado «En validación» o «Aprobada», no se registra otra y se informa el radicado y estado existentes. Las solicitudes «Pendiente» y «Rechazada» permiten un nuevo envío; una solicitud pendiente se corrige enviando una nueva con todos los documentos, no agregándolos a la anterior.
- **D25. Consulta de solicitudes (CU_006).** El administrador no utiliza esta pantalla. La búsqueda pública por radicado y número de documento es idempotente y renderiza el resultado en la misma respuesta, sin PRG. El número de documento nunca se obtiene de la URL; para estudiantes autenticados se toma exclusivamente de la sesión.

## 5. Modelo de datos (adiciones)

- `aspirantes`: tipo_documento, numero_documento, primer_nombre, segundo_nombre, primer_apellido, segundo_apellido, correo, estado_admision, puntaje.
- `solicitudes`: se agregan `tipo`, `programa_interes_id` (solo Ingreso), `documentos` (lista de {tipo, nombre_archivo, tamano}), `observaciones` e `historial` (lista de {fecha, estado, observacion}).

**Datos de ejemplo PROPUESTOS (aspirantes):**
- Ana Lucía Torres Rivas, CC 1.098.111.222, atorres@correo.com, Admitido, puntaje 320 (cumple).
- Luis Fernando Caicedo Mina, CC 1.098.333.444, lcaicedo@correo.com, En proceso, puntaje 180 (no cumple).

## 6. Mensajes nuevos (PROPUESTOS, van en `src/config/mensajes.js`)

| Clave | Texto |
|---|---|
| ASPIRANTE_NO_ENCONTRADO | No encontramos un registro de admisión con los datos ingresados. Verifica la información e inténtalo de nuevo. |
| INGRESO_EN_VALIDACION | Solicitud registrada. Está en validación por la Oficina de Sistemas. |
| INGRESO_PENDIENTE | Solicitud registrada, pero faltan documentos. Tu solicitud queda pendiente. |
| INGRESO_RECHAZADA | Tu solicitud no cumple los requisitos de admisión. |
| DOCUMENTO_INVALIDO | El archivo debe ser PDF, JPG o PNG y pesar máximo 5 MB. |
| SOLICITUD_NO_ENCONTRADA | No encontramos una solicitud con los datos ingresados. |

## 7. Trazabilidad

| Requisito | Vista | Servicio / archivo |
|---|---|---|
| RF2.1, RF3.1 | pages/solicitar-ingreso.ejs | controllers/solicitud-ingreso.controller.js |
| RF2.2, RF3.3 | pages/solicitar-ingreso.ejs (error) | services/solicitud-ingreso.service.js |
| RF3.2 | pages/resultado-ingreso.ejs | services/solicitud-ingreso.service.js |
| RF3.6 | pages/consultar-estado.ejs, partials/detalle-solicitud.ejs | controllers/consulta-solicitud.controller.js, services/consulta-solicitud.service.js |
