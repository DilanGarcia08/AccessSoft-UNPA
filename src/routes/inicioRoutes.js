const express = require('express');
const inicioController = require('../controllers/inicioController');
const { redirigirSiHaySesion } = require('../middlewares/sesion.middleware');

const router = express.Router();

router.get('/', redirigirSiHaySesion, inicioController.mostrarInicio);
router.get(['/nueva-solicitud', '/consultar-estado'], (req, res) => {
  inicioController.mostrarPendiente(req, res, 2);
});

module.exports = router;
