const express = require('express');
const consultaController = require('../controllers/consulta-solicitudes.controller');
const { requierePersonal } = require('../middlewares/sesion.middleware');

const router = express.Router();

// CU_008, RF4.6 y D4B-2: permite la consulta a personal y administradores.
router.get(
  '/consulta-solicitudes',
  requierePersonal,
  consultaController.mostrarConsultaSolicitudes
);

module.exports = router;
