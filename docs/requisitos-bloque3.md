# Requisitos del Bloque 3 – AccessSoft UNPA

**Fuente:** *Especificación de requerimientos AIE-ACADEMUSOFT-UNPA, versión 2.0* (documento DisenoSistemasV2).
El texto de CU, RF y RN está copiado del documento. Lo marcado **Decisión** o **PROPUESTO** NO está en el documento y se puede cambiar.

## 1. Alcance del Bloque 3

| Caso de uso | Nombre | Actor | Requisito |
|---|---|---|---|
| CU_003 | Recuperar contraseña | Estudiante | RF2.4 |

Reemplaza todas las pantallas «Esta pantalla se conecta en el Bloque 3»: los enlaces «¿Olvidó su contraseña?» del inicio de sesión, de la cuenta bloqueada, de la contraseña temporal vencida y del rechazo por cuenta existente pasan a este caso de uso.

## 2. Requisito funcional (texto del documento)

| ID | Requisito | Categoría |
|---|---|---|
| RF2.4 | Recuperación de Contraseña: el sistema debe ofrecer un mecanismo seguro (vía correo electrónico o preguntas de seguridad) para que los estudiantes puedan restablecer su contraseña en caso de olvido. | Esencial |

Reglas relacionadas (texto del documento):
- **RN-03:** «Transcurrido dicho tiempo [72 horas], la clave expira y el estudiante deberá iniciar el proceso de recuperación de contraseña.» «Toda contraseña (definitiva o restablecida) debe contener al menos 8 caracteres, incluyendo una letra mayúscula, una letra minúscula, un número y un carácter especial (!@#$%^&*).»
- Notificación: el documento lista «Confirmar restablecimiento de contraseña» como operación del servicio de correo.

## 3. Caso de uso (flujo del documento)

### CU_003 Recuperar contraseña
- **Descripción:** permite al estudiante que ha olvidado su contraseña restablecerla de manera autónoma y segura a través de un proceso de verificación de identidad, utilizando principalmente su correo electrónico institucional o personal registrado, y opcionalmente preguntas de seguridad.
- **Precondición:** el estudiante posee una cuenta registrada en el sistema y ha olvidado su contraseña.
- **Curso normal:** (1) Selecciona «¿Olvidó su contraseña?» → muestra el formulario de recuperación. (2) Ingresa su correo o identificación → verifica que la cuenta exista. (3) Solicita el restablecimiento → genera y envía un enlace o token seguro al correo electrónico registrado del estudiante, registrando el evento en la bitácora. (4) Accede al enlace recibido → valida la vigencia del token y solicita el ingreso de una nueva contraseña. (5) Ingresa y confirma la nueva contraseña → valida los requisitos de seguridad (longitud, mayúsculas, minúsculas, números y caracteres especiales), actualiza la contraseña y confirma el éxito de la operación.
- **Cursos alternos:** el correo o identificación no está registrado → el sistema muestra un mensaje indicando que la cuenta no existe. El enlace o código ha expirado → el sistema solicita iniciar nuevamente el proceso de recuperación. La nueva contraseña no cumple la complejidad → el sistema rechaza el cambio y detalla los requisitos faltantes.
- **Postcondición:** la contraseña queda actualizada y el usuario puede iniciar sesión con las nuevas credenciales.

## 4. Decisiones de implementación (no están en el documento: confírmalas)

- **D26. Mecanismo.** Se usa el enlace por correo; las preguntas de seguridad son opcionales en el documento y NO se implementan.
- **D27. Identificador.** El formulario acepta el **correo registrado** o el **número de documento**. Se busca el estudiante en la tabla institucional y, desde su documento, su usuario. Si no hay estudiante o no tiene cuenta, se muestra el mensaje de que la cuenta no existe (así lo pide el documento; revela si la cuenta existe: se anota como compromiso del prototipo). Los administradores no usan este caso de uso (el documento dice actor Estudiante).
- **D28. Token.** Aleatorio de 32 bytes (`crypto.randomBytes`), de un solo uso. En el repositorio se guarda **solo su hash SHA-256**, nunca el token. **Vigencia PROPUESTA: 30 minutos** (`TOKEN_RECUPERACION_MINUTOS` en `reglas.js`; el documento no la define). Una solicitud nueva invalida los enlaces anteriores de ese usuario.
- **D29. Qué hace y qué no hace el restablecimiento.** Pone la nueva contraseña, quita `debe_cambiar_password` y `password_temporal_vence` (así resuelve la temporal vencida de RN-03) y reinicia `intentos_fallidos`. **NO levanta** un bloqueo temporal activo ni el `bloqueo_manual` de RN-04: ese requiere al administrador.
- **D30. Correo.** El enlace se «envía» con el correo simulado (D4). En modo demo (el mismo interruptor `DEMO_MOSTRAR_PASSWORD` de D13) el enlace también se muestra en pantalla para no abrir el archivo de datos; con el interruptor en 0 solo queda en el correo simulado. Tras restablecer, se envía otro correo simulado de confirmación.
- **D31. Enlace.** `/restablecer-contrasena/<token>`. La página no debe enviar el token por la cabecera Referer (`Referrer-Policy: no-referrer`) ni dejarse en caché.
- **D32. Eventos de bitácora (sin datos personales ni el token):** `RECUPERACION_SOLICITADA`, `RECUPERACION_CUENTA_NO_EXISTE`, `RECUPERACION_ENLACE_EXPIRADO`, `PASSWORD_RESTABLECIDA`.
- **D33. Contraseña nueva distinta de la actual (PROPUESTO).** La nueva contraseña no puede ser igual a la actual, en el cambio obligatorio y en el restablecimiento; no se guarda historial; RN-03 no lo exige, es una mejora propuesta.

## 5. Modelo de datos (adiciones)

- `recuperaciones`: usuario, token_hash, creado_en, vence_en, usado (booleano).

## 6. Mensajes nuevos (PROPUESTOS, van en `src/config/mensajes.js`)

| Clave | Texto |
|---|---|
| CUENTA_NO_EXISTE | No existe una cuenta asociada al correo o a la identificación ingresados. |
| RECUPERACION_ENVIADA | Hemos enviado un enlace de recuperación a tu correo registrado. El enlace vence en 30 minutos. |
| ENLACE_EXPIRADO | El enlace de recuperación expiró o ya fue utilizado. Inicia el proceso de recuperación nuevamente. |
| RECUPERACION_EXITO | Contraseña restablecida correctamente. Ya puedes iniciar sesión con tu nueva contraseña. |

Se reutilizan: `DATOS_OBLIGATORIOS`, `PASSWORD_NO_CUMPLE`, `PASSWORDS_NO_COINCIDEN`, `CORREO_FALLIDO` y los requisitos de contraseña de RN-03.

## 7. Trazabilidad

| Requisito | Vista | Servicio / archivo |
|---|---|---|
| RF2.4 (pasos 1 a 3) | `GET/POST /recuperar-contrasena`, `GET /recuperar-contrasena/enviado` | `recuperacion.controller`, `recuperacion.routes`, `recuperacion.service` |
| RF2.4 (pasos 4 y 5) | `GET/POST /restablecer-contrasena/:token`, `GET /contrasena-restablecida` | `recuperacion.controller`, `recuperacion.routes`, `recuperacion.service` |
| RF2.4 (enlace expirado) | `GET /restablecer-contrasena/:token` → `enlace-expirado` | `recuperacion.controller`, `recuperacion.routes`, `recuperacion.service` |
| RN-03 (temporal vencida) | `iniciar-sesion` → `GET /recuperar-contrasena` | `auth.controller`, `recuperacion.controller`, `recuperacion.service` |
| D33 (contraseña igual a la actual) | `cambiar-password`, `restablecer-contrasena` | `password.service`, `recuperacion.service`, `credenciales.service` |
