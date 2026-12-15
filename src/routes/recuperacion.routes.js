const express = require('express');
const recuperacionController = require('../controllers/recuperacion.controller');
const { redirigirSiHaySesion } = require('../middlewares/sesion.middleware');

const router = express.Router();

// D31: evita filtrar el token por Referer y deshabilita el caché del navegador.
function protegerEnlaceRestablecimiento(req, res, next) {
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Cache-Control', 'no-store');
  next();
}

// CU_003 y D14: el formulario de recuperación aplica el mismo destino de sesión que las páginas públicas.
router.get(
  '/recuperar-contrasena',
  redirigirSiHaySesion,
  recuperacionController.mostrarFormularioRecuperacion
);
router.post(
  '/recuperar-contrasena',
  recuperacionController.procesarFormularioRecuperacion
);
router.get(
  '/recuperar-contrasena/enviado',
  recuperacionController.mostrarRecuperacionEnviada
);
router.get(
  '/restablecer-contrasena/:token',
  protegerEnlaceRestablecimiento,
  recuperacionController.mostrarFormularioRestablecer
);
router.post(
  '/restablecer-contrasena/:token',
  protegerEnlaceRestablecimiento,
  recuperacionController.procesarRestablecimiento
);
router.get(
  '/contrasena-restablecida',
  recuperacionController.mostrarContrasenaRestablecida
);

module.exports = router;
