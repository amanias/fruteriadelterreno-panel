const OWNER = 'amanias';
const REPO = 'fruteriadelterreno';
const BRANCH = 'main';
const STORAGE_KEY = 'gh_pat_fruteria_v1';
const URL_PRODUCCION = 'https://fruteriadelterreno.com';

const inputToken = document.getElementById('token');
const cajaToken = document.getElementById('cajaToken');
const inputCamara = document.getElementById('camara');
const inputFoto = document.getElementById('foto');
const fotoAcciones = document.querySelector('.foto-acciones');
const previewContainer = document.getElementById('preview-container');
const preview = document.getElementById('preview');
const btnQuitarFoto = document.getElementById('btnQuitarFoto');
const inputTexto = document.getElementById('texto');
const btnPublicar = document.getElementById('btnPublicar');
const btnLimpiar = document.getElementById('btnLimpiar');
const btnCerrar = document.getElementById('btnCerrar');
const estado = document.getElementById('estado');
const btnCambiarToken = document.getElementById('btnCambiarToken');
const btnNotificar = document.getElementById('btnNotificar');

let estadoApp = 'INICIAL'; // INICIAL | EDITANDO | PUBLICANDO | PUBLICADO
let archivoSeleccionado = null;
let intervaloVigilante = null;

function bloquearCampos(bloquear) {
  inputTexto.disabled = bloquear;
  btnQuitarFoto.style.display = bloquear ? 'none' : 'block';
  if (bloquear) {
    fotoAcciones.classList.add('foto-bloqueada');
  } else {
    fotoAcciones.classList.remove('foto-bloqueada');
  }
}

function sincronizarInterfaz() {
  const hayContenido = Boolean(archivoSeleccionado) || inputTexto.value.trim().length > 0;

  if (estadoApp === 'INICIAL' || estadoApp === 'EDITANDO') {
    bloquearCampos(false);
    btnPublicar.classList.remove('btn-ver-web');
    btnPublicar.textContent = 'Publicar en la web';
    btnLimpiar.textContent = 'Limpiar formulario';

    if (hayContenido) {
      estadoApp = 'EDITANDO';
      btnPublicar.disabled = false;
      btnNotificar.disabled = true;
      btnLimpiar.disabled = false;
      btnCerrar.disabled = true;
    } else {
      estadoApp = 'INICIAL';
      btnPublicar.disabled = true;
      btnNotificar.textContent = '🔔 Enviar notificación';
      btnNotificar.disabled = false;
      btnLimpiar.disabled = true;
      btnCerrar.disabled = false;
    }
  } else if (estadoApp === 'PUBLICANDO') {
    bloquearCampos(true);
    btnPublicar.classList.remove('btn-ver-web');
    btnPublicar.disabled = true;
    btnNotificar.disabled = true;
    btnLimpiar.textContent = 'Limpiar formulario';
    btnLimpiar.disabled = true;
    btnCerrar.disabled = true;
  } else if (estadoApp === 'PUBLICADO') {
    bloquearCampos(true);
    btnPublicar.classList.add('btn-ver-web');
    btnPublicar.textContent = '👀 Ver en la web';
    btnPublicar.disabled = false;
    btnNotificar.textContent = '🔔 Enviar notificación';
    btnNotificar.disabled = false;
    btnLimpiar.textContent = 'Modificar';
    btnLimpiar.disabled = false;
    btnCerrar.disabled = false;
  }
}

function limpiarFormularioCompleto() {
  if (intervaloVigilante) {
    clearInterval(intervaloVigilante);
    intervaloVigilante = null;
  }
  archivoSeleccionado = null;
  inputCamara.value = '';
  inputFoto.value = '';
  preview.src = '';
  previewContainer.style.display = 'none';
  inputTexto.value = '';
  estado.style.display = 'none';
  estadoApp = 'INICIAL';
  sincronizarInterfaz();
}

window.addEventListener('pageshow', limpiarFormularioCompleto);
limpiarFormularioCompleto();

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

function guardarTokenSiValido(token) {
  const limpio = token.trim();
  if (!limpio || localStorage.getItem(STORAGE_KEY) === limpio) return;
  localStorage.setItem(STORAGE_KEY, limpio);
  cajaToken.style.display = 'none';
  btnCambiarToken.style.display = 'block';
}

inputTexto.addEventListener('input', () => {
  if (estadoApp === 'INICIAL' || estadoApp === 'EDITANDO') {
    sincronizarInterfaz();
  }
});

function gestionarArchivo(file) {
  if (!file) return;
  archivoSeleccionado = file;
  preview.src = URL.createObjectURL(file);
  previewContainer.style.display = 'block';
  sincronizarInterfaz();
}

inputCamara.addEventListener('change', () => gestionarArchivo(inputCamara.files[0]));
inputFoto.addEventListener('change', () => gestionarArchivo(inputFoto.files[0]));

btnQuitarFoto.addEventListener('click', () => {
  archivoSeleccionado = null;
  inputCamara.value = '';
  inputFoto.value = '';
  preview.src = '';
  previewContainer.style.display = 'none';
  sincronizarInterfaz();
});

btnLimpiar.addEventListener('click', () => {
  if (estadoApp === 'PUBLICADO') {
    estado.style.display = 'none';
    estadoApp = 'EDITANDO';
    sincronizarInterfaz();
  } else {
    limpiarFormularioCompleto();
  }
});

btnCerrar.addEventListener('click', () => {
  guardarTokenSiValido(inputToken.value);
  limpiarFormularioCompleto();

  const esAppInstalada = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const esMovil = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  if (esAppInstalada || esMovil) {
    window.close();
  } else {
    window.location.href = URL_PRODUCCION;
  }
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
  if (res.status === 204) return null;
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

  return nuevoCommit.sha;
}

btnPublicar.addEventListener('click', async () => {
  if (estadoApp === 'PUBLICADO') {
    window.location.href = URL_PRODUCCION;
    return;
  }

  if (estadoApp !== 'EDITANDO') return;

  const token = inputToken.value.trim();
  const file = archivoSeleccionado;
  const texto = inputTexto.value.trim();

  if (!token) {
    cajaToken.style.display = 'block';
    return mostrarEstado('⚠️ Introduce primero la clave de autorización.', 'err');
  }
  if (!file && !texto) return;

  estadoApp = 'PUBLICANDO';
  sincronizarInterfaz();
  btnPublicar.textContent = '⏳ Subiendo... No cierres';
  mostrarEstado('Preparando y enviando a la web...', 'info');

  try {
    let fotoBase64 = null;
    if (file) {
      fotoBase64 = await optimizarImagenBase64(file);
    }

    const commitSha = await publicarCommitUnico(token, fotoBase64, texto);

    guardarTokenSiValido(token);

    let transcurridos = 0;
    mostrarEstado(`✅ ¡Enviado! Repasa tu anuncio mientras se publica.`, 'ok');
    btnPublicar.textContent = '⏳ Publicando (0s)...';

    intervaloVigilante = setInterval(async () => {
      transcurridos++;
      btnPublicar.textContent = `⏳ Publicando (${transcurridos}s)...`;

      if (transcurridos === 34) {
        btnCerrar.disabled = false;
        btnLimpiar.textContent = 'Modificar';
        mostrarEstado(
          '⏳ ¡Parece los servidores están lentos!!!\n\nPuedes cerrar tu aplicación y enviar la notificación cuando esté publicado.',
          'info'
        );
      }

      if (transcurridos % 5 === 0) {
        try {
          const runsData = await ghFetch(`/actions/runs?branch=${BRANCH}&per_page=10`, token);
          const misRuns = runsData.workflow_runs.filter((r) => r.head_sha === commitSha);

          if (misRuns.length > 0 && misRuns.every((r) => r.status === 'completed')) {            
            clearInterval(intervaloVigilante);
            intervaloVigilante = null;
            estadoApp = 'PUBLICADO';
            sincronizarInterfaz();
            mostrarEstado('🎉 ¡Publicado correctamente! Ya puedes verlo en la web o modificarlo si ves algún fallo.', 'ok');
          }
        } catch (e) {
          console.warn('Reintentando lectura de Actions...', e);
        }
      }
    }, 1000);

  } catch (err) {
    console.error(err);
    estadoApp = 'EDITANDO';
    sincronizarInterfaz();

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

btnNotificar.addEventListener('click', async () => {
  const token = inputToken.value.trim();

  if (!token) {
    cajaToken.style.display = 'block';
    return mostrarEstado('⚠️ Introduce primero la clave de autorización.', 'err');
  }

  btnNotificar.disabled = true;
  btnNotificar.textContent = '⏳ Enviando aviso...';
  mostrarEstado('Enviando notificación a los clientes...', 'info');

  try {
    await ghFetch('/actions/workflows/notificar.yml/dispatches', token, {
      method: 'POST',
      body: JSON.stringify({ ref: BRANCH })
    });

    guardarTokenSiValido(token);
    btnNotificar.textContent = '✅ Notificación enviada';
    mostrarEstado('🔔 ¡Notificación enviada! En unos segundos llegará a los móviles.', 'ok');
  } catch (err) {
    console.error(err);
    btnNotificar.textContent = '🔔 Enviar notificación';
    btnNotificar.disabled = false;
    mostrarEstado('❌ Error al notificar: ' + err.message, 'err');
  }
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js');
  });
}