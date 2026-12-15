const express = require('express');
const cuentasController = require('../controllers/cuentas.controller');
const { requiereRol } = require('../middlewares/sesion.middleware');

const router = express.Router();

// RN-04 y D4A-9: solo el administrador puede consultar o desbloquear cuentas.
router.get(
  '/cuentas-bloqueadas',
  requiereRol('administrador'),
  cuentasController.mostrarCuentasBloqueadas
);
router.post(
  '/cuentas-bloqueadas/desbloquear',
  requiereRol('administrador'),
  cuentasController.procesarDesbloqueo
);

module.exports = router;
