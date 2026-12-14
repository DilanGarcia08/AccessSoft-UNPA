const express = require('express');
const inicioController = require('../controllers/inicioController');
const { redirigirSiHaySesion } = require('../middlewares/sesion.middleware');

const router = express.Router();

router.get('/', redirigirSiHaySesion, inicioController.mostrarInicio);
router.get('/consultar-estado', inicioController.mostrarConsultaEstado);

module.exports = router;
