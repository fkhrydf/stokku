/* ==========================================================================
   Stokku — dashboard client
   Tanpa framework: hash router kecil, fetch API, dan render template string.
   ========================================================================== */
'use strict';

/* ---------------------------------- Ikon ---------------------------------- */
const icon = (paths, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${paths}</svg>`;

const ICONS = {
  plus: icon('<path d="M12 5v14M5 12h14"/>'),
  edit: icon('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  trash: icon('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/>'),
  arrows: icon('<path d="M7 4v13"/><path d="m3.5 13.5 3.5 4 3.5-4"/><path d="M17 20V7"/><path d="m13.5 10.5 3.5-4 3.5 4"/>'),
  search: icon('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  download: icon('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>'),
  box: icon('<path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>'),
  wallet: icon('<path d="M3 8a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M16 12h3"/>'),
  alert: icon('<path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>'),
  users: icon('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/>'),
  inbox: icon('<path d="M3 12h5l2 3h4l2-3h5"/><path d="M5 5h14l2 7v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z"/>'),
  outbox: icon('<path d="M3 12h5l2 3h4l2-3h5"/><path d="M5 19V7l3-4h8l3 4v12"/>'),
  adjust: icon('<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/>'),
  x: icon('<path d="M18 6 6 18M6 6l12 12"/>'),
  empty: icon('<path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>'),
  check: icon('<path d="M20 6 9 17l-5-5"/>'),
};

/* --------------------------------- Utilitas -------------------------------- */
const $ = (selector, root = document) => root.querySelector(selector);
const view = document.getElementById('view');
const toastStack = document.getElementById('toastStack');

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
  ));

const numberFmt = new Intl.NumberFormat('id-ID');
const rupiahFmt = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

const fmtNumber = (value) => numberFmt.format(Number(value) || 0);
const fmtRupiah = (value) => rupiahFmt.format(Number(value) || 0);

function toDate(value) {
  if (!value) return null;
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function fmtDateTime(value) {
  const date = toDate(value);
  if (!date) return '—';
  return date.toLocaleString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function fmtRelative(value) {
  const date = toDate(value);
  if (!date) return '—';
  const diffMinutes = Math.round((date.getTime() - Date.now()) / 60000);
  const formatter = new Intl.RelativeTimeFormat('id-ID', { numeric: 'auto' });
  if (Math.abs(diffMinutes) < 60) return formatter.format(diffMinutes, 'minute');
  if (Math.abs(diffMinutes) < 1440) return formatter.format(Math.round(diffMinutes / 60), 'hour');
  return formatter.format(Math.round(diffMinutes / 1440), 'day');
}

async function api(path, { method = 'GET', body } = {}) {
  const response = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (response.status === 401) {
    window.location.replace('/login');
    throw new Error('Sesi berakhir. Mengalihkan ke halaman masuk.');
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || 'Terjadi kesalahan. Coba lagi.');
    error.fields = payload.fields || null;
    error.status = response.status;
    throw error;
  }
  return payload;
}

function toast(message, type = 'success') {
  const element = document.createElement('div');
  element.className = `toast ${type === 'error' ? 'error' : ''}`;
  element.innerHTML = `${type === 'error' ? ICONS.alert : ICONS.check}<span>${esc(message)}</span>`;
  toastStack.appendChild(element);
  setTimeout(() => element.remove(), 4200);
}

const loaderHtml = (message) =>
  `<div class="loader"><div class="spinner"></div>${esc(message)}</div>`;

const emptyHtml = (title, message) =>
  `<div class="empty">${ICONS.empty}<b>${esc(title)}</b><p>${esc(message)}</p></div>`;

function statusBadge(product) {
  if (product.stock <= 0) return '<span class="badge danger">Habis</span>';
  if (product.stock <= product.min_stock) return '<span class="badge warn">Menipis</span>';
  return '<span class="badge">Aman</span>';
}

const movementLabel = { in: 'Masuk', out: 'Keluar', adjust: 'Penyesuaian' };
const movementIcon = { in: ICONS.inbox, out: ICONS.outbox, adjust: ICONS.adjust };

/* ---------------------------------- Modal ---------------------------------- */
let activeModal = null;

function openModal({ title, subtitle = '', body = '', submitText = 'Simpan', danger = false, small = false, onSubmit }) {
  closeModal();

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <form class="modal ${small ? 'modal-sm' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head">
        <div>
          <h3>${esc(title)}</h3>
          ${subtitle ? `<p>${esc(subtitle)}</p>` : ''}
        </div>
        <button type="button" class="close-btn" data-close aria-label="Tutup">${ICONS.x}</button>
      </div>
      <div class="modal-body">
        <div class="form-error" data-error role="alert" style="margin-bottom:14px"></div>
        ${body}
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-ghost" data-close>Batal</button>
        <button type="submit" class="btn ${danger ? 'btn-danger' : ''}" data-submit>${esc(submitText)}</button>
      </div>
    </form>
  `;

  document.body.appendChild(backdrop);
  activeModal = backdrop;

  const form = $('form', backdrop);
  const submitBtn = $('[data-submit]', form);
  const errorBox = $('[data-error]', form);

  const close = () => {
    backdrop.remove();
    if (activeModal === backdrop) activeModal = null;
    document.removeEventListener('keydown', onKeydown);
  };

  function onKeydown(event) {
    if (event.key === 'Escape') close();
  }

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop || event.target.closest('[data-close]')) close();
  });
  document.addEventListener('keydown', onKeydown);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.classList.remove('show');
    form.querySelectorAll('.field.invalid').forEach((field) => {
      field.classList.remove('invalid');
      field.querySelectorAll('.error').forEach((hint) => hint.remove());
    });
    submitBtn.disabled = true;
    const label = submitBtn.textContent;
    submitBtn.textContent = 'Menyimpan...';

    try {
      await onSubmit(new FormData(form), form, close);
      close();
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.classList.add('show');

      if (error.fields) {
        Object.entries(error.fields).forEach(([field, message]) => {
          const input = form.elements[field];
          const wrapper = input?.closest('.field');
          if (!wrapper) return;
          wrapper.classList.add('invalid');
          const hint = document.createElement('span');
          hint.className = 'error';
          hint.textContent = message;
          wrapper.appendChild(hint);
        });
      }

      submitBtn.disabled = false;
      submitBtn.textContent = label;
    }
  });

  const firstInput = form.querySelector('input:not([type="hidden"]), select, textarea');
  setTimeout(() => firstInput?.focus(), 40);

  return { close, form };
}

function closeModal() {
  if (activeModal) {
    activeModal.remove();
    activeModal = null;
  }
}

function confirmDialog({ title, message, confirmText = 'Hapus', onConfirm }) {
  openModal({
    title,
    small: true,
    danger: true,
    submitText: confirmText,
    body: `<p style="color:var(--ink-soft);font-size:.89rem">${esc(message)}</p>`,
    onSubmit: async () => {
      await onConfirm();
    },
  });
}

/* --------------------------------- Data cache ------------------------------ */
const cache = { categories: null, suppliers: null };

async function getCategories(force = false) {
  if (!cache.categories || force) {
    const { data } = await api('/api/categories');
    cache.categories = data;
  }
  return cache.categories;
}

async function getSuppliers(force = false) {
  if (!cache.suppliers || force) {
    const { data } = await api('/api/suppliers');
    cache.suppliers = data;
  }
  return cache.suppliers;
}

function optionsFrom(items, selectedId, placeholder) {
  const options = [`<option value="">${esc(placeholder)}</option>`];
  items.forEach((item) => {
    options.push(`<option value="${item.id}" ${Number(selectedId) === item.id ? 'selected' : ''}>${esc(item.name)}</option>`);
  });
  return options.join('');
}

/* -------------------------------- Dashboard -------------------------------- */
async function renderDashboard() {
  view.innerHTML = loaderHtml('Memuat ringkasan persediaan...');
  setTopbarActions(`
    <button class="btn" data-action="quick-movement">${ICONS.arrows}<span>Catat mutasi</span></button>
  `);
  $('[data-action="quick-movement"]').addEventListener('click', () => openMovementModal());

  const { data } = await api('/api/dashboard');
  const { totals, today, chart, lowStock, recent, categories } = data;
  const maxChart = Math.max(1, ...chart.map((row) => Math.max(row.inbound, row.outbound)));

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Selamat datang kembali</h2>
        <p>Kondisi persediaan per ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-ghost" href="#/produk">Kelola produk</a>
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat">
        <div class="stat-top"><span>Nilai persediaan</span><span class="stat-icon">${ICONS.wallet}</span></div>
        <b>${fmtRupiah(totals.stock_value)}</b>
        <small>Harga beli ${fmtRupiah(totals.stock_cost)}</small>
      </div>
      <div class="stat">
        <div class="stat-top"><span>Total unit</span><span class="stat-icon">${ICONS.box}</span></div>
        <b>${fmtNumber(totals.total_units)}</b>
        <small>${fmtNumber(totals.total_products)} produk aktif</small>
      </div>
      <div class="stat">
        <div class="stat-top"><span>Perlu restock</span><span class="stat-icon warn">${ICONS.alert}</span></div>
        <b>${fmtNumber(totals.low_stock + totals.out_of_stock)}</b>
        <small>${fmtNumber(totals.out_of_stock)} produk habis</small>
      </div>
      <div class="stat">
        <div class="stat-top"><span>Mutasi hari ini</span><span class="stat-icon">${ICONS.arrows}</span></div>
        <b>${fmtNumber(today.transactions)}</b>
        <small>${fmtNumber(today.inbound)} masuk &middot; ${fmtNumber(today.outbound)} keluar</small>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:14px">
      <section class="card">
        <div class="card-head">
          <div>
            <h3>Arus barang 7 hari terakhir</h3>
            <p>Jumlah unit yang masuk dan keluar per hari</p>
          </div>
          <a class="btn btn-ghost btn-sm" href="#/mutasi">Lihat mutasi</a>
        </div>
        <div class="card-body">
          <div class="chart" role="img" aria-label="Grafik arus barang tujuh hari terakhir">
            ${chart.map((row) => `
              <div class="chart-col" title="${esc(row.date)} — masuk ${row.inbound}, keluar ${row.outbound}">
                <div class="chart-bars">
                  <i style="height:${Math.max(3, Math.round((row.inbound / maxChart) * 100))}%" aria-hidden="true"></i>
                  <i class="out" style="height:${Math.max(3, Math.round((row.outbound / maxChart) * 100))}%" aria-hidden="true"></i>
                </div>
                <span>${esc(row.label)}</span>
              </div>
            `).join('')}
          </div>
          <div class="chart-legend">
            <span><i></i>Masuk</span>
            <span><i class="out"></i>Keluar</span>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3>Nilai per kategori</h3>
            <p>Kontribusi persediaan terbesar</p>
          </div>
        </div>
        <div class="card-body">
          ${categories.length === 0
            ? emptyHtml('Belum ada kategori', 'Tambahkan kategori dan produk untuk melihat ringkasan.')
            : `<ul class="activity">
                ${categories.map((category) => `
                  <li>
                    <span class="act-icon adjust">${ICONS.box}</span>
                    <div class="act-body" style="flex:1">
                      <b>${esc(category.name)}</b>
                      <span>${fmtNumber(category.products)} produk</span>
                    </div>
                    <div style="text-align:right;font-size:.82rem;font-weight:500">${fmtRupiah(category.value)}</div>
                  </li>
                `).join('')}
              </ul>`}
        </div>
      </section>
    </div>

    <div class="grid-2">
      <section class="card">
        <div class="card-head">
          <div>
            <h3>Perlu segera dipesan</h3>
            <p>Stok menyentuh atau melewati batas minimum</p>
          </div>
          <a class="btn btn-ghost btn-sm" href="#/produk">Semua produk</a>
        </div>
        ${lowStock.length === 0
          ? emptyHtml('Semua stok aman', 'Tidak ada produk yang berada di bawah batas minimum.')
          : `<div class="table-wrap">
              <table>
                <thead><tr><th>Produk</th><th class="num">Stok</th><th class="num">Minimum</th><th>Status</th></tr></thead>
                <tbody>
                  ${lowStock.map((product) => `
                    <tr>
                      <td>
                        <div class="cell-title">${esc(product.name)}</div>
                        <div class="cell-sub"><span class="sku">${esc(product.sku)}</span> ${esc(product.category_name || 'Tanpa kategori')}</div>
                      </td>
                      <td class="num">${fmtNumber(product.stock)} ${esc(product.unit)}</td>
                      <td class="num">${fmtNumber(product.min_stock)}</td>
                      <td>${statusBadge(product)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>`}
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3>Aktivitas terbaru</h3>
            <p>Delapan mutasi terakhir</p>
          </div>
        </div>
        <div class="card-body">
          ${recent.length === 0
            ? emptyHtml('Belum ada mutasi', 'Catat barang masuk atau keluar untuk memulai riwayat.')
            : `<ul class="activity">
                ${recent.map((movement) => `
                  <li>
                    <span class="act-icon ${movement.type}">${movementIcon[movement.type]}</span>
                    <div class="act-body" style="flex:1">
                      <b>${esc(movement.product_name)}</b>
                      <span>${movementLabel[movement.type]} ${fmtNumber(movement.quantity)} ${esc(movement.product_unit)} &middot; ${esc(fmtRelative(movement.created_at))}</span>
                    </div>
                    <div style="font-size:.8rem;color:var(--ink-soft)">${fmtNumber(movement.stock_after)}</div>
                  </li>
                `).join('')}
              </ul>`}
        </div>
      </section>
    </div>
  `;
}

/* --------------------------------- Produk ---------------------------------- */
const productState = { q: '', category: '', status: '', page: 1, limit: 10, rows: [] };

async function renderProducts() {
  const [categories, suppliers] = await Promise.all([getCategories(true), getSuppliers(true)]);

  setTopbarActions(`
    <a class="btn btn-ghost" href="/api/products/export.csv">${ICONS.download}<span>Ekspor CSV</span></a>
    <button class="btn" data-action="add-product">${ICONS.plus}<span>Tambah produk</span></button>
  `);
  $('[data-action="add-product"]').addEventListener('click', () => openProductModal(null, categories, suppliers));

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Katalog produk</h2>
        <p>Kelola SKU, harga, dan level stok untuk seluruh barang.</p>
      </div>
    </div>

    <section class="card">
      <div class="toolbar">
        <div class="search">
          ${ICONS.search}
          <input class="input" id="productSearch" type="search" placeholder="Cari nama, SKU, atau lokasi..." value="${esc(productState.q)}">
        </div>
        <select class="select" id="categoryFilter" aria-label="Filter kategori">
          ${optionsFrom(categories, productState.category, 'Semua kategori')}
        </select>
        <select class="select" id="statusFilter" aria-label="Filter status stok">
          <option value="">Semua status</option>
          <option value="low" ${productState.status === 'low' ? 'selected' : ''}>Menipis</option>
          <option value="out" ${productState.status === 'out' ? 'selected' : ''}>Habis</option>
          <option value="safe" ${productState.status === 'safe' ? 'selected' : ''}>Aman</option>
        </select>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Produk</th>
              <th>Kategori</th>
              <th>Stok</th>
              <th class="num">Minimum</th>
              <th class="num">Harga jual</th>
              <th class="num">Nilai stok</th>
              <th class="actions">Aksi</th>
            </tr>
          </thead>
          <tbody id="productRows">
            <tr><td colspan="7">${loaderHtml('Memuat produk...')}</td></tr>
          </tbody>
        </table>
      </div>
      <div class="pagination" id="productPagination"></div>
    </section>
  `;

  const search = $('#productSearch');
  let timer;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      productState.q = search.value.trim();
      productState.page = 1;
      loadProducts(categories, suppliers);
    }, 260);
  });

  $('#categoryFilter').addEventListener('change', (event) => {
    productState.category = event.target.value;
    productState.page = 1;
    loadProducts(categories, suppliers);
  });

  $('#statusFilter').addEventListener('change', (event) => {
    productState.status = event.target.value;
    productState.page = 1;
    loadProducts(categories, suppliers);
  });

  $('#productRows').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const product = productState.rows.find((row) => row.id === Number(button.dataset.id));
    if (!product) return;

    if (button.dataset.action === 'edit') return openProductModal(product, categories, suppliers);
    if (button.dataset.action === 'stock') return openMovementModal(product);
    if (button.dataset.action === 'delete') {
      return confirmDialog({
        title: 'Hapus produk?',
        message: `${product.name} akan disembunyikan dari katalog. Riwayat mutasinya tetap tersimpan.`,
        onConfirm: async () => {
          await api(`/api/products/${product.id}`, { method: 'DELETE' });
          toast('Produk dihapus dari katalog.');
          loadProducts(categories, suppliers);
        },
      });
    }
  });

  await loadProducts(categories, suppliers);
}

async function loadProducts(categories, suppliers) {
  const rows = $('#productRows');
  const pager = $('#productPagination');
  if (!rows) return;

  const query = new URLSearchParams({
    q: productState.q,
    page: String(productState.page),
    limit: String(productState.limit),
  });
  if (productState.category) query.set('category', productState.category);
  if (productState.status) query.set('status', productState.status);

  try {
    const { data, meta } = await api(`/api/products?${query}`);
    productState.rows = data;

    if (!data.length) {
      rows.innerHTML = `<tr><td colspan="7">${emptyHtml('Produk tidak ditemukan', 'Coba ubah kata kunci atau filter yang dipakai.')}</td></tr>`;
      pager.innerHTML = `<span>0 produk</span>`;
      return;
    }

    rows.innerHTML = data.map((product) => `
      <tr>
        <td>
          <div class="cell-title">${esc(product.name)}</div>
          <div class="cell-sub"><span class="sku">${esc(product.sku)}</span> ${esc(product.location || 'Tanpa lokasi')}</div>
        </td>
        <td>${product.category_name ? `<span class="badge neutral">${esc(product.category_name)}</span>` : '<span class="cell-sub">—</span>'}</td>
        <td>
          <b>${fmtNumber(product.stock)}</b> <span class="cell-sub">${esc(product.unit)}</span>
          <div style="margin-top:4px">${statusBadge(product)}</div>
        </td>
        <td class="num">${fmtNumber(product.min_stock)}</td>
        <td class="num">${fmtRupiah(product.price)}</td>
        <td class="num">${fmtRupiah(product.stock * product.price)}</td>
        <td class="actions">
          <span class="cell-actions">
            <button class="icon-btn" type="button" data-action="stock" data-id="${product.id}" title="Catat mutasi" aria-label="Catat mutasi ${esc(product.name)}">${ICONS.arrows}</button>
            <button class="icon-btn" type="button" data-action="edit" data-id="${product.id}" title="Edit produk" aria-label="Edit ${esc(product.name)}">${ICONS.edit}</button>
            <button class="icon-btn danger" type="button" data-action="delete" data-id="${product.id}" title="Hapus produk" aria-label="Hapus ${esc(product.name)}">${ICONS.trash}</button>
          </span>
        </td>
      </tr>
    `).join('');

    const start = (meta.page - 1) * meta.limit + 1;
    const end = Math.min(meta.total, meta.page * meta.limit);

    pager.innerHTML = `
      <span>Menampilkan ${start}–${end} dari ${fmtNumber(meta.total)} produk</span>
      <span class="page-buttons">
        <button class="page-btn" type="button" data-page="${meta.page - 1}" ${meta.page <= 1 ? 'disabled' : ''}>Sebelumnya</button>
        <button class="page-btn active" type="button" disabled>${meta.page} / ${meta.totalPages}</button>
        <button class="page-btn" type="button" data-page="${meta.page + 1}" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Berikutnya</button>
      </span>
    `;

    pager.querySelectorAll('[data-page]').forEach((button) => {
      button.addEventListener('click', () => {
        productState.page = Number(button.dataset.page);
        loadProducts(categories, suppliers);
      });
    });
  } catch (error) {
    rows.innerHTML = `<tr><td colspan="7">${emptyHtml('Gagal memuat produk', error.message)}</td></tr>`;
  }
}

function openProductModal(product, categories, suppliers) {
  const isEdit = Boolean(product);

  const { form } = openModal({
    title: isEdit ? 'Edit produk' : 'Tambah produk',
    subtitle: isEdit ? product.sku : 'Lengkapi data dasar barang. Stok awal otomatis tercatat sebagai mutasi masuk.',
    submitText: isEdit ? 'Simpan perubahan' : 'Simpan produk',
    body: `
      <div class="form-grid">
        <div class="field">
          <label for="f-sku">SKU</label>
          <input class="input" id="f-sku" name="sku" value="${esc(product?.sku || '')}" placeholder="ATK-005" required>
        </div>
        <div class="field">
          <label for="f-name">Nama produk</label>
          <input class="input" id="f-name" name="name" value="${esc(product?.name || '')}" placeholder="Kertas HVS A4" required>
        </div>
        <div class="field">
          <label for="f-category">Kategori</label>
          <select class="select" id="f-category" name="category_id" style="width:100%">
            ${optionsFrom(categories, product?.category_id, 'Tanpa kategori')}
          </select>
        </div>
        <div class="field">
          <label for="f-supplier">Supplier</label>
          <select class="select" id="f-supplier" name="supplier_id" style="width:100%">
            ${optionsFrom(suppliers, product?.supplier_id, 'Tanpa supplier')}
          </select>
        </div>
        <div class="field">
          <label for="f-unit">Satuan</label>
          <input class="input" id="f-unit" name="unit" value="${esc(product?.unit || 'pcs')}" placeholder="pcs / unit / box">
        </div>
        <div class="field">
          <label for="f-location">Lokasi simpan</label>
          <input class="input" id="f-location" name="location" value="${esc(product?.location || '')}" placeholder="Rak A1">
        </div>
        <div class="field">
          <label for="f-price">Harga jual (Rp)</label>
          <input class="input" id="f-price" name="price" type="number" min="0" step="500" value="${product?.price ?? 0}">
        </div>
        <div class="field">
          <label for="f-cost">Harga beli (Rp)</label>
          <input class="input" id="f-cost" name="cost" type="number" min="0" step="500" value="${product?.cost ?? 0}">
        </div>
        <div class="field">
          <label for="f-stock">Stok</label>
          <input class="input" id="f-stock" name="stock" type="number" min="0" step="1" value="${product?.stock ?? 0}">
          <span class="hint">${isEdit ? 'Ubah lewat mutasi untuk menjaga riwayat.' : 'Jumlah stok saat ini.'}</span>
        </div>
        <div class="field">
          <label for="f-min">Stok minimum</label>
          <input class="input" id="f-min" name="min_stock" type="number" min="0" step="1" value="${product?.min_stock ?? 0}">
          <span class="hint">Batas peringatan restock.</span>
        </div>
      </div>
    `,
    onSubmit: async (formData) => {
      const payload = Object.fromEntries(formData.entries());
      if (payload.category_id === '') payload.category_id = null;
      if (payload.supplier_id === '') payload.supplier_id = null;

      if (isEdit) {
        await api(`/api/products/${product.id}`, { method: 'PUT', body: payload });
        toast('Perubahan produk tersimpan.');
      } else {
        await api('/api/products', { method: 'POST', body: payload });
        toast('Produk baru ditambahkan.');
      }
      await loadProducts(categories, suppliers);
    },
  });

  if (isEdit) {
    // Stok tidak diubah lewat form edit agar riwayat tetap konsisten.
    form.querySelector('[name="stock"]').setAttribute('readonly', 'readonly');
  }
}

/* ------------------------------- Mutasi stok -------------------------------- */
function openMovementModal(product = null) {
  const showPicker = !product;

  const body = `
    <div class="form-grid">
      ${showPicker ? `
        <div class="field full">
          <label for="m-product">Produk</label>
          <select class="select" id="m-product" name="product_id" style="width:100%" required>
            <option value="">Pilih produk...</option>
          </select>
        </div>` : `
        <div class="stock-preview full">
          ${esc(product.name)} &middot; <b>${fmtNumber(product.stock)} ${esc(product.unit)}</b> saat ini
        </div>`}
      <div class="field full">
        <label>Tipe mutasi</label>
        <div class="segmented" data-type>
          <button type="button" class="active" data-value="in">Masuk</button>
          <button type="button" data-value="out">Keluar</button>
          <button type="button" data-value="adjust">Penyesuaian</button>
        </div>
        <input type="hidden" name="type" value="in">
      </div>
      <div class="field">
        <label for="m-qty">Jumlah</label>
        <input class="input" id="m-qty" name="quantity" type="number" min="1" step="1" value="1" required>
      </div>
      <div class="field">
        <label for="m-ref">Referensi</label>
        <input class="input" id="m-ref" name="reference" placeholder="PO-2026-014">
      </div>
      <div class="field full">
        <label for="m-note">Catatan</label>
        <input class="input" id="m-note" name="note" placeholder="Penerimaan dari supplier / permintaan divisi">
      </div>
      <div class="field full">
        <div class="stock-preview" data-preview>Pilih produk untuk melihat perkiraan stok.</div>
      </div>
    </div>
  `;

  let selectedProduct = product;
  let movementType = 'in';

  const { form } = openModal({
    title: 'Catat mutasi stok',
    subtitle: 'Setiap perubahan langsung memperbarui stok dan riwayat.',
    submitText: 'Simpan mutasi',
    body,
    onSubmit: async (formData) => {
      const productId = selectedProduct?.id || Number(formData.get('product_id'));
      if (!productId) throw new Error('Pilih produk terlebih dahulu.');

      const payload = {
        type: formData.get('type'),
        quantity: Number(formData.get('quantity')),
        note: formData.get('note'),
        reference: formData.get('reference'),
      };

      const result = await api(`/api/products/${productId}/movements`, { method: 'POST', body: payload });
      toast(`Mutasi ${movementLabel[payload.type].toLowerCase()} tersimpan. Stok kini ${fmtNumber(result.data.product.stock)} ${result.data.product.unit}.`);
      refreshCurrentRoute();
    },
  });

  const qtyInput = form.querySelector('[name="quantity"]');
  const preview = form.querySelector('[data-preview]');

  const updatePreview = () => {
    if (!selectedProduct) {
      preview.innerHTML = 'Pilih produk untuk melihat perkiraan stok.';
      return;
    }
    const quantity = Number(qtyInput.value) || 0;
    const current = Number(selectedProduct.stock);
    const after = movementType === 'in' ? current + quantity
      : movementType === 'out' ? current - quantity
      : quantity;

    const warning = after < 0 ? ' <span style="color:var(--danger)">— stok tidak mencukupi</span>' : '';
    preview.innerHTML = `Stok saat ini <b>${fmtNumber(current)} ${esc(selectedProduct.unit)}</b> → setelah dicatat <b>${fmtNumber(Math.max(after, 0))} ${esc(selectedProduct.unit)}</b>${warning}`;
  };

  form.querySelectorAll('[data-type] button').forEach((button) => {
    button.addEventListener('click', () => {
      form.querySelectorAll('[data-type] button').forEach((item) => item.classList.remove('active'));
      button.classList.add('active');
      movementType = button.dataset.value;
      form.querySelector('[name="type"]').value = movementType;
      qtyInput.min = movementType === 'adjust' ? '0' : '1';
      updatePreview();
    });
  });

  qtyInput.addEventListener('input', updatePreview);

  if (showPicker) {
    const select = form.querySelector('[name="product_id"]');
    select.disabled = true;

    api('/api/products?limit=100')
      .then(({ data }) => {
        select.innerHTML = `<option value="">Pilih produk...</option>${data.map((item) =>
          `<option value="${item.id}">${esc(item.name)} — ${esc(item.sku)} (${fmtNumber(item.stock)} ${esc(item.unit)})</option>`
        ).join('')}`;
        select.disabled = false;
        select.addEventListener('change', () => {
          selectedProduct = data.find((item) => item.id === Number(select.value)) || null;
          updatePreview();
        });
      })
      .catch(() => {
        select.innerHTML = '<option value="">Gagal memuat produk</option>';
      });
  }

  updatePreview();
}

/* --------------------------------- Mutasi ---------------------------------- */
const movementState = { type: '', q: '', page: 1, limit: 12 };

async function renderMovements() {
  setTopbarActions(`
    <button class="btn" data-action="new-movement">${ICONS.plus}<span>Catat mutasi</span></button>
  `);
  $('[data-action="new-movement"]').addEventListener('click', () => openMovementModal());

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Riwayat mutasi stok</h2>
        <p>Jejak semua barang masuk, keluar, dan penyesuaian stok opname.</p>
      </div>
    </div>

    <section class="card">
      <div class="toolbar">
        <div class="search">
          ${ICONS.search}
          <input class="input" id="movementSearch" type="search" placeholder="Cari produk atau referensi..." value="${esc(movementState.q)}">
        </div>
        <select class="select" id="movementType" aria-label="Filter tipe mutasi">
          <option value="">Semua tipe</option>
          <option value="in" ${movementState.type === 'in' ? 'selected' : ''}>Masuk</option>
          <option value="out" ${movementState.type === 'out' ? 'selected' : ''}>Keluar</option>
          <option value="adjust" ${movementState.type === 'adjust' ? 'selected' : ''}>Penyesuaian</option>
        </select>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Waktu</th>
              <th>Produk</th>
              <th>Jumlah</th>
              <th class="num">Stok akhir</th>
              <th>Referensi</th>
              <th>Dicatat oleh</th>
            </tr>
          </thead>
          <tbody id="movementRows">
            <tr><td colspan="6">${loaderHtml('Memuat riwayat...')}</td></tr>
          </tbody>
        </table>
      </div>
      <div class="pagination" id="movementPagination"></div>
    </section>
  `;

  const search = $('#movementSearch');
  let timer;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      movementState.q = search.value.trim();
      movementState.page = 1;
      loadMovements();
    }, 260);
  });

  $('#movementType').addEventListener('change', (event) => {
    movementState.type = event.target.value;
    movementState.page = 1;
    loadMovements();
  });

  await loadMovements();
}

async function loadMovements() {
  const rows = $('#movementRows');
  const pager = $('#movementPagination');
  if (!rows) return;

  const query = new URLSearchParams({
    q: movementState.q,
    page: String(movementState.page),
    limit: String(movementState.limit),
  });
  if (movementState.type) query.set('type', movementState.type);

  try {
    const { data, meta } = await api(`/api/movements?${query}`);

    if (!data.length) {
      rows.innerHTML = `<tr><td colspan="6">${emptyHtml('Belum ada mutasi', 'Catat barang masuk atau keluar untuk memulai riwayat.')}</td></tr>`;
      pager.innerHTML = '<span>0 mutasi</span>';
      return;
    }

    rows.innerHTML = data.map((movement) => {
      const sign = movement.type === 'out' ? '−' : movement.type === 'in' ? '+' : '±';
      const tone = movement.type === 'out' ? 'warn' : movement.type === 'adjust' ? 'neutral' : '';
      return `
        <tr>
          <td>
            <div class="cell-title" style="font-weight:400">${esc(fmtDateTime(movement.created_at))}</div>
            <div class="cell-sub">${esc(fmtRelative(movement.created_at))}</div>
          </td>
          <td>
            <div class="cell-title">${esc(movement.product_name)}</div>
            <div class="cell-sub"><span class="sku">${esc(movement.product_sku)}</span></div>
          </td>
          <td>
            <span class="badge ${tone}">${sign}${fmtNumber(movement.quantity)} ${esc(movement.product_unit)}</span>
            <div class="cell-sub" style="margin-top:3px">${esc(movementLabel[movement.type])}</div>
          </td>
          <td class="num">${fmtNumber(movement.stock_after)}</td>
          <td>
            <div class="cell-sub" style="color:var(--ink-soft)">${esc(movement.reference || '—')}</div>
            ${movement.note ? `<div class="cell-sub">${esc(movement.note)}</div>` : ''}
          </td>
          <td><span class="cell-sub" style="color:var(--ink-soft)">${esc(movement.user_name || 'Sistem')}</span></td>
        </tr>
      `;
    }).join('');

    const start = (meta.page - 1) * meta.limit + 1;
    const end = Math.min(meta.total, meta.page * meta.limit);

    pager.innerHTML = `
      <span>Menampilkan ${start}–${end} dari ${fmtNumber(meta.total)} mutasi</span>
      <span class="page-buttons">
        <button class="page-btn" type="button" data-page="${meta.page - 1}" ${meta.page <= 1 ? 'disabled' : ''}>Sebelumnya</button>
        <button class="page-btn active" type="button" disabled>${meta.page} / ${meta.totalPages}</button>
        <button class="page-btn" type="button" data-page="${meta.page + 1}" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Berikutnya</button>
      </span>
    `;

    pager.querySelectorAll('[data-page]').forEach((button) => {
      button.addEventListener('click', () => {
        movementState.page = Number(button.dataset.page);
        loadMovements();
      });
    });
  } catch (error) {
    rows.innerHTML = `<tr><td colspan="6">${emptyHtml('Gagal memuat riwayat', error.message)}</td></tr>`;
  }
}

/* --------------------------------- Kategori -------------------------------- */
async function renderCategories() {
  setTopbarActions(`
    <button class="btn" data-action="add-category">${ICONS.plus}<span>Tambah kategori</span></button>
  `);
  $('[data-action="add-category"]').addEventListener('click', () => openCategoryModal(null));

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Kategori produk</h2>
        <p>Pengelompokan membantu membaca nilai persediaan per jenis barang.</p>
      </div>
    </div>
    <section class="card">
      <div class="table-wrap">
        <table>
          <thead><tr><th>Nama</th><th>Deskripsi</th><th class="num">Produk</th><th class="num">Total unit</th><th class="actions">Aksi</th></tr></thead>
          <tbody id="categoryRows"><tr><td colspan="5">${loaderHtml('Memuat kategori...')}</td></tr></tbody>
        </table>
      </div>
    </section>
  `;

  await loadCategories();
}

async function loadCategories() {
  const rows = $('#categoryRows');
  if (!rows) return;

  try {
    const categories = await getCategories(true);
    cache.categories = categories;

    if (!categories.length) {
      rows.innerHTML = `<tr><td colspan="5">${emptyHtml('Belum ada kategori', 'Tambahkan kategori pertama untuk mengelompokkan produk.')}</td></tr>`;
      return;
    }

    rows.innerHTML = categories.map((category) => `
      <tr>
        <td><div class="cell-title">${esc(category.name)}</div></td>
        <td><span class="cell-sub" style="color:var(--ink-soft)">${esc(category.description || '—')}</span></td>
        <td class="num">${fmtNumber(category.product_count)}</td>
        <td class="num">${fmtNumber(category.total_stock)}</td>
        <td class="actions">
          <span class="cell-actions">
            <button class="icon-btn" type="button" data-action="edit" data-id="${category.id}" title="Edit kategori" aria-label="Edit ${esc(category.name)}">${ICONS.edit}</button>
            <button class="icon-btn danger" type="button" data-action="delete" data-id="${category.id}" title="Hapus kategori" aria-label="Hapus ${esc(category.name)}">${ICONS.trash}</button>
          </span>
        </td>
      </tr>
    `).join('');

    rows.querySelectorAll('button[data-action]').forEach((button) => {
      const category = categories.find((item) => item.id === Number(button.dataset.id));

      button.addEventListener('click', () => {
        if (button.dataset.action === 'edit') return openCategoryModal(category);
        if (button.dataset.action === 'delete') {
          return confirmDialog({
            title: 'Hapus kategori?',
            message: `Kategori "${category.name}" akan dihapus. Produk di dalamnya menjadi tanpa kategori.`,
            onConfirm: async () => {
              await api(`/api/categories/${category.id}`, { method: 'DELETE' });
              toast('Kategori dihapus.');
              loadCategories();
            },
          });
        }
      });
    });
  } catch (error) {
    rows.innerHTML = `<tr><td colspan="5">${emptyHtml('Gagal memuat kategori', error.message)}</td></tr>`;
  }
}

function openCategoryModal(category) {
  const isEdit = Boolean(category);

  openModal({
    title: isEdit ? 'Edit kategori' : 'Tambah kategori',
    submitText: isEdit ? 'Simpan perubahan' : 'Simpan kategori',
    body: `
      <div class="field">
        <label for="c-name">Nama kategori</label>
        <input class="input" id="c-name" name="name" value="${esc(category?.name || '')}" placeholder="Elektronik" required>
      </div>
      <div class="field" style="margin-top:13px">
        <label for="c-desc">Deskripsi</label>
        <input class="input" id="c-desc" name="description" value="${esc(category?.description || '')}" placeholder="Perangkat dan aksesori elektronik">
      </div>
    `,
    onSubmit: async (formData) => {
      const payload = { name: formData.get('name'), description: formData.get('description') };
      if (isEdit) {
        await api(`/api/categories/${category.id}`, { method: 'PUT', body: payload });
        toast('Kategori diperbarui.');
      } else {
        await api('/api/categories', { method: 'POST', body: payload });
        toast('Kategori ditambahkan.');
      }
      await loadCategories();
    },
  });
}

/* --------------------------------- Supplier -------------------------------- */
async function renderSuppliers() {
  setTopbarActions(`
    <button class="btn" data-action="add-supplier">${ICONS.plus}<span>Tambah supplier</span></button>
  `);
  $('[data-action="add-supplier"]').addEventListener('click', () => openSupplierModal(null));

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Data supplier</h2>
        <p>Simpan kontak pemasok agar proses pengadaan lebih cepat.</p>
      </div>
    </div>
    <section class="card">
      <div class="table-wrap">
        <table>
          <thead><tr><th>Supplier</th><th>Kontak</th><th>Telepon</th><th>Email</th><th class="num">Produk</th><th class="actions">Aksi</th></tr></thead>
          <tbody id="supplierRows"><tr><td colspan="6">${loaderHtml('Memuat supplier...')}</td></tr></tbody>
        </table>
      </div>
    </section>
  `;

  await loadSuppliers();
}

async function loadSuppliers() {
  const rows = $('#supplierRows');
  if (!rows) return;

  try {
    const suppliers = await getSuppliers(true);
    cache.suppliers = suppliers;

    if (!suppliers.length) {
      rows.innerHTML = `<tr><td colspan="6">${emptyHtml('Belum ada supplier', 'Tambahkan pemasok untuk menghubungkannya dengan produk.')}</td></tr>`;
      return;
    }

    rows.innerHTML = suppliers.map((supplier) => `
      <tr>
        <td>
          <div class="cell-title">${esc(supplier.name)}</div>
          <div class="cell-sub">${esc(supplier.address || '—')}</div>
        </td>
        <td><span class="cell-sub" style="color:var(--ink-soft)">${esc(supplier.contact_name || '—')}</span></td>
        <td><span class="cell-sub" style="color:var(--ink-soft)">${esc(supplier.phone || '—')}</span></td>
        <td><span class="cell-sub" style="color:var(--ink-soft)">${esc(supplier.email || '—')}</span></td>
        <td class="num">${fmtNumber(supplier.product_count)}</td>
        <td class="actions">
          <span class="cell-actions">
            <button class="icon-btn" type="button" data-action="edit" data-id="${supplier.id}" title="Edit supplier" aria-label="Edit ${esc(supplier.name)}">${ICONS.edit}</button>
            <button class="icon-btn danger" type="button" data-action="delete" data-id="${supplier.id}" title="Hapus supplier" aria-label="Hapus ${esc(supplier.name)}">${ICONS.trash}</button>
          </span>
        </td>
      </tr>
    `).join('');

    rows.querySelectorAll('button[data-action]').forEach((button) => {
      const supplier = suppliers.find((item) => item.id === Number(button.dataset.id));

      button.addEventListener('click', () => {
        if (button.dataset.action === 'edit') return openSupplierModal(supplier);
        if (button.dataset.action === 'delete') {
          return confirmDialog({
            title: 'Hapus supplier?',
            message: `"${supplier.name}" akan dihapus dari daftar pemasok.`,
            onConfirm: async () => {
              await api(`/api/suppliers/${supplier.id}`, { method: 'DELETE' });
              toast('Supplier dihapus.');
              loadSuppliers();
            },
          });
        }
      });
    });
  } catch (error) {
    rows.innerHTML = `<tr><td colspan="6">${emptyHtml('Gagal memuat supplier', error.message)}</td></tr>`;
  }
}

function openSupplierModal(supplier) {
  const isEdit = Boolean(supplier);

  openModal({
    title: isEdit ? 'Edit supplier' : 'Tambah supplier',
    submitText: isEdit ? 'Simpan perubahan' : 'Simpan supplier',
    body: `
      <div class="form-grid">
        <div class="field full">
          <label for="s-name">Nama supplier</label>
          <input class="input" id="s-name" name="name" value="${esc(supplier?.name || '')}" placeholder="PT Sumber Makmur" required>
        </div>
        <div class="field">
          <label for="s-contact">Nama kontak</label>
          <input class="input" id="s-contact" name="contact_name" value="${esc(supplier?.contact_name || '')}" placeholder="Budi Santoso">
        </div>
        <div class="field">
          <label for="s-phone">Telepon</label>
          <input class="input" id="s-phone" name="phone" value="${esc(supplier?.phone || '')}" placeholder="021-1234567">
        </div>
        <div class="field full">
          <label for="s-email">Email</label>
          <input class="input" id="s-email" name="email" type="email" value="${esc(supplier?.email || '')}" placeholder="order@supplier.co.id">
        </div>
        <div class="field full">
          <label for="s-address">Alamat</label>
          <input class="input" id="s-address" name="address" value="${esc(supplier?.address || '')}" placeholder="Jakarta Barat">
        </div>
      </div>
    `,
    onSubmit: async (formData) => {
      const payload = Object.fromEntries(formData.entries());
      if (isEdit) {
        await api(`/api/suppliers/${supplier.id}`, { method: 'PUT', body: payload });
        toast('Data supplier diperbarui.');
      } else {
        await api('/api/suppliers', { method: 'POST', body: payload });
        toast('Supplier ditambahkan.');
      }
      await loadSuppliers();
    },
  });
}

/* --------------------------------- Routing --------------------------------- */
const ROUTES = {
  dashboard: { title: 'Dashboard', sub: 'Ringkasan persediaan dan aktivitas', render: renderDashboard },
  produk: { title: 'Produk', sub: 'Katalog dan level stok', render: renderProducts },
  mutasi: { title: 'Mutasi stok', sub: 'Barang masuk, keluar, dan penyesuaian', render: renderMovements },
  kategori: { title: 'Kategori', sub: 'Pengelompokan produk', render: renderCategories },
  supplier: { title: 'Supplier', sub: 'Daftar pemasok', render: renderSuppliers },
};

function setTopbarActions(html) {
  $('#topbarActions').innerHTML = html;
}

function currentRouteKey() {
  const key = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  return ROUTES[key] ? key : 'dashboard';
}

async function navigate() {
  const key = currentRouteKey();
  const route = ROUTES[key];

  document.querySelectorAll('.side-link').forEach((link) => {
    link.classList.toggle('active', link.dataset.route === key);
  });

  $('#pageTitle').textContent = route.title;
  $('#pageSub').textContent = route.sub;
  setTopbarActions('');
  closeModal();
  closeSidebar();

  try {
    await route.render();
  } catch (error) {
    if (error.status === 401) return;
    view.innerHTML = emptyHtml('Halaman gagal dimuat', error.message);
  }
}

function refreshCurrentRoute() {
  navigate();
}

/* --------------------------------- Sidebar --------------------------------- */
const sidebar = document.getElementById('sidebar');
const menuBtn = document.getElementById('menuBtn');
let scrim = null;

function openSidebar() {
  sidebar.classList.add('open');
  menuBtn.setAttribute('aria-expanded', 'true');
  scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.addEventListener('click', closeSidebar);
  document.body.appendChild(scrim);
}

function closeSidebar() {
  sidebar.classList.remove('open');
  menuBtn.setAttribute('aria-expanded', 'false');
  if (scrim) {
    scrim.remove();
    scrim = null;
  }
}

menuBtn.addEventListener('click', () => {
  if (sidebar.classList.contains('open')) closeSidebar();
  else openSidebar();
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeSidebar();
});

/* ---------------------------------- Init ----------------------------------- */
async function init() {
  try {
    const { user } = await api('/api/auth/me');
    $('#userName').textContent = user.name;
    $('#userRole').textContent = user.role === 'admin' ? 'Administrator' : 'Staf';
    $('#userAvatar').textContent = user.name.trim().charAt(0).toUpperCase();
  } catch {
    return;
  }

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } finally {
      window.location.replace('/login');
    }
  });

  if (!window.location.hash) window.location.replace('#/dashboard');
  window.addEventListener('hashchange', navigate);
  await navigate();
}

init();
