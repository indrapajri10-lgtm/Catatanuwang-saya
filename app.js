(() => {
  'use strict';

  const STORAGE_KEYS = {
    currency: 'dompetku_currency_v1',
    accounts: 'dompetku_accounts_v1',
    transactions: 'dompetku_transactions_v1',
    categories: 'dompetku_categories_v1',
    biometric: 'dompetku_biometric_v1'
  };

  const DEFAULT_CATEGORIES = {
    expense: ['Makanan & Minuman', 'Transportasi', 'Belanja', 'Tagihan', 'Kesehatan', 'Lainnya'],
    income: ['Gaji', 'Bonus', 'Usaha / Toko', 'Investasi', 'Lainnya'],
    debt: ['Pinjaman Teman', 'Cicilan', 'Kartu / BNPL', 'Lainnya']
  };

  const DEFAULT_ACCOUNTS = [
    { id: 'acc-idr-cash', name: 'Kas IDR', currency: 'IDR', balance: 0 },
    { id: 'acc-sar-cash', name: 'Kas SAR', currency: 'SAR', balance: 0 }
  ];

  const state = {
    currency: 'IDR',
    activeTab: 'income',
    accounts: [],
    transactions: [],
    categories: structuredClone(DEFAULT_CATEGORIES),
    receiptDataUrl: '',
    biometricEnabled: false,
    chartInstance: null
  };

  const $ = (id) => document.getElementById(id);

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(amount, currency = state.currency) {
    const num = Number(amount) || 0;
    if (currency === 'SAR') {
      return `SAR ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return `Rp ${num.toLocaleString('id-ID', { maximumFractionDigits: 0 })}`;
  }

  function loadState() {
    try {
      const savedCurr = localStorage.getItem(STORAGE_KEYS.currency);
      state.currency = savedCurr === 'SAR' ? 'SAR' : 'IDR';

      const savedAcc = JSON.parse(localStorage.getItem(STORAGE_KEYS.accounts) || 'null');
      state.accounts = Array.isArray(savedAcc) && savedAcc.length ? savedAcc : structuredClone(DEFAULT_ACCOUNTS);

      const savedTx = JSON.parse(localStorage.getItem(STORAGE_KEYS.transactions) || 'null');
      state.transactions = Array.isArray(savedTx) ? savedTx : [];

      const savedCat = JSON.parse(localStorage.getItem(STORAGE_KEYS.categories) || 'null');
      state.categories = {
        expense: Array.isArray(savedCat?.expense) && savedCat.expense.length ? savedCat.expense : [...DEFAULT_CATEGORIES.expense],
        income: Array.isArray(savedCat?.income) && savedCat.income.length ? savedCat.income : [...DEFAULT_CATEGORIES.income],
        debt: Array.isArray(savedCat?.debt) && savedCat.debt.length ? savedCat.debt : [...DEFAULT_CATEGORIES.debt]
      };

      const bio = JSON.parse(localStorage.getItem(STORAGE_KEYS.biometric) || 'null');
      state.biometricEnabled = Boolean(bio?.enabled);
    } catch {
      state.accounts = structuredClone(DEFAULT_ACCOUNTS);
      state.transactions = [];
      state.categories = structuredClone(DEFAULT_CATEGORIES);
    }
  }

  function saveAccounts() {
    localStorage.setItem(STORAGE_KEYS.accounts, JSON.stringify(state.accounts));
  }

  function saveTransactions() {
    localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(state.transactions));
  }

  function saveCategories() {
    localStorage.setItem(STORAGE_KEYS.categories, JSON.stringify(state.categories));
  }

  function showToast(message, type = 'info') {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.dataset.type = type;
    toast.classList.remove('hidden', 'opacity-0');
    toast.classList.add('opacity-100');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.classList.add('opacity-0');
      setTimeout(() => toast.classList.add('hidden'), 220);
    }, 2400);
  }

  // Isolasi mata uang: hanya transaksi & akun dengan currency === state.currency yang dihitung
  function getScopedTransactions() {
    return state.transactions.filter((tx) => tx.currency === state.currency);
  }

  function getScopedAccounts() {
    return state.accounts.filter((acc) => acc.currency === state.currency);
  }

  function setCurrency(nextCurrency) {
    if (nextCurrency !== 'IDR' && nextCurrency !== 'SAR') return;
    state.currency = nextCurrency;
    localStorage.setItem(STORAGE_KEYS.currency, nextCurrency);
    renderAll();
    showToast(`Mata uang aktif: ${nextCurrency}`);
  }

  function setBottomTab(tab) {
    const valid = ['income', 'expense', 'balance', 'debt'];
    if (!valid.includes(tab)) return;

    const prevIndex = valid.indexOf(state.activeTab);
    const nextIndex = valid.indexOf(tab);
    const direction = nextIndex >= prevIndex ? 'right' : 'left';

    state.activeTab = tab;

    const pill = $('nav-sliding-pill');
    if (pill) {
      pill.style.transform = `translateX(${nextIndex * 100}%)`;
    }

    document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
      const isActive = btn.dataset.navTab === tab;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });

    const container = $('tab-content-panel');
    if (container) {
      container.classList.remove('slide-from-left', 'slide-from-right');
      void container.offsetWidth;
      container.classList.add(direction === 'right' ? 'slide-from-right' : 'slide-from-left');
    }

    const typeSelect = $('tx-type');
    if (typeSelect && (tab === 'income' || tab === 'expense' || tab === 'debt')) {
      typeSelect.value = tab;
      updateCategoryOptions();
    }

    renderTransactions();
  }

  function updateCategoryOptions(selectedCategory = '') {
    const typeSelect = $('tx-type');
    const catSelect = $('tx-category');
    const dueDateWrap = $('due-date-wrapper');
    if (!typeSelect || !catSelect) return;

    const type = typeSelect.value || 'expense';
    const list = state.categories[type] || DEFAULT_CATEGORIES.expense;

    catSelect.innerHTML = list
      .map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
      .join('');

    if (selectedCategory && list.includes(selectedCategory)) {
      catSelect.value = selectedCategory;
    }

    if (dueDateWrap) {
      dueDateWrap.classList.toggle('hidden', type !== 'debt');
    }
  }

  function addCustomCategory() {
    const input = $('new-category-input');
    const typeSelect = $('tx-type');
    if (!input || !typeSelect) return;

    const name = input.value.trim();
    if (!name) {
      showToast('Masukkan nama kategori terlebih dahulu', 'warning');
      return;
    }

    const type = typeSelect.value || 'expense';
    const bucket = state.categories[type] || [];
    const exists = bucket.some((c) => c.toLowerCase() === name.toLowerCase());

    if (!exists) {
      bucket.push(name);
      state.categories[type] = bucket;
      saveCategories();
    }

    input.value = '';
    updateCategoryOptions(name);
    showToast(`Kategori "${name}" siap dipakai`);
  }

  function renderAccountOptions() {
    const select = $('tx-account');
    if (!select) return;
    const scoped = getScopedAccounts();
    if (!scoped.length) {
      const fallback = {
        id: `acc-${state.currency.toLowerCase()}-default`,
        name: `Dompet ${state.currency}`,
        currency: state.currency,
        balance: 0
      };
      state.accounts.push(fallback);
      saveAccounts();
      scoped.push(fallback);
    }

    select.innerHTML = scoped
      .map((acc) => `<option value="${escapeHtml(acc.id)}">${escapeHtml(acc.name)} (${acc.currency})</option>`)
      .join('');
  }

  function renderSummaryAndRatio() {
    const scopedTx = getScopedTransactions();
    let income = 0;
    let expense = 0;
    let debt = 0;

    for (const tx of scopedTx) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') income += amt;
      else if (tx.type === 'expense') expense += amt;
      else if (tx.type === 'debt') debt += amt;
    }

    const balance = income - expense;
    const totalFlow = income + expense;
    const incomePct = totalFlow > 0 ? Math.round((income / totalFlow) * 100) : 0;
    const expensePct = totalFlow > 0 ? 100 - incomePct : 0;

    if ($('summary-balance')) $('summary-balance').textContent = formatMoney(balance);
    if ($('summary-income')) $('summary-income').textContent = formatMoney(income);
    if ($('summary-expense')) $('summary-expense').textContent = formatMoney(expense);
    if ($('summary-debt')) $('summary-debt').textContent = formatMoney(debt);

    if ($('ratio-income-label')) $('ratio-income-label').textContent = `${incomePct}%`;
    if ($('ratio-expense-label')) $('ratio-expense-label').textContent = `${expensePct}%`;
    if ($('ratio-income-bar')) $('ratio-income-bar').style.width = `${incomePct}%`;
    if ($('ratio-expense-bar')) $('ratio-expense-bar').style.width = `${expensePct}%`;

    renderChart(income, expense, debt);
  }

  function renderChart(income, expense, debt) {
    const canvas = $('summary-chart');
    if (!canvas || typeof window.Chart === 'undefined') return;

    if (state.chartInstance) {
      state.chartInstance.destroy();
    }

    state.chartInstance = new window.Chart(canvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: [`Masuk (${state.currency})`, `Keluar (${state.currency})`, `Utang (${state.currency})`],
        datasets: [{
          data: [income, expense, debt],
          backgroundColor: ['#10b981', '#ef4444', '#f59e0b'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom' }
        }
      }
    });
  }

  function renderTransactions() {
    const listEl = $('tx-list');
    if (!listEl) return;

    const scoped = getScopedTransactions().filter((tx) => {
      if (state.activeTab === 'balance') return true;
      return tx.type === state.activeTab;
    });

    if (!scoped.length) {
      listEl.innerHTML = `<p class="text-center text-sm opacity-60 py-6">Belum ada transaksi ${escapeHtml(state.currency)} pada tab ini.</p>`;
      return;
    }

    listEl.innerHTML = scoped
      .slice()
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .map((tx) => {
        const badgeColor =
          tx.type === 'income' ? 'text-emerald-500' :
          tx.type === 'expense' ? 'text-rose-500' : 'text-amber-500';
        const sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '';
        const dueHtml = tx.dueDate
          ? `<span class="text-[11px] text-amber-500">Jatuh tempo: ${escapeHtml(tx.dueDate)}</span>`
          : '';
        const receiptHtml = tx.receipt
          ? `<img src="${tx.receipt}" alt="Lampiran" class="w-10 h-10 rounded-lg object-cover border border-white/10" />`
          : '';

        return `
          <div class="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/5 border border-white/10">
            <div class="flex items-center gap-3 min-w-0">
              ${receiptHtml}
              <div class="min-w-0">
                <p class="font-semibold text-sm truncate">${escapeHtml(tx.category)}</p>
                <p class="text-xs opacity-70 truncate">${escapeHtml(tx.note || '-')} • ${escapeHtml(tx.date)}</p>
                ${dueHtml}
              </div>
            </div>
            <div class="text-right shrink-0">
              <p class="font-bold text-sm ${badgeColor}">${sign}${formatMoney(tx.amount, tx.currency)}</p>
              <button type="button" data-delete-tx="${escapeHtml(tx.id)}" class="text-[11px] opacity-60 hover:opacity-100 mt-1">Hapus</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function handleFormSubmit(event) {
    event.preventDefault();

    const type = $('tx-type')?.value || 'expense';
    const amount = Number($('tx-amount')?.value);
    const category = $('tx-category')?.value || 'Lainnya';
    const accountId = $('tx-account')?.value || '';
    const date = $('tx-date')?.value || new Date().toISOString().slice(0, 10);
    const dueDate = type === 'debt' ? ($('tx-due-date')?.value || '') : '';
    const note = ($('tx-note')?.value || '').trim();

    if (!Number.isFinite(amount) || amount <= 0) {
      showToast('Nominal transaksi harus lebih dari 0', 'warning');
      return;
    }

    const tx = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      currency: state.currency,
      type,
      amount,
      category,
      accountId,
      date,
      dueDate,
      note,
      receipt: state.receiptDataUrl || ''
    };

    state.transactions.push(tx);
    saveTransactions();

    const acc = state.accounts.find((a) => a.id === accountId && a.currency === state.currency);
    if (acc) {
      if (type === 'income') acc.balance = (Number(acc.balance) || 0) + amount;
      else if (type === 'expense') acc.balance = (Number(acc.balance) || 0) - amount;
      saveAccounts();
    }

    $('tx-form')?.reset();
    if ($('tx-date')) $('tx-date').value = new Date().toISOString().slice(0, 10);
    state.receiptDataUrl = '';
    if ($('receipt-preview')) {
      $('receipt-preview').src = '';
      $('receipt-preview').classList.add('hidden');
    }

    updateCategoryOptions();
    renderSummaryAndRatio();
    renderTransactions();
    showToast('Transaksi tersimpan');
  }

  function handleReceiptChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.receiptDataUrl = String(reader.result || '');
      const preview = $('receipt-preview');
      if (preview && state.receiptDataUrl) {
        preview.src = state.receiptDataUrl;
        preview.classList.remove('hidden');
      }
    };
    reader.readAsDataURL(file);
  }

  function exportCSV() {
    const scoped = getScopedTransactions();
    const header = ['ID', 'Mata Uang', 'Jenis', 'Kategori', 'Nominal', 'Tanggal', 'Jatuh Tempo', 'Catatan'];
    const rows = scoped.map((tx) => [
      tx.id,
      tx.currency,
      tx.type,
      tx.category,
      tx.amount,
      tx.date,
      tx.dueDate || '',
      tx.note || ''
    ]);

    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dompetku-${state.currency.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`Ekspor CSV ${state.currency} berhasil`);
  }

  function updateNetworkBadge() {
    const badge = $('offline-badge');
    if (!badge) return;
    const isOffline = !navigator.onLine;
    badge.classList.toggle('hidden', !isOffline);
  }

  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    try {
      await navigator.serviceWorker.register('./sw.js', { scope: './' });
    } catch {
      // Abaikan jika dibuka langsung via file://
    }
  }

  async function toggleBiometric(enabled) {
    if (enabled && window.PublicKeyCredential) {
      try {
        const challenge = crypto.getRandomValues(new Uint8Array(32));
        await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: { name: 'DompetKu' },
            user: {
              id: new TextEncoder().encode('dompetku-local-user'),
              name: 'user@dompetku.local',
              displayName: 'DompetKu User'
            },
            pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
            authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
            timeout: 60000
          }
        });
      } catch {
        // Fallback penyimpanan preferensi lokal jika perangkat menolak prompt
      }
    }
    state.biometricEnabled = Boolean(enabled);
    localStorage.setItem(STORAGE_KEYS.biometric, JSON.stringify({ enabled: state.biometricEnabled }));
    showToast(state.biometricEnabled ? 'Sidik jari diaktifkan' : 'Sidik jari dinonaktifkan');
  }

  function renderAll() {
    document.querySelectorAll('[data-currency-btn]').forEach((btn) => {
      const active = btn.dataset.currencyBtn === state.currency;
      btn.classList.toggle('is-active', active);
    });
    renderAccountOptions();
    updateCategoryOptions();
    renderSummaryAndRatio();
    renderTransactions();
  }

  function bindEvents() {
    document.querySelectorAll('[data-currency-btn]').forEach((btn) => {
      btn.addEventListener('click', () => setCurrency(btn.dataset.currencyBtn));
    });

    document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setBottomTab(btn.dataset.navTab));
    });

    $('tx-type')?.addEventListener('change', () => updateCategoryOptions());
    $('add-category-btn')?.addEventListener('click', addCustomCategory);
    $('tx-form')?.addEventListener('submit', handleFormSubmit);
    $('receipt-input')?.addEventListener('change', handleReceiptChange);
    $('export-csv-btn')?.addEventListener('click', exportCSV);

    const bioToggle = $('biometric-toggle');
    if (bioToggle) {
      bioToggle.checked = state.biometricEnabled;
      bioToggle.addEventListener('change', (e) => toggleBiometric(e.target.checked));
    }

    $('tx-list')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-delete-tx]');
      if (!btn) return;
      const id = btn.dataset.deleteTx;
      state.transactions = state.transactions.filter((tx) => tx.id !== id);
      saveTransactions();
      renderSummaryAndRatio();
      renderTransactions();
      showToast('Transaksi dihapus');
    });

    window.addEventListener('online', updateNetworkBadge);
    window.addEventListener('offline', updateNetworkBadge);
  }

  document.addEventListener('DOMContentLoaded', () => {
    loadState();
    if ($('tx-date') && !$('tx-date').value) {
      $('tx-date').value = new Date().toISOString().slice(0, 10);
    }
    bindEvents();
    updateNetworkBadge();
    renderAll();
    registerServiceWorker();
  });
})();
