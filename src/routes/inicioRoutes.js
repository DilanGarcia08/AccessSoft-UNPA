const express = require('express');
const inicioController = require('../controllers/inicioController');

const router = express.Router();

router.get('/', inicioController.mostrarInicio);
router.get(['/iniciar-sesion', '/solicitar-cuenta'], (req, res) => {
  inicioController.mostrarPendiente(req, res, 1);
});
router.get(['/nueva-solicitud', '/consultar-estado'], (req, res) => {
  inicioController.mostrarPendiente(req, res, 2);
});

module.exports = router;
