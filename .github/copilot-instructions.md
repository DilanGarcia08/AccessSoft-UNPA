# AccessSoft UNPA – Instrucciones para Copilot

## Proyecto
Prototipo funcional de "AccessSoft UNPA" (Universidad del Pacífico): gestiona solicitudes de acceso a Academusoft.
Actores: Estudiante Activo, Aspirante / Estudiante Nuevo, Personal Autorizado (Registro Académico y Oficina de Sistemas) y Administrador.
Proyecto académico (Ingeniería de Sistemas): prototipo sencillo, no un sistema de producción.

## Stack
Node.js, Express, EJS, express-session, dotenv. JavaScript (CommonJS).

## Arquitectura (MVC con capas)
- src/config: reglas.js (reglas de negocio), mensajes.js (textos exactos)
- src/models, src/repositories (acceso a datos), src/services (lógica de negocio)
- src/controllers (delgados: reciben, llaman al servicio, devuelven la vista), src/routes, src/middlewares
- src/views (layouts, partials, pages) y src/public (css, js, img)
- db/datos.json
Los controladores no contienen reglas de negocio; van en services.

## Reglas
- Responde y comenta en español. Nombra archivos y carpetas como arriba.
- No inventes funcionalidades. Haz solo la parte que te pida, una a la vez, y espera la siguiente instrucción.
- Las reglas (3 intentos, 15 minutos de bloqueo, 72 horas de vigencia de la contraseña temporal, mínimo 8 caracteres) viven solo en src/config/reglas.js.
- Los mensajes al usuario viven solo en src/config/mensajes.js y se usan tal cual, sin reescribirlos.
- Datos: archivo JSON local (db/datos.json) accedido SOLO desde src/repositories/datos.js; los servicios no leen ni escriben el archivo directamente. La bitácora solo tiene agregarBitacora (sin editar ni borrar). Contraseñas con bcryptjs (hashear/verificar en credenciales.service).
- El archivo db/datos.json no se sube a Git y se crea con npm run db:init.
- En los comentarios de servicios y controladores indica el requisito que cumplen (ejemplo: // RF2.5, RN-04).
- Código simple y legible, con nombres claros. Sin librerías nuevas sin avisarme.
- Los requisitos están en docs/requisitos.md; síguelos tal cual y respeta las decisiones D1 a D12. Toda acción importante se registra en la bitácora, que solo permite agregar registros.
- Las reglas se leen de src/config/reglas.js y los textos de src/config/mensajes.js; nunca escribas esos números o textos a mano.

## Diseño
- Vistas con EJS, español, con partials de encabezado (con el logo de AccessSoft en src/public/img/logo-accessoft.png), pie y alerta.
- Diseño responsive (RNF-CMP-01): escritorio, tableta y móvil, con CSS fluido y media queries.
- Colores como variables CSS: primario #1F4E8C, azul marino #1B2A5E, amarillo #FDC82F, verde/éxito #2E8B57, alerta #B26A00, error #B3261E, fondo #F5F7FA, texto #1B1F24, bordes #D0D7DE. Tipografía Inter.
- Contraste accesible WCAG 2.1 AA (RNF-ACC-01), etiquetas visibles en los campos y foco visible.
- Texto sobre amarillo siempre en #1B1F24.
