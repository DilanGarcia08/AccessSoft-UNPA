const express = require('express');
const solicitudController = require('../controllers/solicitud.controller');
const { redirigirSiHaySesion } = require('../middlewares/sesion.middleware');

const router = express.Router();

router.get(
  '/solicitar-cuenta',
  redirigirSiHaySesion,
  solicitudController.mostrarFormulario
);
router.post('/solicitar-cuenta', solicitudController.procesarSolicitud);
router.get('/solicitar-cuenta/resultado', solicitudController.mostrarResultado);
router.get(
  '/recuperar-contrasena',
  solicitudController.mostrarRecuperacionPendiente
);

module.exports = router;
