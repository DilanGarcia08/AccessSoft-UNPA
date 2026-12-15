const express = require('express');
const auditoriaController = require('../controllers/auditoria.controller');
const { requiereRol } = require('../middlewares/sesion.middleware');

const router = express.Router();

// CU_011, RF5.3 y D4B-1: la auditoría está disponible solo para administradores.
router.get(
  '/auditoria',
  requiereRol('administrador'),
  auditoriaController.mostrarAuditoria
);

module.exports = router;
