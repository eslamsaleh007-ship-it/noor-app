import { getSettings, saveSettings, icon, fmtTime12, hijriParts, nextHijriDate, daysBetween, loadingHTML, toast, dayOfYear } from '../core.js';
import { prayerTimes, prayerRange } from '../api.js';
import { RAMADAN_DUAS } from '../data.js';

const ramadanLat = n => String(n).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); // أرقام لاتينية بلا فواصل آلاف
const time12 = t => ramadanLat(fmtTime12(t)); // وقت لاتيني الأرقام
const CHECKLIST = ['صلاة الفجر في جماعة', 'ورد القرآن اليومي', 'أذكار الصباح والمساء', 'صلاة التراويح', 'صدقة اليوم', 'صلة رحم أو بر والدين', 'دعاء قبل الإفطار', 'قيام الليل ولو ركعتين'];

export async function render(el) {
  const s = await getSettings();
  const now = new Date();
  const h = hijriParts(now, s.hijriAdjustment);
  const inRamadan = h.month === 9;
  const start = inRamadan ? nextHijriDate(9, 1, new Date(now.getTime() - 31 * 86400000), s.hijriAdjustment)
    : nextHijriDate(9, 1, now, s.hijriAdjustment);
  const eid = nextHijriDate(10, 1, now, s.hijriAdjustment);
  const todayKey = now.toISOString().slice(0, 10);
  const checklist = s.ramadan.checklist[todayKey] || [];

  el.innerHTML = `
    <div class="page-head"><h1><span class="page-ic">${icon('moon', 24)}</span>مركز رمضان</h1><p>${inRamadan ? `اليوم ${ramadanLat(h.day)} من رمضان ${ramadanLat(h.year)}هـ — تقبل الله منا ومنكم` : `الشهر الهجري الحالي: ${h.monthName} ${ramadanLat(h.year)}هـ`}</p></div>
    <section class="hero ramadan-hero">
      ${inRamadan
        ? `<div class="hijri ramadan-hero-title">${icon('moon', 22)} رمضان مبارك</div><div>متبقي على عيد الفطر: <b>${ramadanLat(daysBetween(now, eid))} يوم</b> (تقديري)</div>`
        : `<div class="hijri ramadan-hero-title">${icon('moon', 22)} متبقي على رمضان</div><span class="count">${ramadanLat(daysBetween(now, start))}</span> <span class="next">يوم (تقديري حسب التقويم، وقد يختلف بثبوت الرؤية)</span>`}
      <div id="today-fast" class="ramadan-today-fast">جارٍ تحميل مواقيت اليوم…</div>
    </section>
    <div class="ramadan-spacer"></div>
    <div class="grid c2">
      <section class="card ramadan-checklist"><h3>${icon('check', 19)} قائمة اليوم</h3>
        ${CHECKLIST.map((c, i) => `<label class="check-item"><input type="checkbox" data-check="${i}" ${checklist.includes(i) ? 'checked' : ''}> ${c}</label>`).join('')}
        <div class="progress ramadan-check-progress"><div id="check-bar" style="width:${checklist.length / CHECKLIST.length * 100}%"></div></div>
      </section>
      <section class="card ramadan-khatma"><h3>${icon('quran', 19)} ختمة القرآن</h3>
        <p>الصفحات المقروءة: <b id="khatma-n">${ramadanLat(s.ramadan.khatmaPages)}</b> من 604</p>
        <div class="progress"><div id="khatma-bar" style="width:${Math.min(100, s.ramadan.khatmaPages / 604 * 100)}%"></div></div>
        <div class="toolbar ramadan-khatma-actions">
          <button class="btn sm" data-pages="1">+ صفحة</button>
          <button class="btn ghost sm" data-pages="5">+ 5</button>
          <button class="btn ghost sm" data-pages="20">+ جزء (20)</button>
          <button class="btn ghost sm" id="khatma-reset">تصفير</button>
        </div>
        <p class="muted small">لختمة في 30 يومًا: 20 صفحة يوميًا تقريبًا (4 صفحات بعد كل صلاة).</p>
        <h3 class="ramadan-dua-title">${icon('hands', 19)} دعاء اليوم</h3>
        <p class="ramadan-dua-text">${RAMADAN_DUAS[dayOfYear(now) % RAMADAN_DUAS.length]}</p>
      </section>
      <section class="card ramadan-last-ten"><h3>${icon('star', 19)} العشر الأواخر وليلة القدر</h3>
        <p class="muted small">تحرَّ ليلة القدر في الليالي الوتر من العشر الأواخر، وأكثر فيها من: «اللهم إنك عفو تحب العفو فاعفُ عني».</p>
        <div class="grid c4">${[21,22,23,24,25,26,27,28,29,30].map(d => `
          <button class="btn ${s.ramadan.lastTen[d] ? 'gold' : 'ghost'} sm ramadan-night-btn" data-night="${d}">ليلة ${ramadanLat(d)}${d % 2 ? ` ${icon('star', 14)}` : ''}</button>`).join('')}</div>
        <p class="muted small">اضغط على الليلة عند إحيائها لتوثيق تقدمك.</p>
      </section>
      <section class="card ramadan-fasting"><h3>${icon('moon', 19)} تتبع الصيام</h3><div id="fasting">${loadingHTML('جارٍ تحميل تقويم رمضان…')}</div></section>
    </div>
    <div class="ramadan-spacer"></div>
    <section class="card ramadan-calendar"><h3>${icon('calendar', 19)} تقويم رمضان ${ramadanLat(inRamadan ? h.year : h.year + (h.month > 9 ? 1 : 0))}هـ</h3>
      <div class="table-wrap" id="cal">${loadingHTML('جارٍ حساب المواقيت…')}</div>
      <p class="muted small">المواقيت حسب مدينتك وطريقة الحساب المختارة. التواريخ تقديرية وقد تختلف يومًا بثبوت رؤية الهلال.</p></section>`;

  // مواقيت اليوم: سحور/إفطار/مدة الصيام
  prayerTimes(s).then(d => {
    const [fh, fm] = d.timings.Fajr.split(':').map(Number);
    const [mh, mm] = d.timings.Maghrib.split(':').map(Number);
    const dur = (mh * 60 + mm) - (fh * 60 + fm);
    const tf = el.querySelector('#today-fast'); if (tf) tf.innerHTML =
      `الإمساك: <b>${time12(d.timings.Imsak)}</b> — الفجر: <b>${time12(d.timings.Fajr)}</b> — الإفطار (المغرب): <b>${time12(d.timings.Maghrib)}</b> — مدة الصيام: <b>${ramadanLat(Math.floor(dur / 60))} ساعة و${ramadanLat(dur % 60)} دقيقة</b>`;
  }).catch(() => { (el.querySelector('#today-fast') || {}).textContent = 'تعذّر تحميل مواقيت اليوم.'; });

  // قائمة اليوم
  el.querySelectorAll('[data-check]').forEach(cb => cb.onchange = async () => {
    const st = await getSettings();
    const list = new Set(st.ramadan.checklist[todayKey] || []);
    cb.checked ? list.add(+cb.dataset.check) : list.delete(+cb.dataset.check);
    st.ramadan.checklist[todayKey] = [...list];
    await saveSettings({ ramadan: st.ramadan });
    el.querySelector('#check-bar').style.width = `${list.size / CHECKLIST.length * 100}%`;
  });
  // الختمة
  const drawKhatma = n => {
    (el.querySelector('#khatma-n') || {}).textContent = ramadanLat(n);
    el.querySelector('#khatma-bar').style.width = `${Math.min(100, n / 604 * 100)}%`;
  };
  el.querySelectorAll('[data-pages]').forEach(b => b.onclick = async () => {
    const st = await getSettings();
    st.ramadan.khatmaPages = Math.min(604, st.ramadan.khatmaPages + +b.dataset.pages);
    await saveSettings({ ramadan: st.ramadan }); drawKhatma(st.ramadan.khatmaPages);
    if (st.ramadan.khatmaPages >= 604) toast('أتممت الختمة، تقبل الله!');
  });
  (el.querySelector('#khatma-reset') || {}).onclick = async () => {
    const st = await getSettings(); st.ramadan.khatmaPages = 0;
    await saveSettings({ ramadan: st.ramadan }); drawKhatma(0);
  };
  // العشر الأواخر
  el.querySelectorAll('[data-night]').forEach(b => b.onclick = async () => {
    const st = await getSettings();
    const d = b.dataset.night;
    st.ramadan.lastTen[d] = !st.ramadan.lastTen[d];
    await saveSettings({ ramadan: st.ramadan });
    b.className = `btn ${st.ramadan.lastTen[d] ? 'gold' : 'ghost'} sm ramadan-night-btn`;
  });

  // تقويم رمضان + تتبع الصيام
  try {
    const days = await prayerRange(s, start, 30);
    const calEl = el.querySelector('#cal'); if (calEl) calEl.innerHTML = `<table class="ramadan-table"><tr><th>رمضان</th><th>الميلادي</th><th>الإمساك</th><th>الفجر</th><th>المغرب (الإفطار)</th><th>العشاء</th><th>مدة الصيام</th></tr>
      ${days.map((d, i) => {
        if (!d.timings) return `<tr><td>${ramadanLat(i + 1)}</td><td colspan="6">غير متاح</td></tr>`;
        const [fh, fm] = d.timings.Fajr.split(':').map(Number);
        const [mh, mm] = d.timings.Maghrib.split(':').map(Number);
        const dur = (mh * 60 + mm) - (fh * 60 + fm);
        const isToday = daysBetween(now, d.date) === 0;
        return `<tr class="${isToday ? 'today' : ''}"><td>${ramadanLat(i + 1)}</td>
          <td>${new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' }).format(d.date)}</td>
          <td>${time12(d.timings.Imsak)}</td><td>${time12(d.timings.Fajr)}</td>
          <td>${time12(d.timings.Maghrib)}</td><td>${time12(d.timings.Isha)}</td>
          <td>${ramadanLat(Math.floor(dur / 60))}:${String(dur % 60).padStart(2, '0')}</td></tr>`;
      }).join('')}</table>`;
    const fastEl = el.querySelector('#fasting'); if (fastEl) fastEl.innerHTML = `<p class="muted small">علّم على الأيام التي صمتها:</p>
      <div class="grid c4">${days.map((d, i) => {
        const key = d.date.toISOString().slice(0, 10);
        return `<button class="btn ${s.ramadan.fasting[key] ? '' : 'ghost'} sm ramadan-fast-btn" data-fast="${key}">${ramadanLat(i + 1)}</button>`;
      }).join('')}</div>`;
    el.querySelectorAll('[data-fast]').forEach(b => b.onclick = async () => {
      const st = await getSettings();
      st.ramadan.fasting[b.dataset.fast] = !st.ramadan.fasting[b.dataset.fast];
      await saveSettings({ ramadan: st.ramadan });
      b.className = `btn ${st.ramadan.fasting[b.dataset.fast] ? '' : 'ghost'} sm ramadan-fast-btn`;
    });
  } catch {
    const calErr = el.querySelector('#cal'); if (calErr) calErr.innerHTML = 'تعذّر تحميل التقويم — تحقق من الاتصال.';
    const fastErr = el.querySelector('#fasting'); if (fastErr) fastErr.innerHTML = '';
  }
}
