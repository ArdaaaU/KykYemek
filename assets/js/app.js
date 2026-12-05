window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };

let currentMode = 'dinner';
let deferredPrompt = null;
let menuData = null;
let activeToday = 1;

const PUSH_API_URL = 'https://kykyemek-push.kykyemek.workers.dev';
const VAPID_PUBLIC_KEY = 'BHxinjxotMZq7fB5XDu6opf2fWDJYk96C3HtDBu-QL1qIBkFEtNckObAB69ox7cGS8XRADlXwXSCqyhbdpD0I5M';
let notifyBusy = false;

function getActiveDataSet(mode = currentMode) {
    if (!menuData) return {};
    return mode === 'dinner' ? menuData.dinner : menuData.breakfast;
}

function updateHeroCard() {
    if (!menuData) return;
    const dataSet = getActiveDataSet();
    const d = dataSet[activeToday] || dataSet['1'];
    if (!d) return;

    document.getElementById('hero-date-title').innerText = `BUGÜN • ${activeToday} ${menuData.monthUpper} (${d.d})`;
    document.getElementById('hero-kcal').innerText = d.k === '-' ? '⚡ Kalori Bilgisi Yok' : `⚡ ~${d.k} kkal`;

    const icon = currentMode === 'dinner' ? '🍲' : '🍳';
    document.getElementById('hero-main-dish').innerHTML = `<span>${icon}</span> ${d.a}`;

    const grid = document.getElementById('hero-grid');
    grid.innerHTML = currentMode === 'dinner' ? `
        <div class="hero-item-box"><div class="h-icon">🥣</div><div class="h-text"><label>Çorba</label><span>${d.c}</span></div></div>
        <div class="hero-item-box"><div class="h-icon">🥗</div><div class="h-text"><label>Alternatif</label><span>${d.s}</span></div></div>
        <div class="hero-item-box"><div class="h-icon">🍚</div><div class="h-text"><label>Yardımcı</label><span>${d.y}</span></div></div>
        <div class="hero-item-box"><div class="h-icon">🍎</div><div class="h-text"><label>Ekstra</label><span>${d.e}</span></div></div>
    ` : `
        <div class="hero-item-box"><div class="h-icon">🥐</div><div class="h-text"><label>Hamur İşi / Yan</label><span>${d.s}</span></div></div>
        <div class="hero-item-box"><div class="h-icon">🧀</div><div class="h-text"><label>Peynir</label><span>${d.y}</span></div></div>
        <div class="hero-item-box"><div class="h-icon">☕</div><div class="h-text"><label>İçecek / Ek</label><span>${d.e}</span></div></div>
    `;
}

function openTodayModal() {
    openModal(activeToday, currentMode);
}

function build(mode) {
    if (!menuData) return;
    const calendar = document.getElementById('calendar');
    calendar.innerHTML = '';
    const dataSet = getActiveDataSet(mode);

    for (let i = 0; i < (menuData.startOffset || 0); i++) {
        const div = document.createElement('div');
        div.className = 'day-card empty-slot';
        calendar.appendChild(div);
    }

    const totalDays = menuData.daysCount || Object.keys(dataSet).length;
    for (let day = 1; day <= totalDays; day++) {
        const data = dataSet[day];
        if (!data) continue;
        const isToday = day === activeToday;

        const card = document.createElement('div');
        card.className = `day-card ${isToday ? 'is-today' : ''}`;
        card.innerHTML = `
            ${isToday ? '<div class="today-tag">BUGÜN</div>' : ''}
            <div class="day-number">${day}</div>
            <div class="main-item-preview">${data.a}</div>
        `;
        card.onclick = () => openModal(day, mode);
        calendar.appendChild(card);
    }

    updateHeroCard();
}

function openModal(day, mode) {
    const dataSet = getActiveDataSet(mode);
    const d = dataSet[day];
    if (!d) return;

    document.getElementById('m-date').innerText = day < 10 ? '0' + day : day;
    document.getElementById('m-day').innerText = `${d.d} • ${menuData.monthName} ${menuData.year}`;

    const details = document.getElementById('modal-details');
    details.innerHTML = mode === 'dinner' ? `
        <div class="detail-item"><div class="icon-circle">🥣</div><div class="detail-text"><label>Çorba</label><span>${d.c}</span></div></div>
        <div class="detail-item"><div class="icon-circle">🍖</div><div class="detail-text"><label>Ana Yemek</label><span>${d.a}</span></div></div>
        <div class="detail-item"><div class="icon-circle">🥗</div><div class="detail-text"><label>Alternatif</label><span>${d.s}</span></div></div>
        <div class="detail-item"><div class="icon-circle">🍚</div><div class="detail-text"><label>Yardımcı</label><span>${d.y}</span></div></div>
        <div class="detail-item"><div class="icon-circle">🍎</div><div class="detail-text"><label>Ek / Tatlı</label><span>${d.e}</span></div></div>
    ` : `
        <div class="detail-item"><div class="icon-circle">🍳</div><div class="detail-text"><label>Sıcak Kahvaltı</label><span>${d.a}</span></div></div>
        <div class="detail-item"><div class="icon-circle">🥐</div><div class="detail-text"><label>Hamur İşi / Yan</label><span>${d.s}</span></div></div>
        <div class="detail-item"><div class="icon-circle">🧀</div><div class="detail-text"><label>Peynir</label><span>${d.y}</span></div></div>
        <div class="detail-item"><div class="icon-circle">☕</div><div class="detail-text"><label>Ekstra / İçecek</label><span>${d.e}</span></div></div>
    `;

    document.getElementById('m-kcal').innerText = d.k === '-' ? '⚡ Kalori Verisi Yok' : `⚡ Ortalama ${d.k} kkal`;

    document.getElementById('overlay').style.display = 'flex';
    document.body.style.overflow = 'hidden';
}

function closeModal() {
    document.getElementById('overlay').style.display = 'none';
    document.body.style.overflow = 'auto';
}

window.onclick = (e) => {
    if (e.target === document.getElementById('overlay')) closeModal();
};

function switchMenu(mode, event) {
    currentMode = mode;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    } else {
        const activeBtn = document.getElementById(`tab-${mode}`);
        if (activeBtn) activeBtn.classList.add('active');
    }

    document.documentElement.style.setProperty('--accent', mode === 'dinner' ? 'var(--accent-dinner)' : '#2563eb');
    build(mode);
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const target = current === 'dark' ? 'light' : 'dark';
    applyTheme(target);
    showToast(target === 'dark' ? 'Koyu tema aktif 🌙' : 'Aydınlık tema aktif ☀️', target === 'dark' ? '🌙' : '☀️');
}

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const btn = document.getElementById('theme-btn');
    if (btn) {
        btn.setAttribute('aria-checked', theme === 'dark' ? 'true' : 'false');
    }
}

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js')
            .then(() => syncPushSubscription())
            .catch(() => {});
    });
}

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const installBtn = document.getElementById('install-btn');
    if (installBtn) installBtn.style.display = 'flex';
});

function triggerPwaInstall() {
    if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then((choiceResult) => {
            if (choiceResult.outcome === 'accepted') {
                showToast('Uygulama başarıyla yüklendi! 🎉', '📱');
            }
            deferredPrompt = null;
            document.getElementById('install-btn').style.display = 'none';
        });
    } else {
        const isIos = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
        if (isIos) {
            const guide = document.getElementById('ios-guide');
            guide.style.display = guide.style.display === 'block' ? 'none' : 'block';
        } else {
            showToast('Tarayıcınızın ayarlarından "Ana Ekrana Ekle" diyebilirsiniz.', '📲');
        }
    }
}

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

function updateNotifyButtonUI(isActive) {
    const btn = document.getElementById('notify-btn');
    if (!btn) return;
    btn.classList.toggle('notify-active', Boolean(isActive));
    btn.title = isActive
        ? 'Bildirimler Aktif (09:00 & 16:00) — Test için tıklayın'
        : 'Menü Bildirimlerini Aç';
}

async function showLocalNotification(customTitle, customBody) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const dataSet = getActiveDataSet();
    const todayItem = dataSet[activeToday] ? dataSet[activeToday].a : 'Günün Menüsü';
    const title = customTitle || 'KYK Yemek Rehberi';
    const options = {
        body: customBody || `Bugünkü Menü: ${todayItem} 🍽️ (Sabah 09:00 & Akşam 16:00)`,
        icon: './assets/icons/icon-192.png',
        badge: './assets/icons/icon-192.png',
        tag: 'kyk-test',
        renotify: true
    };

    if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(title, options);
    } else {
        new Notification(title, options);
    }
}

async function registerSubscriptionOnServer(sub) {
    const res = await fetch(`${PUSH_API_URL}/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: sub.toJSON() })
    });
    if (!res.ok) throw new Error('Sunucu kayıt hatası');
}

async function sendServerTestPush(sub) {
    try {
        const res = await fetch(`${PUSH_API_URL}/test`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ subscription: sub.toJSON(), mode: currentMode })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) return true;
    } catch {
    }
    await showLocalNotification();
    return false;
}

async function syncPushSubscription() {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
    if (Notification.permission !== 'granted') {
        updateNotifyButtonUI(false);
        return;
    }
    try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
            updateNotifyButtonUI(true);
            registerSubscriptionOnServer(sub).catch(() => {});
        } else {
            updateNotifyButtonUI(false);
        }
    } catch {
        updateNotifyButtonUI(false);
    }
}

async function setupNotifications() {
    if (notifyBusy) return;

    const isIos = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (isIos && !isStandalone) {
        const guide = document.getElementById('ios-guide');
        if (guide) guide.style.display = 'block';
        showToast('iPhone\'da bildirim için önce "Ana Ekrana Ekle" ile açın 📲', '📱');
        return;
    }

    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        showToast('Tarayıcınız arka plan bildirimlerini desteklemiyor.', '⚠️');
        return;
    }

    if (Notification.permission === 'denied') {
        showToast('Bildirim izni engellenmiş. Tarayıcı site ayarlarından izin verin.', '❌');
        return;
    }

    notifyBusy = true;
    try {
        const permission = Notification.permission === 'granted'
            ? 'granted'
            : await Notification.requestPermission();

        if (permission !== 'granted') {
            showToast('Bildirim izni reddedildi.', '❌');
            return;
        }

        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        const wasSubscribed = Boolean(sub);

        if (!sub) {
            sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
            });
        }

        await registerSubscriptionOnServer(sub);
        updateNotifyButtonUI(true);

        if (wasSubscribed) {
            showToast('Bildirimler aktif! Test bildirimi gönderiliyor... 🔔', '✅');
        } else {
            showToast('Bildirimler aktif! Sabah 09:00 & Akşam 16:00 menü cebinizde 🍽️', '🔔');
        }
        await sendServerTestPush(sub);
    } catch {
        showToast('Bildirim kaydedilemedi. Lütfen tekrar deneyin.', '⚠️');
    } finally {
        notifyBusy = false;
    }
}

let toastTimeout = null;
function showToast(text, icon = '✨') {
    const toast = document.getElementById('toast');
    document.getElementById('toast-icon').innerText = icon;
    document.getElementById('toast-text').innerText = text;
    toast.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
        toast.classList.remove('show');
    }, 3200);
}

(async function init() {
    applyTheme('light');

    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const lunchBoundary = 12 * 60 + 30;

    if (currentMinutes >= lunchBoundary) {
        currentMode = 'dinner';
        document.getElementById('tab-breakfast').classList.remove('active');
        document.getElementById('tab-dinner').classList.add('active');
        document.documentElement.style.setProperty('--accent', 'var(--accent-dinner)');
    } else {
        currentMode = 'breakfast';
        document.getElementById('tab-dinner').classList.remove('active');
        document.getElementById('tab-breakfast').classList.add('active');
        document.documentElement.style.setProperty('--accent', '#2563eb');
    }

    try {
        const res = await fetch('./menu.json');
        if (!res.ok) throw new Error('Menü yüklenemedi');
        menuData = await res.json();
        const todayNum = now.getDate();
        const maxDay = menuData.daysCount || 31;
        activeToday = (todayNum >= 1 && todayNum <= maxDay) ? todayNum : 1;

        const titleEl = document.getElementById('page-subtitle');
        if (titleEl) {
            titleEl.innerText = `KYK Yemek Menüsü • ${menuData.monthName} ${menuData.year}`;
        }

        build(currentMode);
    } catch {
        document.getElementById('hero-main-dish').innerText = 'Menü yüklenemedi. Sayfayı yenileyin.';
        showToast('Menü verileri yüklenemedi.', '⚠️');
    }
})();
