import { initFirebase, loadProducts, subscribeProducts } from './firebase.js';

const modal = document.getElementById('catalog-modal');
const gridEl = document.getElementById('catalog-grid');

function disableScroll() { document.documentElement.style.overflow = 'hidden'; document.body.style.overflow = 'hidden'; }
function enableScroll() { document.documentElement.style.overflow = ''; document.body.style.overflow = ''; }

let cachedProducts = [];

async function renderCatalog(productsArg) {
  if (!gridEl) return;
  gridEl.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted)">Cargando...</p>';
  try {
    const products = productsArg || cachedProducts || (await loadProducts((initFirebase()).db));
    gridEl.innerHTML = '';
    (products || []).forEach(p => {
      const div = document.createElement('div');
      div.className = 'card';
      div.innerHTML = `
        <img src="${p.image || 'https://via.placeholder.com/320x240?text=Sin+imagen'}" alt="${p.name}">
        <h3>${p.name}</h3>
        <p class="price">${p.price ? '$' + p.price : ''}</p>
        <div style="display:flex;gap:8px;justify-content:center;margin-top:8px;">
          <button class="btn secondary view" data-id="${p.id}">Ver</button>
          <button class="btn primary buy" data-id="${p.id}">Comprar</button>
        </div>
      `;
      gridEl.appendChild(div);
    });
    if (!products || !products.length) {
      gridEl.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted)">No hay productos para mostrar.</p>';
    }
  } catch (e) {
    gridEl.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted)">Error cargando productos.</p>';
    console.warn('Error al renderizar catálogo', e);
  }
}

function openModal() {
  if (!modal) return;
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  disableScroll();
  renderCatalog();
}

function closeModal() {
  if (!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  enableScroll();
}

// Event listeners
document.querySelectorAll('.open-catalog').forEach(btn => btn.addEventListener('click', openModal));
if (modal) {
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  const closeBtn = modal.querySelector('.modal-close');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
}

// Suscribirse a cambios en productos para actualizar cache y vista cuando esté abierto
try {
  const { db } = initFirebase();
  if (db) {
    subscribeProducts(db, (products) => {
      cachedProducts = products || [];
      if (modal && modal.classList.contains('open')) renderCatalog(cachedProducts);
    });
  }
} catch (e) { console.warn('No se pudo suscribir a productos para catálogo', e); }

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal && modal.classList.contains('open')) closeModal(); });

// Delegated actions inside catalog
if (gridEl) {
  gridEl.addEventListener('click', (e) => {
    const buy = e.target.closest('.buy');
    const view = e.target.closest('.view');
    if (buy) {
      const id = buy.dataset.id;
      // Acción de ejemplo: mostrar alerta (reemplazar por proceso de compra)
      alert('Comprar producto: ' + id);
    }
    if (view) {
      const id = view.dataset.id;
      alert('Ver producto: ' + id);
    }
  });
}
