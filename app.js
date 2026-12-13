const OWNER = 'amanias';
const REPO = 'fruteriadelterreno';
const BRANCH = 'main';
const STORAGE_KEY = 'gh_pat_fruteria_v1';
const URL_PRODUCCION = 'https://fruteriadelterreno.com';

const inputToken = document.getElementById('token');
const cajaToken = document.getElementById('cajaToken');
const inputCamara = document.getElementById('camara');
const inputFoto = document.getElementById('foto');
const previewContainer = document.getElementById('preview-container');
const preview = document.getElementById('preview');
const btnQuitarFoto = document.getElementById('btnQuitarFoto');
const inputTexto = document.getElementById('texto');
const btnPublicar = document.getElementById('btnPublicar');
const estado = document.getElementById('estado');
const btnCambiarToken = document.getElementById('btnCambiarToken');

let enviando = false;
let archivoSeleccionado = null;

function actualizarEstadoBoton() {
  if (enviando) return;
  const hayContenido = Boolean(archivoSeleccionado) || inputTexto.value.trim().length > 0;
  btnPublicar.disabled = !hayContenido;
}

function limpiarFormulario() {
  enviando = false;
  archivoSeleccionado = null;
  inputCamara.value = '';
  inputFoto.value = '';
  preview.src = '';
  previewContainer.style.display = 'none';
  inputTexto.value = '';
  estado.style.display = 'none';
  btnPublicar.textContent = 'Publicar en la web';
  actualizarEstadoBoton();
}

window.addEventListener('pageshow', limpiarFormulario);
limpiarFormulario();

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

function gestionarArchivo(file) {
  if (!file) return;
  archivoSeleccionado = file;
  preview.src = URL.createObjectURL(file);
  previewContainer.style.display = 'block';
  actualizarEstadoBoton();
}

inputCamara.addEventListener('change', () => gestionarArchivo(inputCamara.files[0]));
inputFoto.addEventListener('change', () => gestionarArchivo(inputFoto.files[0]));

btnQuitarFoto.addEventListener('click', () => {
  archivoSeleccionado = null;
  inputCamara.value = '';
  inputFoto.value = '';
  preview.src = '';
  previewContainer.style.display = 'none';
  actualizarEstadoBoton();
});

function mostrarEstado(mensaje, tipo) {
  estado.textContent = mensaje;
  estado.className = tipo;
  estado.style.display = 'block';
}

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
  const file = archivoSeleccionado;
  const texto = inputTexto.value.trim();

  if (!token) {
    cajaToken.style.display = 'block';
    return mostrarEstado('⚠️ Introduce primero la clave de autorización.', 'err');
  }
  if (!file && !texto) return;

  enviando = true;
  btnPublicar.disabled = true;
  btnPublicar.textContent = '⏳ Subiendo... No cierres';
  mostrarEstado('Preparando y enviando a la web...', 'info');

  try {
    let fotoBase64 = null;
    if (file) {
      fotoBase64 = await optimizarImagenBase64(file);
    }

    await publicarCommitUnico(token, fotoBase64, texto);

    localStorage.setItem(STORAGE_KEY, token);
    cajaToken.style.display = 'none';
    btnCambiarToken.style.display = 'block';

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