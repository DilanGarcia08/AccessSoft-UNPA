const express = require('express');
const reportesController = require('../controllers/reportes.controller');
const { requierePersonal } = require('../middlewares/sesion.middleware');

const router = express.Router();

// CU_010, RF5.1 y D4C-12/D4C-17: reportes y exportación para personal y administrador.
router.get('/reportes/exportar', requierePersonal, reportesController.exportarReporte);
router.get('/reportes', requierePersonal, reportesController.mostrarReportes);

module.exports = router;
