const express = require('express');
const parametrosController = require('../controllers/parametros.controller');
const { requiereRol } = require('../middlewares/sesion.middleware');

const router = express.Router();

// CU_009, RF5.1 y D4C-1: solo el administrador configura parámetros.
router.get(
  '/parametros/restablecer',
  requiereRol('administrador'),
  parametrosController.mostrarConfirmacionRestablecer
);
router.post(
  '/parametros/restablecer',
  requiereRol('administrador'),
  parametrosController.procesarRestablecimiento
);
router.get(
  '/parametros',
  requiereRol('administrador'),
  parametrosController.mostrarParametros
);
router.post(
  '/parametros',
  requiereRol('administrador'),
  parametrosController.procesarParametros
);

module.exports = router;
