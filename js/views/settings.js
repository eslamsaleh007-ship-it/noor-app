import { getSettings, saveSettings, resetSettings, cacheClear, toast, esc } from '../core.js';
import { CITIES, METHODS, RECITERS, ADHANS } from '../data.js';

export async function render(el) {
  const s = await getSettings();
  const sw = (id, label, on) => `<div class="setting-row"><span>${label}</span>
    <span class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><i></i></span></div>`;
  el.innerHTML = `
    <div class="page-head"><h1>⚙️ الإعدادات</h1><p>كل تفضيلاتك تُحفظ محليًا على جهازك</p></div>
    <div class="grid c2">
      <section class="card"><h3>🎨 المظهر</h3>
        <label>المظهر</label>
        <select id="theme">
          <option value="system" ${s.theme === 'system' ? 'selected' : ''}>حسب النظام</option>
          <option value="light" ${s.theme === 'light' ? 'selected' : ''}>فاتح</option>
          <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>داكن</option></select>
        <label>حجم خط الواجهة: <span id="fs-label">${s.fontSize}</span></label>
        <input type="range" id="fontSize" min="14" max="20" step="1" value="${s.fontSize}">
        <label>حجم خط القرآن: <span id="qfs-label">${s.quranFontSize}</span></label>
        <input type="range" id="quranFontSize" min="20" max="48" step="2" value="${s.quranFontSize}">
      </section>
      <section class="card"><h3>🕌 الموقع ومواقيت الصلاة</h3>
        <label>المدينة</label>
        <select id="city">${CITIES.map((c, i) => `<option value="${i}" ${c.nameEn === s.city.nameEn ? 'selected' : ''}>${c.nameAr}</option>`).join('')}</select>
        <p><button class="btn ghost sm" id="geo">📍 استخدام موقعي الحالي</button>
        <span class="muted small">${s.locationMode === 'geo' ? 'الوضع الحالي: موقع الجهاز' : 'الوضع الحالي: المدينة المختارة'}</span></p>
        <label>طريقة الحساب</label>
        <select id="method">${METHODS.map(m => `<option value="${m.id}" ${m.id === s.method ? 'selected' : ''}>${m.name}</option>`).join('')}</select>
        <label>حساب العصر</label>
        <select id="school"><option value="0" ${s.school === 0 ? 'selected' : ''}>الجمهور</option>
        <option value="1" ${s.school === 1 ? 'selected' : ''}>الحنفية</option></select>
        <label>تعديل التاريخ الهجري (أيام)</label>
        <select id="adj">${[-2,-1,0,1,2].map(v => `<option value="${v}" ${v === s.hijriAdjustment ? 'selected' : ''}>${v > 0 ? '+' : ''}${v}</option>`).join('')}</select>
      </section>
      <section class="card"><h3>🎧 الصوت</h3>
        <label>القارئ المفضل</label>
        <select id="reciter">${RECITERS.map(r => `<option value="${r.id}" ${r.id === s.reciter ? 'selected' : ''}>${r.name}</option>`).join('')}</select>
        <label>المؤذن المفضل</label>
        <select id="adhan">${ADHANS.map(a => `<option value="${a.id}" ${a.id === s.adhan ? 'selected' : ''}>${a.name}</option>`).join('')}</select>
        ${sw('adhanEnabled', 'تشغيل الأذان عند دخول الوقت', s.adhanEnabled)}
        <label>مستوى صوت الأذان: <span id="vol-label">${Math.round(s.adhanVolume * 100)}٪</span></label>
        <input type="range" id="adhanVolume" min="0" max="1" step="0.05" value="${s.adhanVolume}">
      </section>
      <section class="card"><h3>🔔 الإشعارات</h3>
        ${sw('n-prayer', 'إشعار عند دخول وقت الصلاة', s.notifications.prayer)}
        ${sw('n-before', 'تنبيه قبل الصلاة', s.notifications.before)}
        <label>قبل الصلاة بـ (دقائق)</label>
        <select id="notifyBefore">${[5,10,15,20,30].map(v => `<option value="${v}" ${v === s.notifyBefore ? 'selected' : ''}>${v}</option>`).join('')}</select>
        ${sw('n-azkar', 'تذكير أذكار الصباح والمساء', s.notifications.azkar)}
        <div class="grid c2">
          <div><label>أذكار الصباح</label><input type="time" id="azkarMorningTime" value="${s.azkarMorningTime}"></div>
          <div><label>أذكار المساء</label><input type="time" id="azkarEveningTime" value="${s.azkarEveningTime}"></div>
        </div>
        ${sw('n-quran', 'تذكير ورد القرآن اليومي', s.notifications.quran)}
        <label>وقت تذكير القرآن</label><input type="time" id="quranReminderTime" value="${s.quranReminderTime}">
        ${sw('n-hadith', 'حديث اليوم', s.notifications.hadith)}
        <label>وقت حديث اليوم</label><input type="time" id="hadithTime" value="${s.hadithTime}">
        ${sw('n-ramadan', 'تذكيرات رمضان (سحور وإفطار)', s.notifications.ramadan)}
        ${sw('n-occasions', 'تنبيه المناسبات الإسلامية', s.notifications.occasions)}
      </section>
      <section class="card"><h3>🗄️ البيانات</h3>
        <p class="muted small">تُخزّن السور والمواقيت والكتب التي فتحتها في ذاكرة المتصفح (IndexedDB) لتسريع التحميل والعمل دون اتصال جزئيًا.</p>
        <div class="toolbar">
          <button class="btn ghost sm" id="clear-cache">مسح ذاكرة التخزين المؤقت</button>
          <button class="btn danger sm" id="reset">إعادة ضبط كل الإعدادات</button>
          <p class="center" style="margin-top:1.2rem;opacity:.85">🤲 نور صدقة جارية — مجاني للجميع، لوجه الله تعالى.<br>شاركه مع من تحب، فالدالّ على الخير كفاعله.</p>
        </div>
        <p class="muted small" style="margin-top:1rem">المصادر: مواقيت وأذان AlAdhan، نص القرآن والتلاوات AlQuran Cloud / Islamic Network CDN، الأحاديث من قواعد بيانات موثقة (fawazahmed0/hadith-api وhadith-json)، الأذكار من حصن المسلم وكتب السنة.</p>
      </section>
    </div>`;

  const bind = (id, fn) => el.querySelector(`#${id}`).addEventListener('change', e => fn(e.target));
  bind('theme', t => saveSettings({ theme: t.value }));
  bind('city', t => saveSettings({ city: CITIES[+t.value], locationMode: 'city' }));
  bind('method', t => saveSettings({ method: +t.value }));
  bind('school', t => saveSettings({ school: +t.value }));
  bind('adj', t => saveSettings({ hijriAdjustment: +t.value }));
  bind('reciter', t => saveSettings({ reciter: t.value }));
  bind('adhan', t => saveSettings({ adhan: t.value }));
  bind('adhanEnabled', t => saveSettings({ adhanEnabled: t.checked }));
  bind('notifyBefore', t => saveSettings({ notifyBefore: +t.value }));
  bind('azkarMorningTime', t => saveSettings({ azkarMorningTime: t.value }));
  bind('azkarEveningTime', t => saveSettings({ azkarEveningTime: t.value }));
  bind('quranReminderTime', t => saveSettings({ quranReminderTime: t.value }));
  bind('hadithTime', t => saveSettings({ hadithTime: t.value }));
  for (const key of ['prayer', 'before', 'azkar', 'quran', 'hadith', 'ramadan', 'occasions']) {
    bind(`n-${key}`, async t => {
      const st = await getSettings();
      saveSettings({ notifications: { ...st.notifications, [key]: t.checked } });
    });
  }
  el.querySelector('#fontSize').oninput = e => {
    el.querySelector('#fs-label').textContent = e.target.value;
    saveSettings({ fontSize: +e.target.value });
  };
  el.querySelector('#quranFontSize').oninput = e => {
    el.querySelector('#qfs-label').textContent = e.target.value;
    saveSettings({ quranFontSize: +e.target.value });
  };
  el.querySelector('#adhanVolume').oninput = e => {
    el.querySelector('#vol-label').textContent = `${Math.round(e.target.value * 100)}٪`;
    saveSettings({ adhanVolume: +e.target.value });
  };
  el.querySelector('#geo').onclick = () => {
    navigator.geolocation?.getCurrentPosition(async pos => {
      await saveSettings({ locationMode: 'geo', geo: { lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4) } });
      toast('تم استخدام موقعك الحالي 📍'); render(el);
    }, () => toast('تعذّر تحديد الموقع'));
  };
  el.querySelector('#clear-cache').onclick = async () => { await cacheClear(); toast('تم مسح الذاكرة المؤقتة ✓'); };
  el.querySelector('#reset').onclick = async () => {
    if (confirm('سيتم حذف كل الإعدادات والمحفوظات. متأكد؟')) {
      await resetSettings(); await cacheClear(); toast('تمت إعادة الضبط'); render(el);
    }
  };
}
