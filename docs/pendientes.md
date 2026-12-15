# Pendientes y mejoras aplazadas – AccessSoft UNPA

Ajustes que NO bloquean los siguientes bloques. Se aplican después, uno por uno: cada uno es un prompt para Copilot Chat (modo Agent), luego `npm.cmd test`, prueba a mano y commit.

| # | Pendiente | Origen | Prioridad | Estado |
|---|---|---|---|---|
| P1 | Observaciones específicas en solicitudes de ingreso (motivo del puntaje o de los documentos) | Prueba manual 5.7 | Media | Pendiente |
| P2 | Aviso «Tu sesión expiró» no aparece al recargar con la sesión vencida | Prueba manual 4.5 | Baja | Pendiente |
| P3 | Número de documento sin depender de puntos ni espacios | Prueba manual de Nueva solicitud | Media | Pendiente |
| P4 | Lista oficial de programas (menú «Académica» de unipacifico.edu.co) | Parte 3C | Antes de la sustentación | Pendiente |
| P5 | Desbloqueo manual de cuentas por el administrador (D12) | RN-04 | Va en el Bloque 4 | Pendiente |
| P6 | Antes de entregar: `.env` con BLOQUEO_MIN=15 y SESION_MIN=30; DEMO_MOSTRAR_PASSWORD=0 si se quiere mostrar el comportamiento «real»; `npm.cmd run db:init` | Pruebas | Al final | Pendiente |

## P1. Observaciones específicas (D33)

Resultado esperado: la alerta de arriba da el mensaje general y la «Motivo» / «Observaciones» da el motivo concreto (ejemplo: «El puntaje de las pruebas Saber 11 (180) es inferior al mínimo requerido (250).»), sin repetir el mismo texto.

```
Lee #file:docs/requisitos-bloque2.md, #file:src/services/solicitud-ingreso.service.js, #file:src/config/mensajes.js, #file:src/views/pages/resultado-ingreso.ejs, #file:src/views/partials/detalle-solicitud.ejs, #file:tests/parte5a.test.js y #file:tests/parte5b.test.js.
Cambio (solo esto): observaciones específicas en las solicitudes de ingreso (CU_005, RF3.2).
1. mensajes.js (PROPUESTO): motivoPuntajeBajo(puntaje, minimo) = `El puntaje de las pruebas Saber 11 (${puntaje}) es inferior al mínimo requerido (${minimo}).`; motivoDocumentosFaltantes(lista) = `Faltan documentos por adjuntar: ${lista.join(', ')}.`; OBSERVACION_EN_VALIDACION = 'Cumples los requisitos de admisión. Tu solicitud queda en revisión por la Oficina de Sistemas.'; AYUDA_PENDIENTE = 'Puedes enviar una nueva solicitud adjuntando todos los documentos.'
2. solicitud-ingreso.service: la observación de cada estado usa esos textos, nunca el mensaje general. Rechazada: motivoPuntajeBajo y, si además faltan documentos, también motivoDocumentosFaltantes. Pendiente: motivoDocumentosFaltantes. En validación: OBSERVACION_EN_VALIDACION. Mantén los estados y el orden de evaluación de D18. Devuelve además motivos (lista de textos). El puntaje solo se escribe en la observación de la solicitud; NO lo escribas en la bitácora.
3. resultado-ingreso.ejs: la alerta de arriba conserva el mensaje general (INGRESO_RECHAZADA, INGRESO_PENDIENTE o INGRESO_EN_VALIDACION) y en la tarjeta resumen agrega la sección "Motivo" (o "Observaciones") con los motivos como lista. En Pendiente muestra también AYUDA_PENDIENTE. Que el mismo texto no se repita en los dos lugares.
4. detalle-solicitud.ejs (CU_006) y el historial muestran la observación específica.
5. Pruebas: Luis con 3 documentos queda Rechazada y su observación contiene 180 y 250; Luis con 2 documentos muestra los dos motivos; Ana con 2 documentos muestra el documento faltante; Ana completa muestra OBSERVACION_EN_VALIDACION; la bitácora no contiene el puntaje; la alerta y la observación nunca son el mismo texto. Actualiza las pruebas que comparaban con el mensaje anterior. Deben pasar todas.
6. docs/requisitos-bloque2.md: agrega D33 (observaciones específicas por estado; el puntaje solo va en la observación de la solicitud).
Comentarios en español con el RF. Al final dime cómo probar.
```

Prueba a mano: Luis con 3 archivos (motivo con 180 y 250), Luis con 2 (dos motivos), Ana con 2 (faltante y ayuda), Ana con 3 (en validación). Luego «Consultar estado» con ese radicado.

## P2. Sesión expirada sin mensaje

```
Lee #file:app.js, los archivos de src/middlewares, #file:src/controllers/auth.controller.js, #file:src/config/mensajes.js y #file:tests/parte4b.test.js.
Error a corregir (solo esto): con una sesión expirada por inactividad (SESION_MIN) al recargar una página protegida (por ejemplo /panel) el usuario llega al inicio de sesión SIN el aviso SESION_EXPIRADA. Debe mostrarse una sola vez ("Tu sesión expiró. Inicia sesión nuevamente.").
1. Reproduce el fallo con una prueba: inicia sesión, cambia ultimaActividad de esa sesión a un momento anterior a SESION_MINUTOS (o inyecta un "ahora" posterior) y pide GET /panel con la misma cookie. Muestra a dónde redirige y qué dice la página final.
2. Revisa el orden de los middlewares, si el aviso se guarda en una sesión que luego se destruye o regenera, si redirigirSiHaySesion o el inicio público consumen o ignoran el aviso, y que el aviso se guarde en la sesión NUEVA y se borre al mostrarse.
3. Corrige la causa. No cambies auth.service. El aviso debe verse en iniciar-sesion y también en el inicio público si el usuario cae ahí.
4. Pruebas: sesión expirada con GET /panel muestra SESION_EXPIRADA en el login; al recargar el login, el aviso ya no aparece.
Al final dime cuál era la causa.
```

Prueba a mano: `SESION_MIN=1` en `.env`, reiniciar el servidor, iniciar sesión, esperar 70 segundos sin tocar nada y presionar F5 en `/panel`.

## P3. Documento sin puntos ni espacios

```
Lee #file:src/services/academusoft.service.js, #file:src/services/solicitud.service.js, #file:src/services/solicitud-ingreso.service.js, #file:src/services/consulta-solicitud.service.js, #file:src/repositories/datos.js y #file:db/seed.json.
Ajuste (solo esto): el número de documento no debe depender de puntos ni espacios.
1. Crea normalizarDocumento(texto) (quita puntos, espacios y guiones y pasa a minúsculas) y úsala al buscar estudiantes y aspirantes (CU_001, CU_005), en la consulta de CU_006 y en recuperar contraseña, comparando siempre el número normalizado con el registrado normalizado. No cambies los datos del seed ni cómo se muestran en pantalla.
2. Pruebas: Ana con "1.098.111.222", con "1098111222" y con " 1098111222 " debe ser aceptada; Juan con "1113456789" y con puntos también; "999" sigue sin coincidir. Deben pasar todas las pruebas anteriores.
3. Al final dime qué archivos cambiaste.
```

## P4. Programas oficiales

Agregar los nombres de la oferta oficial (menú «Académica» de unipacifico.edu.co) a `db/seed.json`, correr `npm.cmd run db:init` y comprobar que Juan, María y Carlos sigan apuntando a un programa válido. No inventar programas que no aparezcan en el sitio.

## P5. Desbloqueo manual (D12)

RN-04 exige la intervención del administrador cuando se superan 3 bloqueos en un día, pero ningún caso de uso lo describe. Se propone como pantalla del Bloque 4 («Cuentas bloqueadas» con botón «Desbloquear»), anotada como propuesta fuera del documento.

## P6. Antes de entregar

- `.env`: `BLOQUEO_MIN=15`, `SESION_MIN=30` (y `TOKEN_MIN` si se creó).
- `DEMO_MOSTRAR_PASSWORD=0` si se quiere mostrar el comportamiento «real» en la sustentación.
- `npm.cmd run db:init` para dejar los datos limpios.
- `npm.cmd test` sin fallos.
