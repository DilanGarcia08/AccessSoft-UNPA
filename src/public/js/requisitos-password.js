// RN-03: ofrece una ayuda visual; la validación definitiva se realiza en el servidor.
const campoPassword = document.querySelector('[data-password-requisitos]');
const listaRequisitos = document.querySelector('[data-requisitos-password]');

if (campoPassword && listaRequisitos) {
  const caracteresEspeciales = listaRequisitos.dataset.caracteres || '';
  const requisitos = [...listaRequisitos.querySelectorAll('[data-requisito]')];

  function evaluar(password, requisito) {
    switch (requisito.dataset.requisito) {
      case 'longitud':
        return [...password].length >= Number(requisito.dataset.minimo);
      case 'mayuscula':
        return /[A-Z]/.test(password);
      case 'minuscula':
        return /[a-z]/.test(password);
      case 'numero':
        return /[0-9]/.test(password);
      case 'especial':
        return [...caracteresEspeciales].some((caracter) =>
          password.includes(caracter)
        );
      default:
        return false;
    }
  }

  function actualizarRequisitos() {
    for (const requisito of requisitos) {
      const cumple = evaluar(campoPassword.value, requisito);
      const icono = requisito.querySelector('.requisito__icono');
      const estado = requisito.querySelector('[data-estado-requisito]');
      requisito.classList.toggle('requisito--cumple', cumple);
      icono.textContent = cumple ? '✓' : '○';
      estado.textContent = cumple
        ? listaRequisitos.dataset.textoCumple
        : listaRequisitos.dataset.textoFalta;
    }
  }

  campoPassword.addEventListener('input', actualizarRequisitos);
  actualizarRequisitos();
}
