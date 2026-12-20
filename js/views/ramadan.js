import { getSettings, saveSettings, arNum, fmtTime12, hijriParts, nextHijriDate, daysBetween, loadingHTML, toast, dayOfYear } from '../core.js';
import { prayerTimes, prayerRange } from '../api.js';
import { RAMADAN_DUAS } from '../data.js';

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
    <div class="page-head"><h1>🌙 مركز رمضان</h1><p>${inRamadan ? `اليوم ${arNum(h.day)} من رمضان ${arNum(h.year)}هـ — تقبل الله منا ومنكم` : `الشهر الهجري الحالي: ${h.monthName} ${arNum(h.year)}هـ`}</p></div>
    <section class="hero">
      ${inRamadan
        ? `<div class="hijri">رمضان مبارك 🌙</div><div>متبقي على عيد الفطر: <b>${arNum(daysBetween(now, eid))} يوم</b> (تقديري)</div>`
        : `<div class="hijri">متبقي على رمضان</div><span class="count">${arNum(daysBetween(now, start))}</span> <span class="next">يوم (تقديري حسب التقويم، وقد يختلف بثبوت الرؤية)</span>`}
      <div id="today-fast" style="margin-top:.8rem">جارٍ تحميل مواقيت اليوم…</div>
    </section>
    <div style="height:1rem"></div>
    <div class="grid c2">
      <section class="card"><h3>✅ قائمة اليوم</h3>
        ${CHECKLIST.map((c, i) => `<label class="check-item"><input type="checkbox" data-check="${i}" ${checklist.includes(i) ? 'checked' : ''}> ${c}</label>`).join('')}
        <div class="progress" style="margin-top:.6rem"><div id="check-bar" style="width:${checklist.length / CHECKLIST.length * 100}%"></div></div>
      </section>
      <section class="card"><h3>📖 ختمة القرآن</h3>
        <p>الصفحات المقروءة: <b id="khatma-n">${arNum(s.ramadan.khatmaPages)}</b> من ٦٠٤</p>
        <div class="progress"><div id="khatma-bar" style="width:${Math.min(100, s.ramadan.khatmaPages / 604 * 100)}%"></div></div>
        <div class="toolbar" style="margin-top:.8rem">
          <button class="btn sm" data-pages="1">+ صفحة</button>
          <button class="btn ghost sm" data-pages="5">+ ٥</button>
          <button class="btn ghost sm" data-pages="20">+ جزء (٢٠)</button>
          <button class="btn ghost sm" id="khatma-reset">تصفير</button>
        </div>
        <p class="muted small">لختمة في ٣٠ يومًا: ٢٠ صفحة يوميًا تقريبًا (٤ صفحات بعد كل صلاة).</p>
        <h3 style="margin-top:1.2rem">🤲 دعاء اليوم</h3>
        <p style="font-family:Amiri,serif;font-size:1.25rem;line-height:2">${RAMADAN_DUAS[dayOfYear(now) % RAMADAN_DUAS.length]}</p>
      </section>
      <section class="card"><h3>⭐ العشر الأواخر وليلة القدر</h3>
        <p class="muted small">تحرَّ ليلة القدر في الليالي الوتر من العشر الأواخر، وأكثر فيها من: «اللهم إنك عفو تحب العفو فاعفُ عني».</p>
        <div class="grid c4">${[21,22,23,24,25,26,27,28,29,30].map(d => `
          <button class="btn ${s.ramadan.lastTen[d] ? 'gold' : 'ghost'} sm" data-night="${d}">ليلة ${arNum(d)}${d % 2 ? ' ⭐' : ''}</button>`).join('')}</div>
        <p class="muted small">اضغط على الليلة عند إحيائها لتوثيق تقدمك.</p>
      </section>
      <section class="card"><h3>🌙 تتبع الصيام</h3><div id="fasting">${loadingHTML('جارٍ تحميل تقويم رمضان…')}</div></section>
    </div>
    <div style="height:1rem"></div>
    <section class="card"><h3>🗓️ تقويم رمضان ${arNum(inRamadan ? h.year : h.year + (h.month > 9 ? 1 : 0))}هـ</h3>
      <div class="table-wrap" id="cal">${loadingHTML('جارٍ حساب المواقيت…')}</div>
      <p class="muted small">المواقيت حسب مدينتك وطريقة الحساب المختارة. التواريخ تقديرية وقد تختلف يومًا بثبوت رؤية الهلال.</p></section>`;

  // مواقيت اليوم: سحور/إفطار/مدة الصيام
  prayerTimes(s).then(d => {
    const [fh, fm] = d.timings.Fajr.split(':').map(Number);
    const [mh, mm] = d.timings.Maghrib.split(':').map(Number);
    const dur = (mh * 60 + mm) - (fh * 60 + fm);
    const tf = el.querySelector('#today-fast'); if (tf) tf.innerHTML =
      `الإمساك: <b>${fmtTime12(d.timings.Imsak)}</b> — الفجر: <b>${fmtTime12(d.timings.Fajr)}</b> — الإفطار (المغرب): <b>${fmtTime12(d.timings.Maghrib)}</b> — مدة الصيام: <b>${arNum(Math.floor(dur / 60))} ساعة و${arNum(dur % 60)} دقيقة</b>`;
  }).catch(() => { el.querySelector('#today-fast').textContent = 'تعذّر تحميل مواقيت اليوم.'; });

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
    el.querySelector('#khatma-n').textContent = arNum(n);
    el.querySelector('#khatma-bar').style.width = `${Math.min(100, n / 604 * 100)}%`;
  };
  el.querySelectorAll('[data-pages]').forEach(b => b.onclick = async () => {
    const st = await getSettings();
    st.ramadan.khatmaPages = Math.min(604, st.ramadan.khatmaPages + +b.dataset.pages);
    await saveSettings({ ramadan: st.ramadan }); drawKhatma(st.ramadan.khatmaPages);
    if (st.ramadan.khatmaPages >= 604) toast('🎉 أتممت الختمة، تقبل الله!');
  });
  el.querySelector('#khatma-reset').onclick = async () => {
    const st = await getSettings(); st.ramadan.khatmaPages = 0;
    await saveSettings({ ramadan: st.ramadan }); drawKhatma(0);
  };
  // العشر الأواخر
  el.querySelectorAll('[data-night]').forEach(b => b.onclick = async () => {
    const st = await getSettings();
    const d = b.dataset.night;
    st.ramadan.lastTen[d] = !st.ramadan.lastTen[d];
    await saveSettings({ ramadan: st.ramadan });
    b.className = `btn ${st.ramadan.lastTen[d] ? 'gold' : 'ghost'} sm`;
  });

  // تقويم رمضان + تتبع الصيام
  try {
    const days = await prayerRange(s, start, 30);
    const calEl = el.querySelector('#cal'); if (calEl) calEl.innerHTML = `<table><tr><th>رمضان</th><th>الميلادي</th><th>الإمساك</th><th>الفجر</th><th>المغرب (الإفطار)</th><th>العشاء</th><th>مدة الصيام</th></tr>
      ${days.map((d, i) => {
        if (!d.timings) return `<tr><td>${arNum(i + 1)}</td><td colspan="6">غير متاح</td></tr>`;
        const [fh, fm] = d.timings.Fajr.split(':').map(Number);
        const [mh, mm] = d.timings.Maghrib.split(':').map(Number);
        const dur = (mh * 60 + mm) - (fh * 60 + fm);
        const isToday = daysBetween(now, d.date) === 0;
        return `<tr class="${isToday ? 'today' : ''}"><td>${arNum(i + 1)}</td>
          <td>${new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short' }).format(d.date)}</td>
          <td>${fmtTime12(d.timings.Imsak)}</td><td>${fmtTime12(d.timings.Fajr)}</td>
          <td>${fmtTime12(d.timings.Maghrib)}</td><td>${fmtTime12(d.timings.Isha)}</td>
          <td>${arNum(Math.floor(dur / 60))}:${String(dur % 60).padStart(2, '0')}</td></tr>`;
      }).join('')}</table>`;
    const fastEl = el.querySelector('#fasting'); if (fastEl) fastEl.innerHTML = `<p class="muted small">علّم على الأيام التي صمتها:</p>
      <div class="grid c4">${days.map((d, i) => {
        const key = d.date.toISOString().slice(0, 10);
        return `<button class="btn ${s.ramadan.fasting[key] ? '' : 'ghost'} sm" data-fast="${key}">${arNum(i + 1)}</button>`;
      }).join('')}</div>`;
    el.querySelectorAll('[data-fast]').forEach(b => b.onclick = async () => {
      const st = await getSettings();
      st.ramadan.fasting[b.dataset.fast] = !st.ramadan.fasting[b.dataset.fast];
      await saveSettings({ ramadan: st.ramadan });
      b.className = `btn ${st.ramadan.fasting[b.dataset.fast] ? '' : 'ghost'} sm`;
    });
  } catch {
    const calErr = el.querySelector('#cal'); if (calErr) calErr.innerHTML = 'تعذّر تحميل التقويم — تحقق من الاتصال.';
    const fastErr = el.querySelector('#fasting'); if (fastErr) fastErr.innerHTML = '';
  }
}
