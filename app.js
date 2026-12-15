require('./src/config/env');

const express = require('express');
const session = require('express-session');
const path = require('node:path');
const mensajes = require('./src/config/mensajes');
const {
  configurarDuracionCookie,
  controlarActividad,
  bloqueaSiDebeCambiar,
} = require('./src/middlewares/sesion.middleware');
const authRoutes = require('./src/routes/auth.routes');
const inicioRoutes = require('./src/routes/inicioRoutes');
const solicitudRoutes = require('./src/routes/solicitudRoutes');
const solicitudIngresoRoutes = require('./src/routes/solicitud-ingreso.routes');
const consultaSolicitudRoutes = require('./src/routes/consulta-solicitud.routes');
const recuperacionRoutes = require('./src/routes/recuperacion.routes');
const gestionSolicitudesRoutes = require('./src/routes/gestion-solicitudes.routes');
const cuentasRoutes = require('./src/routes/cuentas.routes');
const auditoriaRoutes = require('./src/routes/auditoria.routes');
const consultaMasivaRoutes = require('./src/routes/consulta-masiva.routes');
const parametrosRoutes = require('./src/routes/parametros.routes');
const reportesRoutes = require('./src/routes/reportes.routes');

const app = express();
const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret) {
  throw new Error('Define SESSION_SECRET en el archivo .env antes de iniciar el servidor.');
}

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'src', 'views'));

app.use(express.urlencoded({ extended: false }));
app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    },
  })
);
app.use(configurarDuracionCookie);
app.use((req, res, next) => {
  res.locals.mensajes = mensajes;
  next();
});
app.use(controlarActividad);
app.use(express.static(path.join(__dirname, 'src', 'public')));
app.use(bloqueaSiDebeCambiar);
app.use(authRoutes);
app.use(gestionSolicitudesRoutes);
app.use(cuentasRoutes);
app.use(auditoriaRoutes);
app.use(consultaMasivaRoutes);
app.use(parametrosRoutes);
app.use(reportesRoutes);
app.use(solicitudRoutes);
app.use(solicitudIngresoRoutes);
app.use(consultaSolicitudRoutes);
app.use(recuperacionRoutes);
app.use(inicioRoutes);

const puerto = process.env.PORT || 3000;

if (require.main === module) {
  app.listen(puerto, () => {
    console.log(`AccessSoft UNPA disponible en http://localhost:${puerto}`);
  });
}

module.exports = app;
