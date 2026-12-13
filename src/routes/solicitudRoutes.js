const express = require('express');
const solicitudController = require('../controllers/solicitud.controller');

const router = express.Router();

router.get('/solicitar-cuenta', solicitudController.mostrarFormulario);
router.post('/solicitar-cuenta', solicitudController.procesarSolicitud);
router.get('/solicitar-cuenta/resultado', solicitudController.mostrarResultado);
router.get('/iniciar-sesion', solicitudController.mostrarInicioSesionTemporal);
router.get(
  '/recuperar-contrasena',
  solicitudController.mostrarRecuperacionPendiente
);

module.exports = router;
