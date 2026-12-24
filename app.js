(function () {
  'use strict';

  // =========================================================
  // Supabase Configuration
  // =========================================================
  const SUPABASE_URL = 'https://vnotkjuhcqqqoupqvnvx.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_NLZHPqs9qoUlEHAZZjgR7w_Z3ojohXV';

  let sb = null;
  let dbStatus = 'connecting'; // 'connecting' | 'connected' | 'fallback'
  let dbStatusMessage = 'กำลังเชื่อมต่อ Supabase...';
  let realtimeChannel = null;
  let currentSession = null;
  let ownerSession = null;

  function isOwnerUser(session) {
    if (!session || !session.user) return false;
    const role = session.user.user_metadata && session.user.user_metadata.role;
    return role !== 'customer';
  }

  function getCustomerMeta() {
    if (!currentSession || !currentSession.user) return { name: '', phone: '', email: '' };
    const m = currentSession.user.user_metadata || {};
    return {
      name: m.full_name || '',
      phone: m.phone || '',
      email: currentSession.user.email || '',
      id: currentSession.user.id || '',
    };
  }

  function getCustomerOrders() {
    if (!currentSession || !currentSession.user) return [];
    const meta = getCustomerMeta();
    const norm = (s) => String(s || '').trim().toLowerCase();
    return state.orders.filter((o) => {
      if (o.userId && meta.id && o.userId === meta.id) return true;
      if (meta.phone && o.phone && norm(o.phone) === norm(meta.phone)) return true;
      if (meta.name && o.customerName && norm(o.customerName) === norm(meta.name)) return true;
      return false;
    });
  }

  try {
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    }
  } catch (e) {
    sb = null;
  }

  // Register Service Worker when served over http/https
  try {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  } catch (e) {}

  const STORAGE_KEY = 'sneakerhub_pwa_state_v2';
  const SIZES = ['38', '39', '40', '41', '42', '43', '44'];
  const CATEGORIES = ['สตรีท', 'วิ่ง', 'ไลฟ์สไตล์', 'บาสเกตบอล'];

  const IMAGE_MAP = {
    panda: './assets/panda.jpg',
    coral: './assets/coral.jpg',
    silver: './assets/silver.jpg',
    navy: './assets/navy.jpg',
    emerald: './assets/emerald.jpg',
    mocha: './assets/mocha.jpg',
  };

  function getImageUrl(key) {
    if (!key) return IMAGE_MAP.panda;
    const s = String(key);
    if (s.startsWith('data:image/') || s.startsWith('http://') || s.startsWith('https://')) return s;
    return IMAGE_MAP[s] || IMAGE_MAP.panda;
  }

  function compressImageFile(file, maxSize = 600, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('อ่านไฟล์รูปไม่สำเร็จ'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('ไฟล์รูปภาพไม่ถูกต้อง'));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxSize || h > maxSize) {
            if (w >= h) { h = Math.round((h * maxSize) / w); w = maxSize; }
            else { w = Math.round((w * maxSize) / h); h = maxSize; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  const APP_MODE = window.SNEAKERHUB_MODE === 'owner' || location.hash === '#owner' ? 'owner' : 'customer';

  const STATUS_META = {
    pending: { label: 'รอดำเนินการ', badge: 'bg-amber-100 text-amber-800', dot: 'bg-amber-500', step: 1 },
    preparing: { label: 'กำลังจัดเตรียม', badge: 'bg-blue-100 text-blue-800', dot: 'bg-blue-500', step: 2 },
    shipping: { label: 'กำลังจัดส่ง / พร้อมรับ', badge: 'bg-indigo-100 text-indigo-800', dot: 'bg-indigo-500', step: 3 },
    completed: { label: 'สำเร็จ', badge: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-500', step: 4 },
  };

  const DEFAULT_PRODUCTS = [
    {
      id: 'snk-01',
      name: 'Court Classic Low (Panda)',
      brand: 'StreetX',
      category: 'สตรีท',
      price: 2890,
      imageKey: 'panda',
      description: 'ทรงคลาสสิกหนังเรียบสีขาว-ดำ แมตช์ง่ายทุกลุค พื้นยางยึดเกาะดี ใส่เดินได้ทั้งวัน',
      stock: { '38': 3, '39': 5, '40': 6, '41': 2, '42': 4, '43': 1, '44': 0 },
    },
    {
      id: 'snk-02',
      name: 'AeroStride Runner (Coral)',
      brand: 'AeroRun',
      category: 'วิ่ง',
      price: 3490,
      imageKey: 'coral',
      description: 'ผ้าตาข่ายระบายอากาศน้ำหนักเบา พื้นโฟมซับแรงกระแทก เหมาะสำหรับวิ่งและออกกำลังกาย',
      stock: { '38': 4, '39': 3, '40': 5, '41': 6, '42': 2, '43': 2, '44': 1 },
    },
    {
      id: 'snk-03',
      name: 'Retro Mesh 900 (Silver)',
      brand: 'NovaLab',
      category: 'ไลฟ์สไตล์',
      price: 3990,
      imageKey: 'silver',
      description: 'ดีไซน์เรโทร Y2K ผสมหนังกลับและเมชสีเทาเงิน โครงสร้างกระชับ นุ่มสบายตลอดวัน',
      stock: { '38': 2, '39': 1, '40': 4, '41': 3, '42': 5, '43': 0, '44': 2 },
    },
    {
      id: 'snk-04',
      name: 'Canvas High 70 (Navy)',
      brand: 'UrbanSole',
      category: 'สตรีท',
      price: 2290,
      imageKey: 'navy',
      description: 'ผ้าใบหุ้มข้อสีกรมท่าคลาสสิก ขอบยางสีครีมวินเทจ เย็บตะเข็บแน่นหนา ทนทาน',
      stock: { '38': 5, '39': 4, '40': 3, '41': 2, '42': 3, '43': 4, '44': 2 },
    },
    {
      id: 'snk-05',
      name: 'Emerald Dunk Pro (Green)',
      brand: 'CourtPeak',
      category: 'บาสเกตบอล',
      price: 4290,
      imageKey: 'emerald',
      description: 'รองเท้าบาสเกตบอลซัพพอร์ตข้อเท้าเต็มรูปแบบ สีเขียวมรกต-ขาว พื้นกันลื่นทรงพลัง',
      stock: { '38': 0, '39': 1, '40': 2, '41': 4, '42': 3, '43': 2, '44': 1 },
    },
    {
      id: 'snk-06',
      name: 'Suede Loft Low (Mocha)',
      brand: 'NovaLab',
      category: 'ไลฟ์สไตล์',
      price: 3190,
      imageKey: 'mocha',
      description: 'หนังกลับโทนเบจตัดน้ำตาลเอสเพรสโซ ให้ลุคมินิมอลอบอุ่น พื้นยางธรรมชาติสีน้ำผึ้ง',
      stock: { '38': 2, '39': 3, '40': 4, '41': 2, '42': 1, '43': 2, '44': 0 },
    },
  ];

  const DEFAULT_ORDERS = [
    {
      id: 'SH-261201',
      createdAt: '17 ธ.ค. 2569 • 11:20',
      customerName: 'กิตติพงศ์ ใจดี',
      phone: '081-456-7890',
      deliveryType: 'pickup',
      address: 'รับที่หน้าร้าน SneakerHub (ไม่ต้องรอคิว)',
      paymentMethod: 'พร้อมเพย์ QR',
      status: 'shipping',
      items: [
        { productId: 'snk-01', name: 'Court Classic Low (Panda)', size: '41', qty: 1, price: 2890, imageKey: 'panda' },
      ],
      subtotal: 2890,
      shippingFee: 0,
      total: 2890,
    },
    {
      id: 'SH-261202',
      createdAt: '17 ธ.ค. 2569 • 13:05',
      customerName: 'นภาวรรณ สุขสันต์',
      phone: '089-234-5612',
      deliveryType: 'delivery',
      address: '124/8 ถ.สุขุมวิท กรุงเทพฯ 10110',
      paymentMethod: 'บัตรเครดิต/เดบิต',
      status: 'preparing',
      items: [
        { productId: 'snk-02', name: 'AeroStride Runner (Coral)', size: '39', qty: 1, price: 3490, imageKey: 'coral' },
      ],
      subtotal: 3490,
      shippingFee: 0,
      total: 3490,
    },
    {
      id: 'SH-261203',
      createdAt: '17 ธ.ค. 2569 • 14:42',
      customerName: 'ธนากร รุ่งเรือง',
      phone: '062-887-3319',
      deliveryType: 'pickup',
      address: 'รับที่หน้าร้าน SneakerHub (ไม่ต้องรอคิว)',
      paymentMethod: 'พร้อมเพย์ QR',
      status: 'pending',
      items: [
        { productId: 'snk-05', name: 'Emerald Dunk Pro (Green)', size: '42', qty: 1, price: 4290, imageKey: 'emerald' },
      ],
      subtotal: 4290,
      shippingFee: 0,
      total: 4290,
    },
  ];

  // =========================================================
  // Data Mapping Helpers (Supabase snake_case <-> App camelCase)
  // =========================================================
  function mapProductFromDb(row) {
    return {
      id: row.id,
      name: row.name,
      brand: row.brand,
      category: row.category,
      price: Number(row.price) || 0,
      imageKey: row.image_key || row.imageKey || 'panda',
      description: row.description || '',
      stock: typeof row.stock === 'object' && row.stock ? row.stock : { '38': 0, '39': 0, '40': 0, '41': 0, '42': 0, '43': 0, '44': 0 },
    };
  }

  function mapProductToDb(p) {
    return {
      id: p.id,
      name: p.name,
      brand: p.brand,
      category: p.category,
      price: Number(p.price) || 0,
      image_key: p.imageKey || 'panda',
      description: p.description || '',
      stock: p.stock || {},
    };
  }

  function formatThaiDateTime(isoOrStr) {
    if (!isoOrStr) return '';
    const d = new Date(isoOrStr);
    if (isNaN(d.getTime())) return String(isoOrStr);
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const yr = d.getFullYear() + 543;
    return `${d.getDate()} ${months[d.getMonth()]} ${yr} • ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function mapOrderFromDb(row) {
    return {
      id: row.id,
      createdAt: formatThaiDateTime(row.created_at || row.createdAt),
      customerName: row.customer_name || row.customerName || '',
      phone: row.phone || '',
      deliveryType: row.delivery_type || row.deliveryType || 'pickup',
      address: row.address || '',
      paymentMethod: row.payment_method || row.paymentMethod || 'พร้อมเพย์ QR',
      status: row.status || 'pending',
      items: Array.isArray(row.items) ? row.items : [],
      subtotal: Number(row.subtotal) || 0,
      shippingFee: Number(row.shipping_fee ?? row.shippingFee) || 0,
      total: Number(row.total) || 0,
    };
  }

  function mapOrderToDb(o) {
    return {
      id: o.id,
      customer_name: o.customerName,
      phone: o.phone,
      delivery_type: o.deliveryType,
      address: o.address,
      payment_method: o.paymentMethod,
      status: o.status,
      items: o.items,
      subtotal: Number(o.subtotal) || 0,
      shipping_fee: Number(o.shippingFee) || 0,
      total: Number(o.total) || 0,
    };
  }

  function setDbStatus(status, message) {
    dbStatus = status;
    dbStatusMessage = message;
    renderDbStatusPill();
  }

  function renderDbStatusPill() { /* Hidden from UI; synced silently via Supabase */ }

  // =========================================================
  // Supabase Sync & Realtime Functions
  // =========================================================
  async function syncFromSupabase(showFeedback = false) {
    if (!sb) {
      setDbStatus('fallback', 'โหมดออฟไลน์/ตัวอย่าง (ไม่พบ Supabase SDK)');
      return false;
    }
    setDbStatus('connecting', 'กำลังซิงก์ Supabase...');
    try {
      const [prodRes, ordRes] = await Promise.all([
        sb.from('products').select('*').order('created_at', { ascending: true }),
        sb.from('orders').select('*').order('created_at', { ascending: false }),
      ]);

      if (prodRes.error || ordRes.error) {
        const errObj = prodRes.error || ordRes.error;
        const tblName = prodRes.error ? 'products' : 'orders';
        const errDetail = `${tblName}: ${errObj.code || ''} ${errObj.message || 'Unknown error'}`.trim();
        console.error('Supabase sync error:', { prodError: prodRes.error, ordError: ordRes.error });
        setDbStatus('fallback', errDetail);
        if (showFeedback) {
          showToast(errDetail, 'warning');
        }
        return false;
      }

      if (Array.isArray(prodRes.data) && prodRes.data.length > 0) {
        state.products = prodRes.data.map(mapProductFromDb);
      } else if (Array.isArray(prodRes.data) && prodRes.data.length === 0) {
        // Seed defaults into empty table
        await sb.from('products').upsert(DEFAULT_PRODUCTS.map(mapProductToDb));
        state.products = JSON.parse(JSON.stringify(DEFAULT_PRODUCTS));
      }

      if (Array.isArray(ordRes.data)) {
        state.orders = ordRes.data.map(mapOrderFromDb);
      }

      saveState();
      setDbStatus('connected', 'เชื่อมต่อ Supabase สดแล้ว');
      if (showFeedback) showToast('ซิงก์ข้อมูลจาก Supabase สำเร็จ');
      render();
      subscribeRealtime();
      return true;
    } catch (e) {
      setDbStatus('fallback', 'โหมดข้อมูลในเครื่อง (เชื่อมต่อ Supabase ไม่ได้)');
      if (showFeedback) showToast('ไม่สามารถเชื่อมต่อ Supabase ได้ ใช้ข้อมูลในเครื่องชั่วคราว', 'warning');
      return false;
    }
  }

  function subscribeRealtime() {
    if (!sb || realtimeChannel) return;
    try {
      realtimeChannel = sb
        .channel('sneakerhub-realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => {
          syncFromSupabase(false);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
          syncFromSupabase(false);
        })
        .subscribe();
    } catch (e) {}
  }

  async function dbUpsertProduct(product) {
    if (!sb || dbStatus !== 'connected') return;
    try {
      const { error } = await sb.from('products').upsert(mapProductToDb(product));
      if (error) showToast('บันทึกสินค้าลง Supabase ไม่สำเร็จ', 'warning');
    } catch (e) {}
  }

  async function dbDeleteProduct(productId) {
    if (!sb || dbStatus !== 'connected') return;
    try {
      const { error } = await sb.from('products').delete().eq('id', productId);
      if (error) showToast('ลบสินค้าจาก Supabase ไม่สำเร็จ', 'warning');
    } catch (e) {}
  }

  async function dbInsertOrder(order) {
    if (!sb || dbStatus !== 'connected') return;
    try {
      const { error } = await sb.from('orders').insert(mapOrderToDb(order));
      if (error) showToast('บันทึกออเดอร์ลง Supabase ไม่สำเร็จ', 'warning');
    } catch (e) {}
  }

  async function dbUpdateOrderStatus(orderId, status) {
    if (!sb || dbStatus !== 'connected') return;
    try {
      const { error } = await sb.from('orders').update({ status }).eq('id', orderId);
      if (error) showToast('อัปเดตสถานะใน Supabase ไม่สำเร็จ', 'warning');
    } catch (e) {}
  }

  // =========================================================
  // App State
  // =========================================================
  function createInitialState() {
    return {
      role: 'customer',
      customerTab: 'shop',
      ownerTab: 'dashboard',
      searchQuery: '',
      selectedBrand: 'ทั้งหมด',
      selectedCategory: 'ทั้งหมด',
      sortBy: 'featured',
      ownerSearch: '',
      orderFilter: 'all',
      deliveryType: 'pickup',
      products: JSON.parse(JSON.stringify(DEFAULT_PRODUCTS)),
      cart: [],
      orders: JSON.parse(JSON.stringify(DEFAULT_ORDERS)),
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      return Object.assign(createInitialState(), parsed);
    } catch (e) {
      return createInitialState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  let state = loadState();
  let salesChartInstance = null;
  let deferredInstallPrompt = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
  });

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTHB(n) {
    const num = Number(n) || 0;
    return '฿' + num.toLocaleString('th-TH');
  }

  function getProductTotalStock(product) {
    if (!product || !product.stock) return 0;
    return SIZES.reduce((sum, sz) => sum + (Number(product.stock[sz]) || 0), 0);
  }

  function getBrands() {
    const set = new Set(state.products.map((p) => p.brand));
    return ['ทั้งหมด', ...Array.from(set)];
  }

  function showToast(message, type = 'success') {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const colors =
      type === 'error'
        ? 'bg-rose-600 text-white'
        : type === 'warning'
        ? 'bg-amber-500 text-white'
        : 'bg-slate-900 text-white';
    const icon = type === 'error' ? 'alert-circle' : type === 'warning' ? 'alert-triangle' : 'check-circle-2';
    const el = document.createElement('div');
    el.className = `${colors} px-3.5 py-2.5 rounded-2xl shadow-lg flex items-center gap-2 text-xs font-semibold animate-fade-in pointer-events-auto`;
    el.innerHTML = `<i data-lucide="${icon}" class="w-4 h-4 shrink-0"></i><span class="leading-snug">${escapeHtml(message)}</span>`;
    root.appendChild(el);
    refreshIcons();
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function destroyChart() {
    if (salesChartInstance) {
      salesChartInstance.destroy();
      salesChartInstance = null;
    }
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.classList.add('hidden');
    root.innerHTML = '';
  }

  function openModal(html, sheet = true) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.classList.remove('hidden');
    if (sheet) {
      root.innerHTML = `
        <div class="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] flex items-end justify-center" data-modal-backdrop>
          <div class="w-full max-w-[480px] bg-white rounded-t-3xl shadow-2xl max-h-[90dvh] flex flex-col animate-slide-up overflow-hidden" onclick="event.stopPropagation()">
            ${html}
          </div>
        </div>`;
    } else {
      root.innerHTML = `
        <div class="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4" data-modal-backdrop>
          <div class="w-full max-w-[400px] bg-white rounded-3xl shadow-2xl max-h-[90dvh] overflow-y-auto animate-fade-in" onclick="event.stopPropagation()">
            ${html}
          </div>
        </div>`;
    }
    const backdrop = root.querySelector('[data-modal-backdrop]');
    if (backdrop) {
      backdrop.addEventListener('click', closeModal);
    }
    refreshIcons();
  }

  function getCartCount() {
    return state.cart.reduce((s, item) => s + item.qty, 0);
  }

  function getCartSubtotal() {
    return state.cart.reduce((s, item) => {
      const p = state.products.find((pr) => pr.id === item.productId);
      return s + (p ? p.price : item.price) * item.qty;
    }, 0);
  }

  function getShippingFee(subtotal) {
    if (state.deliveryType === 'pickup' || subtotal === 0) return 0;
    return subtotal >= 3000 ? 0 : 60;
  }

  function getPendingOrderCount() {
    return state.orders.filter((o) => o.status === 'pending').length;
  }

  function getLowStockEntries() {
    const list = [];
    state.products.forEach((p) => {
      SIZES.forEach((sz) => {
        const qty = Number(p.stock[sz]) || 0;
        if (qty <= 2) list.push({ product: p, size: sz, qty });
      });
    });
    return list.sort((a, b) => a.qty - b.qty);
  }

  // =========================================================
  // Supabase Auth (Owner Login / Logout / Session Guard)
  // =========================================================
  async function initAuthSession() {
    if (!sb || !sb.auth) return;
    try {
      const { data } = await sb.auth.getSession();
      currentSession = data && data.session ? data.session : null;
      ownerSession = isOwnerUser(currentSession) ? currentSession : null;
      if (state.role === 'owner' && !ownerSession) {
        state.role = 'customer';
        saveState();
      }
      render();
      sb.auth.onAuthStateChange((_event, session) => {
        currentSession = session || null;
        ownerSession = isOwnerUser(currentSession) ? currentSession : null;
        if (!ownerSession && state.role === 'owner') {
          state.role = 'customer';
          saveState();
        }
        renderHeaderAndNav();
        refreshIcons();
      });
    } catch (e) {
      ownerSession = null;
    }
  }

  function openCustomerAuthModal(defaultTab = 'login') {
    if (currentSession && currentSession.user) {
      const meta = getCustomerMeta();
      const myOrders = state.orders.filter((o) =>
        (meta.phone && o.phone === meta.phone) || (meta.name && o.customerName === meta.name)
      ).length;
      openModal(`
        <div class="p-5">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-base font-extrabold text-slate-900">บัญชีของฉัน</h3>
            <button type="button" data-close-modal class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
              <i data-lucide="x" class="w-4 h-4"></i>
            </button>
          </div>
          <div class="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 mb-3">
            <div class="w-11 h-11 rounded-full bg-emerald-600 text-white flex items-center justify-center font-extrabold text-base shrink-0">
              ${escapeHtml((meta.name || meta.email || 'U').charAt(0).toUpperCase())}
            </div>
            <div class="min-w-0">
              <p class="text-sm font-extrabold text-slate-900 truncate">${escapeHtml(meta.name || 'สมาชิก SneakerHub')}</p>
              <p class="text-[11px] text-slate-500 truncate">${escapeHtml(meta.email)}</p>
              ${meta.phone ? `<p class="text-[10px] text-slate-400">${escapeHtml(meta.phone)}</p>` : ''}
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2 mb-4 text-center">
            <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <p class="text-[10px] text-slate-500">ตะกร้าสินค้า</p>
              <p class="text-sm font-extrabold text-slate-900">${getCartCount()} คู่</p>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <p class="text-[10px] text-slate-500">คำสั่งซื้อของคุณ</p>
              <p class="text-sm font-extrabold text-slate-900">${myOrders} รายการ</p>
            </div>
          </div>
          <button type="button" id="btn-customer-logout" class="w-full py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold flex items-center justify-center gap-2 transition">
            <i data-lucide="log-out" class="w-4 h-4"></i>
            <span>ออกจากระบบ</span>
          </button>
        </div>
      `, false);
      document.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
      document.getElementById('btn-customer-logout')?.addEventListener('click', async () => {
        try { if (sb && sb.auth) await sb.auth.signOut(); } catch (e) {}
        currentSession = null;
        ownerSession = null;
        state.role = 'customer';
        saveState();
        closeModal();
        showToast('ออกจากระบบแล้ว');
        render();
      });
      return;
    }

    let tab = defaultTab;
    function drawAuth() {
      const isLogin = tab === 'login';
      openModal(`
        <div class="p-5">
          <div class="flex items-center justify-between mb-3">
            <div>
              <h3 class="text-base font-extrabold text-slate-900">${isLogin ? 'เข้าสู่ระบบลูกค้า' : 'สมัครสมาชิกใหม่'}</h3>
              <p class="text-[11px] text-slate-500">ซิงก์ข้อมูลชื่อและเบอร์โทรตอนสั่งซื้ออัตโนมัติ</p>
            </div>
            <button type="button" data-close-modal class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
              <i data-lucide="x" class="w-4 h-4"></i>
            </button>
          </div>

          <div class="grid grid-cols-2 bg-slate-100 p-1 rounded-xl mb-3">
            <button type="button" data-auth-tab="login" class="py-1.5 rounded-lg text-xs font-bold transition ${isLogin ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}">เข้าสู่ระบบ</button>
            <button type="button" data-auth-tab="signup" class="py-1.5 rounded-lg text-xs font-bold transition ${!isLogin ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}">สมัครสมาชิก</button>
          </div>

          <form id="customer-auth-form" class="space-y-2.5">
            ${!isLogin ? `
              <div>
                <label class="block text-[11px] font-bold text-slate-700 mb-1">ชื่อ-นามสกุล *</label>
                <input id="ca-name" type="text" required placeholder="เช่น สมชาย ใจดี" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-slate-900" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-slate-700 mb-1">เบอร์โทรศัพท์ *</label>
                <input id="ca-phone" type="tel" required placeholder="เช่น 081-234-5678" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-slate-900" />
              </div>
            ` : ''}
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">อีเมล *</label>
              <input id="ca-email" type="email" required autocomplete="email" placeholder="you@example.com" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-slate-900" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">รหัสผ่าน ${!isLogin ? '(อย่างน้อย 6 ตัวอักษร) *' : '*'}</label>
              <input id="ca-password" type="password" required minlength="6" autocomplete="${isLogin ? 'current-password' : 'new-password'}" placeholder="••••••••" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-slate-900" />
            </div>
            <div id="ca-msg-box" class="hidden p-2.5 rounded-xl text-[11px] font-semibold"></div>
            <button type="submit" id="ca-submit-btn" class="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-lg shadow-slate-900/15 transition">
              ${isLogin ? 'เข้าสู่ระบบ' : 'สร้างบัญชีสมาชิก'}
            </button>
          </form>
        </div>
      `, false);

      document.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
      document.querySelectorAll('[data-auth-tab]').forEach((b) => {
        b.addEventListener('click', () => {
          tab = b.getAttribute('data-auth-tab');
          drawAuth();
        });
      });

      document.getElementById('customer-auth-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('ca-email').value.trim();
        const password = document.getElementById('ca-password').value;
        const msgBox = document.getElementById('ca-msg-box');
        const btn = document.getElementById('ca-submit-btn');

        function showMsg(text, isErr = true) {
          if (!msgBox) return;
          msgBox.textContent = text;
          msgBox.className = `p-2.5 rounded-xl text-[11px] font-semibold ${isErr ? 'bg-rose-50 border border-rose-200 text-rose-700' : 'bg-emerald-50 border border-emerald-200 text-emerald-700'}`;
        }

        if (!sb || !sb.auth) {
          showMsg('ไม่สามารถเชื่อมต่อ Supabase Auth ได้ในขณะนี้');
          return;
        }
        if (btn) { btn.disabled = true; btn.textContent = 'กำลังดำเนินการ...'; }

        try {
          if (isLogin) {
            const { data, error } = await sb.auth.signInWithPassword({ email, password });
            if (error || !data || !data.session) {
              const m = error && error.message ? error.message : 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
              showMsg(m.includes('Invalid login') ? 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' : m.includes('Email not confirmed') ? 'กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ' : m);
              if (btn) { btn.disabled = false; btn.textContent = 'เข้าสู่ระบบ'; }
              return;
            }
            currentSession = data.session;
            ownerSession = isOwnerUser(currentSession) ? currentSession : null;
            closeModal();
            showToast('เข้าสู่ระบบสำเร็จ ยินดีต้อนรับครับ');
            render();
          } else {
            const full_name = document.getElementById('ca-name').value.trim();
            const phone = document.getElementById('ca-phone').value.trim();
            const { data, error } = await sb.auth.signUp({
              email,
              password,
              options: { data: { role: 'customer', full_name, phone } },
            });
            if (error) {
              showMsg(error.message.includes('already registered') ? 'อีเมลนี้ถูกสมัครใช้งานแล้ว' : error.message);
              if (btn) { btn.disabled = false; btn.textContent = 'สร้างบัญชีสมาชิก'; }
              return;
            }
            if (data && data.session) {
              currentSession = data.session;
              ownerSession = null;
              closeModal();
              showToast('สมัครสมาชิกและเข้าสู่ระบบสำเร็จ');
              render();
            } else {
              showMsg('สมัครสมาชิกสำเร็จ! กรุณาเช็กอีเมลเพื่อกดยืนยันบัญชีก่อนเข้าสู่ระบบ', false);
              if (btn) { btn.disabled = false; btn.textContent = 'สร้างบัญชีสมาชิก'; }
            }
          }
        } catch (err) {
          showMsg('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
          if (btn) { btn.disabled = false; btn.textContent = isLogin ? 'เข้าสู่ระบบ' : 'สร้างบัญชีสมาชิก'; }
        }
      });
    }
    drawAuth();
  }

  function openOwnerLoginModal() {
    openModal(`
      <div class="p-5">
        <div class="flex items-center justify-between mb-3">
          <div class="flex items-center gap-2.5">
            <div class="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <i data-lucide="shield-lock" class="w-5 h-5"></i>
            </div>
            <div>
              <h3 class="text-sm font-extrabold text-slate-900">เข้าสู่ระบบเจ้าของร้าน</h3>
              <p class="text-[11px] text-slate-500">ยืนยันตัวตนผ่าน Supabase Auth</p>
            </div>
          </div>
          <button type="button" data-close-modal class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>

        <form id="owner-login-form" class="space-y-3">
          <div>
            <label class="block text-[11px] font-bold text-slate-700 mb-1">อีเมลเจ้าของร้าน</label>
            <input id="login-email" type="email" required autocomplete="email" placeholder="owner@sneakerhub.com" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-700 mb-1">รหัสผ่าน</label>
            <div class="relative">
              <input id="login-password" type="password" required autocomplete="current-password" placeholder="กรอกรหัสผ่าน" class="w-full pl-3 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500" />
              <button type="button" id="toggle-login-pw" class="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700" title="แสดง/ซ่อนรหัสผ่าน">
                <i data-lucide="eye" class="w-4 h-4"></i>
              </button>
            </div>
          </div>
          <div id="login-error-box" class="hidden p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700"></div>
          <button type="submit" id="login-submit-btn" class="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-2 transition">
            <i data-lucide="log-in" class="w-4 h-4"></i>
            <span>เข้าสู่ระบบหลังบ้าน</span>
          </button>
        </form>

        <p class="text-[10px] text-slate-400 text-center mt-3 leading-relaxed">
          สร้างบัญชีเจ้าของร้านได้ที่ Supabase Dashboard → Authentication → Users → Add user
        </p>
      </div>
    `, false);

    document.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
    const pwInput = document.getElementById('login-password');
    document.getElementById('toggle-login-pw')?.addEventListener('click', () => {
      if (!pwInput) return;
      pwInput.type = pwInput.type === 'password' ? 'text' : 'password';
    });

    document.getElementById('owner-login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;
      const errBox = document.getElementById('login-error-box');
      const submitBtn = document.getElementById('login-submit-btn');

      if (!sb || !sb.auth) {
        if (errBox) {
          errBox.textContent = 'ไม่สามารถเชื่อมต่อ Supabase Auth ได้ในขณะนี้';
          errBox.classList.remove('hidden');
        }
        return;
      }

      if (errBox) errBox.classList.add('hidden');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span>กำลังตรวจสอบ...</span>';
      }

      try {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error || !data || !data.session) {
          if (errBox) {
            const msg = error && error.message ? error.message : 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
            errBox.textContent = msg.includes('Invalid login') ? 'อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง' : msg;
            errBox.classList.remove('hidden');
          }
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i data-lucide="log-in" class="w-4 h-4"></i><span>เข้าสู่ระบบหลังบ้าน</span>';
            refreshIcons();
          }
          return;
        }
        if (!isOwnerUser(data.session)) {
          if (errBox) {
            errBox.textContent = 'บัญชีนี้เป็นบัญชีลูกค้า ไม่ใช่บัญชีเจ้าของร้าน';
            errBox.classList.remove('hidden');
          }
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i data-lucide="log-in" class="w-4 h-4"></i><span>เข้าสู่ระบบหลังบ้าน</span>';
            refreshIcons();
          }
          return;
        }
        currentSession = data.session;
        ownerSession = data.session;
        state.role = 'owner';
        state.ownerTab = 'dashboard';
        saveState();
        closeModal();
        showToast('เข้าสู่ระบบเจ้าของร้านสำเร็จ');
        render();
      } catch (err) {
        if (errBox) {
          errBox.textContent = 'เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่';
          errBox.classList.remove('hidden');
        }
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '<i data-lucide="log-in" class="w-4 h-4"></i><span>เข้าสู่ระบบหลังบ้าน</span>';
          refreshIcons();
        }
      }
    });
  }

  async function ownerLogout() {
    try {
      if (sb && sb.auth) await sb.auth.signOut();
    } catch (e) {}
    currentSession = null;
    ownerSession = null;
    state.role = 'customer';
    saveState();
    showToast('ออกจากระบบเจ้าของร้านแล้ว');
    render();
  }

  function renderHeaderAndNav() {
    const subtitle = document.getElementById('header-subtitle');
    const nav = document.getElementById('bottom-nav');
    renderDbStatusPill();

    if (state.role === 'customer') {
      const accBtn = document.getElementById('btn-account');
      const accLbl = document.getElementById('btn-account-label');
      if (accBtn && accLbl) {
        if (currentSession && currentSession.user) {
          const meta = getCustomerMeta();
          accBtn.className = 'flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 text-[11px] font-bold transition';
          accLbl.textContent = (meta.name || meta.email.split('@')[0] || 'บัญชี').split(' ')[0];
        } else {
          accBtn.className = 'flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition';
          accLbl.textContent = 'เข้าสู่ระบบ';
        }
      }
      subtitle.textContent = 'สนีกเกอร์ ฮับ • โหมดลูกค้า';

      const cartCount = getCartCount();
      const activeOrders = getCustomerOrders().filter((o) => o.status !== 'completed').length;
      const items = [
        { id: 'shop', label: 'เลือกรองเท้า', icon: 'search' },
        { id: 'cart', label: 'ตะกร้า', icon: 'shopping-bag', badge: cartCount, badgeColor: 'bg-amber-500' },
        { id: 'orders', label: 'ติดตามออเดอร์', icon: 'package-check', badge: activeOrders, badgeColor: 'bg-emerald-500' },
      ];
      nav.innerHTML = `<div class="grid grid-cols-3 gap-1">${items
        .map((it) => {
          const active = state.customerTab === it.id;
          return `<button type="button" data-nav-customer="${it.id}" class="relative flex flex-col items-center justify-center py-1.5 rounded-2xl transition ${active ? 'text-slate-900 bg-slate-100/90' : 'text-slate-400 hover:text-slate-600'}">
            <div class="relative">
              <i data-lucide="${it.icon}" class="w-5 h-5 ${active ? 'stroke-[2.5]' : 'stroke-[1.9]'}"></i>
              ${it.badge > 0 ? `<span class="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full ${it.badgeColor} text-white text-[10px] font-bold flex items-center justify-center shadow-sm">${it.badge}</span>` : ''}
            </div>
            <span class="text-[11px] mt-1 ${active ? 'font-bold' : 'font-medium'}">${it.label}</span>
          </button>`;
        })
        .join('')}</div>`;
      nav.querySelectorAll('[data-nav-customer]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.customerTab = btn.getAttribute('data-nav-customer');
          saveState();
          render();
        });
      });
    } else {
      subtitle.textContent = 'สนีกเกอร์ ฮับ • โหมดเจ้าของร้าน';

      const pendingCount = getPendingOrderCount();
      const items = [
        { id: 'dashboard', label: 'แดชบอร์ด', icon: 'bar-chart-3' },
        { id: 'inventory', label: 'คลังสินค้า', icon: 'boxes' },
        { id: 'orders', label: 'จัดการออเดอร์', icon: 'clipboard-list', badge: pendingCount, badgeColor: 'bg-rose-500' },
      ];
      nav.innerHTML = `<div class="grid grid-cols-3 gap-1">${items
        .map((it) => {
          const active = state.ownerTab === it.id;
          return `<button type="button" data-nav-owner="${it.id}" class="relative flex flex-col items-center justify-center py-1.5 rounded-2xl transition ${active ? 'text-indigo-700 bg-indigo-50' : 'text-slate-400 hover:text-slate-600'}">
            <div class="relative">
              <i data-lucide="${it.icon}" class="w-5 h-5 ${active ? 'stroke-[2.5]' : 'stroke-[1.9]'}"></i>
              ${it.badge > 0 ? `<span class="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full ${it.badgeColor} text-white text-[10px] font-bold flex items-center justify-center shadow-sm">${it.badge}</span>` : ''}
            </div>
            <span class="text-[11px] mt-1 ${active ? 'font-bold' : 'font-medium'}">${it.label}</span>
          </button>`;
        })
        .join('')}</div>`;
      nav.querySelectorAll('[data-nav-owner]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.ownerTab = btn.getAttribute('data-nav-owner');
          saveState();
          render();
        });
      });
    }
  }

  // ----------------- CUSTOMER: SHOP VIEW -----------------
  function renderCustomerShop(container) {
    const q = state.searchQuery.trim().toLowerCase();
    let list = state.products.filter((p) => {
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      const matchBrand = state.selectedBrand === 'ทั้งหมด' || p.brand === state.selectedBrand;
      const matchCat = state.selectedCategory === 'ทั้งหมด' || p.category === state.selectedCategory;
      return matchQ && matchBrand && matchCat;
    });

    if (state.sortBy === 'price_asc') list.sort((a, b) => a.price - b.price);
    else if (state.sortBy === 'price_desc') list.sort((a, b) => b.price - a.price);
    else if (state.sortBy === 'stock_desc') list.sort((a, b) => getProductTotalStock(b) - getProductTotalStock(a));

    const brands = getBrands();
    const categories = ['ทั้งหมด', ...CATEGORIES];

    container.innerHTML = `
      <section class="relative overflow-hidden rounded-2xl bg-slate-900 text-white p-4 mb-3.5 shadow-sm">
        <div class="relative z-10 flex items-center justify-between gap-3">
          <div>
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold mb-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>พร้อมส่ง ไม่ต้องรอคิว
            </span>
            <h2 class="text-base font-extrabold leading-snug">ค้นหา & ซื้อรองเท้า<br/>เช็กไซส์เรียลไทม์</h2>
            <p class="text-[11px] text-slate-300 mt-1">ส่งฟรีเมื่อครบ ฿3,000 หรือรับหน้าร้านฟรี</p>
          </div>
          <div class="w-20 h-20 rounded-2xl bg-white/10 backdrop-blur-sm p-1.5 shrink-0 flex items-center justify-center border border-white/10">
            <img src="${IMAGE_MAP.panda}" alt="SneakerHub Featured" class="w-full h-full object-cover rounded-xl" />
          </div>
        </div>
      </section>

      <section class="mb-3 space-y-2.5">
        <div class="flex items-center gap-2">
          <div class="relative flex-1">
            <i data-lucide="search" class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"></i>
            <input id="shop-search-input" type="text" value="${escapeHtml(state.searchQuery)}" placeholder="ค้นหารุ่น, แบรนด์, สไตล์..." class="w-full pl-9 pr-8 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400 transition" />
            ${state.searchQuery ? `<button id="shop-search-clear" type="button" class="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>` : ''}
          </div>
          <select id="shop-sort-select" class="px-2.5 py-2.5 rounded-xl bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 focus:outline-none focus:border-slate-400">
            <option value="featured" ${state.sortBy === 'featured' ? 'selected' : ''}>แนะนำ</option>
            <option value="price_asc" ${state.sortBy === 'price_asc' ? 'selected' : ''}>ราคาต่ำ-สูง</option>
            <option value="price_desc" ${state.sortBy === 'price_desc' ? 'selected' : ''}>ราคาสูง-ต่ำ</option>
            <option value="stock_desc" ${state.sortBy === 'stock_desc' ? 'selected' : ''}>สต็อกมากสุด</option>
          </select>
        </div>

        <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          ${categories
            .map((c) => {
              const active = state.selectedCategory === c;
              return `<button type="button" data-cat-chip="${escapeHtml(c)}" class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold transition border ${active ? 'bg-slate-900 text-white border-slate-900 shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}">${escapeHtml(c)}</button>`;
            })
            .join('')}
        </div>

        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <span class="text-[10px] font-semibold text-slate-400 shrink-0 mr-0.5">แบรนด์:</span>
          ${brands
            .map((b) => {
              const active = state.selectedBrand === b;
              return `<button type="button" data-brand-chip="${escapeHtml(b)}" class="shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-bold transition ${active ? 'bg-emerald-600 text-white' : 'bg-slate-200/70 text-slate-600 hover:bg-slate-200'}">${escapeHtml(b)}</button>`;
            })
            .join('')}
        </div>
      </section>

      <div class="flex items-center justify-between mb-2">
        <h3 class="text-xs font-bold text-slate-800">รายการรองเท้า (${list.length})</h3>
        ${state.selectedBrand !== 'ทั้งหมด' || state.selectedCategory !== 'ทั้งหมด' || state.searchQuery ? `<button id="reset-filters-btn" type="button" class="text-[11px] font-semibold text-indigo-600 hover:underline">ล้างตัวกรอง</button>` : ''}
      </div>

      ${
        list.length === 0
          ? `<div class="bg-white rounded-2xl border border-slate-200/80 p-8 text-center">
              <i data-lucide="search-x" class="w-8 h-8 text-slate-300 mx-auto mb-2"></i>
              <p class="text-xs font-bold text-slate-700">ไม่พบรองเท้าที่ค้นหา</p>
              <p class="text-[11px] text-slate-400 mt-1">ลองเปลี่ยนคำค้นหาหรือล้างตัวกรองดูนะครับ</p>
            </div>`
          : `<div class="grid grid-cols-2 gap-2.5 pb-4">
              ${list
                .map((p) => {
                  const totalStock = getProductTotalStock(p);
                  const availSizes = SIZES.filter((s) => (Number(p.stock[s]) || 0) > 0).length;
                  const stockBadge =
                    totalStock === 0
                      ? '<span class="px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[9px] font-bold">สินค้าหมด</span>'
                      : totalStock <= 5
                      ? `<span class="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[9px] font-bold">เหลือ ${totalStock} คู่</span>`
                      : `<span class="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[9px] font-bold">พร้อมส่ง ${totalStock}</span>`;
                  return `<button type="button" data-open-product="${escapeHtml(p.id)}" class="group text-left bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col">
                    <div class="relative aspect-square bg-slate-100 overflow-hidden">
                      <img src="${getImageUrl(p.imageKey)}" alt="${escapeHtml(p.name)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                      <span class="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-white/90 backdrop-blur-sm text-slate-700 text-[9px] font-bold shadow-sm">${escapeHtml(p.category)}</span>
                    </div>
                    <div class="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                      <div>
                        <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wide">${escapeHtml(p.brand)}</p>
                        <h4 class="text-xs font-bold text-slate-900 leading-snug line-clamp-2 mt-0.5">${escapeHtml(p.name)}</h4>
                      </div>
                      <div>
                        <div class="flex items-center justify-between gap-1 mb-1">
                          ${stockBadge}
                          <span class="text-[10px] text-slate-400 font-medium">${availSizes} ไซส์</span>
                        </div>
                        <div class="flex items-center justify-between">
                          <span class="text-sm font-extrabold text-slate-900">${formatTHB(p.price)}</span>
                          <span class="w-6 h-6 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                            <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>`;
                })
                .join('')}
            </div>`
      }
    `;

    const searchInput = document.getElementById('shop-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        renderCustomerShop(container);
        const next = document.getElementById('shop-search-input');
        if (next) {
          next.focus();
          next.setSelectionRange(next.value.length, next.value.length);
        }
      });
    }
    document.getElementById('shop-search-clear')?.addEventListener('click', () => {
      state.searchQuery = '';
      render();
    });
    document.getElementById('shop-sort-select')?.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      saveState();
      render();
    });
    container.querySelectorAll('[data-cat-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCategory = btn.getAttribute('data-cat-chip');
        saveState();
        render();
      });
    });
    container.querySelectorAll('[data-brand-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedBrand = btn.getAttribute('data-brand-chip');
        saveState();
        render();
      });
    });
    document.getElementById('reset-filters-btn')?.addEventListener('click', () => {
      state.searchQuery = '';
      state.selectedBrand = 'ทั้งหมด';
      state.selectedCategory = 'ทั้งหมด';
      saveState();
      render();
    });
    container.querySelectorAll('[data-open-product]').forEach((btn) => {
      btn.addEventListener('click', () => openProductModal(btn.getAttribute('data-open-product')));
    });
    refreshIcons();
  }

  // ----------------- PRODUCT DETAIL BOTTOM SHEET -----------------
  function openProductModal(productId) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;

    let selectedSize = SIZES.find((sz) => (Number(product.stock[sz]) || 0) > 0) || null;
    let qty = 1;

    // Render modal ONCE (never re-call openModal on size/qty tap -> zero bounce!)
    openModal(`
      <div class="relative">
        <div class="aspect-[16/10] bg-slate-100 relative overflow-hidden">
          <img src="${getImageUrl(product.imageKey)}" alt="${escapeHtml(product.name)}" class="w-full h-full object-cover" />
          <button type="button" data-close-modal class="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm text-slate-800 flex items-center justify-center shadow">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
          <span class="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-slate-900/80 text-white text-[10px] font-bold">${escapeHtml(product.category)}</span>
        </div>
        <div class="p-4 overflow-y-auto max-h-[55dvh]">
          <div class="flex items-start justify-between gap-2">
            <div>
              <p class="text-[11px] font-bold text-slate-400 uppercase">${escapeHtml(product.brand)}</p>
              <h3 class="text-base font-extrabold text-slate-900 leading-tight">${escapeHtml(product.name)}</h3>
            </div>
            <p class="text-lg font-extrabold text-emerald-600 shrink-0">${formatTHB(product.price)}</p>
          </div>
          <p class="text-xs text-slate-600 mt-2 leading-relaxed">${escapeHtml(product.description)}</p>

          <div class="mt-4">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-bold text-slate-900">เลือกไซส์ (EU) & ดูสต็อกคงเหลือ</span>
              <span id="pm-stock-label" class="text-[11px] font-bold text-emerald-600"></span>
            </div>
            <div class="grid grid-cols-4 gap-2" id="pm-size-grid">
              ${SIZES.map((sz) => {
                const sQty = Number(product.stock[sz]) || 0;
                const disabled = sQty === 0;
                return `<button type="button" data-pick-size="${sz}" ${disabled ? 'disabled' : ''} class="py-2 px-1 rounded-xl border text-center transition-colors duration-150">
                  <div class="text-xs font-bold leading-tight">${sz}</div>
                  <div data-size-sub="${sz}" class="text-[9px] mt-0.5 font-semibold">${disabled ? 'หมด' : `เหลือ ${sQty}`}</div>
                </button>`;
              }).join('')}
            </div>
          </div>

          <div id="pm-qty-row" class="mt-4 flex items-center justify-between bg-slate-50 rounded-2xl p-3 border border-slate-200/70 ${!selectedSize ? 'hidden' : ''}">
            <span class="text-xs font-bold text-slate-700">จำนวน</span>
            <div class="flex items-center gap-3">
              <button type="button" id="modal-qty-minus" class="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-700 font-bold hover:bg-slate-100 active:scale-95 transition">
                <i data-lucide="minus" class="w-3.5 h-3.5"></i>
              </button>
              <span id="pm-qty-val" class="text-sm font-extrabold w-5 text-center">${qty}</span>
              <button type="button" id="modal-qty-plus" class="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-700 font-bold hover:bg-slate-100 active:scale-95 transition">
                <i data-lucide="plus" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>

          <button type="button" id="modal-add-to-cart" ${!selectedSize ? 'disabled' : ''} class="mt-4 w-full py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition">
            <i data-lucide="shopping-bag" class="w-4 h-4"></i>
            <span id="pm-add-text"></span>
          </button>
        </div>
      </div>
    `);

    function updateSheetUI() {
      const maxStock = selectedSize ? Number(product.stock[selectedSize]) || 0 : 0;
      if (qty > maxStock && maxStock > 0) qty = maxStock;
      if (maxStock === 0) qty = 1;

      const stockLbl = document.getElementById('pm-stock-label');
      if (stockLbl) {
        if (selectedSize) {
          stockLbl.textContent = `ไซส์ ${selectedSize} เหลือ ${maxStock} คู่`;
          stockLbl.className = `text-[11px] font-bold ${maxStock <= 2 ? 'text-amber-600' : 'text-emerald-600'}`;
        } else {
          stockLbl.textContent = 'สินค้าหมดทุกไซส์';
          stockLbl.className = 'text-[11px] font-bold text-rose-600';
        }
      }

      document.querySelectorAll('#pm-size-grid [data-pick-size]').forEach((btn) => {
        const sz = btn.getAttribute('data-pick-size');
        const sQty = Number(product.stock[sz]) || 0;
        const disabled = sQty === 0;
        const isSel = selectedSize === sz;
        btn.className = `py-2 px-1 rounded-xl border text-center transition-colors duration-150 ${
          disabled
            ? 'bg-slate-50 border-slate-200 text-slate-300 cursor-not-allowed line-through'
            : isSel
            ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
            : 'bg-white border-slate-200 text-slate-800 hover:border-slate-400'
        }`;
        const sub = btn.querySelector('[data-size-sub]');
        if (sub) {
          sub.className = `text-[9px] mt-0.5 font-semibold ${disabled ? 'text-slate-300' : isSel ? 'text-emerald-300' : sQty <= 2 ? 'text-amber-600' : 'text-slate-400'}`;
        }
      });

      const qtyVal = document.getElementById('pm-qty-val');
      if (qtyVal) qtyVal.textContent = String(qty);

      const addBtn = document.getElementById('modal-add-to-cart');
      const addText = document.getElementById('pm-add-text');
      if (addBtn && addText) {
        addBtn.disabled = !selectedSize;
        addBtn.className = `mt-4 w-full py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition ${
          !selectedSize
            ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
            : 'bg-slate-900 hover:bg-slate-800 text-white shadow-lg shadow-slate-900/15'
        }`;
        addText.textContent = selectedSize ? `เพิ่มลงตะกร้า • ${formatTHB(product.price * qty)}` : 'สินค้าหมดชั่วคราว';
      }
    }

    updateSheetUI();

    document.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
    document.querySelectorAll('#pm-size-grid [data-pick-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSize = btn.getAttribute('data-pick-size');
        qty = 1;
        updateSheetUI();
      });
    });
    document.getElementById('modal-qty-minus')?.addEventListener('click', () => {
      if (qty > 1) { qty -= 1; updateSheetUI(); }
    });
    document.getElementById('modal-qty-plus')?.addEventListener('click', () => {
      const maxStock = selectedSize ? Number(product.stock[selectedSize]) || 0 : 0;
      if (qty < maxStock) { qty += 1; updateSheetUI(); }
      else showToast(`สต็อกไซส์ ${selectedSize} มีเพียง ${maxStock} คู่`, 'warning');
    });
    document.getElementById('modal-add-to-cart')?.addEventListener('click', () => {
      if (!selectedSize) return;
      const maxStock = Number(product.stock[selectedSize]) || 0;
      const existing = state.cart.find((c) => c.productId === product.id && c.size === selectedSize);
      const currentInCart = existing ? existing.qty : 0;
      if (currentInCart + qty > maxStock) {
        showToast(`ใส่ตะกร้าเกินสต็อกคงเหลือ (เหลือ ${maxStock} คู่)`, 'warning');
        return;
      }
      if (existing) {
        existing.qty += qty;
        existing.price = product.price;
      } else {
        state.cart.push({
          productId: product.id,
          name: product.name,
          size: selectedSize,
          qty,
          price: product.price,
          imageKey: product.imageKey,
        });
      }
      saveState();
      closeModal();
      showToast(`เพิ่ม ${product.name} (ไซส์ ${selectedSize}) ลงตะกร้าแล้ว`);
      render();
    });
  }

  // ----------------- CUSTOMER: CART VIEW -----------------
  function renderCustomerCart(container) {
    if (state.cart.length === 0) {
      container.innerHTML = `
        <div class="bg-white rounded-3xl border border-slate-200/80 p-8 text-center mt-4 shadow-sm">
          <div class="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
            <i data-lucide="shopping-bag" class="w-8 h-8"></i>
          </div>
          <h2 class="text-sm font-extrabold text-slate-800">ตะกร้าสินค้ายังว่างอยู่</h2>
          <p class="text-xs text-slate-400 mt-1">เลือกรองเท้าคู่โปรดและไซส์ที่ต้องการได้เลย</p>
          <button type="button" id="go-shop-btn" class="mt-4 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition">
            ไปเลือกรองเท้า
          </button>
        </div>
      `;
      document.getElementById('go-shop-btn')?.addEventListener('click', () => {
        state.customerTab = 'shop';
        saveState();
        render();
      });
      refreshIcons();
      return;
    }

    const subtotal = getCartSubtotal();
    const shippingFee = getShippingFee(subtotal);
    const total = subtotal + shippingFee;

    container.innerHTML = `
      <div class="flex items-center justify-between mb-3">
        <h2 class="text-sm font-extrabold text-slate-900">ตะกร้าสินค้า (${getCartCount()} คู่)</h2>
        <button type="button" id="clear-cart-btn" class="text-[11px] font-semibold text-rose-600 hover:underline">ล้างตะกร้า</button>
      </div>

      <div class="space-y-2.5 mb-4">
        ${state.cart
          .map((item, idx) => {
            const p = state.products.find((pr) => pr.id === item.productId);
            const livePrice = p ? p.price : item.price;
            const liveStock = p ? Number(p.stock[item.size]) || 0 : item.qty;
            return `<div class="bg-white rounded-2xl border border-slate-200/80 p-3 flex gap-3 shadow-sm">
              <img src="${getImageUrl(item.imageKey)}" alt="${escapeHtml(item.name)}" class="w-20 h-20 rounded-xl object-cover bg-slate-100 shrink-0" />
              <div class="flex-1 min-w-0 flex flex-col justify-between">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h3 class="text-xs font-bold text-slate-900 truncate">${escapeHtml(item.name)}</h3>
                    <p class="text-[11px] text-slate-500 mt-0.5">ไซส์ EU ${escapeHtml(item.size)} • <span class="text-emerald-600 font-semibold">เหลือ ${liveStock}</span></p>
                  </div>
                  <button type="button" data-remove-cart="${idx}" class="text-slate-300 hover:text-rose-500 p-0.5">
                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                  </button>
                </div>
                <div class="flex items-center justify-between mt-2">
                  <span class="text-sm font-extrabold text-slate-900">${formatTHB(livePrice * item.qty)}</span>
                  <div class="flex items-center gap-2 bg-slate-50 rounded-xl p-1 border border-slate-200/70">
                    <button type="button" data-cart-dec="${idx}" class="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700">
                      <i data-lucide="minus" class="w-3 h-3"></i>
                    </button>
                    <span class="text-xs font-extrabold w-4 text-center">${item.qty}</span>
                    <button type="button" data-cart-inc="${idx}" class="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700">
                      <i data-lucide="plus" class="w-3 h-3"></i>
                    </button>
                  </div>
                </div>
              </div>
            </div>`;
          })
          .join('')}
      </div>

      <div class="bg-white rounded-2xl border border-slate-200/80 p-3.5 mb-3 shadow-sm">
        <h3 class="text-xs font-bold text-slate-900 mb-2">วิธีรับสินค้า</h3>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" data-delivery="pickup" class="p-2.5 rounded-xl border text-left transition ${state.deliveryType === 'pickup' ? 'bg-emerald-50 border-emerald-500 text-emerald-900' : 'bg-slate-50 border-slate-200 text-slate-600'}">
            <div class="flex items-center gap-1.5 text-xs font-bold">
              <i data-lucide="store" class="w-3.5 h-3.5"></i> รับที่ร้าน
            </div>
            <p class="text-[10px] mt-0.5 opacity-80">ไม่ต้องรอคิว • ฟรี</p>
          </button>
          <button type="button" data-delivery="delivery" class="p-2.5 rounded-xl border text-left transition ${state.deliveryType === 'delivery' ? 'bg-indigo-50 border-indigo-500 text-indigo-900' : 'bg-slate-50 border-slate-200 text-slate-600'}">
            <div class="flex items-center gap-1.5 text-xs font-bold">
              <i data-lucide="truck" class="w-3.5 h-3.5"></i> จัดส่งถึงบ้าน
            </div>
            <p class="text-[10px] mt-0.5 opacity-80">${subtotal >= 3000 ? 'ส่งฟรี (ครบ ฿3,000)' : 'ค่าส่ง ฿60'}</p>
          </button>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm mb-4 space-y-2">
        <div class="flex justify-between text-xs text-slate-600">
          <span>ยอดรวมสินค้า</span>
          <span class="font-semibold">${formatTHB(subtotal)}</span>
        </div>
        <div class="flex justify-between text-xs text-slate-600">
          <span>ค่าจัดส่ง</span>
          <span class="font-semibold ${shippingFee === 0 ? 'text-emerald-600' : ''}">${shippingFee === 0 ? 'ฟรี' : formatTHB(shippingFee)}</span>
        </div>
        <div class="border-t border-slate-100 pt-2 flex justify-between items-center">
          <span class="text-sm font-bold text-slate-900">ยอดชำระสุทธิ</span>
          <span class="text-lg font-extrabold text-slate-900">${formatTHB(total)}</span>
        </div>
        <button type="button" id="open-checkout-btn" class="w-full mt-2 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition">
          <i data-lucide="shield-check" class="w-4 h-4"></i>
          <span>ดำเนินการชำระเงิน</span>
        </button>
      </div>
    `;

    document.getElementById('clear-cart-btn')?.addEventListener('click', () => {
      state.cart = [];
      saveState();
      render();
    });
    container.querySelectorAll('[data-delivery]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.deliveryType = btn.getAttribute('data-delivery');
        saveState();
        render();
      });
    });
    container.querySelectorAll('[data-remove-cart]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-remove-cart'));
        state.cart.splice(idx, 1);
        saveState();
        render();
      });
    });
    container.querySelectorAll('[data-cart-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-cart-dec'));
        if (state.cart[idx].qty > 1) state.cart[idx].qty -= 1;
        else state.cart.splice(idx, 1);
        saveState();
        render();
      });
    });
    container.querySelectorAll('[data-cart-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-cart-inc'));
        const item = state.cart[idx];
        const p = state.products.find((pr) => pr.id === item.productId);
        const liveStock = p ? Number(p.stock[item.size]) || 0 : item.qty;
        if (item.qty < liveStock) {
          item.qty += 1;
          saveState();
          render();
        } else {
          showToast(`สต็อกไซส์ ${item.size} เหลือสูงสุด ${liveStock} คู่`, 'warning');
        }
      });
    });
    document.getElementById('open-checkout-btn')?.addEventListener('click', openCheckoutModal);
    refreshIcons();
  }

  // ----------------- CHECKOUT MODAL -----------------
  function openCheckoutModal() {
    const subtotal = getCartSubtotal();
    const shippingFee = getShippingFee(subtotal);
    const total = subtotal + shippingFee;
    let paymentMethod = 'พร้อมเพย์ QR';

    function draw() {
      openModal(`
        <div class="p-4 overflow-y-auto max-h-[85dvh]">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-base font-extrabold text-slate-900">ชำระเงิน</h3>
            <button type="button" data-close-modal class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
              <i data-lucide="x" class="w-4 h-4"></i>
            </button>
          </div>
          <form id="checkout-form" class="space-y-3">
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">ชื่อ-นามสกุลผู้รับ *</label>
              <input id="co-name" required type="text" value="${escapeHtml(getCustomerMeta().name)}" placeholder="เช่น สมชาย ใจดี" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-slate-900" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">เบอร์โทรศัพท์ *</label>
              <input id="co-phone" required type="tel" value="${escapeHtml(getCustomerMeta().phone)}" placeholder="เช่น 081-234-5678" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-slate-900" />
            </div>
            ${
              state.deliveryType === 'delivery'
                ? `<div>
                    <label class="block text-[11px] font-bold text-slate-700 mb-1">ที่อยู่จัดส่ง *</label>
                    <textarea id="co-address" required rows="2" placeholder="บ้านเลขที่ ถนน ตำบล อำเภอ จังหวัด รหัสไปรษณีย์" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-slate-900"></textarea>
                  </div>`
                : `<div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 flex items-center gap-2">
                    <i data-lucide="store" class="w-4 h-4 shrink-0"></i>
                    <span>รับสินค้าที่หน้าร้าน SneakerHub ได้ทันทีเมื่อสถานะขึ้น "พร้อมรับ"</span>
                  </div>`
            }

            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1.5">วิธีชำระเงิน</label>
              <div class="grid grid-cols-3 gap-2">
                ${['พร้อมเพย์ QR', 'บัตรเครดิต', 'ปลายทาง']
                  .map((m) => {
                    const active = paymentMethod === m;
                    return `<button type="button" data-pay-method="${m}" class="py-2.5 px-2 rounded-xl border text-[11px] font-bold transition ${active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'}">${m}</button>`;
                  })
                  .join('')}
              </div>
              ${
                paymentMethod === 'พร้อมเพย์ QR'
                  ? `<div class="mt-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center gap-3">
                      <div class="w-14 h-14 bg-white rounded-lg border border-blue-100 flex items-center justify-center shrink-0">
                        <i data-lucide="qr-code" class="w-9 h-9 text-slate-800"></i>
                      </div>
                      <div class="text-[11px] text-slate-700">
                        <p class="font-bold text-blue-900">QR PromptPay (จำลอง)</p>
                        <p class="text-[10px] text-slate-500 mt-0.5">กดปุ่มยืนยันด้านล่างเพื่อจำลองการชำระเงินสำเร็จ</p>
                      </div>
                    </div>`
                  : ''
              }
            </div>

            <div class="bg-slate-50 rounded-2xl p-3 border border-slate-200/70 flex justify-between items-center">
              <span class="text-xs font-bold text-slate-600">ยอดชำระทั้งสิ้น</span>
              <span class="text-base font-extrabold text-slate-900">${formatTHB(total)}</span>
            </div>

            <button type="submit" class="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition">
              <i data-lucide="check-circle-2" class="w-4 h-4"></i>
              <span>ยืนยันการชำระเงิน ${formatTHB(total)}</span>
            </button>
          </form>
        </div>
      `);

      document.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
      document.querySelectorAll('[data-pay-method]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nameVal = document.getElementById('co-name')?.value || '';
          const phoneVal = document.getElementById('co-phone')?.value || '';
          const addrVal = document.getElementById('co-address')?.value || '';
          paymentMethod = btn.getAttribute('data-pay-method');
          draw();
          if (document.getElementById('co-name')) document.getElementById('co-name').value = nameVal;
          if (document.getElementById('co-phone')) document.getElementById('co-phone').value = phoneVal;
          if (document.getElementById('co-address')) document.getElementById('co-address').value = addrVal;
        });
      });

      document.getElementById('checkout-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const customerName = document.getElementById('co-name').value.trim();
        const phone = document.getElementById('co-phone').value.trim();
        const address =
          state.deliveryType === 'delivery'
            ? (document.getElementById('co-address')?.value || '').trim()
            : 'รับที่หน้าร้าน SneakerHub (ไม่ต้องรอคิว)';

        for (const item of state.cart) {
          const p = state.products.find((pr) => pr.id === item.productId);
          if (!p || (Number(p.stock[item.size]) || 0) < item.qty) {
            showToast(`สต็อก ${item.name} ไซส์ ${item.size} ไม่เพียงพอ`, 'error');
            return;
          }
        }

        const touchedProducts = new Set();
        const orderItems = state.cart.map((item) => {
          const p = state.products.find((pr) => pr.id === item.productId);
          p.stock[item.size] = Math.max(0, (Number(p.stock[item.size]) || 0) - item.qty);
          touchedProducts.add(p);
          return {
            productId: item.productId,
            name: p.name,
            size: item.size,
            qty: item.qty,
            price: p.price,
            imageKey: p.imageKey,
          };
        });

        const now = new Date();
        const orderId = 'SH-' + String(now.getFullYear()).slice(-2) + String(now.getMonth() + 1).padStart(2, '0') + String(Math.floor(10 + Math.random() * 89)) + '-' + String(now.getSeconds()).padStart(2, '0');
        const newOrder = {
          id: orderId,
          userId: currentSession && currentSession.user ? currentSession.user.id : null,
          createdAt: formatThaiDateTime(now.toISOString()),
          customerName,
          phone,
          deliveryType: state.deliveryType,
          address,
          paymentMethod,
          status: 'pending',
          items: orderItems,
          subtotal,
          shippingFee,
          total,
        };

        state.orders.unshift(newOrder);
        state.cart = [];
        saveState();

        // Sync order + updated product stock to Supabase
        await dbInsertOrder(newOrder);
        for (const prod of touchedProducts) {
          await dbUpsertProduct(prod);
        }

        openModal(`
          <div class="p-6 text-center">
            <div class="w-20 h-20 rounded-full bg-emerald-500 text-white flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-500/30 animate-pop-in">
              <i data-lucide="check" class="w-10 h-10 stroke-[3]"></i>
            </div>
            <h3 class="text-xl font-extrabold text-slate-900">ชำระเงินสำเร็จ</h3>
            <p class="text-sm font-semibold text-emerald-600 mt-1">${state.deliveryType === 'pickup' ? 'กำลังจัดเตรียม • รอรับหน้าร้าน' : 'รอจัดส่ง'}</p>
            <div class="mt-4 bg-slate-50 rounded-2xl p-3 text-xs text-slate-600 space-y-1 border border-slate-200/70">
              <div class="flex justify-between"><span>เลขออเดอร์</span><span class="font-bold text-slate-900">${escapeHtml(orderId)}</span></div>
              <div class="flex justify-between"><span>ยอดชำระ</span><span class="font-bold text-slate-900">${formatTHB(total)}</span></div>
              <div class="flex justify-between"><span>ช่องทาง</span><span class="font-semibold">${escapeHtml(paymentMethod)}</span></div>
              <div class="flex justify-between"><span>ฐานข้อมูล</span><span class="font-semibold ${dbStatus === 'connected' ? 'text-emerald-600' : 'text-amber-600'}">${dbStatus === 'connected' ? 'บันทึกใน Supabase แล้ว' : 'บันทึกในเครื่อง'}</span></div>
            </div>
            <button type="button" id="success-track-btn" class="mt-5 w-full py-3 rounded-2xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 transition">
              ติดตามสถานะออเดอร์
            </button>
          </div>
        `, false);

        document.getElementById('success-track-btn')?.addEventListener('click', () => {
          closeModal();
          state.customerTab = 'orders';
          saveState();
          render();
        });
      });
    }

    draw();
  }

  // ----------------- CUSTOMER: ORDER TRACKING -----------------
  function renderCustomerOrders(container) {
    if (!currentSession || !currentSession.user) {
      container.innerHTML = `
        <div class="bg-white rounded-3xl border border-slate-200/80 p-8 text-center mt-4 shadow-sm">
          <div class="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
            <i data-lucide="user-check" class="w-8 h-8"></i>
          </div>
          <h2 class="text-sm font-extrabold text-slate-800">เข้าสู่ระบบเพื่อดูคำสั่งซื้อของคุณ</h2>
          <p class="text-xs text-slate-400 mt-1">ระบบจะแสดงเฉพาะออเดอร์ของบัญชีที่ล็อกอินอยู่เท่านั้น</p>
          <button type="button" id="orders-login-btn" class="mt-4 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition">
            เข้าสู่ระบบ / สมัครสมาชิก
          </button>
        </div>
      `;
      document.getElementById('orders-login-btn')?.addEventListener('click', () => openCustomerAuthModal('login'));
      refreshIcons();
      return;
    }
    const myOrders = getCustomerOrders();
    if (myOrders.length === 0) {
      container.innerHTML = `
        <div class="mb-3">
          <h2 class="text-sm font-extrabold text-slate-900">ติดตามสถานะคำสั่งซื้อ (0)</h2>
          <p class="text-[11px] text-slate-500">บัญชี: ${escapeHtml(getCustomerMeta().name || getCustomerMeta().email)}</p>
        </div>
        <div class="bg-white rounded-3xl border border-slate-200/80 p-8 text-center shadow-sm">
          <div class="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
            <i data-lucide="package-open" class="w-7 h-7"></i>
          </div>
          <h3 class="text-sm font-extrabold text-slate-800">ยังไม่มีคำสั่งซื้อในบัญชีนี้</h3>
          <p class="text-xs text-slate-400 mt-1">เมื่อสั่งซื้อแล้ว สถานะออเดอร์จะแสดงที่นี่ทันที</p>
          <button type="button" id="orders-go-shop-btn" class="mt-4 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition">
            ไปเลือกรองเท้า
          </button>
        </div>
      `;
      document.getElementById('orders-go-shop-btn')?.addEventListener('click', () => {
        state.customerTab = 'shop';
        saveState();
        render();
      });
      refreshIcons();
      return;
    }
    container.innerHTML = `
      <div class="mb-3">
        <h2 class="text-sm font-extrabold text-slate-900">ติดตามสถานะคำสั่งซื้อ (${myOrders.length})</h2>
        <p class="text-[11px] text-slate-500">สถานะจะอัปเดตทันทีเมื่อเจ้าของร้านเปลี่ยนสถานะ</p>
      </div>
      <div class="space-y-3 pb-4">
        ${myOrders
          .map((o) => {
            const meta = STATUS_META[o.status] || STATUS_META.pending;
            const steps = [
              { n: 1, label: 'รับออเดอร์' },
              { n: 2, label: 'จัดเตรียม' },
              { n: 3, label: o.deliveryType === 'pickup' ? 'พร้อมรับ' : 'กำลังส่ง' },
              { n: 4, label: 'สำเร็จ' },
            ];
            return `<div class="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-sm">
              <div class="flex items-center justify-between gap-2 mb-2">
                <div>
                  <span class="text-xs font-extrabold text-slate-900">${escapeHtml(o.id)}</span>
                  <p class="text-[10px] text-slate-400">${escapeHtml(o.createdAt)}</p>
                </div>
                <span class="px-2.5 py-1 rounded-full text-[10px] font-bold ${meta.badge}">${meta.label}</span>
              </div>

              <div class="my-3 px-1">
                <div class="relative flex items-center justify-between">
                  <div class="absolute left-3 right-3 top-2.5 h-0.5 bg-slate-200"></div>
                  <div class="absolute left-3 top-2.5 h-0.5 bg-emerald-500 transition-all duration-300" style="width: calc(${((meta.step - 1) / 3) * 100}% - 12px);"></div>
                  ${steps
                    .map((st) => {
                      const done = meta.step >= st.n;
                      return `<div class="relative z-10 flex flex-col items-center">
                        <div class="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${done ? 'bg-emerald-500 text-white shadow-sm' : 'bg-white border-2 border-slate-200 text-slate-400'}">
                          ${done ? '✓' : st.n}
                        </div>
                        <span class="text-[9px] mt-1 font-semibold ${done ? 'text-slate-800' : 'text-slate-400'}">${st.label}</span>
                      </div>`;
                    })
                    .join('')}
                </div>
              </div>

              <div class="border-t border-slate-100 pt-2.5 space-y-2">
                ${o.items
                  .map(
                    (it) => `<div class="flex items-center gap-2.5">
                      <img src="${getImageUrl(it.imageKey)}" alt="${escapeHtml(it.name)}" class="w-10 h-10 rounded-lg object-cover bg-slate-100 shrink-0" />
                      <div class="flex-1 min-w-0">
                        <p class="text-[11px] font-bold text-slate-800 truncate">${escapeHtml(it.name)}</p>
                        <p class="text-[10px] text-slate-500">ไซส์ ${escapeHtml(it.size)} × ${it.qty}</p>
                      </div>
                      <span class="text-xs font-bold text-slate-800">${formatTHB(it.price * it.qty)}</span>
                    </div>`
                  )
                  .join('')}
              </div>

              <div class="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <span class="text-slate-500 truncate max-w-[60%]">${escapeHtml(o.deliveryType === 'pickup' ? 'รับหน้าร้าน' : 'จัดส่งถึงบ้าน')} • ${escapeHtml(o.paymentMethod)}</span>
                <span class="font-extrabold text-slate-900">รวม ${formatTHB(o.total)}</span>
              </div>
            </div>`;
          })
          .join('')}
      </div>
    `;
    refreshIcons();
  }

  // ----------------- OWNER: DASHBOARD -----------------
  function renderOwnerDashboard(container) {
    const totalRevenue = state.orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const totalOrders = state.orders.length;
    const pendingOrders = state.orders.filter((o) => o.status === 'pending').length;
    const lowStockList = getLowStockEntries();
    const totalUnits = state.products.reduce((s, p) => s + getProductTotalStock(p), 0);

    container.innerHTML = `
      <div class="flex items-start justify-between gap-2 mb-3">
        <div class="min-w-0">
          <h2 class="text-sm font-extrabold text-slate-900">แดชบอร์ดสรุปภาพรวม</h2>
          <p class="text-[11px] text-slate-500 truncate">${escapeHtml(ownerSession && ownerSession.user ? ownerSession.user.email : 'เจ้าของร้าน')}</p>
        </div>
        <button type="button" id="btn-owner-logout" class="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-bold transition">
          <i data-lucide="log-out" class="w-3.5 h-3.5"></i>
          <span>ออกจากระบบ</span>
        </button>
      </div>

      <div class="grid grid-cols-2 gap-2.5 mb-3.5">
        <div class="bg-gradient-to-br from-indigo-600 to-violet-600 text-white rounded-2xl p-3.5 shadow-sm">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] font-semibold text-indigo-100">ยอดขายรวม</span>
            <i data-lucide="wallet" class="w-4 h-4 text-indigo-200"></i>
          </div>
          <p class="text-lg font-extrabold leading-tight">${formatTHB(totalRevenue)}</p>
          <p class="text-[10px] text-indigo-100 mt-0.5">${totalOrders} ออเดอร์</p>
        </div>
        <div class="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] font-semibold text-slate-500">รอดำเนินการ</span>
            <i data-lucide="clock" class="w-4 h-4 text-amber-500"></i>
          </div>
          <p class="text-lg font-extrabold text-slate-900 leading-tight">${pendingOrders}</p>
          <p class="text-[10px] text-amber-600 font-semibold mt-0.5">ควรรีบจัดเตรียม</p>
        </div>
        <div class="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] font-semibold text-slate-500">สต็อกรวมทั้งร้าน</span>
            <i data-lucide="layers" class="w-4 h-4 text-emerald-500"></i>
          </div>
          <p class="text-lg font-extrabold text-slate-900 leading-tight">${totalUnits} <span class="text-xs font-bold text-slate-500">คู่</span></p>
          <p class="text-[10px] text-slate-400 mt-0.5">${state.products.length} รุ่นสินค้า</p>
        </div>
        <div class="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] font-semibold text-slate-500">ไซส์ใกล้หมด/หมด</span>
            <i data-lucide="alert-triangle" class="w-4 h-4 text-rose-500"></i>
          </div>
          <p class="text-lg font-extrabold text-rose-600 leading-tight">${lowStockList.length}</p>
          <p class="text-[10px] text-slate-400 mt-0.5">คงเหลือ ≤ 2 คู่</p>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-sm mb-3.5">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-xs font-bold text-slate-900">ยอดขายแยกตามหมวดหมู่ (฿)</h3>
          <span class="text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">เรียลไทม์</span>
        </div>
        <div class="relative h-48">
          <canvas id="owner-sales-chart"></canvas>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-sm mb-4">
        <div class="flex items-center justify-between mb-2.5">
          <h3 class="text-xs font-bold text-slate-900">แจ้งเตือนสต็อกใกล้หมด (≤ 2 คู่)</h3>
          <button type="button" id="dash-go-inv" class="text-[11px] font-bold text-indigo-600 hover:underline">ดูคลังทั้งหมด</button>
        </div>
        ${
          lowStockList.length === 0
            ? `<p class="text-xs text-emerald-600 font-semibold py-2 text-center">สต็อกทุกรุ่นและทุกไซส์เพียงพอแล้ว</p>`
            : `<div class="space-y-2">
                ${lowStockList
                  .slice(0, 5)
                  .map(
                    (entry) => `<div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200/60">
                      <div class="flex items-center gap-2.5 min-w-0">
                        <img src="${getImageUrl(entry.product.imageKey)}" alt="" class="w-9 h-9 rounded-lg object-cover bg-slate-200 shrink-0" />
                        <div class="min-w-0">
                          <p class="text-[11px] font-bold text-slate-800 truncate">${escapeHtml(entry.product.name)}</p>
                          <p class="text-[10px] text-slate-500">ไซส์ EU ${entry.size}</p>
                        </div>
                      </div>
                      <div class="flex items-center gap-2 shrink-0">
                        <span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${entry.qty === 0 ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}">${entry.qty === 0 ? 'หมด' : `เหลือ ${entry.qty}`}</span>
                        <button type="button" data-quick-edit="${escapeHtml(entry.product.id)}" class="px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-bold">เติม</button>
                      </div>
                    </div>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    `;

    document.getElementById('btn-owner-logout')?.addEventListener('click', ownerLogout);
    document.getElementById('dash-go-inv')?.addEventListener('click', () => {
      state.ownerTab = 'inventory';
      saveState();
      render();
    });
    container.querySelectorAll('[data-quick-edit]').forEach((btn) => {
      btn.addEventListener('click', () => openEditProductModal(btn.getAttribute('data-quick-edit')));
    });

    const canvas = document.getElementById('owner-sales-chart');
    if (canvas && window.Chart) {
      const catRevenue = {};
      CATEGORIES.forEach((c) => (catRevenue[c] = 0));
      state.orders.forEach((o) => {
        o.items.forEach((it) => {
          const p = state.products.find((pr) => pr.id === it.productId);
          const cat = p ? p.category : 'สตรีท';
          catRevenue[cat] = (catRevenue[cat] || 0) + (Number(it.price) || 0) * (Number(it.qty) || 0);
        });
      });
      destroyChart();
      salesChartInstance = new window.Chart(canvas, {
        type: 'bar',
        data: {
          labels: CATEGORIES,
          datasets: [
            {
              label: 'ยอดขาย (บาท)',
              data: CATEGORIES.map((c) => catRevenue[c] || 0),
              backgroundColor: ['#0f172a', '#10b981', '#6366f1', '#f59e0b'],
              borderRadius: 10,
              maxBarThickness: 42,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => '฿' + Number(ctx.raw || 0).toLocaleString('th-TH'),
              },
            },
          },
          scales: {
            y: {
              beginAtZero: true,
              grid: { color: '#f1f5f9' },
              ticks: {
                font: { size: 10 },
                callback: (v) => (v >= 1000 ? v / 1000 + 'k' : v),
              },
            },
            x: {
              grid: { display: false },
              ticks: { font: { size: 11, weight: '600' } },
            },
          },
        },
      });
    }
    refreshIcons();
  }

  // ----------------- OWNER: INVENTORY -----------------
  function renderOwnerInventory(container) {
    const q = state.ownerSearch.trim().toLowerCase();
    const list = state.products.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    );

    container.innerHTML = `
      <div class="flex items-center justify-between gap-2 mb-3">
        <div>
          <h2 class="text-sm font-extrabold text-slate-900">จัดการคลังสินค้า (${state.products.length})</h2>
          <p class="text-[11px] text-slate-500">ปรับราคา สต็อก และไซส์ได้ทันที</p>
        </div>
        <button type="button" id="btn-add-product" class="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm shrink-0">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i> เพิ่มรุ่นใหม่
        </button>
      </div>

      <div class="relative mb-3">
        <i data-lucide="search" class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"></i>
        <input id="owner-inv-search" type="text" value="${escapeHtml(state.ownerSearch)}" placeholder="ค้นหาสินค้าในคลัง..." class="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:border-indigo-500" />
      </div>

      <div class="space-y-2.5 pb-4">
        ${list
          .map((p) => {
            const total = getProductTotalStock(p);
            return `<div class="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-sm">
              <div class="flex gap-3">
                <img src="${getImageUrl(p.imageKey)}" alt="${escapeHtml(p.name)}" class="w-16 h-16 rounded-xl object-cover bg-slate-100 shrink-0" />
                <div class="flex-1 min-w-0">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <p class="text-[10px] font-bold text-slate-400 uppercase">${escapeHtml(p.brand)} • ${escapeHtml(p.category)}</p>
                      <h3 class="text-xs font-bold text-slate-900 truncate">${escapeHtml(p.name)}</h3>
                    </div>
                    <span class="text-xs font-extrabold text-indigo-700 shrink-0">${formatTHB(p.price)}</span>
                  </div>
                  <p class="text-[11px] text-slate-500 mt-1">สต็อกรวม: <span class="font-bold text-slate-800">${total} คู่</span></p>
                  <div class="flex flex-wrap gap-1 mt-1.5">
                    ${SIZES.map((sz) => {
                      const qty = Number(p.stock[sz]) || 0;
                      const cls =
                        qty === 0
                          ? 'bg-rose-50 text-rose-600 border-rose-200'
                          : qty <= 2
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200';
                      return `<span class="px-1.5 py-0.5 rounded-md border text-[9px] font-bold ${cls}">${sz}:${qty}</span>`;
                    }).join('')}
                  </div>
                </div>
              </div>
              <div class="flex gap-2 mt-2.5 pt-2.5 border-t border-slate-100">
                <button type="button" data-edit-product="${escapeHtml(p.id)}" class="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-1.5">
                  <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5"></i> แก้ไขราคา / สต็อกไซส์
                </button>
                <button type="button" data-delete-product="${escapeHtml(p.id)}" class="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-bold flex items-center justify-center">
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
              </div>
            </div>`;
          })
          .join('')}
      </div>
    `;

    document.getElementById('btn-add-product')?.addEventListener('click', openAddProductModal);
    const searchEl = document.getElementById('owner-inv-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        state.ownerSearch = e.target.value;
        renderOwnerInventory(container);
        const next = document.getElementById('owner-inv-search');
        if (next) {
          next.focus();
          next.setSelectionRange(next.value.length, next.value.length);
        }
      });
    }
    container.querySelectorAll('[data-edit-product]').forEach((btn) => {
      btn.addEventListener('click', () => openEditProductModal(btn.getAttribute('data-edit-product')));
    });
    container.querySelectorAll('[data-delete-product]').forEach((btn) => {
      btn.addEventListener('click', () => openConfirmDeleteModal(btn.getAttribute('data-delete-product')));
    });
    refreshIcons();
  }

  function openEditProductModal(productId) {
    const p = state.products.find((pr) => pr.id === productId);
    if (!p) return;

    openModal(`
      <div class="p-4 overflow-y-auto max-h-[85dvh]">
        <div class="flex items-center justify-between mb-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <img src="${getImageUrl(p.imageKey)}" alt="" class="w-10 h-10 rounded-xl object-cover bg-slate-100" />
            <div class="min-w-0">
              <h3 class="text-sm font-extrabold text-slate-900 truncate">แก้ไขสินค้า</h3>
              <p class="text-[11px] text-slate-500 truncate">${escapeHtml(p.name)}</p>
            </div>
          </div>
          <button type="button" data-close-modal class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>
        <form id="edit-product-form" class="space-y-3">
          <div class="grid grid-cols-2 gap-2.5">
            <div class="col-span-2">
              <label class="block text-[11px] font-bold text-slate-700 mb-1">ชื่อรุ่นรองเท้า</label>
              <input id="ep-name" type="text" required value="${escapeHtml(p.name)}" class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">ราคาขาย (บาท)</label>
              <input id="ep-price" type="number" min="1" required value="${p.price}" class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">หมวดหมู่</label>
              <select id="ep-cat" class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                ${CATEGORIES.map((c) => `<option value="${c}" ${p.category === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
          </div>

          <div>
            <label class="block text-[11px] font-bold text-slate-700 mb-2">จำนวนสต็อกคงเหลือแต่ละไซส์ (EU)</label>
            <div class="grid grid-cols-2 gap-2">
              ${SIZES.map(
                (sz) => `<div class="flex items-center justify-between bg-slate-50 rounded-xl px-2.5 py-2 border border-slate-200/80">
                  <span class="text-xs font-bold text-slate-700">EU ${sz}</span>
                  <input type="number" min="0" max="999" data-ep-size="${sz}" value="${Number(p.stock[sz]) || 0}" class="w-14 text-center py-1 rounded-lg bg-white border border-slate-200 text-xs font-extrabold focus:outline-none focus:border-indigo-500" />
                </div>`
              ).join('')}
            </div>
          </div>

          <button type="submit" class="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-lg shadow-indigo-600/20">
            บันทึกการเปลี่ยนแปลง
          </button>
        </form>
      </div>
    `);

    document.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
    document.getElementById('edit-product-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      p.name = document.getElementById('ep-name').value.trim() || p.name;
      p.price = Math.max(1, Number(document.getElementById('ep-price').value) || p.price);
      p.category = document.getElementById('ep-cat').value;
      SIZES.forEach((sz) => {
        const inp = document.querySelector(`[data-ep-size="${sz}"]`);
        if (inp) p.stock[sz] = Math.max(0, Number(inp.value) || 0);
      });
      saveState();
      await dbUpsertProduct(p);
      closeModal();
      showToast(`อัปเดต ${p.name} เรียบร้อยแล้ว`);
      render();
    });
  }

  function openAddProductModal() {
    let imgKey = 'panda';
    openModal(`
      <div class="p-4 overflow-y-auto max-h-[85dvh]">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-base font-extrabold text-slate-900">เพิ่มรองเท้ารุ่นใหม่</h3>
          <button type="button" data-close-modal class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>
        <form id="add-product-form" class="space-y-3">
          <div>
            <label class="block text-[11px] font-bold text-slate-700 mb-1.5">รูปสินค้า (อัปโหลดจากเครื่อง หรือเลือกด้านล่าง)</label>
            <div class="flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50 border border-dashed border-slate-300 mb-2">
              <img id="ap-preview" src="${getImageUrl(imgKey)}" alt="Preview" class="w-16 h-16 rounded-xl object-cover bg-white border border-slate-200 shrink-0" />
              <div class="flex-1 min-w-0">
                <input id="ap-file" type="file" accept="image/*" class="hidden" />
                <button type="button" id="ap-upload-btn" class="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition">
                  <i data-lucide="upload" class="w-3.5 h-3.5"></i>
                  <span>อัปโหลดรูปสินค้า</span>
                </button>
                <p id="ap-file-note" class="text-[10px] text-slate-400 mt-1 truncate">รองรับ JPG / PNG (ย่อขนาดอัตโนมัติ)</p>
              </div>
            </div>
            <div class="grid grid-cols-6 gap-1.5" id="img-picker">
              ${Object.keys(IMAGE_MAP)
                .map(
                  (k) => `<button type="button" data-pick-img="${k}" class="aspect-square rounded-xl overflow-hidden border-2 transition ${k === imgKey ? 'border-indigo-600 ring-2 ring-indigo-200' : 'border-transparent'}">
                    <img src="${IMAGE_MAP[k]}" alt="" class="w-full h-full object-cover" />
                  </button>`
                )
                .join('')}
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div class="col-span-2">
              <label class="block text-[11px] font-bold text-slate-700 mb-1">ชื่อรุ่นรองเท้า *</label>
              <input id="ap-name" type="text" required placeholder="เช่น Velocity Pro (White)" class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">แบรนด์ *</label>
              <input id="ap-brand" type="text" required placeholder="เช่น StreetX" class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">หมวดหมู่</label>
              <select id="ap-cat" class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                ${CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">ราคา (บาท) *</label>
              <input id="ap-price" type="number" min="1" required value="2990" class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">สต็อกเริ่มต้น/ไซส์</label>
              <input id="ap-stock" type="number" min="0" value="3" class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold" />
            </div>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-700 mb-1">รายละเอียดสั้น</label>
            <textarea id="ap-desc" rows="2" placeholder="จุดเด่นของรองเท้ารุ่นนี้..." class="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"></textarea>
          </div>
          <button type="submit" class="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-lg shadow-indigo-600/20">
            เพิ่มสินค้าเข้าคลัง
          </button>
        </form>
      </div>
    `);

    document.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
    const fileInput = document.getElementById('ap-file');
    const previewImg = document.getElementById('ap-preview');
    const fileNote = document.getElementById('ap-file-note');

    document.getElementById('ap-upload-btn')?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        if (fileNote) fileNote.textContent = 'กำลังย่อขนาดรูป...';
        const dataUrl = await compressImageFile(file, 600, 0.78);
        imgKey = dataUrl;
        if (previewImg) previewImg.src = dataUrl;
        if (fileNote) fileNote.textContent = `อัปโหลดแล้ว: ${file.name}`;
        document.querySelectorAll('[data-pick-img]').forEach((b) => {
          b.className = 'aspect-square rounded-xl overflow-hidden border-2 transition border-transparent';
        });
      } catch (err) {
        if (fileNote) fileNote.textContent = 'อัปโหลดไม่สำเร็จ ลองไฟล์อื่น';
        showToast('ไม่สามารถอ่านไฟล์รูปภาพได้', 'error');
      }
    });

    document.querySelectorAll('[data-pick-img]').forEach((btn) => {
      btn.addEventListener('click', () => {
        imgKey = btn.getAttribute('data-pick-img');
        if (previewImg) previewImg.src = getImageUrl(imgKey);
        if (fileNote) fileNote.textContent = 'เลือกรูปตัวอย่างแล้ว';
        document.querySelectorAll('[data-pick-img]').forEach((b) => {
          const active = b.getAttribute('data-pick-img') === imgKey;
          b.className = `aspect-square rounded-xl overflow-hidden border-2 transition ${active ? 'border-indigo-600 ring-2 ring-indigo-200' : 'border-transparent'}`;
        });
      });
    });

    document.getElementById('add-product-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const initQty = Math.max(0, Number(document.getElementById('ap-stock').value) || 0);
      const stockObj = {};
      SIZES.forEach((sz) => (stockObj[sz] = initQty));
      const newProd = {
        id: 'snk-' + Date.now().toString(36),
        name: document.getElementById('ap-name').value.trim(),
        brand: document.getElementById('ap-brand').value.trim(),
        category: document.getElementById('ap-cat').value,
        price: Math.max(1, Number(document.getElementById('ap-price').value) || 2990),
        imageKey: imgKey,
        description: document.getElementById('ap-desc').value.trim() || 'รองเท้ารุ่นใหม่พร้อมส่งจาก SneakerHub',
        stock: stockObj,
      };
      state.products.unshift(newProd);
      saveState();
      await dbUpsertProduct(newProd);
      closeModal();
      showToast(`เพิ่ม "${newProd.name}" เข้าคลังแล้ว`);
      render();
    });
  }

  function openConfirmDeleteModal(productId) {
    const p = state.products.find((pr) => pr.id === productId);
    if (!p) return;
    openModal(`
      <div class="p-5 text-center">
        <div class="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="trash-2" class="w-6 h-6"></i>
        </div>
        <h3 class="text-sm font-extrabold text-slate-900">ลบสินค้ารุ่นนี้?</h3>
        <p class="text-xs text-slate-500 mt-1">${escapeHtml(p.name)}</p>
        <div class="grid grid-cols-2 gap-2 mt-4">
          <button type="button" data-close-modal class="py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">ยกเลิก</button>
          <button type="button" id="confirm-del-btn" class="py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold">ลบสินค้า</button>
        </div>
      </div>
    `, false);
    document.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
    document.getElementById('confirm-del-btn')?.addEventListener('click', async () => {
      state.products = state.products.filter((pr) => pr.id !== productId);
      state.cart = state.cart.filter((c) => c.productId !== productId);
      saveState();
      await dbDeleteProduct(productId);
      closeModal();
      showToast('ลบสินค้าเรียบร้อยแล้ว');
      render();
    });
  }

  // ----------------- OWNER: ORDERS -----------------
  function renderOwnerOrders(container) {
    const filters = [
      { id: 'all', label: 'ทั้งหมด' },
      { id: 'pending', label: 'รอดำเนินการ' },
      { id: 'preparing', label: 'จัดเตรียม' },
      { id: 'shipping', label: 'กำลังส่ง/พร้อมรับ' },
      { id: 'completed', label: 'สำเร็จ' },
    ];
    const list = state.orderFilter === 'all' ? state.orders : state.orders.filter((o) => o.status === state.orderFilter);

    container.innerHTML = `
      <div class="mb-2.5">
        <h2 class="text-sm font-extrabold text-slate-900">จัดการออเดอร์ & เปลี่ยนสถานะ</h2>
        <p class="text-[11px] text-slate-500">เลือกสถานะใหม่เพื่อแจ้งลูกค้าแบบเรียลไทม์</p>
      </div>

      <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-2 mb-2">
        ${filters
          .map((f) => {
            const active = state.orderFilter === f.id;
            const count = f.id === 'all' ? state.orders.length : state.orders.filter((o) => o.status === f.id).length;
            return `<button type="button" data-ord-filter="${f.id}" class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border transition ${active ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'}">${f.label} (${count})</button>`;
          })
          .join('')}
      </div>

      <div class="space-y-2.5 pb-4">
        ${
          list.length === 0
            ? `<div class="bg-white rounded-2xl border border-slate-200/80 p-6 text-center text-xs text-slate-400">ไม่มีออเดอร์ในสถานะนี้</div>`
            : list
                .map((o) => {
                  const meta = STATUS_META[o.status] || STATUS_META.pending;
                  return `<div class="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-sm">
                    <div class="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <div class="flex items-center gap-1.5">
                          <span class="text-xs font-extrabold text-slate-900">${escapeHtml(o.id)}</span>
                          <span class="px-2 py-0.5 rounded-full text-[9px] font-bold ${meta.badge}">${meta.label}</span>
                        </div>
                        <p class="text-[11px] font-semibold text-slate-700 mt-1">${escapeHtml(o.customerName)} • ${escapeHtml(o.phone)}</p>
                        <p class="text-[10px] text-slate-400">${escapeHtml(o.address)}</p>
                      </div>
                      <span class="text-sm font-extrabold text-slate-900 shrink-0">${formatTHB(o.total)}</span>
                    </div>
                    <div class="space-y-1.5 py-2 border-y border-slate-100">
                      ${o.items
                        .map(
                          (it) => `<div class="flex items-center justify-between text-[11px]">
                            <span class="text-slate-700 font-medium truncate pr-2">${escapeHtml(it.name)} (EU ${escapeHtml(it.size)}) × ${it.qty}</span>
                            <span class="text-slate-600 font-semibold shrink-0">${formatTHB(it.price * it.qty)}</span>
                          </div>`
                        )
                        .join('')}
                    </div>
                    <div class="mt-2.5">
                      <label class="block text-[10px] font-bold text-slate-500 mb-1.5">เปลี่ยนสถานะออเดอร์:</label>
                      <div class="grid grid-cols-2 gap-1.5">
                        ${Object.keys(STATUS_META)
                          .map((stKey) => {
                            const isCur = o.status === stKey;
                            return `<button type="button" data-set-status="${stKey}" data-order-id="${escapeHtml(o.id)}" class="py-1.5 px-2 rounded-xl text-[10px] font-bold border transition ${
                              isCur ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }">${STATUS_META[stKey].label}</button>`;
                          })
                          .join('')}
                      </div>
                    </div>
                  </div>`;
                })
                .join('')
        }
      </div>
    `;

    container.querySelectorAll('[data-ord-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.orderFilter = btn.getAttribute('data-ord-filter');
        saveState();
        render();
      });
    });
    container.querySelectorAll('[data-set-status]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ordId = btn.getAttribute('data-order-id');
        const nextStatus = btn.getAttribute('data-set-status');
        const ord = state.orders.find((o) => o.id === ordId);
        if (ord && ord.status !== nextStatus) {
          ord.status = nextStatus;
          saveState();
          await dbUpdateOrderStatus(ord.id, nextStatus);
          showToast(`เปลี่ยน ${ord.id} เป็น "${STATUS_META[nextStatus].label}"`);
          render();
        }
      });
    });
    refreshIcons();
  }

  // ----------------- PWA INSTALL GUIDE -----------------
  function openInstallModal() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      deferredInstallPrompt.userChoice.finally(() => {
        deferredInstallPrompt = null;
      });
      return;
    }
    openModal(`
      <div class="p-5">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-base font-extrabold text-slate-900">ติดตั้ง SneakerHub บนมือถือ</h3>
          <button type="button" data-close-modal class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>
        <p class="text-xs text-slate-600 leading-relaxed mb-3">ใช้งานแบบเต็มหน้าจอเหมือนแอปจริงได้ทันทีเมื่อเปิดผ่าน HTTPS</p>
        <div class="space-y-2.5 text-xs">
          <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200">
            <p class="font-bold text-slate-900 mb-1">📱 iPhone / iPad (Safari)</p>
            <p class="text-slate-600 text-[11px]">กดปุ่ม <strong>แชร์ (Share)</strong> ด้านล่าง แล้วเลือก <strong>"เพิ่มไปยังหน้าจอโฮม"</strong></p>
          </div>
          <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200">
            <p class="font-bold text-slate-900 mb-1">🤖 Android (Chrome)</p>
            <p class="text-slate-600 text-[11px]">กดเมนู <strong>จุดสามจุด (⋮)</strong> มุมขวาบน แล้วเลือก <strong>"ติดตั้งแอป"</strong> หรือ <strong>"เพิ่มไปยังหน้าจอหลัก"</strong></p>
          </div>
        </div>
        <button type="button" data-close-modal class="mt-4 w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold">เข้าใจแล้ว</button>
      </div>
    `, false);
    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
  }

  // ----------------- MAIN RENDER -----------------
  function render() {
    destroyChart();
    const main = document.getElementById('main-content');
    if (!main) return;
    main.scrollTop = 0;

    if (APP_MODE === 'owner') {
      state.role = 'owner';
      renderHeaderAndNav();
      if (!ownerSession) {
        const nav = document.getElementById('bottom-nav');
        if (nav) nav.innerHTML = '';
        main.innerHTML = `
          <div class="bg-white rounded-3xl border border-slate-200/80 p-6 mt-6 shadow-sm text-center">
            <img src="./assets/logo.png" alt="SneakerHub" class="w-16 h-16 rounded-2xl object-cover mx-auto mb-3 border border-slate-200 shadow-sm" />
            <h2 class="text-base font-extrabold text-slate-900">ระบบหลังบ้านเจ้าของร้าน</h2>
            <p class="text-xs text-slate-500 mt-1 mb-4">กรุณาเข้าสู่ระบบด้วยบัญชีเจ้าของร้านเพื่อจัดการคลังสินค้าและออเดอร์</p>
            <button type="button" id="owner-gate-login-btn" class="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-2 transition">
              <i data-lucide="shield-lock" class="w-4 h-4"></i>
              <span>เข้าสู่ระบบเจ้าของร้าน</span>
            </button>
          </div>
        `;
        document.getElementById('owner-gate-login-btn')?.addEventListener('click', openOwnerLoginModal);
        refreshIcons();
        return;
      }
      if (state.ownerTab === 'dashboard') renderOwnerDashboard(main);
      else if (state.ownerTab === 'inventory') renderOwnerInventory(main);
      else renderOwnerOrders(main);
      refreshIcons();
      return;
    }

    // Customer mode (index.html)
    state.role = 'customer';
    renderHeaderAndNav();
    if (true) {
      if (state.customerTab === 'shop') renderCustomerShop(main);
      else if (state.customerTab === 'cart') renderCustomerCart(main);
      else renderCustomerOrders(main);
    } else {
      if (state.ownerTab === 'dashboard') renderOwnerDashboard(main);
      else if (state.ownerTab === 'inventory') renderOwnerInventory(main);
      else renderOwnerOrders(main);
    }
    refreshIcons();
  }

  document.getElementById('btn-account')?.addEventListener('click', () => openCustomerAuthModal('login'));

  // Initial render + connect to Supabase
  render();
  initAuthSession();
  syncFromSupabase(false);
})();
