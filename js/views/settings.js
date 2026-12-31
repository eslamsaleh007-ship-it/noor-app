import { getSettings, saveSettings, resetSettings, cacheClear, exportData, importData, toast, esc, requestGeo, icon } from '../core.js';

const setNum = n => String(n).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
import { CITIES, METHODS, RECITERS, ADHANS, APP_VERSION, searchCities } from '../data.js';

export async function render(el) {
  const s = await getSettings();
  const sw = (id, label, on) => `<div class="setting-row set-row"><span class="set-row-label">${label}</span>
    <span class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><i></i></span></div>`;
  el.innerHTML = `
    <div class="page-head set-head"><h1><span class="page-ic">${icon('settings')}</span>الإعدادات</h1><p>كل تفضيلاتك تُحفظ محليًا على جهازك</p></div>
    <div class="grid c2 set-grid">
      <section class="card set-card set-card-appearance"><h3 class="set-sec-title"><span class="set-sec-ic">${icon('palette', 20)}</span>المظهر</h3>
        <label class="set-label">المظهر</label>
        <select class="set-select" id="theme">
          <option value="system" ${s.theme === 'system' ? 'selected' : ''}>حسب النظام</option>
          <option value="light" ${s.theme === 'light' ? 'selected' : ''}>فاتح</option>
          <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>داكن</option></select>
        <label class="set-label">حجم خط الواجهة: <span id="fs-label">${s.fontSize}</span></label>
        <input class="set-range" type="range" id="fontSize" min="14" max="20" step="1" value="${s.fontSize}">
        <label class="set-label">حجم خط القرآن: <span id="qfs-label">${s.quranFontSize}</span></label>
        <input class="set-range" type="range" id="quranFontSize" min="20" max="48" step="2" value="${s.quranFontSize}">
      </section>
      <section class="card set-card set-card-location"><h3 class="set-sec-title"><span class="set-sec-ic">${icon('prayer', 20)}</span>الموقع ومواقيت الصلاة</h3>
        <label class="set-label">المدينة</label>
        <input class="set-select city-search" id="city-search" type="search" placeholder="ابحث عن مدينتك…" aria-label="بحث عن مدينة" autocomplete="off">
        <select class="set-select" id="city">${CITIES.map((c, i) => `<option value="${i}" ${c.nameEn === s.city.nameEn ? 'selected' : ''}>${c.nameAr}</option>`).join('')}</select>
        <span class="muted small city-search-note" id="city-search-note"></span>
        <p class="set-geo-row"><button class="btn ghost sm set-btn set-geo-btn" id="geo">${icon('pin', 16)} استخدام موقعي الحالي</button>
        <span class="muted small set-mode">${s.locationMode === 'geo' ? 'الوضع الحالي: موقع الجهاز' : 'الوضع الحالي: المدينة المختارة'}</span></p>
        <label class="set-label">طريقة الحساب</label>
        <select class="set-select" id="method">${METHODS.map(m => `<option value="${m.id}" ${m.id === s.method ? 'selected' : ''}>${m.name}</option>`).join('')}</select>
        <label class="set-label">حساب العصر</label>
        <select class="set-select" id="school"><option value="0" ${s.school === 0 ? 'selected' : ''}>الجمهور</option>
        <option value="1" ${s.school === 1 ? 'selected' : ''}>الحنفية</option></select>
        <label class="set-label">تعديل التاريخ الهجري (أيام)</label>
        <select class="set-select" id="adj">${[-2,-1,0,1,2].map(v => `<option value="${v}" ${v === s.hijriAdjustment ? 'selected' : ''}>${v > 0 ? '+' : ''}${setNum(Math.abs(v))}</option>`).join('')}</select>
      </section>
      <section class="card set-card set-card-audio"><h3 class="set-sec-title"><span class="set-sec-ic">${icon('headphones', 20)}</span>الصوت</h3>
        <label class="set-label">القارئ المفضل</label>
        <select class="set-select" id="reciter">${RECITERS.map(r => `<option value="${r.id}" ${r.id === s.reciter ? 'selected' : ''}>${r.name}</option>`).join('')}</select>
        <label class="set-label">المؤذن المفضل</label>
        <select class="set-select" id="adhan">${ADHANS.map(a => `<option value="${a.id}" ${a.id === s.adhan ? 'selected' : ''}>${a.name}</option>`).join('')}</select>
        ${sw('adhanEnabled', 'تشغيل الأذان عند دخول الوقت', s.adhanEnabled)}
        <label class="set-label">مستوى صوت الأذان: <span id="vol-label">${setNum(Math.round(s.adhanVolume * 100))}%</span></label>
        <input class="set-range" type="range" id="adhanVolume" min="0" max="1" step="0.05" value="${s.adhanVolume}">
      </section>
      <section class="card set-card set-card-notify"><h3 class="set-sec-title"><span class="set-sec-ic">${icon('bell', 20)}</span>الإشعارات</h3>
        <p class="set-perm-row"><button class="btn ghost sm set-btn set-perm-btn" id="adhan-permissions">${icon('bell', 16)} صلاحيات الأذان</button></p>
        ${sw('n-prayer', 'إشعار عند دخول وقت الصلاة', s.notifications.prayer)}
        ${sw('n-before', 'تنبيه قبل الصلاة', s.notifications.before)}
        <label class="set-label">قبل الصلاة بـ (دقائق)</label>
        <select class="set-select" id="notifyBefore">${[5,10,15,20,30].map(v => `<option value="${v}" ${v === s.notifyBefore ? 'selected' : ''}>${setNum(v)}</option>`).join('')}</select>
      </section>
      <section class="card set-card set-card-data"><h3 class="set-sec-title"><span class="set-sec-ic">${icon('database', 20)}</span>البيانات</h3>
        <p class="muted small set-data-note">تُخزّن السور والمواقيت والكتب التي فتحتها في ذاكرة المتصفح (IndexedDB) لتسريع التحميل والعمل دون اتصال جزئيًا.</p>
        <p class="muted small set-data-note">نقل بياناتك لجهاز جديد: صدّر ملفًا واحدًا فيه إعداداتك ومحفوظاتك ومواضع قراءتك وملاحظاتك، واستورده على الجهاز التاني. الملف بيتحفظ عندك بس، ومفيش حاجة بتتبعت لأي خادم.</p>
        <div class="toolbar set-toolbar">
          <button class="btn ghost sm set-btn set-export-btn" id="export-data">${icon('download', 16)} تصدير بياناتي</button>
          <button class="btn ghost sm set-btn set-import-btn" id="import-data">${icon('upload', 16)} استيراد بيانات</button>
          <input type="file" id="import-file" accept="application/json,.json" hidden aria-label="اختيار ملف بيانات نور للاستيراد">
          <button class="btn ghost sm set-btn set-clear-btn" id="clear-cache">${icon('database', 16)} مسح ذاكرة التخزين المؤقت</button>
          <button class="btn danger sm set-btn set-reset-btn" id="reset">${icon('warn', 16)} إعادة ضبط كل الإعدادات</button>
          <p class="center set-sadaqah"><span class="set-sadaqah-ic">${icon('hands', 20)}</span>نور صدقة جارية — مجاني للجميع، لوجه الله تعالى.<br>شاركه مع من تحب، فالدالّ على الخير كفاعله.</p>
        </div>
        <p class="muted small set-sources">المصادر: مواقيت وأذان AlAdhan، نص القرآن والتلاوات AlQuran Cloud، الأحاديث من قواعد بيانات موثقة (fawazahmed0/hadith-api وhadith-json)، الأذكار من حصن المسلم وكتب السنة. عند أول فتح فقط قد يُستخدم تقريب المدينة من عنوان IP (ipapi.co) من غير إذن موقع، وتقدر تغيّر المدينة يدويًا أي وقت. لا إعلانات ولا تتبّع، وبياناتك على جهازك.</p>
      </section>
      <section class="card set-card set-card-about"><h3 class="set-sec-title"><span class="set-sec-ic">${icon('sparkle', 20)}</span>عن نور</h3>
        <p class="set-about-ver">الإصدار ${APP_VERSION}</p>
        <p><button class="btn ghost sm set-btn" id="check-update">${icon('download', 16)} تحقق من التحديثات</button></p>
        <p class="muted small">نور صدقة جارية — مجاني للجميع لوجه الله تعالى، بدون إعلانات وبدون مدفوعات وبدون تتبّع. إعداداتك ومحفوظاتك ومواضع قراءتك وملاحظاتك محفوظة على جهازك فقط، ومفيش حسابات ولا خادم بيجمع بياناتك.</p>
        <p class="muted small">مصادر البيانات المستخدمة فعليًا: مواقيت الصلاة وصوت الأذان من AlAdhan، نص القرآن الكريم والتلاوات من AlQuran Cloud، الأحاديث من fawazahmed0/hadith-api ورياض الصالحين من AhmedBaset/hadith-json، والأذكار من حصن المسلم وكتب السنة.</p>
        <p class="muted small">الموقع: التطبيق بيفتح على مدينة افتراضية، وعند أول فتح فقط قد يُقرّب مدينتك من عنوان IP عبر ipapi.co من غير إذن موقع. موقع جهازك الدقيق لا يُستخدم إلا لما تضغط «استخدام موقعي الحالي» بنفسك، وإحداثيات المدينة أو الموقع بتتبعت لـAlAdhan لحساب المواقيت بس. تقدر تغيّر المدينة يدويًا في أي وقت من فوق.</p>
      </section>
    </div>`;

  (el.querySelector('#check-update') || {}).onclick = () => {
    if (window.NoorBridge?.checkUpdate) window.NoorBridge.checkUpdate();
    else toast('التحقق من التحديثات متاح في تطبيق أندرويد');
  };
  const bind = (id, fn) => el.querySelector(`#${id}`)?.addEventListener('change', e => fn(e.target));
  bind('theme', t => saveSettings({ theme: t.value }));
  bind('city', t => { if (t.value !== '') saveSettings({ city: CITIES[+t.value], locationMode: 'city', cityPicked: true }); });
  (el.querySelector('#city-search') || {}).oninput = async e => {
    const st = await getSettings();
    const hits = searchCities(e.target.value);
    const sel = el.querySelector('#city');
    const note = el.querySelector('#city-search-note');
    if (!sel) return;
    if (!hits.length) {
      sel.innerHTML = '<option value="" selected disabled>لا توجد مدينة مطابقة في القائمة</option>';
      if (note) note.textContent = 'جرّب اسمًا آخر، أو استخدم موقعك الحالي.';
      return;
    }
    const curIn = hits.some(i => CITIES[i].nameEn === st.city.nameEn);
    sel.innerHTML = (curIn ? '' : '<option value="" selected disabled>اختر مدينة من النتائج</option>') +
      hits.map(i => `<option value="${i}" ${CITIES[i].nameEn === st.city.nameEn ? 'selected' : ''}>${CITIES[i].nameAr}</option>`).join('');
    if (note) note.textContent = e.target.value.trim() ? `${hits.length} مدينة مطابقة` : '';
  };
  (el.querySelector('#adhan-permissions') || {}).onclick = () => {
    try { window.NoorBridge?.requestExactAlarm(); } catch {}
  };
  bind('method', t => saveSettings({ method: +t.value }));
  bind('school', t => saveSettings({ school: +t.value }));
  bind('adj', t => saveSettings({ hijriAdjustment: +t.value }));
  bind('reciter', t => saveSettings({ reciter: t.value }));
  bind('adhan', t => saveSettings({ adhan: t.value }));
  bind('adhanEnabled', t => saveSettings({ adhanEnabled: t.checked }));
  bind('notifyBefore', t => saveSettings({ notifyBefore: +t.value }));
  for (const key of ['prayer', 'before']) {
    bind(`n-${key}`, async t => {
      const st = await getSettings();
      saveSettings({ notifications: { ...st.notifications, [key]: t.checked } });
    });
  }
  (el.querySelector('#fontSize') || {}).oninput = e => {
    (el.querySelector('#fs-label') || {}).textContent = e.target.value;
    saveSettings({ fontSize: +e.target.value });
  };
  (el.querySelector('#quranFontSize') || {}).oninput = e => {
    (el.querySelector('#qfs-label') || {}).textContent = e.target.value;
    saveSettings({ quranFontSize: +e.target.value });
  };
  (el.querySelector('#adhanVolume') || {}).oninput = e => {
    (el.querySelector('#vol-label') || {}).textContent = `${setNum(Math.round(e.target.value * 100))}%`;
    saveSettings({ adhanVolume: +e.target.value });
  };
  (el.querySelector('#geo') || {}).onclick = () => {
    requestGeo(async pos => {
      await saveSettings({ locationMode: 'geo', geo: { lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4) } });
      toast('تم استخدام موقعك الحالي'); render(el);
    }, () => toast('تعذّر تحديد الموقع'));
  };
  (el.querySelector('#export-data') || {}).onclick = async () => {
    const json = JSON.stringify(await exportData(), null, 2);
    // في تطبيق أندرويد: حفظ عبر منتقي ملفات النظام؛ في المتصفح: تنزيل عادي
    if (window.NoorBridge?.exportData) { window.NoorBridge.exportData(json); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = 'noor-data.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('تم تصدير بياناتك');
  };
  const importFile = el.querySelector('#import-file');
  (el.querySelector('#import-data') || {}).onclick = () => importFile?.click();
  if (importFile) importFile.onchange = async () => {
    const file = importFile.files?.[0];
    importFile.value = '';
    if (!file) return;
    if (!confirm('الاستيراد هيستبدل إعداداتك ومحفوظاتك الحالية باللي في الملف. متأكد؟')) return;
    try {
      await importData(JSON.parse(await file.text()));
      toast('تم استيراد بياناتك');
      render(el);
    } catch { toast('الملف ده مش ملف بيانات نور سليم'); }
  };
  (el.querySelector('#clear-cache') || {}).onclick = async () => { await cacheClear(); toast('تم مسح الذاكرة المؤقتة'); };
  (el.querySelector('#reset') || {}).onclick = async () => {
    if (confirm('سيتم حذف كل الإعدادات والمحفوظات. متأكد؟')) {
      await resetSettings(); await cacheClear(); toast('تمت إعادة الضبط'); render(el);
    }
  };
}
