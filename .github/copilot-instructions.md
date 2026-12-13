# AccessSoft UNPA – Instrucciones para Copilot

## Proyecto
Prototipo funcional de "AccessSoft UNPA" (Universidad del Pacífico): gestiona solicitudes de acceso a Academusoft.
Actores: Estudiante Activo, Aspirante / Estudiante Nuevo, Personal Autorizado (Registro Académico y Oficina de Sistemas) y Administrador.
Proyecto académico (Ingeniería de Sistemas): prototipo sencillo, no un sistema de producción.

## Stack
Node.js, Express, EJS, SQLite nativo de Node (módulo node:sqlite, clase DatabaseSync), bcryptjs, express-session, dotenv. JavaScript (CommonJS).

## Arquitectura (MVC con capas)
- src/config: reglas.js (reglas de negocio), mensajes.js (textos exactos), db.js
- src/models, src/repositories (acceso a datos), src/services (lógica de negocio)
- src/controllers (delgados: reciben, llaman al servicio, devuelven la vista), src/routes, src/middlewares
- src/views (layouts, partials, pages) y src/public (css, js, img)
- db/schema.sql y db/seed.sql
Los controladores no contienen reglas de negocio; van en services.

## Reglas
- Responde y comenta en español. Nombra archivos y carpetas como arriba.
- No inventes funcionalidades. Haz solo la parte que te pida, una a la vez, y espera la siguiente instrucción.
- Las reglas (3 intentos, 15 minutos de bloqueo, 72 horas de vigencia de la contraseña temporal, mínimo 8 caracteres) viven solo en src/config/reglas.js.
- Los mensajes al usuario viven solo en src/config/mensajes.js y se usan tal cual, sin reescribirlos.
- Contraseñas siempre con hash (bcryptjs); nunca en texto plano. Consultas SQL siempre parametrizadas.
- Base de datos: usa SOLO el módulo nativo `node:sqlite` (`const { DatabaseSync } = require('node:sqlite')`). No uses better-sqlite3. Usa `db.exec()` para scripts SQL, `db.prepare(sql).get()/all()/run()` para consultas parametrizadas y `BEGIN`/`COMMIT` con `db.exec()` para transacciones (no existe `db.transaction()`).
- El archivo de la base de datos (db/accessoft.db) no se sube a Git. Se crea ejecutando db/schema.sql y db/seed.sql con un script (`npm run db:init`).
- En los comentarios de servicios y controladores indica el requisito que cumplen (ejemplo: // RF2.5, RN-04).
- Código simple y legible, con nombres claros. Sin librerías nuevas sin avisarme.
- Los requisitos están en docs/requisitos.md; síguelos tal cual y respeta las decisiones D1 a D8. Toda acción importante se registra en la bitácora (tabla con solo INSERT).
- Las reglas se leen de src/config/reglas.js y los textos de src/config/mensajes.js; nunca escribas esos números o textos a mano.

## Diseño
- Vistas con EJS, español, con partials de encabezado (con el logo de AccessSoft en src/public/img/logo-accessoft.png), pie y alerta.
- Diseño responsive (RNF-CMP-01): escritorio, tableta y móvil, con CSS fluido y media queries.
- Colores como variables CSS: primario #1F4E8C, azul marino #1B2A5E, amarillo #FDC82F, verde/éxito #2E8B57, alerta #B26A00, error #B3261E, fondo #F5F7FA, texto #1B1F24, bordes #D0D7DE. Tipografía Inter.
- Contraste accesible WCAG 2.1 AA (RNF-ACC-01), etiquetas visibles en los campos y foco visible.
- Texto sobre amarillo siempre en #1B1F24.
