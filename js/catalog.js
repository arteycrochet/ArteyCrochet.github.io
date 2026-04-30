import { initFirebase, loadProducts, subscribeProducts } from './firebase.js';
import { resolveImageUrl } from './image-utils.js';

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
    (products || []).forEach(async (p) => {
      const div = document.createElement('div');
      div.className = 'card';

      const imgWrap = document.createElement('div');
      const img = document.createElement('img');
      img.alt = p.name || '';
      img.src = 'https://via.placeholder.com/320x240?text=Cargando...';
      img.style.width = '100%';
      img.style.height = '140px';
      img.style.objectFit = 'cover';
      img.style.display = 'block';
      img.style.borderRadius = '8px';
      imgWrap.appendChild(img);

      const title = document.createElement('h3'); title.textContent = p.name || '';
      const price = document.createElement('p'); price.className = 'price'; price.textContent = p.price ? '$' + p.price : '';
      const actions = document.createElement('div'); actions.style.cssText = 'display:flex;gap:8px;justify-content:center;margin-top:8px;';
      const viewBtn = document.createElement('button'); viewBtn.className = 'btn secondary view'; viewBtn.type = 'button'; viewBtn.dataset.id = p.id; viewBtn.textContent = 'Ver';
      const buyBtn = document.createElement('button'); buyBtn.className = 'btn primary buy'; buyBtn.type = 'button'; buyBtn.dataset.id = p.id; buyBtn.textContent = 'Comprar';
      actions.appendChild(viewBtn); actions.appendChild(buyBtn);

      div.appendChild(img);
      div.appendChild(title);
      div.appendChild(price);
      div.appendChild(actions);
      gridEl.appendChild(div);

      // Resolve image (handles Imgur links and indirect URLs)
      try {
        const resolved = await resolveImageUrl(p.image || '');
        img.src = resolved;
      } catch (err) {
        img.src = p.image || 'https://via.placeholder.com/320x240?text=Sin+imagen';
      }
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
      // Añadir al carrito en localStorage
      const p = cachedProducts.find(x => x.id === id);
      if (!p) {
        showTempToast('Producto no encontrado');
        return;
      }
      try {
        const cart = JSON.parse(localStorage.getItem('cart') || '[]');
        const existing = cart.find(i => i.id === id);
        if (existing) existing.qty = (existing.qty || 0) + 1;
        else cart.push({ id: p.id, name: p.name, price: p.price, image: p.image, qty: 1 });
        localStorage.setItem('cart', JSON.stringify(cart));
        showTempToast('Añadido al carrito');
      } catch (e) {
        console.error(e);
        showTempToast('Error al añadir al carrito');
      }
    }
    if (view) {
      const id = view.dataset.id;
      // Navegar a la página de producto
      const url = new URL(location.href);
      location.href = url.origin + '/pages/product.html?id=' + encodeURIComponent(id);
    }
  });
}

function showTempToast(msg) {
  const t = document.createElement('div');
  t.textContent = msg;
  Object.assign(t.style, { position: 'fixed', right: '16px', bottom: '16px', background: 'var(--accent, #6be7c4)', color: '#000', padding: '8px 12px', borderRadius: '8px', boxShadow: '0 6px 18px rgba(0,0,0,0.12)', zIndex: 9999 });
  document.body.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 300ms'; setTimeout(() => t.remove(), 350); }, 2200);
}
