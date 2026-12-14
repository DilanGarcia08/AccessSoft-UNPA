const express = require('express');
const consultaSolicitudController = require('../controllers/consulta-solicitud.controller');

const router = express.Router();

// CU_006 y RF3.6: búsqueda pública o consulta privada de solicitudes propias.
router.get('/consultar-estado', consultaSolicitudController.mostrarConsulta);
router.post('/consultar-estado', consultaSolicitudController.procesarConsulta);

module.exports = router;
