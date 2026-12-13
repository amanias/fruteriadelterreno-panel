const OWNER = 'amanias';
const REPO = 'fruteriadelterreno';
const BRANCH = 'main';
const STORAGE_KEY = 'gh_pat_fruteria_v1';
const URL_PRODUCCION = 'https://fruteriadelterreno.com';

const inputToken = document.getElementById('token');
const cajaToken = document.getElementById('cajaToken');
const inputFoto = document.getElementById('foto');
const labelFoto = document.getElementById('labelFoto');
const previewContainer = document.getElementById('preview-container');
const preview = document.getElementById('preview');
const btnQuitarFoto = document.getElementById('btnQuitarFoto');
const inputTexto = document.getElementById('texto');
const btnPublicar = document.getElementById('btnPublicar');
const estado = document.getElementById('estado');
const btnCambiarToken = document.getElementById('btnCambiarToken');

let enviando = false;

// Activar botón solo si hay foto o texto
function actualizarEstadoBoton() {
  if (enviando) return;
  const hayContenido = (inputFoto.files && inputFoto.files.length > 0) || inputTexto.value.trim().length > 0;
  btnPublicar.disabled = !hayContenido;
  btnPublicar.style.opacity = hayContenido ? '1' : '0.45';
  btnPublicar.style.cursor = hayContenido ? 'pointer' : 'not-allowed';
}

// Limpiar formulario por completo al abrir o volver atrás en el móvil
function limpiarFormulario() {
  enviando = false;
  inputFoto.value = '';
  preview.src = '';
  previewContainer.style.display = 'none';
  labelFoto.textContent = '📷 Hacer foto o elegir de galería';
  inputTexto.value = '';
  estado.style.display = 'none';
  btnPublicar.textContent = 'Publicar en la web';
  actualizarEstadoBoton();
}

window.addEventListener('pageshow', limpiarFormulario);
limpiarFormulario();

// Comprobar si ya hay una clave guardada
const tokenGuardado = localStorage.getItem(STORAGE_KEY);
if (tokenGuardado) {
  inputToken.value = tokenGuardado;
  cajaToken.style.display = 'none';
} else {
  btnCambiarToken.style.display = 'none';
}

btnCambiarToken.addEventListener('click', () => {
  cajaToken.style.display = 'block';
  inputToken.focus();
});

inputTexto.addEventListener('input', actualizarEstadoBoton);

inputFoto.addEventListener('change', () => {
  const file = inputFoto.files[0];
  if (file) {
    preview.src = URL.createObjectURL(file);
    previewContainer.style.display = 'block';
    labelFoto.textContent = '🔄 Cambiar foto seleccionada';
  }
  actualizarEstadoBoton();
});

btnQuitarFoto.addEventListener('click', () => {
  inputFoto.value = '';
  preview.src = '';
  previewContainer.style.display = 'none';
  labelFoto.textContent = '📷 Hacer foto o elegir de galería';
  actualizarEstadoBoton();
});

function mostrarEstado(mensaje, tipo) {
  estado.textContent = mensaje;
  estado.className = tipo;
  estado.style.display = 'block';
}

// Optimizar imagen en el móvil antes de subir (máx 1400px, calidad 0.88)
function optimizarImagenBase64(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const MAX_LADO = 1400;
      let { width, height } = img;
      if (width > MAX_LADO || height > MAX_LADO) {
        if (width > height) {
          height = Math.round((height * MAX_LADO) / width);
          width = MAX_LADO;
        } else {
          width = Math.round((width * MAX_LADO) / height);
          height = MAX_LADO;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      resolve(dataUrl.split(',')[1]);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo procesar la imagen seleccionada.'));
    };
    img.src = url;
  });
}

// Peticiones a la API de GitHub
async function ghFetch(endpoint, token, options = {}) {
  const host = ['api', 'github', 'com'].join('.');
  const baseUrl = `https://${host}/repos/`;
  const res = await fetch(`${baseUrl}${OWNER}/${REPO}${endpoint}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github+json',
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Error HTTP ${res.status}`);
  }
  return res.json();
}

// Subir todo junto en UN SOLO COMMIT atómico
async function publicarCommitUnico(token, fotoBase64, texto) {
  const refData = await ghFetch(`/git/ref/heads/${BRANCH}`, token);
  const ultimoCommitSha = refData.object.sha;

  const commitData = await ghFetch(`/git/commits/${ultimoCommitSha}`, token);
  const baseTreeSha = commitData.tree.sha;

  const treeItems = [];

  if (texto) {
    const blobTexto = await ghFetch('/git/blobs', token, {
      method: 'POST',
      body: JSON.stringify({ content: textoABase64(texto), encoding: 'base64' })
    });
    treeItems.push({
      path: 'img/sugerencias/descripcion.txt',
      mode: '100644',
      type: 'blob',
      sha: blobTexto.sha
    });
  }

  if (fotoBase64) {
    if (texto) {
      await new Promise((r) => setTimeout(r, 1000));
    }
    const blobFoto = await ghFetch('/git/blobs', token, {
      method: 'POST',
      body: JSON.stringify({ content: fotoBase64, encoding: 'base64' })
    });
    treeItems.push({
      path: 'img/sugerencias/sugerencia.jpg',
      mode: '100644',
      type: 'blob',
      sha: blobFoto.sha
    });
  }

  const nuevoTree = await ghFetch('/git/trees', token, {
    method: 'POST',
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: treeItems
    })
  });

  const nuevoCommit = await ghFetch('/git/commits', token, {
    method: 'POST',
    body: JSON.stringify({
      message: 'chore: actualizar sugerencia desde app cliente',
      tree: nuevoTree.sha,
      parents: [ultimoCommitSha]
    })
  });

  await ghFetch(`/git/refs/heads/${BRANCH}`, token, {
    method: 'PATCH',
    body: JSON.stringify({ sha: nuevoCommit.sha })
  });
}

btnPublicar.addEventListener('click', async () => {
  if (enviando) return;

  const token = inputToken.value.trim();
  const file = inputFoto.files[0];
  const texto = inputTexto.value.trim();

  if (!token) {
    cajaToken.style.display = 'block';
    return mostrarEstado('⚠️ Introduce primero la clave de autorización.', 'err');
  }
  if (!file && !texto) return;

  enviando = true;
  btnPublicar.disabled = true;
  btnPublicar.style.opacity = '0.7';
  btnPublicar.textContent = '⏳ Subiendo... No cierres';
  mostrarEstado('Preparando y enviando a la web...', 'info');

  try {
    let fotoBase64 = null;
    if (file) {
      fotoBase64 = await optimizarImagenBase64(file);
    }

    await publicarCommitUnico(token, fotoBase64, texto);

    // Guardar clave si funcionó
    localStorage.setItem(STORAGE_KEY, token);
    cajaToken.style.display = 'none';
    btnCambiarToken.style.display = 'block';

    // Dejamos foto y texto visibles para repasar durante 33s
    let segundos = 33;
    mostrarEstado(`✅ ¡Publicado! Repasa tu anuncio; abriendo la web en ${segundos}s...`, 'ok');

    const intervalo = setInterval(() => {
      segundos--;
      btnPublicar.textContent = `Abriendo web en ${segundos}s...`;
      mostrarEstado(`✅ ¡Publicado! Repasa tu anuncio; abriendo la web en ${segundos}s...`, 'ok');

      if (segundos <= 0) {
        clearInterval(intervalo);
        window.location.href = URL_PRODUCCION;
      }
    }, 1000);

  } catch (err) {
    console.error(err);
    enviando = false;
    btnPublicar.textContent = 'Publicar en la web';
    actualizarEstadoBoton();

    if (err.message.includes('Bad credentials') || err.message.includes('401')) {
      localStorage.removeItem(STORAGE_KEY);
      cajaToken.style.display = 'block';
      mostrarEstado('❌ La clave de acceso no es válida. Revísala e inténtalo de nuevo.', 'err');
    } else {
      mostrarEstado('❌ Error al enviar: ' + err.message, 'err');
    }
  }
});

// Convertir texto con emojis y tildes a Base64 de forma segura
function textoABase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

// Registrar service worker para PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js');
  });
}