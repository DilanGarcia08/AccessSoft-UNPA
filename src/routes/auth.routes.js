const express = require('express');
const authController = require('../controllers/auth.controller');
const {
  requiereSesion,
  requiereRol,
  redirigirSiHaySesion,
} = require('../middlewares/sesion.middleware');

const router = express.Router();

// CU_002: inicio de sesión, bloqueo y cambio obligatorio de contraseña.
router.get(
  '/iniciar-sesion',
  redirigirSiHaySesion,
  authController.mostrarInicioSesion
);
router.post('/iniciar-sesion', authController.procesarInicioSesion);
router.get('/cuenta-bloqueada', authController.mostrarCuentaBloqueada);
router.get(
  '/cambiar-password',
  requiereSesion,
  authController.mostrarCambioPassword
);
router.post(
  '/cambiar-password',
  requiereSesion,
  authController.procesarCambioPassword
);

// CU_002 y D1: separa los paneles según el rol autenticado.
router.get(
  '/panel',
  requiereSesion,
  requiereRol('estudiante'),
  authController.mostrarPanel
);
router.get(
  '/panel-administrativo',
  requiereSesion,
  requiereRol('administrador'),
  authController.mostrarPanelAdministrativo
);

// CU_004: solo una sesión autenticada puede solicitar su cierre.
router.post(
  '/cerrar-sesion',
  requiereSesion,
  authController.cerrarSesion
);

module.exports = router;
