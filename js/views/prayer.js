import { getSettings, saveSettings, esc, fmtTime12, fmtCountdown, hijriString, gregorianString, locationOf, loadingHTML, errorHTML, toast } from '../core.js';
import { prayerTimes, prayerRange, nextPrayer, currentPrayer } from '../api.js';
import { PRAYERS, CITIES, METHODS } from '../data.js';

export async function render(el) {
  const s = await getSettings();
  el.innerHTML = `
    <div class="page-head"><h1>🕌 مواقيت الصلاة</h1><p id="loc-label">${esc(locationOf(s).label)} — ${hijriString(new Date(), s.hijriAdjustment)}</p></div>
    <section class="hero" id="hero"><span class="next">جارٍ التحميل…</span></section>
    <div style="height:1rem"></div>
    <div class="grid c2">
      <section class="card"><h3>مواقيت اليوم</h3><div id="today">${loadingHTML()}</div></section>
      <section class="card"><h3>إعدادات الحساب والموقع</h3>
        <label>المدينة</label>
        <select id="city">${CITIES.map((c, i) => `<option value="${i}" ${c.nameEn === s.city.nameEn && s.locationMode === 'city' ? 'selected' : ''}>${c.nameAr}</option>`).join('')}</select>
        <p><button class="btn ghost sm" id="geo">📍 استخدام موقعي الحالي</button></p>
        <label>طريقة الحساب</label>
        <select id="method">${METHODS.map(m => `<option value="${m.id}" ${m.id === s.method ? 'selected' : ''}>${m.name}</option>`).join('')}</select>
        <label>حساب العصر</label>
        <select id="school"><option value="0" ${s.school === 0 ? 'selected' : ''}>الجمهور (شافعي/مالكي/حنبلي)</option>
        <option value="1" ${s.school === 1 ? 'selected' : ''}>الحنفية</option></select>
        <label>تعديل التاريخ الهجري (أيام)</label>
        <select id="adj">${[-2,-1,0,1,2].map(v => `<option value="${v}" ${v === s.hijriAdjustment ? 'selected' : ''}>${v > 0 ? '+' : ''}${v}</option>`).join('')}</select>
        <p class="muted small">المواقيت من AlAdhan API حسب إحداثيات المدينة وطريقة الحساب المختارة.</p>
      </section>
    </div>
    <div style="height:1rem"></div>
    <section class="card"><h3>📅 مواقيت الأسبوع</h3><div class="table-wrap" id="week">${loadingHTML()}</div></section>`;

  let timer = null;
  const load = async () => {
    const st = await getSettings();
    el.querySelector('#loc-label').textContent = `${locationOf(st).label} — ${hijriString(new Date(), st.hijriAdjustment)}`;
    try {
      const data = await prayerTimes(st);
      const draw = () => {
        const now = new Date();
        const np = nextPrayer(data.timings, now);
        const cur = currentPrayer(data.timings, now);
        el.querySelector('#hero').innerHTML = `
          <div class="next">${np.tomorrow ? 'الصلاة القادمة: الفجر (غدًا)' : `الصلاة القادمة: ${PRAYERS.find(p => p.key === np.key).name}`} — ${fmtTime12(np.time)}</div>
          <span class="count">${fmtCountdown(np.at - now)}</span>
          <div>الوقت الحالي: ${PRAYERS.find(p => p.key === cur).name}</div>`;
        const todayEl = el.querySelector('#today'); if (!todayEl) return; todayEl.innerHTML = PRAYERS.map(p => `
          <div class="prayer-row ${p.key === cur ? 'now' : ''} ${p.key === np.key && !np.tomorrow ? 'next' : ''}">
            <span>${p.icon} ${p.name}${p.key === cur ? ' — الآن' : ''}</span><span class="t">${fmtTime12(data.timings[p.key])}</span></div>`).join('') +
          `<p class="muted small">الإمساك: ${fmtTime12(data.timings.Imsak)} — منتصف الليل: ${fmtTime12(data.timings.Midnight)}</p>`;
      };
      draw(); clearInterval(timer); timer = setInterval(draw, 1000);
      const week = await prayerRange(st, new Date(), 7);
      const weekEl = el.querySelector('#week'); if (weekEl) weekEl.innerHTML = `<table><tr><th>اليوم</th>${PRAYERS.map(p => `<th>${p.name}</th>`).join('')}</tr>
        ${week.map((d, i) => `<tr class="${i === 0 ? 'today' : ''}"><td>${new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'numeric' }).format(d.date)}</td>
          ${d.timings ? PRAYERS.map(p => `<td>${fmtTime12(d.timings[p.key])}</td>`).join('') : '<td colspan="6">غير متاح</td>'}</tr>`).join('')}</table>`;
    } catch { el.querySelector('#today').innerHTML = errorHTML(); const weekEl = el.querySelector('#week'); if (weekEl) weekEl.innerHTML = ''; }
  };
  load();

  el.querySelector('#city').onchange = async e => {
    await saveSettings({ city: CITIES[+e.target.value], locationMode: 'city' });
    toast('تم تحديث المدينة'); load();
  };
  el.querySelector('#method').onchange = async e => { await saveSettings({ method: +e.target.value }); load(); };
  el.querySelector('#school').onchange = async e => { await saveSettings({ school: +e.target.value }); load(); };
  el.querySelector('#adj').onchange = async e => { await saveSettings({ hijriAdjustment: +e.target.value }); load(); };
  el.querySelector('#geo').onclick = () => {
    if (!navigator.geolocation) return toast('المتصفح لا يدعم تحديد الموقع');
    toast('جارٍ تحديد موقعك…');
    navigator.geolocation.getCurrentPosition(async pos => {
      await saveSettings({ locationMode: 'geo', geo: { lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4) } });
      toast('تم استخدام موقعك الحالي 📍'); load();
    }, () => toast('تعذّر تحديد الموقع — تحقق من الإذن'));
  };
  return () => clearInterval(timer);
}
