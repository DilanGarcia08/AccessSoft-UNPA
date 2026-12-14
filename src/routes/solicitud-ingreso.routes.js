const path = require('node:path');
const express = require('express');
const multer = require('multer');
const reglas = require('../config/reglas');
const solicitudIngresoController = require('../controllers/solicitud-ingreso.controller');
const { redirigirSiHaySesion } = require('../middlewares/sesion.middleware');

const router = express.Router();
const tiposMimePorExtension = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};
const camposDocumentos = reglas.DOCUMENTOS_REQUERIDOS.map((_, indice) => ({
  name: `documento_${indice}`,
  maxCount: 1,
}));
const cargaDocumentos = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: reglas.TAMANO_MAXIMO_DOCUMENTO_BYTES,
    files: reglas.DOCUMENTOS_REQUERIDOS.length,
  },
  fileFilter(req, file, callback) {
    if (!file.originalname) {
      return callback(null, false);
    }

    const extension = path.extname(file.originalname).toLowerCase();
    if (tiposMimePorExtension[extension] !== file.mimetype) {
      const error = new Error('El documento no cumple el formato permitido.');
      error.code = 'DOCUMENTO_INVALIDO';
      return callback(error);
    }

    return callback(null, true);
  },
});

// D19 y RF3.1: convierte errores esperados de carga en un aviso del formulario.
function procesarArchivos(req, res, next) {
  cargaDocumentos.fields(camposDocumentos)(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError || error.code === 'DOCUMENTO_INVALIDO') {
      return solicitudIngresoController.mostrarErrorDocumento(req, res);
    }

    return next(error);
  });
}

router.get(
  '/nueva-solicitud',
  redirigirSiHaySesion,
  solicitudIngresoController.mostrarFormulario
);
router.post(
  '/nueva-solicitud',
  procesarArchivos,
  solicitudIngresoController.procesarSolicitud
);
router.get('/nueva-solicitud/resultado', solicitudIngresoController.mostrarResultado);

module.exports = router;
