// تطبيق نور للموبايل: موجّه + إشعار ثابت بموعد الأذان والعدّاد + تثبيت PWA
import { getSettings, saveSettings, fmtTime12, fmtCountdown, toast, locationOf, icon } from './core.js';
import { prayerTimes, nextPrayer } from './api.js';
import { PRAYERS, ADHANS } from './data.js';
import { player } from './player.js';

const routes = {
  home: () => import('./views/home.js'),
  quran: () => import('./views/quran.js'),
  prayer: () => import('./views/prayer.js'),
  adhan: () => import('./views/adhan.js'),
  ramadan: () => import('./views/ramadan.js'),
  azkar: () => import('./views/azkar.js'),
  hadith: () => import('./views/hadith.js'),
  calendar: () => import('./views/calendar.js'),
  qibla: () => import('./views/qibla.js'),
  settings: () => import('./views/settings.js'),
};
let cleanup = null;

function applyTheme(s) {
  const dark = s.theme === 'dark' || (s.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.fontSize = `${s.fontSize}px`;
}

const MORE = [
  ['adhan', 'volume', 'الأذان'], ['ramadan', 'moon', 'مركز رمضان'], ['hadith', 'hadith', 'الحديث الشريف'],
  ['calendar', 'calendar', 'التقويم والمناسبات'], ['qibla', 'qibla', 'اتجاه القبلة'], ['settings', 'settings', 'الإعدادات'],
];
async function renderMore(el) {
  el.innerHTML = `<div class="page-head more-head"><h1><span class="page-ic">${icon('menu')}</span>المزيد</h1><p>كل أقسام نور</p></div>
    <div class="more-grid">${MORE.map(([r, ic, name]) =>
      `<a class="more-item" href="#${r}"><span class="ic more-ic">${icon(ic, 26)}</span><span class="more-name">${name}</span></a>`).join('')}</div>
    <section class="card more-notify"><h3 class="more-sec-title"><span class="more-sec-ic">${icon('bell', 20)}</span>الإشعار الثابت</h3>
      <p class="muted more-notify-text">فعّل زر الجرس فوق عشان يظهر إشعار ثابت في شريط الإشعارات فيه معاد الأذان الجاي وتايمر بالمتبقي، وبيتحدث تلقائيًا. وعند دخول الوقت يوصلك إشعار الأذان ويشتغل الصوت لو التطبيق مفتوح.</p>
    </section>`;
}

async function render() {
  const s0 = await getSettings();
  if (!s0.locationChosen) {
    // أول فتح: مدينة افتراضية فورًا، وتقريب من IP لو الشبكة تسمح، من غير إذن موقع
    saveSettings({ locationChosen: true });
    fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined }).then(r => r.json()).then(async j => {
      if (j && j.latitude && j.longitude) {
        const cur = await getSettings();
        if (cur.locationMode === 'city' && !cur.cityPicked) {
          await saveSettings({ locationMode: 'geo', geo: { lat: j.latitude, lon: j.longitude } });
          render();
        }
      }
    }).catch(() => {});
  }
  const hash = location.hash.replace('#', '') || 'home';
  const [route, ...rest] = hash.split('/');
  const view = document.getElementById('view');
  document.querySelectorAll('#bottom-nav a').forEach(a =>
    a.classList.toggle('active', a.getAttribute('href') === `#${route}` ||
      (a.getAttribute('href') === '#more' && MORE.some(m => m[0] === route))));
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  if (route === 'more') { renderMore(view); window.scrollTo(0, 0); return; }
  view.innerHTML = '<div class="state"><div class="spinner"></div></div>';
  try {
    const mod = await (routes[route] || routes.home)();
    cleanup = await mod.render(view, rest) || null;
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="state error nav-error"><p class="nav-error-text"><span class="nav-error-ic">${icon('warn', 20)}</span>حدث خطأ أثناء تحميل القسم.</p><button class="btn nav-retry" onclick="location.reload()">إعادة المحاولة</button></div>`;
  }
  window.scrollTo(0, 0);
}

// ---------- الإشعار الثابت: الأذان الجاي + تايمر المتبقي ----------
let notifyTimer = null, lastPrayerKey = null;
async function updatePersistentNotification() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const s = await getSettings();
  try {
    const now = new Date();
    const data = await prayerTimes(s, now);
    let np = nextPrayer(data.timings, now, locationOf(s).tz);
    if (np.tomorrow) {
      const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
      const td = await prayerTimes(s, tomorrow).catch(() => null);
      if (td) {
        np = { ...np, time: td.timings.Fajr }; // at محسوب أصلًا بتوقيت المدينة
      }
    }
    const name = PRAYERS.find(p => p.key === np.key).name;
    const remaining = fmtCountdown(np.at - now);
    const reg = await navigator.serviceWorker?.getRegistration();
    const title = `${name} ${fmtTime12(np.time)} — فاضل ${remaining}`;
    const options = {
      body: `الصلاة القادمة: ${name} الساعة ${fmtTime12(np.time)} • المتبقي ${remaining}`,
      icon: 'icons/icon512.png', badge: 'icons/icon128.png',
      tag: 'noor-next-prayer', renotify: false, silent: true, requireInteraction: true,
      data: { url: './#prayer' },
    };
    if (reg) await reg.showNotification(title, options);
    else new Notification(title, options);
    // عند دخول الوقت: إشعار أذان + صوت لو التطبيق مفتوح
    const key = `${np.key}-${np.at.toDateString()}`;
    if (np.at - now < 45000 && lastPrayerKey !== key) {
      lastPrayerKey = key;
      if (reg) reg.showNotification(`حان وقت صلاة ${name}`, {
        body: 'حي على الصلاة، حي على الفلاح', icon: 'icons/icon512.png',
        tag: 'noor-adhan', requireInteraction: true, data: { url: './#prayer' },
      });
      if (s.adhanEnabled) {
        const adhan = ADHANS.find(a => a.id === s.adhan) || ADHANS[0];
        player.playUrl(adhan.url, `الأذان — ${name}`);
        player.audio.volume = s.adhanVolume;
      }
    }
  } catch {}
}
async function setPersistentNotification(on) {
  const btn = document.getElementById('notify-btn');
  if (window.NoorBridge) btn.style.display = 'none';
  if (on) {
    if (!('Notification' in window)) return toast('المتصفح لا يدعم الإشعارات');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return toast('لازم توافق على إذن الإشعارات');
    await saveSettings({ persistentNotification: true });
    btn.classList.add('on');
    updatePersistentNotification();
    clearInterval(notifyTimer);
    notifyTimer = setInterval(updatePersistentNotification, 60000);
    toast('الإشعار الثابت اشتغل');
  } else {
    await saveSettings({ persistentNotification: false });
    btn.classList.remove('on');
    clearInterval(notifyTimer);
    const reg = await navigator.serviceWorker?.getRegistration();
    (await reg?.getNotifications({ tag: 'noor-next-prayer' }))?.forEach(n => n.close());
    toast('اتقفل الإشعار الثابت');
  }
}

(async () => {
  document.querySelectorAll('#bottom-nav a').forEach(a => {
    a.classList.add('nav-item');
    a.querySelector('.ic')?.classList.add('nav-ic');
  });
  const s = await getSettings();
  applyTheme(s);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', async () => applyTheme(await getSettings()));
  window.addEventListener('noor:settings', e => {
    applyTheme(e.detail);
    if (e.detail.persistentNotification) updatePersistentNotification();
  });
  window.addEventListener('hashchange', render);
  render();

  // الـSW للويب بس؛ جوه الأندرويد الملفات bundle واحد والـprecache بتاع الويب هيفشل
  if (!window.NoorBridge && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); installPrompt = e;
    document.getElementById('install-btn').style.display = '';
  });
  document.getElementById('install-btn').onclick = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    document.getElementById('install-btn').style.display = 'none';
  };
  const btn = document.getElementById('notify-btn');
  if (window.NoorBridge) btn.style.display = 'none';
  btn.onclick = async () => {
    const st = await getSettings();
    setPersistentNotification(!st.persistentNotification);
  };
  if (!window.NoorBridge && s.persistentNotification && 'Notification' in window && Notification.permission === 'granted') {
    btn.classList.add('on');
    updatePersistentNotification();
    notifyTimer = setInterval(updatePersistentNotification, 60000);
  }
})();
