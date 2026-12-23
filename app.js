window.addEventListener('error', (e) => console.warn('Guarded error:', e.message || e));
        window.addEventListener('unhandledrejection', (e) => console.warn('Guarded rejection:', e.reason || e));

        function safeReadJSON(key, fallback) {
            try {
                const raw = localStorage.getItem(key);
                if (!raw) return fallback;
                return JSON.parse(raw);
            } catch (_) {
                return fallback;
            }
        }

        function safeWriteJSON(key, value) {
            try {
                localStorage.setItem(key, JSON.stringify(value));
                return true;
            } catch (err) {
                console.warn('Storage quota exceeded:', err);
                showToast('Penyimpanan lokal penuh, hapus sebagian foto', 'error');
                return false;
            }
        }

        const CATEGORIES = {
            expense: [
                { name: 'Makan & Minum', icon: 'fa-utensils' },
                { name: 'Transportasi', icon: 'fa-motorcycle' },
                { name: 'Belanja Harian', icon: 'fa-cart-shopping' },
                { name: 'Tagihan', icon: 'fa-file-invoice-dollar' },
                { name: 'Hiburan', icon: 'fa-gamepad' },
                { name: 'Lainnya', icon: 'fa-tag' }
            ],
            income: [
                { name: 'Gaji', icon: 'fa-money-bill-wave' },
                { name: 'Usaha', icon: 'fa-briefcase' },
                { name: 'Bonus', icon: 'fa-gift' },
                { name: 'Lainnya', icon: 'fa-coins' }
            ],
            debt: [
                { name: 'Pinjaman', icon: 'fa-user-group' },
                { name: 'Cicilan', icon: 'fa-calendar-check' },
                { name: 'Lainnya', icon: 'fa-hand-holding-dollar' }
            ]
        };

        const CURRENCIES = {
            IDR: {
                symbol: 'Rp',
                locale: 'id-ID',
                decimals: 0,
                placeholder: 'Contoh: 25000',
                badge: `<svg class="w-3.5 h-3.5 rounded-full flex-shrink-0 border border-slate-200/80" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="12" fill="#e11d48"/><rect y="12" width="24" height="12" fill="#ffffff"/></svg>`
            },
            SAR: {
                symbol: 'SAR',
                locale: 'en-SA',
                decimals: 2,
                placeholder: 'Contoh: 50',
                badge: `<svg class="w-3.5 h-3.5 rounded-full flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="12" fill="#047857"/><path d="M7 15.5c2.2 0 3.8-1 4.4-2.8H7.8v-1.4h6.8c.2.9.2 1.8-.1 2.7H17v1.5h-3.4c-.7 1.6-2.4 2.5-5.1 2.5H7v-1.5zm1.5-6.7h6.4V7.4H8.5v1.4z" fill="#ffffff"/></svg>`
            }
        };

        function getCurrencyBadge(code, extraClass = '') {
            const curr = CURRENCIES[code] || CURRENCIES.IDR;
            if (!extraClass) return curr.badge;
            return curr.badge.replace('class="', `class="${extraClass} `);
        }

        const SAMPLE_TRANSACTIONS = [
            { id: 'tx_sample_1', currency: 'SAR', type: 'income', amount: 200, category: 'Gaji', description: 'Gaji bulanan', date: '2026-12-20', dueDate: null, receipts: [], receipt: null },
            { id: 'tx_sample_2', currency: 'SAR', type: 'income', amount: 50, category: 'Lainnya', description: 'Pengembalian dana', date: '2026-12-20', dueDate: null, receipts: [], receipt: null },
            { id: 'tx_sample_3', currency: 'SAR', type: 'expense', amount: 12.73, category: 'Transportasi', description: 'Uber perjalanan', date: '2026-12-21', dueDate: null, receipts: [], receipt: null },
            { id: 'tx_sample_4', currency: 'SAR', type: 'expense', amount: 40.70, category: 'Belanja Harian', description: 'Perlengkapan makan', date: '2026-12-20', dueDate: null, receipts: [], receipt: null },
            { id: 'tx_sample_5', currency: 'SAR', type: 'expense', amount: 40.65, category: 'Makan & Minum', description: 'Belanja bahan masakan', date: '2026-12-20', dueDate: null, receipts: [], receipt: null },
            { id: 'tx_sample_6', currency: 'SAR', type: 'expense', amount: 50, category: 'Tagihan', description: 'Cicilan bulanan', date: '2026-12-20', dueDate: null, receipts: [], receipt: null },
            { id: 'tx_sample_7', currency: 'SAR', type: 'debt', amount: 50, category: 'Pinjaman', description: 'Pinjaman teman', date: '2026-12-20', dueDate: '2026-12-26', receipts: [], receipt: null }
        ];

        let accounts = safeReadJSON('dompetku_accounts', [{ id: 'default', name: 'Akun Utama' }]);
        if (!Array.isArray(accounts) || accounts.length === 0) accounts = [{ id: 'default', name: 'Akun Utama' }];
        let activeAccountId = localStorage.getItem('dompetku_active_account') || accounts[0].id;
        if (!accounts.some(a => a.id === activeAccountId)) activeAccountId = accounts[0].id;

        function getStorageKey(accId) { return accId === 'default' ? 'dompetku_transactions' : `dompetku_transactions_${accId}`; }
        function getCurrencyKey(accId) { return accId === 'default' ? 'dompetku_currency' : `dompetku_currency_${accId}`; }

        function loadAccountTransactions(accId) {
            const key = getStorageKey(accId);
            const seededFlag = localStorage.getItem(`dompetku_seeded_${accId}`);
            const existing = safeReadJSON(key, null);
            if (Array.isArray(existing)) {
                return existing.map(t => ({ ...t, currency: (t.currency === 'IDR' || t.currency === 'SAR') ? t.currency : 'SAR' }));
            }
            if (!seededFlag && accId === 'default') {
                localStorage.setItem(`dompetku_seeded_${accId}`, '1');
                safeWriteJSON(key, SAMPLE_TRANSACTIONS);
                return [...SAMPLE_TRANSACTIONS];
            }
            return [];
        }

        let transactions = loadAccountTransactions(activeAccountId);
        window.transactions = transactions;
        let currentFilter = 'all';
        let currentMonthFilter = 'all';
        let currentCurrency = localStorage.getItem(getCurrencyKey(activeAccountId)) || 'SAR';
        let currentReceiptPhotos = [];
        let isRegisterMode = false;
        let isResetMode = false;

        function escapeHtml(text) {
            const d = document.createElement('div');
            d.textContent = String(text ?? '');
            return d.innerHTML;
        }

        function formatRupiah(amount) {
            const curr = CURRENCIES[currentCurrency] || CURRENCIES.IDR;
            return `${curr.symbol} ${(Number(amount) || 0).toLocaleString(curr.locale, {
                minimumFractionDigits: curr.decimals,
                maximumFractionDigits: curr.decimals
            })}`;
        }

        function formatCurrencyHTML(amount) {
            return `<span class="inline-flex items-center gap-1 align-middle">${getCurrencyBadge(currentCurrency)}<span>${escapeHtml(formatRupiah(amount))}</span></span>`;
        }

        function formatDateIndo(dateStr) {
            if (!dateStr) return '-';
            return new Date(dateStr + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
        }

        function toggleMoreMenu(force) {
            const menu = document.getElementById('more-menu');
            if (!menu) return;
            if (typeof force === 'boolean') menu.classList.toggle('hidden', !force);
            else menu.classList.toggle('hidden');
        }

        document.addEventListener('click', (e) => {
            const menu = document.getElementById('more-menu');
            if (!menu || menu.classList.contains('hidden')) return;
            if (!e.target.closest('.sm\\:hidden')) menu.classList.add('hidden');
        });

        // Auth & Biometric
        function getAuthUsers() { return safeReadJSON('dompetku_auth_users', []); }

        const BIOMETRIC_CREDS_KEY = 'dompetku_biometric_credentials';

        function getBiometricCredentials() {
            const list = safeReadJSON(BIOMETRIC_CREDS_KEY, []);
            return Array.isArray(list) ? list : [];
        }

        function saveBiometricCredentials(list) {
            safeWriteJSON(BIOMETRIC_CREDS_KEY, list);
        }

        function base64UrlToBuffer(base64url) {
            const padding = '='.repeat((4 - (base64url.length % 4)) % 4);
            const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/');
            const raw = atob(base64);
            const buf = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
            return buf.buffer;
        }

        function bufferToBase64Url(buffer) {
            const bytes = new Uint8Array(buffer);
            let binary = '';
            for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
            return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        }

        async function refreshBiometricUI() {
            const statusEl = document.getElementById('biometric-status-text');
            const btnTextEl = document.getElementById('biometric-btn-text');
            const enrollBtn = document.getElementById('biometric-enroll-btn');
            const headerLabel = document.getElementById('header-biometric-label');
            const headerBtn = document.getElementById('header-biometric-btn');
            const menuLabel = document.getElementById('menu-biometric-label');

            const creds = getBiometricCredentials();
            const isWebAuthnSupported = !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
            let platformAvailable = false;
            if (isWebAuthnSupported && typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
                try {
                    platformAvailable = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
                } catch (_) {
                    platformAvailable = false;
                }
            }

            if (creds.length > 0) {
                const lastUser = creds[creds.length - 1].username;
                if (statusEl) statusEl.textContent = `Sidik jari aktif (${lastUser})`;
                if (btnTextEl) btnTextEl.textContent = `Masuk Sidik Jari (${lastUser})`;
                if (enrollBtn) enrollBtn.textContent = 'Tambah/Perbarui';
                if (headerLabel) headerLabel.textContent = 'Sidik Jari Aktif';
                if (menuLabel) menuLabel.textContent = `Sidik Jari Aktif (${lastUser})`;
                if (headerBtn) headerBtn.className = 'bg-sky-400/35 hover:bg-sky-400/55 text-white text-xs font-medium px-2.5 py-2 rounded-lg transition inline-flex items-center gap-1';
            } else if (platformAvailable) {
                if (statusEl) statusEl.textContent = 'Perangkat mendukung sidik jari';
                if (btnTextEl) btnTextEl.textContent = 'Masuk dengan Sidik Jari';
                if (enrollBtn) enrollBtn.textContent = 'Aktifkan Sidik Jari';
                if (headerLabel) headerLabel.textContent = 'Aktifkan Sidik Jari';
                if (menuLabel) menuLabel.textContent = 'Aktifkan Sidik Jari Login';
                if (headerBtn) headerBtn.className = 'bg-white/15 hover:bg-white/25 text-white text-xs font-medium px-2.5 py-2 rounded-lg transition inline-flex items-center gap-1';
            } else {
                if (statusEl) statusEl.textContent = window.parent !== window ? 'Buka di tab/HTTPS untuk Passkey' : 'Passkey belum terdaftar';
                if (btnTextEl) btnTextEl.textContent = 'Masuk dengan Sidik Jari';
                if (enrollBtn) enrollBtn.textContent = 'Daftarkan';
                if (headerLabel) headerLabel.textContent = 'Aktifkan Sidik Jari';
                if (menuLabel) menuLabel.textContent = 'Aktifkan Sidik Jari Login';
                if (headerBtn) headerBtn.className = 'bg-white/15 hover:bg-white/25 text-white text-xs font-medium px-2.5 py-2 rounded-lg transition inline-flex items-center gap-1';
            }
        }

        async function registerBiometricForUser(username) {
            const cleanUser = String(username || '').trim() || 'Pengguna';
            if (!window.PublicKeyCredential || !navigator.credentials || !window.isSecureContext) {
                return { ok: false, reason: 'Perangkat/koneksi belum mendukung WebAuthn (butuh HTTPS atau localhost).' };
            }
            if (window.parent !== window) {
                return { ok: false, reason: 'Buka aplikasi di tab browser penuh (bukan iframe) untuk mendaftarkan sidik jari.' };
            }

            const challenge = new Uint8Array(32);
            crypto.getRandomValues(challenge);
            const userId = new Uint8Array(16);
            crypto.getRandomValues(userId);

            const rpId = window.location.hostname || 'localhost';
            const credential = await navigator.credentials.create({
                publicKey: {
                    rp: { name: 'DompetKu', id: rpId },
                    user: {
                        id: userId,
                        name: cleanUser,
                        displayName: cleanUser
                    },
                    challenge,
                    pubKeyCredParams: [
                        { type: 'public-key', alg: -7 },
                        { type: 'public-key', alg: -257 }
                    ],
                    authenticatorSelection: {
                        authenticatorAttachment: 'platform',
                        userVerification: 'required',
                        residentKey: 'preferred'
                    },
                    timeout: 60000,
                    attestation: 'none'
                }
            });

            if (!credential || !credential.rawId) {
                return { ok: false, reason: 'Pendaftaran sidik jari dibatalkan.' };
            }

            const credId = bufferToBase64Url(credential.rawId);
            const existing = getBiometricCredentials().filter(c => c.username.toLowerCase() !== cleanUser.toLowerCase());
            existing.push({
                id: credId,
                username: cleanUser,
                createdAt: Date.now()
            });
            saveBiometricCredentials(existing);
            localStorage.setItem('dompetku_biometric_user', cleanUser);
            await refreshBiometricUI();
            return { ok: true, username: cleanUser };
        }

        async function enrollBiometricPasskey() {
            const errEl = document.getElementById('auth-error');
            const inputUser = (document.getElementById('login-username') && document.getElementById('login-username').value.trim()) || '';
            const users = getAuthUsers();
            const targetUser = inputUser || localStorage.getItem('dompetku_biometric_user') || (users[0] && users[0].username) || 'Akun Utama';

            try {
                const res = await registerBiometricForUser(targetUser);
                if (!res.ok) {
                    if (errEl) { errEl.textContent = res.reason; errEl.classList.remove('hidden'); }
                    showToast(res.reason, 'error');
                    return;
                }
                if (errEl) errEl.classList.add('hidden');
                showToast(`Sidik jari aktif untuk ${res.username}!`, 'success');
            } catch (err) {
                const msg = (err && err.name === 'NotAllowedError')
                    ? 'Verifikasi sidik jari dibatalkan atau ditolak.'
                    : 'Gagal mengaktifkan sidik jari di perangkat ini.';
                if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
                showToast(msg, 'error');
            }
        }

        function initAuth() {
            const users = getAuthUsers();
            const loggedIn = sessionStorage.getItem('dompetku_logged_in') === 'true';
            const authScreen = document.getElementById('auth-screen');
            if (!authScreen) return;
            if (loggedIn || users.length === 0) {
                authScreen.classList.add('hidden');
            } else {
                isRegisterMode = false;
                updateAuthUI();
                refreshBiometricUI();
                authScreen.classList.remove('hidden');
            }
        }

        function updateAuthUI() {
            const subtitle = document.getElementById('auth-subtitle');
            const submitText = document.getElementById('auth-submit-text');
            const toggleBtn = document.getElementById('auth-toggle-btn');
            const resetBtn = document.getElementById('auth-reset-btn');
            const loginForm = document.getElementById('login-form');
            const resetForm = document.getElementById('reset-password-form');
            document.getElementById('auth-error').classList.add('hidden');
            document.getElementById('reset-error').classList.add('hidden');

            if (isResetMode) {
                loginForm.classList.add('hidden');
                resetForm.classList.remove('hidden');
                subtitle.textContent = 'Reset password akun';
                toggleBtn.classList.add('hidden');
                resetBtn.textContent = 'Kembali ke Masuk';
            } else {
                loginForm.classList.remove('hidden');
                resetForm.classList.add('hidden');
                toggleBtn.classList.remove('hidden');
                resetBtn.textContent = 'Lupa / Reset Password?';
                if (isRegisterMode) {
                    subtitle.textContent = 'Buat username & password';
                    submitText.textContent = 'Daftar & Masuk';
                    toggleBtn.textContent = 'Sudah punya akun? Masuk';
                } else {
                    subtitle.textContent = 'Masuk ke catatan keuangan Anda';
                    submitText.textContent = 'Masuk';
                    toggleBtn.textContent = 'Belum punya akun? Daftar';
                }
            }
        }

        function toggleAuthMode() { isResetMode = false; isRegisterMode = !isRegisterMode; updateAuthUI(); }
        function toggleResetMode() { isResetMode = !isResetMode; updateAuthUI(); }

        function togglePasswordVisibility(inputId, iconId) {
            const input = document.getElementById(inputId);
            const icon = document.getElementById(iconId);
            if (!input) return;
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            if (icon) {
                icon.classList.toggle('fa-eye', !show);
                icon.classList.toggle('fa-eye-slash', show);
            }
        }

        function handleLogin(e) {
            e.preventDefault();
            const username = document.getElementById('login-username').value.trim();
            const password = document.getElementById('login-password').value;
            const errEl = document.getElementById('auth-error');
            const users = getAuthUsers();

            if (isRegisterMode) {
                if (password.length < 4) { errEl.textContent = 'Password minimal 4 karakter.'; errEl.classList.remove('hidden'); return; }
                if (users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
                    errEl.textContent = 'Username sudah terdaftar.'; errEl.classList.remove('hidden'); return;
                }
                users.push({ username, password, biometricEnabled: true });
                safeWriteJSON('dompetku_auth_users', users);
                localStorage.setItem('dompetku_biometric_user', username);
                sessionStorage.setItem('dompetku_logged_in', 'true');
                document.getElementById('auth-screen').classList.add('hidden');
                showToast(`Akun ${username} dibuat!`, 'success');
                registerBiometricForUser(username).catch(() => {});
            } else {
                const found = users.find(u => u.username.toLowerCase() === username.toLowerCase() && u.password === password);
                if (!found) { errEl.textContent = 'Username atau password salah.'; errEl.classList.remove('hidden'); return; }
                found.biometricEnabled = true;
                safeWriteJSON('dompetku_auth_users', users);
                localStorage.setItem('dompetku_biometric_user', found.username);
                sessionStorage.setItem('dompetku_logged_in', 'true');
                document.getElementById('auth-screen').classList.add('hidden');
                showToast(`Selamat datang, ${found.username}`, 'success');
            }
            document.getElementById('login-password').value = '';
        }

        function handleResetPassword(e) {
            e.preventDefault();
            const username = document.getElementById('reset-username').value.trim();
            const newPassword = document.getElementById('reset-new-password').value;
            const errEl = document.getElementById('reset-error');
            const users = getAuthUsers();
            if (newPassword.length < 4) { errEl.textContent = 'Minimal 4 karakter.'; errEl.classList.remove('hidden'); return; }
            const idx = users.findIndex(u => u.username.toLowerCase() === username.toLowerCase());
            if (idx === -1) { errEl.textContent = 'Username tidak ditemukan.'; errEl.classList.remove('hidden'); return; }
            users[idx].password = newPassword;
            safeWriteJSON('dompetku_auth_users', users);
            isResetMode = false; isRegisterMode = false; updateAuthUI();
            showToast('Password diperbarui!', 'success');
        }

        async function loginWithBiometric() {
            const errEl = document.getElementById('auth-error');
            const users = getAuthUsers();
            const creds = getBiometricCredentials();
            const inputUser = (document.getElementById('login-username') && document.getElementById('login-username').value.trim()) || '';
            const bioUser = inputUser || localStorage.getItem('dompetku_biometric_user') || (creds[0] && creds[0].username) || (users[0] && users[0].username);

            if (!window.PublicKeyCredential || !navigator.credentials || !window.isSecureContext) {
                const msg = 'Login sidik jari membutuhkan HTTPS/localhost dan browser yang mendukung WebAuthn.';
                if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
                showToast(msg, 'error');
                return;
            }

            if (window.parent !== window) {
                const msg = 'Buka aplikasi di tab browser penuh untuk memverifikasi sidik jari.';
                if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
                showToast(msg, 'error');
                return;
            }

            if (!creds.length) {
                const msg = 'Sidik jari belum terdaftar. Klik "Aktifkan Sidik Jari" terlebih dahulu.';
                if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
                showToast('Aktifkan sidik jari terlebih dahulu', 'info');
                return;
            }

            try {
                const challenge = new Uint8Array(32);
                crypto.getRandomValues(challenge);
                const matchedCreds = inputUser
                    ? creds.filter(c => c.username.toLowerCase() === inputUser.toLowerCase())
                    : creds;
                const allowCredentials = (matchedCreds.length ? matchedCreds : creds).map(c => ({
                    type: 'public-key',
                    id: base64UrlToBuffer(c.id)
                }));

                const assertion = await navigator.credentials.get({
                    publicKey: {
                        challenge,
                        rpId: window.location.hostname || 'localhost',
                        allowCredentials,
                        userVerification: 'required',
                        timeout: 60000
                    }
                });

                if (!assertion) {
                    throw new Error('Assertion kosong');
                }

                const usedId = bufferToBase64Url(assertion.rawId);
                const matched = creds.find(c => c.id === usedId) || matchedCreds[0] || creds[0];
                const finalUser = (matched && matched.username) || bioUser || 'Akun Utama';

                if (errEl) errEl.classList.add('hidden');
                localStorage.setItem('dompetku_biometric_user', finalUser);
                sessionStorage.setItem('dompetku_logged_in', 'true');
                document.getElementById('auth-screen').classList.add('hidden');
                showToast(`Masuk dengan sidik jari (${finalUser})`, 'success');
            } catch (err) {
                const msg = (err && err.name === 'NotAllowedError')
                    ? 'Verifikasi sidik jari dibatalkan atau gagal.'
                    : 'Autentikasi sidik jari tidak berhasil.';
                if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
                showToast(msg, 'error');
            }
        }

        function logoutApp() {
            sessionStorage.removeItem('dompetku_logged_in');
            const users = getAuthUsers();
            if (users.length === 0) {
                isResetMode = false;
                isRegisterMode = true;
            } else {
                isResetMode = false;
                isRegisterMode = false;
            }
            updateAuthUI();
            refreshBiometricUI();
            document.getElementById('auth-screen').classList.remove('hidden');
        }

        // Accounts & Currency
        function saveAccounts() {
            safeWriteJSON('dompetku_accounts', accounts);
            localStorage.setItem('dompetku_active_account', activeAccountId);
        }
        function saveTransactions() {
            window.transactions = transactions;
            localStorage.setItem(`dompetku_seeded_${activeAccountId}`, '1');
            safeWriteJSON(getStorageKey(activeAccountId), transactions);
        }
        function updateActiveAccountLabel() {
            const acc = accounts.find(a => a.id === activeAccountId) || accounts[0];
            document.getElementById('active-account-name').textContent = acc ? acc.name : 'Akun Utama';
        }
        function openAccountModal() { renderAccountList(); document.getElementById('account-modal').classList.remove('hidden'); }
        function closeAccountModal() { document.getElementById('account-modal').classList.add('hidden'); }
        function renderAccountList() {
            const el = document.getElementById('account-list');
            el.innerHTML = '';
            accounts.forEach(acc => {
                const active = acc.id === activeAccountId;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `w-full flex items-center justify-between p-2.5 rounded-xl border text-left text-sm ${active ? 'bg-sky-50 border-sky-300 text-blue-800 font-semibold' : 'bg-slate-50 border-slate-200'}`;
                btn.innerHTML = `<span>${escapeHtml(acc.name)}</span><span class="text-xs">${active ? 'Aktif' : 'Pilih'}</span>`;
                btn.onclick = () => {
                    activeAccountId = acc.id;
                    saveAccounts();
                    transactions = loadAccountTransactions(activeAccountId);
                    currentCurrency = localStorage.getItem(getCurrencyKey(activeAccountId)) || 'SAR';
                    updateActiveAccountLabel(); updateCurrencyToggleUI(); updateCategoryOptions(); updateUI();
                    closeAccountModal();
                };
                el.appendChild(btn);
            });
        }
        function createAccount(e) {
            e.preventDefault();
            const input = document.getElementById('new-account-name');
            const name = input.value.trim();
            if (!name) return;
            const id = 'acc_' + Date.now();
            accounts.push({ id, name });
            activeAccountId = id;
            transactions = [];
            currentCurrency = 'IDR';
            saveAccounts(); saveTransactions();
            localStorage.setItem(getCurrencyKey(activeAccountId), currentCurrency);
            input.value = '';
            updateActiveAccountLabel(); updateCurrencyToggleUI(); updateCategoryOptions(); updateUI();
            closeAccountModal();
            showToast(`Akun "${name}" dibuat`, 'success');
        }
        function changeCurrency(code) {
            if (!CURRENCIES[code]) return;
            currentCurrency = code;
            localStorage.setItem(getCurrencyKey(activeAccountId), code);
            updateCurrencyToggleUI(); updateCategoryOptions(); updateUI();
            showToast(`Menampilkan transaksi ${code}`, 'info');
        }
        function updateCurrencyToggleUI() {
            const idr = document.getElementById('curr-btn-IDR');
            const sar = document.getElementById('curr-btn-SAR');
            const idrLogo = document.getElementById('curr-logo-IDR');
            const sarLogo = document.getElementById('curr-logo-SAR');
            if (idrLogo) idrLogo.innerHTML = getCurrencyBadge('IDR');
            if (sarLogo) sarLogo.innerHTML = getCurrencyBadge('SAR');
            if (currentCurrency === 'SAR') {
                sar.className = 'px-2 py-1 rounded-lg text-[11px] font-bold bg-white text-blue-800 shadow-sm inline-flex items-center gap-1';
                idr.className = 'px-2 py-1 rounded-lg text-[11px] font-bold text-sky-100 inline-flex items-center gap-1';
            } else {
                idr.className = 'px-2 py-1 rounded-lg text-[11px] font-bold bg-white text-blue-800 shadow-sm inline-flex items-center gap-1';
                sar.className = 'px-2 py-1 rounded-lg text-[11px] font-bold text-sky-100 inline-flex items-center gap-1';
            }
        }

        // Form & Categories
        function updateCategoryOptions() {
            const type = (document.querySelector('input[name="type"]:checked') || {}).value || 'expense';
            const curr = CURRENCIES[currentCurrency] || CURRENCIES.IDR;
            document.getElementById('label-amount').textContent = `Nominal (${curr.symbol})`;
            document.getElementById('amount-prefix').innerHTML = `${curr.badge}<span>${curr.symbol}</span>`;
            document.getElementById('amount').placeholder = curr.placeholder;
            document.getElementById('receipt-container').classList.toggle('hidden', type !== 'expense');
            document.getElementById('due-date-container').classList.toggle('hidden', type !== 'debt');

            const grid = document.getElementById('category-grid');
            const hidden = document.getElementById('category');
            const items = CATEGORIES[type] || CATEGORIES.expense;
            const currentVal = items.some(c => c.name === hidden.value) ? hidden.value : items[0].name;
            hidden.value = currentVal;
            grid.innerHTML = '';
            items.forEach(cat => {
                const selected = cat.name === currentVal;
                const b = document.createElement('button');
                b.type = 'button';
                b.className = `flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border text-left ${selected ? 'bg-blue-700 text-white border-blue-700' : 'bg-sky-50/60 text-slate-700 border-sky-200'}`;
                b.innerHTML = `<i class="fa-solid ${cat.icon} text-[11px]"></i><span class="truncate">${escapeHtml(cat.name)}</span>`;
                b.onclick = () => { hidden.value = cat.name; updateCategoryOptions(); };
                grid.appendChild(b);
            });
        }

        function handleReceiptUpload(event) {
            const files = Array.from((event.target && event.target.files) || []);
            if (!files.length) return;

            const remainingSlots = Math.max(0, 10 - currentReceiptPhotos.length);
            const selected = files.slice(0, remainingSlots);
            if (files.length > remainingSlots) {
                showToast('Maksimal 10 foto per transaksi', 'info');
            }

            selected.forEach(file => {
                const reader = new FileReader();
                reader.onload = e => {
                    const img = new Image();
                    img.onload = () => {
                        const maxDim = 1200;
                        let w = img.width, h = img.height;
                        if (w > maxDim || h > maxDim) {
                            if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
                            else { w = Math.round(w * maxDim / h); h = maxDim; }
                        }
                        const canvas = document.createElement('canvas');
                        canvas.width = w; canvas.height = h;
                        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                        currentReceiptPhotos.push(canvas.toDataURL('image/jpeg', 0.78));
                        renderReceiptPreviews();
                    };
                    img.src = e.target.result;
                };
                reader.readAsDataURL(file);
            });

            event.target.value = '';
        }

        function removeReceiptAt(index) {
            currentReceiptPhotos.splice(index, 1);
            renderReceiptPreviews();
        }

        function renderReceiptPreviews() {
            const box = document.getElementById('receipt-preview-box');
            const removeBtn = document.getElementById('receipt-remove-btn');
            const label = document.getElementById('receipt-label');
            if (!box || !removeBtn || !label) return;

            if (!currentReceiptPhotos.length) {
                box.innerHTML = '';
                box.classList.add('hidden');
                removeBtn.classList.add('hidden');
                label.textContent = 'Pilih Foto';
                return;
            }

            box.classList.remove('hidden');
            removeBtn.classList.remove('hidden');
            label.textContent = `${currentReceiptPhotos.length} foto dipilih (Tambah lagi)`;
            box.innerHTML = currentReceiptPhotos.map((src, idx) => `
                <div class="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50 aspect-square">
                    <img src="${src}" alt="Lampiran ${idx + 1}" class="w-full h-full object-cover">
                    <button type="button" onclick="removeReceiptAt(${idx})"
                        class="absolute top-1 right-1 w-6 h-6 rounded-full bg-slate-900/75 text-white text-[10px] flex items-center justify-center"
                        title="Hapus foto">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
            `).join('');
        }

        function clearReceipt() {
            currentReceiptPhotos = [];
            const input = document.getElementById('receipt-input');
            if (input) input.value = '';
            renderReceiptPreviews();
        }

        document.getElementById('transaction-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const type = document.querySelector('input[name="type"]:checked').value;
            const amount = parseFloat(document.getElementById('amount').value);
            const category = document.getElementById('category').value;
            const description = document.getElementById('description').value.trim();
            const date = document.getElementById('date').value;
            const dueDate = type === 'debt' ? document.getElementById('due-date').value : '';
            if (isNaN(amount) || amount <= 0 || !description) return;

            const receipts = type === 'expense' ? [...currentReceiptPhotos] : [];
            transactions.unshift({
                id: 'tx_' + Date.now(),
                currency: currentCurrency,
                type, amount, category, description, date,
                dueDate: dueDate || null,
                receipts,
                receipt: receipts[0] || null
            });
            saveTransactions();
            updateUI();
            document.getElementById('amount').value = '';
            document.getElementById('description').value = '';
            document.getElementById('due-date').value = '';
            clearReceipt();
            showToast(`Transaksi ${currentCurrency} disimpan!`, 'success');
            if (type === 'debt' && dueDate) autoCheckDebtReminders(true);
        });

        // Month & Render
        function changeMonthFilter(val) { currentMonthFilter = val || 'all'; updateUI(); }
        function getMonthLabelIndo(key) {
            if (!key || key === 'all') return 'Semua Bulan';
            const [y, m] = key.split('-');
            return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
        }
        function getCurrencyTransactions() {
            return transactions.filter(t => ((t.currency === 'IDR' || t.currency === 'SAR') ? t.currency : 'SAR') === currentCurrency);
        }
        function syncMonthOptions() {
            const sel = document.getElementById('month-filter');
            const currTx = getCurrencyTransactions();
            const months = Array.from(new Set(currTx.map(t => (t.date || '').slice(0, 7)).filter(Boolean))).sort().reverse();
            sel.innerHTML = '<option value="all">Semua Bulan</option>';
            months.forEach(m => {
                const opt = document.createElement('option');
                opt.value = m; opt.textContent = getMonthLabelIndo(m);
                sel.appendChild(opt);
            });
            if (currentMonthFilter !== 'all' && !months.includes(currentMonthFilter)) {
                currentMonthFilter = 'all';
            }
            sel.value = currentMonthFilter;
        }
        function getMonthTransactions() {
            const currTx = getCurrencyTransactions();
            if (currentMonthFilter === 'all') return currTx;
            return currTx.filter(t => (t.date || '').slice(0, 7) === currentMonthFilter);
        }

        function setFilter(type) {
            currentFilter = type;
            document.querySelectorAll('.filter-btn').forEach(b => b.className = 'filter-btn px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-600 transition-all duration-200');
            const active = document.getElementById(`filter-${type}`);
            if (active) active.className = 'filter-btn px-2.5 py-1 rounded-lg text-xs font-semibold bg-white text-blue-700 shadow-sm transition-all duration-200';
            renderTransactions();
            const sections = document.getElementById('transaction-sections');
            if (sections) {
                sections.classList.remove('tab-transition');
                void sections.offsetWidth;
                sections.classList.add('tab-transition');
            }
        }

        function deleteTransaction(id) {
            transactions = transactions.filter(t => t.id !== id);
            saveTransactions();
            updateUI();
            showToast('Transaksi dihapus', 'info');
        }

        function renderTransactions() {
            const incomeList = document.getElementById('income-list');
            const expenseList = document.getElementById('expense-list');
            const debtList = document.getElementById('debt-list');
            const incomeSection = document.getElementById('income-section');
            const expenseSection = document.getElementById('expense-section');
            const debtSection = document.getElementById('debt-section');
            const emptyState = document.getElementById('empty-state');
            const searchQuery = (document.getElementById('search-input').value || '').toLowerCase();

            const monthTx = getMonthTransactions();
            const filtered = monthTx.filter(t =>
                (currentFilter === 'all' || t.type === currentFilter) &&
                (String(t.description || '').toLowerCase().includes(searchQuery) ||
                 String(t.category || '').toLowerCase().includes(searchQuery))
            );

            incomeList.innerHTML = '';
            expenseList.innerHTML = '';
            debtList.innerHTML = '';

            if (filtered.length === 0) {
                emptyState.classList.remove('hidden');
                incomeSection.classList.add('hidden');
                expenseSection.classList.add('hidden');
                debtSection.classList.add('hidden');
                return;
            }

            emptyState.classList.add('hidden');
            incomeSection.classList.toggle('hidden', currentFilter !== 'all' && currentFilter !== 'income');
            expenseSection.classList.toggle('hidden', currentFilter !== 'all' && currentFilter !== 'expense');
            debtSection.classList.toggle('hidden', currentFilter !== 'all' && currentFilter !== 'debt');
            incomeSection.classList.toggle('md:col-span-2', currentFilter === 'income');
            expenseSection.classList.toggle('md:col-span-2', currentFilter === 'expense');

            let incCount = 0, expCount = 0, debtCount = 0;

            filtered.forEach(t => {
                const isIncome = t.type === 'income';
                const isDebt = t.type === 'debt';
                const colorClass = isIncome ? 'text-sky-600' : (isDebt ? 'text-amber-600' : 'text-rose-600');
                const sign = isIncome ? '+' : (isDebt ? '' : '-');

                const calBtn = (isDebt && t.dueDate)
                    ? `<button type="button" onclick="downloadDebtCalendarICSById('${t.id}')" class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">Kalender H-5</button>`
                    : '';
                const photos = Array.isArray(t.receipts) && t.receipts.length ? t.receipts : (t.receipt ? [t.receipt] : []);
                const imgBtn = photos.length
                    ? `<button type="button" onclick="openImageModal('${t.id}')" class="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 text-[10px] font-semibold">Foto (${photos.length})</button>`
                    : '';

                const row = document.createElement('div');
                row.className = 'animate-fade-in bg-white flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-100 shadow-sm';
                row.innerHTML = `
                    <div class="min-w-0">
                        <p class="text-xs sm:text-sm font-semibold text-slate-800 truncate">${escapeHtml(t.description)}</p>
                        <div class="flex items-center gap-1.5 flex-wrap text-[10px] text-slate-400 mt-0.5">
                            <span class="bg-sky-50 text-blue-800 px-1.5 py-0.5 rounded">${escapeHtml(t.category)}</span>
                            <span>${formatDateIndo(t.date)}</span>
                            ${t.dueDate ? `<span class="text-amber-700 font-medium">Tempo: ${formatDateIndo(t.dueDate)}</span>` : ''}
                            ${calBtn}
                            ${imgBtn}
                        </div>
                    </div>
                    <div class="flex items-center gap-1.5 flex-shrink-0">
                        <span class="text-xs sm:text-sm font-bold ${colorClass}">${sign}${formatCurrencyHTML(t.amount)}</span>
                        <button type="button" onclick="deleteTransaction('${t.id}')" class="text-slate-300 hover:text-rose-500 p-1">
                            <i class="fa-solid fa-trash-can text-xs"></i>
                        </button>
                    </div>
                `;

                if (isIncome) { incomeList.appendChild(row); incCount++; }
                else if (isDebt) { debtList.appendChild(row); debtCount++; }
                else { expenseList.appendChild(row); expCount++; }
            });

            document.getElementById('section-income-count').textContent = incCount;
            document.getElementById('section-expense-count').textContent = expCount;
            document.getElementById('section-debt-count').textContent = debtCount;
            document.getElementById('income-empty').classList.toggle('hidden', incCount > 0);
            document.getElementById('expense-empty').classList.toggle('hidden', expCount > 0);
            document.getElementById('debt-empty').classList.toggle('hidden', debtCount > 0);
        }

        function updateUI() {
            syncMonthOptions();
            const monthTx = getMonthTransactions();
            let totalIncome = 0, totalExpense = 0, totalDebt = 0, countIncome = 0, countExpense = 0;

            monthTx.forEach(t => {
                const amt = Number(t.amount) || 0;
                if (t.type === 'income') { totalIncome += amt; countIncome++; }
                else if (t.type === 'expense') { totalExpense += amt; countExpense++; }
                else if (t.type === 'debt') { totalDebt += amt; }
            });

            const balance = totalIncome - totalExpense;
            document.getElementById('total-balance').innerHTML = formatCurrencyHTML(balance);
            document.getElementById('total-income').innerHTML = formatCurrencyHTML(totalIncome);
            document.getElementById('total-expense').innerHTML = formatCurrencyHTML(totalExpense);
            document.getElementById('count-income').textContent = countIncome;
            document.getElementById('count-expense').textContent = countExpense;
            document.getElementById('bar-total-balance').innerHTML = formatCurrencyHTML(balance);
            document.getElementById('bar-income').innerHTML = formatCurrencyHTML(totalIncome);
            document.getElementById('bar-expense').innerHTML = formatCurrencyHTML(totalExpense);
            document.getElementById('bar-debt').innerHTML = formatCurrencyHTML(totalDebt);

            const ratioText = document.getElementById('ratio-text');
            const expenseBar = document.getElementById('expense-bar');
            const incomeBar = document.getElementById('income-bar');
            if (totalIncome + totalExpense > 0) {
                const expPct = totalIncome > 0 ? Math.min(100, Math.round((totalExpense / totalIncome) * 100)) : 100;
                ratioText.textContent = `${expPct}% terpakai`;
                expenseBar.style.width = `${expPct}%`;
                incomeBar.style.width = `${Math.max(0, 100 - expPct)}%`;
            } else {
                ratioText.textContent = 'Belum ada data';
                expenseBar.style.width = '0%';
                incomeBar.style.width = '0%';
            }

            renderFinanceChart(totalIncome, totalExpense, totalDebt);
            renderTransactions();
        }

        function renderFinanceChart(income, expense, debt) {
            const canvas = document.getElementById('finance-chart');
            if (!canvas) return;
            const dpr = window.devicePixelRatio || 1;
            const rect = canvas.getBoundingClientRect();
            const width = Math.max(260, rect.width || canvas.parentElement.clientWidth || 320);
            const height = 144;
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);

            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, width, height);

            const series = [
                { label: 'Masuk', value: Math.max(0, Number(income) || 0), color: '#0ea5e9' },
                { label: 'Keluar', value: Math.max(0, Number(expense) || 0), color: '#f43f5e' },
                { label: 'Utang', value: Math.max(0, Number(debt) || 0), color: '#f59e0b' }
            ];
            const maxVal = Math.max(...series.map(s => s.value), 1);

            const padTop = 22;
            const padBottom = 26;
            const chartH = height - padTop - padBottom;
            const slotW = width / series.length;
            const barW = Math.min(54, slotW * 0.45);

            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(12, height - padBottom);
            ctx.lineTo(width - 12, height - padBottom);
            ctx.stroke();

            series.forEach((s, idx) => {
                const x = idx * slotW + (slotW - barW) / 2;
                const barH = s.value > 0 ? Math.max(6, (s.value / maxVal) * (chartH - 8)) : 2;
                const y = height - padBottom - barH;

                ctx.fillStyle = s.color;
                ctx.beginPath();
                if (ctx.roundRect) {
                    ctx.roundRect(x, y, barW, barH, [6, 6, 0, 0]);
                } else {
                    ctx.rect(x, y, barW, barH);
                }
                ctx.fill();

                ctx.fillStyle = '#334155';
                ctx.font = '600 10px Inter, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(s.label, x + barW / 2, height - 9);

                ctx.fillStyle = '#64748b';
                ctx.font = '500 9px Inter, sans-serif';
                const compact = s.value >= 1000000 ? `${(s.value / 1000000).toFixed(1)}jt`
                    : (s.value >= 1000 ? `${Math.round(s.value / 1000)}rb` : `${s.value}`);
                ctx.fillText(compact, x + barW / 2, y - 5);
            });
        }

        function refreshNotificationUI() {
            const headerBtn = document.getElementById('header-notif-btn');
            const headerLabel = document.getElementById('header-notif-label');
            const menuLabel = document.getElementById('menu-notif-label');
            if (!('Notification' in window)) {
                if (headerLabel) headerLabel.textContent = 'Notif N/A';
                if (menuLabel) menuLabel.textContent = 'Notifikasi Tidak Didukung';
                return;
            }
            const perm = Notification.permission;
            if (perm === 'granted') {
                if (headerLabel) headerLabel.textContent = 'Notif Aktif';
                if (menuLabel) menuLabel.textContent = 'Notif H-5 Aktif (Tes)';
                if (headerBtn) headerBtn.className = 'bg-emerald-500/80 hover:bg-emerald-500 text-white text-xs font-medium px-2.5 py-2 rounded-lg transition inline-flex items-center gap-1';
            } else if (perm === 'denied') {
                if (headerLabel) headerLabel.textContent = 'Notif Diblokir';
                if (menuLabel) menuLabel.textContent = 'Izin Notif Diblokir';
                if (headerBtn) headerBtn.className = 'bg-amber-500/80 hover:bg-amber-500 text-white text-xs font-medium px-2.5 py-2 rounded-lg transition inline-flex items-center gap-1';
            } else {
                if (headerLabel) headerLabel.textContent = 'Izinkan Notif';
                if (menuLabel) menuLabel.textContent = 'Aktifkan Notif H-5';
                if (headerBtn) headerBtn.className = 'bg-white/15 hover:bg-white/25 text-white text-xs font-medium px-2.5 py-2 rounded-lg transition inline-flex items-center gap-1';
            }
        }

        async function requestNotificationPermission() {
            if (!('Notification' in window)) {
                showToast('Browser tidak mendukung notifikasi perangkat', 'error');
                return;
            }
            try {
                if (Notification.permission === 'granted') {
                    showToast('Notifikasi H-5 sudah diizinkan!', 'success');
                    try {
                        new Notification('DompetKu - Notifikasi Aktif', {
                            body: 'Pengingat jatuh tempo utang H-5 siap dikirim ke perangkat Anda.',
                            icon: getActiveAppIcon()
                        });
                    } catch (_) {}
                    autoCheckDebtReminders(true);
                    refreshNotificationUI();
                    return;
                }

                if (Notification.permission === 'denied') {
                    showToast('Izin diblokir. Aktifkan di Pengaturan Browser / Situs → Notifikasi → Izinkan.', 'error');
                    refreshNotificationUI();
                    return;
                }

                const perm = await Notification.requestPermission();
                refreshNotificationUI();
                if (perm === 'granted') {
                    showToast('Notifikasi H-5 berhasil diizinkan!', 'success');
                    try {
                        new Notification('DompetKu - Notifikasi Aktif', {
                            body: 'Pengingat jatuh tempo utang H-5 telah diaktifkan di perangkat Anda.',
                            icon: getActiveAppIcon()
                        });
                    } catch (_) {}
                    autoCheckDebtReminders(true);
                } else if (perm === 'denied') {
                    showToast('Izin ditolak. Buka pengaturan situs di browser untuk mengizinkan.', 'error');
                } else {
                    showToast('Permintaan izin notifikasi ditutup', 'info');
                }
            } catch (err) {
                console.warn('Notification permission error:', err);
                showToast('Gagal meminta izin notifikasi', 'error');
            }
        }

        function autoCheckDebtReminders(forceToast) {
            const today = new Date(); today.setHours(0, 0, 0, 0);
            const notified = safeReadJSON('dompetku_notified_h5', {});
            const dueSoon = getCurrencyTransactions().filter(t => {
                if (t.type !== 'debt' || !t.dueDate) return false;
                const diff = Math.ceil((new Date(t.dueDate + 'T00:00:00') - today) / 86400000);
                return diff <= 5;
            });
            if (!dueSoon.length) return;
            if (forceToast) showToast(`Ada ${dueSoon.length} utang dalam H-5 / jatuh tempo`, 'info');
            if ('Notification' in window && Notification.permission === 'granted') {
                dueSoon.forEach(t => {
                    const key = `${t.id}_${t.dueDate}`;
                    if (notified[key]) return;
                    try {
                        new Notification('Pengingat Utang (H-5)', {
                            body: `${t.description} (${formatRupiah(t.amount)}) jatuh tempo ${formatDateIndo(t.dueDate)}`,
                            icon: getActiveAppIcon()
                        });
                        notified[key] = Date.now();
                    } catch (_) {}
                });
                safeWriteJSON('dompetku_notified_h5', notified);
            }
        }

        function downloadDebtCalendarICSById(id) {
            const tx = transactions.find(t => t.id === id);
            if (!tx || !tx.dueDate) return;
            const d = tx.dueDate.replace(/-/g, '');
            const ics = [
                'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DompetKu//ID',
                'BEGIN:VEVENT',
                `UID:${tx.id}@dompetku.local`,
                `DTSTART;VALUE=DATE:${d}`,
                `SUMMARY:Jatuh Tempo Utang - ${String(tx.description || '').replace(/[,;]/g, ' ')}`,
                `DESCRIPTION:${tx.category} (${formatRupiah(tx.amount)})`,
                'BEGIN:VALARM',
                'TRIGGER:-P5D',
                'ACTION:DISPLAY',
                'DESCRIPTION:Pengingat H-5 jatuh tempo utang DompetKu',
                'END:VALARM',
                'END:VEVENT',
                'END:VCALENDAR'
            ].join('\r\n');
            const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `jatuh-tempo-${tx.dueDate}.ics`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast('File kalender H-5 diunduh', 'success');
        }

        function openImageModal(id, activeIndex = 0) {
            const t = transactions.find(x => x.id === id);
            if (!t) return;
            const photos = Array.isArray(t.receipts) && t.receipts.length ? t.receipts : (t.receipt ? [t.receipt] : []);
            if (!photos.length) return;

            const safeIdx = Math.max(0, Math.min(activeIndex, photos.length - 1));
            document.getElementById('image-modal-title').textContent = `Lampiran (${safeIdx + 1}/${photos.length})`;
            document.getElementById('modal-image').src = photos[safeIdx];

            const thumbs = document.getElementById('modal-image-thumbs');
            thumbs.innerHTML = photos.map((src, i) => `
                <button type="button" onclick="openImageModal('${t.id}', ${i})"
                    class="w-12 h-12 rounded-lg overflow-hidden border-2 flex-shrink-0 ${i === safeIdx ? 'border-blue-700' : 'border-slate-200 opacity-75'}">
                    <img src="${src}" alt="Thumb ${i + 1}" class="w-full h-full object-cover">
                </button>
            `).join('');

            document.getElementById('image-modal').classList.remove('hidden');
        }
        function closeImageModal() { document.getElementById('image-modal').classList.add('hidden'); }
        function openConfirmModal() { document.getElementById('confirm-modal').classList.remove('hidden'); }
        function closeConfirmModal() { document.getElementById('confirm-modal').classList.add('hidden'); }

        function openDownloadModal() {
            const modal = document.getElementById('download-modal');
            const iconEl = document.getElementById('download-modal-icon');
            const badge = document.getElementById('pwa-status-badge');
            if (iconEl) iconEl.src = getActiveAppIcon();
            if (badge) {
                badge.textContent = deferredPrompt ? 'Siap Install' : 'Manual';
            }
            if (modal) modal.classList.remove('hidden');
        }

        function closeDownloadModal() {
            const modal = document.getElementById('download-modal');
            if (modal) modal.classList.add('hidden');
        }

        function downloadHTMLFile() {
            try {
                const clone = document.documentElement.cloneNode(true);
                const activeIcon = getActiveAppIcon();
                const fav = clone.querySelector('#app-favicon');
                const apple = clone.querySelector('#app-apple-icon');
                if (fav && activeIcon) fav.setAttribute('href', activeIcon);
                if (apple && activeIcon) apple.setAttribute('href', activeIcon);

                const blob = new Blob(['<!DOCTYPE html>\n' + clone.outerHTML], { type: 'text/html;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'DompetKu-Catatan-Harian.html';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                showToast('File aplikasi DompetKu-Catatan-Harian.html diunduh!', 'success');
            } catch (err) {
                console.warn('Download HTML error:', err);
                showToast('Gagal mengunduh file aplikasi', 'error');
            }
        }

        function resetAllData() {
            transactions = transactions.filter(t => ((t.currency === 'IDR' || t.currency === 'SAR') ? t.currency : 'SAR') !== currentCurrency);
            saveTransactions();
            updateUI();
            closeConfirmModal();
            showToast(`Semua data ${currentCurrency} dihapus`, 'info');
        }

        function exportCSV() {
            const currTx = getCurrencyTransactions();
            if (!currTx.length) { showToast(`Belum ada data ${currentCurrency}`, 'info'); return; }
            let csv = 'Tanggal,Mata Uang,Jenis,Kategori,Keterangan,Nominal\n';
            currTx.forEach(t => {
                csv += `${t.date},${t.currency || currentCurrency},${t.type},${t.category},"${String(t.description).replace(/"/g, '""')}",${t.amount}\n`;
            });
            const a = document.createElement('a');
            a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
            a.download = `dompetku-${currentCurrency}-${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
        }

        let toastTimer;
        function showToast(msg, type = 'success') {
            const el = document.getElementById('toast');
            const icon = document.getElementById('toast-icon');
            document.getElementById('toast-message').textContent = msg;
            icon.className = type === 'error' ? 'fa-solid fa-circle-exclamation text-rose-400' : 'fa-solid fa-circle-check text-emerald-400';
            el.classList.remove('opacity-0', 'pointer-events-none', 'translate-y-4');
            clearTimeout(toastTimer);
            toastTimer = setTimeout(() => el.classList.add('opacity-0', 'pointer-events-none', 'translate-y-4'), 2400);
        }

        function setBottomTab(tab) {
            const styles = {
                income: 'text-sky-700 bg-sky-50/95',
                expense: 'text-rose-700 bg-rose-50/95',
                debt: 'text-amber-700 bg-amber-50/95',
                all: 'text-blue-800 bg-sky-50/95'
            };
            document.querySelectorAll('.bottom-nav-btn').forEach(btn => {
                btn.classList.remove(
                    'text-sky-700', 'text-rose-700', 'text-amber-700', 'text-blue-800',
                    'bg-sky-50/95', 'bg-rose-50/95', 'bg-amber-50/95'
                );
                btn.classList.add('text-slate-500');
                const ind = btn.querySelector('.active-indicator');
                if (ind) ind.classList.add('hidden');
            });
            const activeBtn = document.getElementById(`nav-${tab}`);
            if (activeBtn) {
                activeBtn.classList.remove('text-slate-500');
                activeBtn.classList.add(...(styles[tab] || styles.all).split(' '));
                const ind = activeBtn.querySelector('.active-indicator');
                if (ind) ind.classList.remove('hidden');
            }

            setFilter(tab);
            if (tab === 'income' || tab === 'expense' || tab === 'debt') {
                const r = document.querySelector(`input[name="type"][value="${tab}"]`);
                if (r) { r.checked = true; updateCategoryOptions(); }
            }
            const mainEl = document.querySelector('main');
            if (mainEl) {
                mainEl.classList.remove('tab-transition');
                void mainEl.offsetWidth;
                mainEl.classList.add('tab-transition');
            }
            if (tab === 'debt') autoCheckDebtReminders(true);
        }

        function scrollToTransactionForm() {
            const form = document.getElementById('transaction-form');
            if (form) form.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        let deferredPrompt;
        const INSTALL_BANNER_DISMISSED_KEY = 'dompetku_install_banner_dismissed';

        function isStandaloneApp() {
            return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
        }

        function isIosSafari() {
            const ua = window.navigator.userAgent || '';
            const iOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
            const webkit = /WebKit/.test(ua);
            return iOS && webkit && !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
        }

        function updateInstallBannerUI() {
            const banner = document.getElementById('pwa-install-banner');
            const textEl = document.getElementById('pwa-banner-text');
            if (!banner) return;

            if (isStandaloneApp()) {
                banner.classList.add('banner-hidden');
                return;
            }

            const dismissedAt = Number(sessionStorage.getItem(INSTALL_BANNER_DISMISSED_KEY) || 0);
            if (dismissedAt && Date.now() - dismissedAt < 86400000) {
                banner.classList.add('banner-hidden');
                return;
            }

            if (deferredPrompt) {
                if (textEl) textEl.textContent = 'Instal DompetKu di HP Anda agar lebih cepat diakses';
                banner.classList.remove('banner-hidden');
            } else if (isIosSafari()) {
                if (textEl) textEl.textContent = 'Instal DompetKu di HP: tap Share lalu Add to Home Screen';
                banner.classList.remove('banner-hidden');
            } else {
                banner.classList.add('banner-hidden');
            }
        }

        function dismissInstallBanner() {
            sessionStorage.setItem(INSTALL_BANNER_DISMISSED_KEY, String(Date.now()));
            const banner = document.getElementById('pwa-install-banner');
            if (banner) banner.classList.add('banner-hidden');
        }

        const CUSTOM_ICON_KEY = 'dompetku_custom_app_icon';
        const defaultNoteIconSvg = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 192 192'%3E%3Cdefs%3E%3ClinearGradient id='bg' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%2338bdf8'/%3E%3Cstop offset='100%25' stop-color='%230284c7'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='192' height='192' rx='44' fill='url(%23bg)'/%3E%3Crect x='38' y='34' width='104' height='124' rx='18' fill='%23ffffff'/%3E%3Ccircle cx='38' cy='62' r='7' fill='%23cbd5e1'/%3E%3Ccircle cx='38' cy='96' r='7' fill='%23cbd5e1'/%3E%3Ccircle cx='38' cy='130' r='7' fill='%23cbd5e1'/%3E%3Cpath d='M138 42l-46 46-10 22 22-10 46-46z' fill='%231d4ed8'/%3E%3Crect x='134' y='78' width='26' height='36' rx='10' fill='%232563eb'/%3E%3Ctext x='92' y='138' text-anchor='middle' font-family='Inter,Arial,sans-serif' font-size='20' font-weight='800' fill='%231e3a8a'%3ECatatan%3C/text%3E%3C/svg%3E";

        function getActiveAppIcon() {
            const saved = localStorage.getItem(CUSTOM_ICON_KEY);
            return saved && saved.startsWith('data:image/') ? saved : defaultNoteIconSvg;
        }

        function applyAppIcon(dataUrl) {
            const isPng = dataUrl.startsWith('data:image/png');
            const isJpeg = dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg');
            const mime = isPng ? 'image/png' : (isJpeg ? 'image/jpeg' : 'image/svg+xml');

            const fav = document.getElementById('app-favicon');
            const apple = document.getElementById('app-apple-icon');
            if (fav) { fav.type = mime; fav.href = dataUrl; }
            if (apple) apple.href = dataUrl;

            const pwaManifest = {
                name: 'DompetKu - Catatan Keuangan',
                short_name: 'Catatan Harian',
                start_url: '.',
                display: 'standalone',
                background_color: '#eef2ff',
                theme_color: '#0284c7',
                icons: [
                    { src: dataUrl, sizes: '192x192', type: mime, purpose: 'any maskable' },
                    { src: dataUrl, sizes: '512x512', type: mime, purpose: 'any maskable' }
                ]
            };

            let manifestLink = document.querySelector('link[rel="manifest"]');
            if (!manifestLink) {
                manifestLink = document.createElement('link');
                manifestLink.rel = 'manifest';
                document.head.appendChild(manifestLink);
            }
            manifestLink.href = 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(pwaManifest));
        }

        function handleCustomAppIconUpload(event) {
            const file = event && event.target && event.target.files && event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    const size = 512;
                    const canvas = document.createElement('canvas');
                    canvas.width = size;
                    canvas.height = size;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, size, size);
                    const iconDataUrl = canvas.toDataURL('image/png');
                    try {
                        localStorage.setItem(CUSTOM_ICON_KEY, iconDataUrl);
                    } catch (_) {}
                    applyAppIcon(iconDataUrl);
                    showToast('Icon app diperbarui! Silakan Add to Home Screen / Install ulang.', 'success');
                };
                img.src = e.target.result;
            };
            reader.readAsDataURL(file);
            event.target.value = '';
        }

        applyAppIcon(getActiveAppIcon());

        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPrompt = e;
            const b = document.getElementById('install-btn');
            if (b) b.classList.remove('hidden');
            updateInstallBannerUI();
        });

        window.addEventListener('appinstalled', () => {
            deferredPrompt = null;
            const b = document.getElementById('install-btn');
            if (b) b.classList.add('hidden');
            const banner = document.getElementById('pwa-install-banner');
            if (banner) banner.classList.add('banner-hidden');
            showToast('DompetKu berhasil diinstal di HP Anda!', 'success');
        });

        async function installPWA() {
            if (!deferredPrompt) {
                if (isIosSafari()) {
                    openDownloadModal();
                    showToast('Tap Share lalu pilih Add to Home Screen', 'info');
                } else {
                    openDownloadModal();
                    showToast('Gunakan menu browser: Tambah ke Layar Utama / Install App', 'info');
                }
                return;
            }
            deferredPrompt.prompt();
            const choice = await deferredPrompt.userChoice;
            deferredPrompt = null;
            const b = document.getElementById('install-btn');
            if (b) b.classList.add('hidden');
            const badge = document.getElementById('pwa-status-badge');
            if (badge) badge.textContent = 'Selesai';
            updateInstallBannerUI();
            if (choice && choice.outcome === 'accepted') {
                showToast('Aplikasi berhasil diinstal!', 'success');
                closeDownloadModal();
            }
        }

        document.addEventListener('DOMContentLoaded', () => {
            try {
                initAuth();
                updateInstallBannerUI();
                const today = new Date();
                const d = document.getElementById('date');
                if (d) d.valueAsDate = today;
                document.getElementById('current-date').textContent = today.toLocaleDateString('id-ID', {
                    day: 'numeric', month: 'short', year: 'numeric'
                });
                updateActiveAccountLabel();
                updateCurrencyToggleUI();
                updateCategoryOptions();
                updateUI();
                refreshBiometricUI();
                refreshNotificationUI();
                autoCheckDebtReminders(false);
            } catch (err) {
                console.error('Init error:', err);
            }
        });
