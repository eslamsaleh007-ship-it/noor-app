import { getSettings, saveSettings, esc, fmtTime12, fmtCountdown, hijriString, gregorianString, locationOf, loadingHTML, errorHTML, toast, requestGeo, icon } from '../core.js';
import { prayerTimes, prayerRange, nextPrayer, currentPrayer } from '../api.js';
import { PRAYERS, CITIES, METHODS, searchCities } from '../data.js';

// أيقونات الصلوات SVG بدل إيموجي الداتا (الداتا نفسها من غير تغيير)
const PRAYER_ICONS = { Fajr: 'sunrise', Sunrise: 'sun', Dhuhr: 'sun', Asr: 'sun', Maghrib: 'sunset', Isha: 'moon' };
// توحيد أرقام الشاشة دي على اللاتيني زي الرئيسية، من غير فواصل آلاف
const prayerLat = v => String(v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,٬]/g, '');

// #87: سطر مصدر المواقيت. التحذير بس لو تاريخ المواقيت نفسها مش النهاردة
// بتوقيت مدينة المستخدم — مش بناءً على وقت الجلب، لأن مواقيت النهاردة ممكن
// تكون جاية من كاش تقويم الشهر اللي اتجاب من أيام وهي صحيحة تمامًا
function sourceLine(data, st) {
  const loc = locationOf(st);
  const label = esc(loc.label);
  const todayParts = new Intl.DateTimeFormat('en-US', {
    timeZone: loc.tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const tp = {}; for (const x of todayParts) tp[x.type] = x.value;
  const todayStr = `${tp.day}-${tp.month}-${tp.year}`;
  const dataDate = data.date?.gregorian?.date || null; // DD-MM-YYYY من AlAdhan
  const isToday = !dataDate || dataDate === todayStr;
  if (!isToday)
    return `<p class="prayer-source muted small">محسوبة لـ${label} من AlAdhan</p>` +
      `<p class="prayer-stale small">${icon('warn', 15)}<span>المواقيت دي مش بتاعة النهاردة — تحقق من الاتصال عشان تتحدث</span></p>`;
  const fetchedToday = data._fetchedAt && new Intl.DateTimeFormat('en-US', {
    timeZone: loc.tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(data._fetchedAt)) === new Intl.DateTimeFormat('en-US', {
    timeZone: loc.tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  return `<p class="prayer-source muted small">محسوبة لـ${label} من AlAdhan${fetchedToday ? ' · محدثة' : ''}</p>`;
}
export async function render(el) {
  const s = await getSettings();
  el.innerHTML = `
    <div class="page-head prayer-head"><h1><span class="home-h-ic">${icon('prayer', 22)}</span>مواقيت الصلاة</h1><p class="prayer-loc">${icon('pin', 15)}<span id="loc-label">${esc(locationOf(s).label)} — ${prayerLat(hijriString(new Date(), s.hijriAdjustment))}</span></p></div>
    <section class="hero prayer-hero" id="hero"><span class="next">جارٍ التحميل…</span></section>
    <div class="prayer-spacer"></div>
    <div class="grid c2 prayer-grid">
      <section class="card prayer-today"><h3><span class="home-h-ic">${icon('clock', 20)}</span>مواقيت اليوم</h3><div class="prayer-today-list" id="today">${loadingHTML()}</div></section>
      <section class="card prayer-settings"><h3><span class="home-h-ic">${icon('settings', 20)}</span>إعدادات الحساب والموقع</h3>
        <label class="prayer-label">المدينة</label>
        <input class="prayer-select city-search" id="city-search" type="search" placeholder="ابحث عن مدينتك…" aria-label="بحث عن مدينة" autocomplete="off">
        <select class="prayer-select" id="city">${CITIES.map((c, i) => `<option value="${i}" ${c.nameEn === s.city.nameEn && s.locationMode === 'city' ? 'selected' : ''}>${c.nameAr}</option>`).join('')}</select>
        <span class="muted small city-search-note" id="city-search-note"></span>
        <p class="prayer-geo-wrap"><button class="btn ghost sm prayer-geo" id="geo">${icon('pin', 15)} استخدام موقعي الحالي</button></p>
        <label class="prayer-label">طريقة الحساب</label>
        <select class="prayer-select" id="method">${METHODS.map(m => `<option value="${m.id}" ${m.id === s.method ? 'selected' : ''}>${m.name}</option>`).join('')}</select>
        <label class="prayer-label">حساب العصر</label>
        <select class="prayer-select" id="school"><option value="0" ${s.school === 0 ? 'selected' : ''}>الجمهور (شافعي/مالكي/حنبلي)</option>
        <option value="1" ${s.school === 1 ? 'selected' : ''}>الحنفية</option></select>
        <label class="prayer-label">تعديل التاريخ الهجري (أيام)</label>
        <select class="prayer-select" id="adj">${[-2,-1,0,1,2].map(v => `<option value="${v}" ${v === s.hijriAdjustment ? 'selected' : ''}>${v > 0 ? '+' : ''}${v}</option>`).join('')}</select>
        <p class="prayer-note muted small">المواقيت من AlAdhan API حسب إحداثيات المدينة وطريقة الحساب المختارة.</p>
      </section>
    </div>
    <div class="prayer-spacer"></div>
    <section class="card prayer-week"><h3><span class="home-h-ic">${icon('calendar', 20)}</span>مواقيت الأسبوع</h3><div class="table-wrap prayer-week-wrap" id="week">${loadingHTML()}</div></section>`;

  let timer = null;
  const load = async () => {
    const st = await getSettings();
    (el.querySelector('#loc-label') || {}).textContent = `${locationOf(st).label} — ${prayerLat(hijriString(new Date(), st.hijriAdjustment))}`;
    try {
      const data = await prayerTimes(st);
      const draw = () => {
        const now = new Date();
        const np = nextPrayer(data.timings, now, locationOf(st).tz);
        const cur = currentPrayer(data.timings, now, locationOf(st).tz);
        const npKey = np.key + np.at.getTime() + cur;
        if (draw._lastNpKey === npKey) {
          const c = el.querySelector('#hero .count');
          if (c) { c.textContent = prayerLat(fmtCountdown(np.at - now)); return; }
        }
        draw._lastNpKey = npKey;
        (el.querySelector('#hero') || {}).innerHTML = `
          <div class="next prayer-hero-next">${icon(PRAYER_ICONS[np.key] || 'prayer', 20)}<span>${np.tomorrow ? 'الصلاة القادمة: الفجر (غدًا)' : `الصلاة القادمة: ${PRAYERS.find(p => p.key === np.key).name}`} — ${prayerLat(fmtTime12(np.time))}</span></div>
          <span class="count prayer-hero-count">${prayerLat(fmtCountdown(np.at - now))}</span>
          <div class="prayer-hero-current">${icon('clock', 15)}<span>الوقت الحالي: ${PRAYERS.find(p => p.key === cur).name}</span></div>`;
        const todayEl = el.querySelector('#today'); if (!todayEl) return; todayEl.innerHTML = PRAYERS.map(p => `
          <div class="prayer-row ${p.key === cur ? 'now' : ''} ${p.key === np.key && !np.tomorrow ? 'next' : ''}">
            <span class="prayer-row-name"><span class="prayer-row-ic">${icon(PRAYER_ICONS[p.key] || 'prayer', 18)}</span>${p.name}${p.key === cur ? ' — الآن' : ''}</span><span class="t prayer-row-time">${prayerLat(fmtTime12(data.timings[p.key]))}</span></div>`).join('') +
          `<p class="prayer-extra muted small">${icon('moon', 14)}<span>الإمساك: ${prayerLat(fmtTime12(data.timings.Imsak))} — منتصف الليل: ${prayerLat(fmtTime12(data.timings.Midnight))}</span></p>` +
          sourceLine(data, st);
      };
      draw(); clearInterval(timer); timer = setInterval(draw, 1000);
      const week = await prayerRange(st, new Date(), 7);
      const weekEl = el.querySelector('#week'); if (weekEl) weekEl.innerHTML = `<table class="prayer-week-table"><tr><th>اليوم</th>${PRAYERS.map(p => `<th>${p.name}</th>`).join('')}</tr>
        ${week.map((d, i) => `<tr class="${i === 0 ? 'today' : ''}"><td>${prayerLat(new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'numeric' }).format(d.date))}</td>
          ${d.timings ? PRAYERS.map(p => `<td>${prayerLat(fmtTime12(d.timings[p.key]))}</td>`).join('') : '<td colspan="6">غير متاح</td>'}</tr>`).join('')}</table>`;
    } catch { (el.querySelector('#today') || {}).innerHTML = errorHTML(); const weekEl = el.querySelector('#week'); if (weekEl) weekEl.innerHTML = ''; }
  };
  load();

  (el.querySelector('#city') || {}).onchange = async e => {
    if (e.target.value === '') return;
    await saveSettings({ city: CITIES[+e.target.value], locationMode: 'city', cityPicked: true });
    toast('تم تحديث المدينة'); load();
  };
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
    const curIn = hits.some(i => CITIES[i].nameEn === st.city.nameEn) && st.locationMode === 'city';
    sel.innerHTML = (curIn ? '' : '<option value="" selected disabled>اختر مدينة من النتائج</option>') +
      hits.map(i => `<option value="${i}" ${CITIES[i].nameEn === st.city.nameEn && st.locationMode === 'city' ? 'selected' : ''}>${CITIES[i].nameAr}</option>`).join('');
    if (note) note.textContent = e.target.value.trim() ? `${prayerLat(hits.length)} مدينة مطابقة` : '';
  };
  (el.querySelector('#method') || {}).onchange = async e => { await saveSettings({ method: +e.target.value }); load(); };
  (el.querySelector('#school') || {}).onchange = async e => { await saveSettings({ school: +e.target.value }); load(); };
  (el.querySelector('#adj') || {}).onchange = async e => { await saveSettings({ hijriAdjustment: +e.target.value }); load(); };
  (el.querySelector('#geo') || {}).onclick = () => {
    toast('جارٍ تحديد موقعك…');
    requestGeo(async pos => {
      await saveSettings({ locationMode: 'geo', geo: { prayerLat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4) } });
      toast('تم استخدام موقعك الحالي'); load();
    }, () => toast('تعذّر تحديد الموقع — تحقق من الإذن'));
  };
  return () => clearInterval(timer);
}
