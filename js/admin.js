import { initFirebase, loadProducts, addProduct, updateProduct, deleteProduct, uploadImage, subscribeProducts } from './firebase.js';
import { resolveImageUrl } from './image-utils.js';

const { app, db, storage } = initFirebase();

const form = document.getElementById('product-form');
const nameInput = document.getElementById('p-name');
const descInput = document.getElementById('p-desc');
const priceInput = document.getElementById('p-price');
const stockInput = document.getElementById('p-stock');
const imageInput = document.getElementById('p-image');
const preview = document.getElementById('p-preview');
const grid = document.getElementById('admin-products-grid');
const chooseFromCatalogBtn = document.getElementById('choose-from-catalog');
const imagePickerModal = document.getElementById('image-picker-modal');
const imagePickerGrid = document.getElementById('image-picker-grid');
const linkInput = document.getElementById('p-image-link');
const statusEl = document.getElementById('admin-status');

let selectedImageFromCatalog = null; // para nuevo producto
let imagePickerCallback = null; // callback al abrir el picker
let linkPreviewTimer = null;

let productsCache = [];

function getErrorMessage(err) {
  if (!err) return 'Error desconocido';
  if (typeof err === 'string') return err;
  if (err?.message) return err.message;
  try { return JSON.stringify(err); } catch (e) { return String(err); }
}

function showStatus(message, { type = 'info', details = null, autoHide = true, timeout = 6000 } = {}) {
  if (!statusEl) return;
  const id = 's' + Date.now();
  statusEl.className = 'admin-status ' + type;
  statusEl.innerHTML = `
    <div class="msg">${escapeHtml(message)}</div>
    <div style="display:flex;gap:8px;align-items:center">
      ${details ? `<button class="detail-toggle" data-target="${id}">Ver detalles</button>` : ''}
      <button class="close-status" aria-label="Cerrar">×</button>
    </div>
    ${details ? `<div class="details" id="${id}" style="display:none;margin-top:8px;"><pre style="white-space:pre-wrap;margin:0">${escapeHtml(String(details))}</pre></div>` : ''}
  `;

  const closeBtn = statusEl.querySelector('.close-status');
  if (closeBtn) closeBtn.addEventListener('click', hideStatus);
  const toggle = statusEl.querySelector('.detail-toggle');
  if (toggle) toggle.addEventListener('click', () => {
    const target = document.getElementById(toggle.dataset.target);
    if (!target) return;
    const isShown = target.style.display === 'block';
    target.style.display = isShown ? 'none' : 'block';
  });

  if (autoHide) {
    setTimeout(() => {
      if (statusEl) hideStatus();
    }, timeout);
  }
}

function hideStatus() {
  if (!statusEl) return;
  statusEl.innerHTML = '';
  statusEl.className = 'admin-status';
}

imageInput.addEventListener('change', () => {
  const f = imageInput.files && imageInput.files[0];
  if (f) {
    preview.src = URL.createObjectURL(f);
    preview.style.display = 'block';
    // si subes un archivo, descartamos la selección previa del catálogo
    selectedImageFromCatalog = null;
    if (linkInput) linkInput.value = '';
  } else {
    preview.src = '';
    preview.style.display = 'none';
  }
});

// Previsualizar la imagen cuando el usuario introduce una URL
if (linkInput) {
  linkInput.addEventListener('input', () => {
    clearTimeout(linkPreviewTimer);
    linkPreviewTimer = setTimeout(() => {
      const val = (linkInput.value || '').trim();
      if (!val) {
        preview.src = '';
        preview.style.display = 'none';
        return;
      }
      // si se pega una URL, descartamos archivo local y selección del catálogo
      try { imageInput.value = ''; } catch (e) { /* ignore */ }
      selectedImageFromCatalog = null;

      // Try to resolve the URL (handles Imgur page links and common variants)
      try {
        const resolved = await resolveImageUrl(val);
        preview.src = resolved;
        preview.style.display = 'block';
        // normalize input to resolved absolute URL
        linkInput.value = resolved;
      } catch (e) {
        preview.src = '';
        preview.style.display = 'none';
        showStatus('No se pudo cargar la imagen desde la URL', { type: 'error', details: 'Comprueba la URL o que el recurso permita CORS.', autoHide: true });
      }
    }, 450);
  });
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!db) { showStatus('Firebase no configurado. Comprueba `js/firebase.js`', { type: 'error', autoHide: false }); return; }
  const name = nameInput.value.trim();
  const description = descInput.value.trim();
  const price = parseFloat(priceInput.value) || 0;
  const stock = parseInt(stockInput.value, 10) || 0;
  const file = imageInput.files && imageInput.files[0];

  let imageData = null;
  if (file && storage) {
    imageData = await uploadImage(storage, file);
  }

  // Priorizar upload de archivo > campo URL (manual o seleccionado del catálogo) > selectedImageFromCatalog
  const linkVal = linkInput ? (linkInput.value || '').trim() : '';
  const imageUrl = imageData ? imageData.url : (linkVal || selectedImageFromCatalog || '');

  const product = {
    name,
    description,
    price: price.toFixed(2),
    stock,
    image: imageUrl
  };

  try {
    console.log('Añadiendo producto:', product);
    const usedCatalogImage = !!selectedImageFromCatalog || (!!linkInput && !!linkInput.value);
    const newId = await addProduct(db, product);
    form.reset();
    preview.style.display = 'none';
    selectedImageFromCatalog = null;
    if (linkInput) linkInput.value = '';
    await renderProducts();
    let details = `ID: ${newId}`;
    if (usedCatalogImage) details += '\nImagen tomada de Catalogo/Imagenes (no subida a Storage).';
    showStatus('Producto añadido correctamente', { type: 'success', details });
  } catch (err) {
    console.error(err);
    showStatus('Error al añadir producto', { type: 'error', details: getErrorMessage(err), autoHide: false });
  }
});

// --- Selector de imágenes (modal) ---
function openImagePicker(callback) {
  imagePickerCallback = callback || null;
  if (!imagePickerModal) return;
  imagePickerModal.classList.add('open');
  imagePickerModal.setAttribute('aria-hidden', 'false');
  document.documentElement.style.overflow = 'hidden'; document.body.style.overflow = 'hidden';
  loadImagesForPicker();
}

function closeImagePicker() {
  if (!imagePickerModal) return;
  imagePickerModal.classList.remove('open');
  imagePickerModal.setAttribute('aria-hidden', 'true');
  document.documentElement.style.overflow = ''; document.body.style.overflow = '';
  imagePickerGrid.innerHTML = '';
  imagePickerCallback = null;
}

async function loadImagesForPicker() {
  if (!imagePickerGrid) return;
  imagePickerGrid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted)">Cargando imágenes...</p>';

  if (!imagePickerGrid) return;
  imagePickerGrid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted)">Cargando imágenes de Catalogo/Imagenes...</p>';

  // 1) Intentar cargar manifest específico de Catalogo/Imagenes
  try {
    const resp = await fetch('/Catalogo/Imagenes/manifest.json', { cache: 'no-store' });
    if (resp.ok) {
      const files = await resp.json();
      imagePickerGrid.innerHTML = '';
      if (!files || !files.length) {
        imagePickerGrid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted)">No hay imágenes en Catalogo/Imagenes.</p>';
        return;
      }
      files.forEach(fname => {
        const url = '/Catalogo/Imagenes/' + fname;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'image-option card';
        btn.dataset.url = url;
        btn.innerHTML = `<img src="${url}" alt="${fname}" style="width:100%;height:140px;object-fit:cover;display:block;border-radius:8px;">`;
        imagePickerGrid.appendChild(btn);
      });
      return;
    }
  } catch (err) {
    console.warn('No se pudo leer /Catalogo/Imagenes/manifest.json:', err);
  }

  // 2) Si no existe, intentar filtrar del manifest recursivo /Catalogo/manifest.json
  try {
    const manifestResp = await fetch('/Catalogo/manifest.json', { cache: 'no-store' });
    if (manifestResp.ok) {
      const files = await manifestResp.json();
      const images = (files || []).filter(f => f.startsWith('Imagenes/'));
      imagePickerGrid.innerHTML = '';
      if (!images.length) {
        imagePickerGrid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted)">No hay imágenes en Catalogo/Imagenes.</p>';
        return;
      }
      images.forEach(rel => {
        const url = '/Catalogo/' + rel;
        const fname = rel.split('/').pop();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'image-option card';
        btn.dataset.url = url;
        btn.innerHTML = `<img src="${url}" alt="${fname}" style="width:100%;height:140px;object-fit:cover;display:block;border-radius:8px;">`;
        imagePickerGrid.appendChild(btn);
      });
      return;
    }
  } catch (err) {
    console.warn('No se pudo leer /Catalogo/manifest.json:', err);
  }

  // 3) Si todo falla, mostrar mensaje claro (no fallback a Firestore)
  imagePickerGrid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted)">No se encontraron archivos en Catalogo/Imagenes.</p>';
}

if (chooseFromCatalogBtn) {
  chooseFromCatalogBtn.addEventListener('click', () => {
    openImagePicker((url) => {
      const abs = (typeof url === 'string' && url.startsWith('http')) ? url : (location.origin + url);
      selectedImageFromCatalog = abs;
      if (linkInput) linkInput.value = abs;
      preview.src = abs;
      preview.style.display = 'block';
      imageInput.value = '';
    });
  });
}

if (imagePickerModal) {
  imagePickerModal.addEventListener('click', (e) => { if (e.target === imagePickerModal) closeImagePicker(); });
  const closeBtn = imagePickerModal.querySelector('.modal-close');
  if (closeBtn) closeBtn.addEventListener('click', closeImagePicker);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && imagePickerModal.classList.contains('open')) closeImagePicker(); });
  if (imagePickerGrid) {
    imagePickerGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.image-option');
      if (!btn) return;
      const url = btn.dataset.url;
      const abs = (typeof url === 'string' && url.startsWith('http')) ? url : (location.origin + url);
      if (imagePickerCallback) imagePickerCallback(abs);
      else {
        selectedImageFromCatalog = abs;
        if (linkInput) linkInput.value = abs;
        preview.src = abs; preview.style.display = 'block';
      }
      closeImagePicker();
    });
  }
}

async function renderProducts(productsArg) {
  grid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted)">Cargando...</p>';
  try {
    const products = productsArg || (await loadProducts(db));
    productsCache = products || [];
    grid.innerHTML = '';
    if (!products || !products.length) {
      grid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted)">No hay productos.</p>';
      return;
    }

    products.forEach(p => {
      const el = document.createElement('article');
      el.className = 'card';
      el.dataset.id = p.id;
      el.innerHTML = `
        <img src="${p.image || 'https://via.placeholder.com/320x240?text=Sin+imagen'}" alt="${p.name}">
        <h3>${p.name}</h3>
        <p class="price">${p.price ? '$' + p.price : ''}</p>
        <p class="small">Stock: <strong>${p.stock || 0}</strong></p>
        <p class="small">${p.description || ''}</p>
        <div style="display:flex;gap:8px;justify-content:center;margin-top:8px;">
          <button class="btn secondary edit" data-id="${p.id}">Editar</button>
          <button class="btn tertiary delete" data-id="${p.id}">Eliminar</button>
        </div>
      `;
      grid.appendChild(el);
    });
  } catch (err) {
    console.error(err);
    grid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted)">Error al cargar productos.</p>';
  }
}

grid.addEventListener('click', async (e) => {
  const editBtn = e.target.closest('.edit');
  const delBtn = e.target.closest('.delete');
  if (editBtn) {
    const id = editBtn.dataset.id;
    const product = productsCache.find(x => x.id === id);
    if (!product) { showStatus('Producto no encontrado', { type: 'error', autoHide: false }); return; }
    openInlineEditor(editBtn.closest('.card'), product);
  }
  if (delBtn) {
    const id = delBtn.dataset.id;
    if (!confirm('Eliminar producto? Esta acción no se puede deshacer.')) return;
    try {
      await deleteProduct(db, id);
      await renderProducts();
      showStatus('Producto eliminado', { type: 'success', details: `ID: ${id}` });
    } catch (err) {
      console.error(err);
      showStatus('Error al eliminar producto', { type: 'error', details: getErrorMessage(err), autoHide: false });
    }
  }
});

function openInlineEditor(cardEl, product) {
  const originalHTML = cardEl.innerHTML;
  cardEl.innerHTML = `
    <form class="edit-form">
      <label>Nombre<br><input name="name" value="${escapeHtml(product.name || '')}" required></label>
      <label>Descripción<br><textarea name="description">${escapeHtml(product.description || '')}</textarea></label>
      <label>Precio<br><input name="price" type="number" step="0.01" value="${product.price || ''}"></label>
      <label>Stock<br><input name="stock" type="number" value="${product.stock || 0}"></label>
          <label>Imagen (reemplazar)<br><input name="image" type="file" accept="image/*"></label>
          <button type="button" class="btn secondary choose-from-catalog">Elegir de catálogo</button>
          <label>Imagen URL<br><input name="imageLink" type="url" value="${escapeHtml(product.image || '')}" placeholder="https://..."></label>
          <div class="edit-img-preview-wrap"><img class="edit-preview" src="${product.image || ''}" alt="" style="${product.image ? 'display:block;' : 'display:none;'} width:120px;height:120px;object-fit:cover;border-radius:8px;margin-top:8px;"></div>
      <div style="display:flex;gap:8px;margin-top:8px;">
        <button class="btn primary save">Guardar</button>
        <button class="btn secondary cancel" type="button">Cancelar</button>
      </div>
    </form>
  `;

  const formEl = cardEl.querySelector('.edit-form');
  const saveBtn = cardEl.querySelector('.save');
  const cancelBtn = cardEl.querySelector('.cancel');
  const chooseBtn = cardEl.querySelector('.choose-from-catalog');
  let selectedImageForEdit = null;

  if (chooseBtn) {
    chooseBtn.addEventListener('click', () => {
      openImagePicker((url) => {
        const abs = (typeof url === 'string' && url.startsWith('http')) ? url : (location.origin + url);
        selectedImageForEdit = abs;
        const img = cardEl.querySelector('.edit-preview');
        const linkField = cardEl.querySelector('input[name="imageLink"]');
        if (linkField) linkField.value = abs;
        if (img) { img.src = abs; img.style.display = 'block'; }
      });
    });
  }

  // Previsualizar la URL en el editor inline mientras el usuario escribe (debounce)
  const linkField = cardEl.querySelector('input[name="imageLink"]');
  if (linkField) {
    let inlineLinkTimer = null;
    linkField.addEventListener('input', () => {
      clearTimeout(inlineLinkTimer);
      inlineLinkTimer = setTimeout(() => {
        const v = (linkField.value || '').trim();
        const img = cardEl.querySelector('.edit-preview');
        if (!v) { if (img) img.style.display = 'none'; return; }
        try {
          const resolved = await resolveImageUrl(v);
          if (img) { img.src = resolved; img.style.display = 'block'; }
          linkField.value = resolved;
        } catch (err) {
          if (img) img.style.display = 'none';
          console.warn('No se pudo cargar la imagen (inline):', v, err);
        }
      }, 350);
    });
  }

  cancelBtn.addEventListener('click', () => { cardEl.innerHTML = originalHTML; });

  formEl.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(formEl);
    const updated = {
      name: (f.get('name') || '').trim(),
      description: (f.get('description') || '').trim(),
      price: (parseFloat(f.get('price')) || 0).toFixed(2),
      stock: parseInt(f.get('stock'), 10) || 0
    };

    const file = formEl.querySelector('input[name="image"]').files[0];
    const linkVal = (formEl.querySelector('input[name="imageLink"]') || {}).value || '';
    try {
      if (file && storage) {
        const img = await uploadImage(storage, file);
        if (img && img.url) updated.image = img.url;
      } else if (linkVal && linkVal.trim()) {
        updated.image = linkVal.trim();
      } else if (selectedImageForEdit) {
        updated.image = selectedImageForEdit;
      }
      await updateProduct(db, product.id, updated);
      await renderProducts();
      showStatus('Producto actualizado', { type: 'success', details: `ID: ${product.id}` });
    } catch (err) {
      console.error(err);
      showStatus('Error al actualizar producto', { type: 'error', details: getErrorMessage(err), autoHide: false });
    }
  });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Inicializar
// Inicializar suscripción en tiempo real (si hay DB)
if (db) {
  try {
    subscribeProducts(db, (products) => {
      productsCache = products || [];
      renderProducts(products);
    });
  } catch (e) {
    console.warn('No se pudo suscribir a productos, cargando una vez.', e);
    renderProducts();
  }
} else {
  renderProducts();
}
