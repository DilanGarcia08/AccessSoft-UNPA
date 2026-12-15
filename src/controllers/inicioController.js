// RNF-ACC-01 y RNF-CMP-01: presenta el inicio con contenido accesible y adaptable.
function mostrarInicio(req, res) {
  res.render('pages/inicio');
}

module.exports = {
  mostrarInicio,
};
