const express = require('express');
const gestionSolicitudesController = require('../controllers/gestion-solicitudes.controller');
const { requierePersonal } = require('../middlewares/sesion.middleware');

const router = express.Router();

// RF5.5 y D4A-1: limita las pantallas de gestión a personal y administradores.
router.get(
  '/gestion-solicitudes',
  requierePersonal,
  gestionSolicitudesController.mostrarLista
);
router.get(
  '/gestion-solicitudes/:radicado/resultado',
  requierePersonal,
  gestionSolicitudesController.mostrarResultado
);
router.get(
  '/gestion-solicitudes/:radicado',
  requierePersonal,
  gestionSolicitudesController.mostrarDetalle
);
router.post(
  '/gestion-solicitudes/:radicado/decision',
  requierePersonal,
  gestionSolicitudesController.procesarDecision
);
router.get(
  '/espera-bloque/:bloque',
  requierePersonal,
  gestionSolicitudesController.mostrarEsperaBloque
);

module.exports = router;
