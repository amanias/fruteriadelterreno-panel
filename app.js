const OWNER = 'amanias';
const REPO = 'fruteriadelterreno';
const BRANCH = 'main';
const STORAGE_KEY = 'gh_pat_fruteria_v1';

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

// Mostrar vista previa de la foto seleccionada
inputFoto.addEventListener('change', () => {
  const file = inputFoto.files[0];
  if (file) {
    preview.src = URL.createObjectURL(file);
    previewContainer.style.display = 'block';
    labelFoto.textContent = '🔄 Cambiar foto seleccionada';
  }
});

btnQuitarFoto.addEventListener('click', () => {
  inputFoto.value = '';
  preview.src = '';
  previewContainer.style.display = 'none';
  labelFoto.textContent = '📷 Hacer foto o elegir de galería';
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

// Subir todo junto en UN SOLO COMMIT atómico (Git Data API)
async function publicarCommitUnico(token, fotoBase64, texto) {
  // 1. Obtener referencia actual de main
  const refData = await ghFetch(`/git/ref/heads/${BRANCH}`, token);
  const ultimoCommitSha = refData.object.sha;

  // 2. Obtener el árbol base del último commit
  const commitData = await ghFetch(`/git/commits/${ultimoCommitSha}`, token);
  const baseTreeSha = commitData.tree.sha;

  const treeItems = [];

  // 3. Crear blob de texto primero (ligero e inmediato)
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

  // 4. Crear blob de foto después (con 1s de margen si hubo texto)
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

  // 5. Crear nuevo árbol con los archivos
  const nuevoTree = await ghFetch('/git/trees', token, {
    method: 'POST',
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: treeItems
    })
  });

  // 6. Crear el commit único
  const nuevoCommit = await ghFetch('/git/commits', token, {
    method: 'POST',
    body: JSON.stringify({
      message: 'chore: actualizar sugerencia desde app cliente',
      tree: nuevoTree.sha,
      parents: [ultimoCommitSha]
    })
  });

  // 7. Apuntar main al nuevo commit (dispara la GitHub Action una sola vez)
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
  if (!file && !texto) {
    return mostrarEstado('⚠️ Añade una foto o escribe una descripción antes de publicar.', 'err');
  }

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

    // Guardar clave si funcionó
    localStorage.setItem(STORAGE_KEY, token);
    cajaToken.style.display = 'none';
    btnCambiarToken.style.display = 'block';

    // Limpiar formulario
    inputFoto.value = '';
    preview.src = '';
    previewContainer.style.display = 'none';
    labelFoto.textContent = '📷 Hacer foto o elegir de galería';
    inputTexto.value = '';

    mostrarEstado('✅ ¡Publicado! En 1 o 2 minutos aparecerá actualizado en fruteriadelterreno.com.', 'ok');

    // Tiempo de enfriamiento de 15s para evitar doble envío accidental
    let segundos = 15;
    const intervalo = setInterval(() => {
      btnPublicar.textContent = `Espera ${segundos}s...`;
      segundos--;
      if (segundos < 0) {
        clearInterval(intervalo);
        btnPublicar.disabled = false;
        btnPublicar.textContent = 'Publicar en la web';
        enviando = false;
      }
    }, 1000);

  } catch (err) {
    console.error(err);
    enviando = false;
    btnPublicar.disabled = false;
    btnPublicar.textContent = 'Publicar en la web';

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
