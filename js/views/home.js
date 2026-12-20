import { getSettings, hijriString, gregorianString, fmtCountdown, fmtTime12, dayOfYear, arNum, esc, copyText, shareText, locationOf, nextHijriDate, daysBetween, hijriParts } from '../core.js';
import { prayerTimes, nextPrayer, ayah, hadithByNumber, HADITH_BOOKS, hadithText } from '../api.js';
import { PRAYERS, DAILY_VERSES, DAILY_DHIKR, DAILY_REMINDERS } from '../data.js';

export async function render(el) {
  const s = await getSettings();
  const now = new Date();
  const doy = dayOfYear(now);
  const verseRef = DAILY_VERSES[doy % DAILY_VERSES.length];
  const dhikr = DAILY_DHIKR[doy % DAILY_DHIKR.length];
  const reminder = DAILY_REMINDERS[doy % DAILY_REMINDERS.length];
  const h = hijriParts(now, s.hijriAdjustment);
  const ramadanDate = h.month === 9 ? null : nextHijriDate(9, 1, now, s.hijriAdjustment);
  const ramadanDays = ramadanDate ? daysBetween(now, ramadanDate) : 0;

  el.innerHTML = `
    <section class="hero">
      <div class="next">السلام عليكم ورحمة الله وبركاته 🌙</div><div class="hijri">${hijriString(now, s.hijriAdjustment)}</div>
      <div>${gregorianString(now)} — ${esc(locationOf(s).label)}</div>
      <div style="margin-top:1rem" id="hero-prayer"><span class="next">جارٍ تحميل مواقيت الصلاة…</span></div>
    </section>
    <div style="height:1rem"></div>
    <nav class="quick">
      <a href="#quran"><span class="ic">📖</span>القرآن</a>
      <a href="#prayer"><span class="ic">🕌</span>المواقيت</a>
      <a href="#azkar"><span class="ic">📿</span>الأذكار</a>
      <a href="#hadith"><span class="ic">📜</span>الحديث</a>
      <a href="#ramadan"><span class="ic">🌙</span>رمضان</a>
      <a href="#qibla"><span class="ic">🧭</span>القبلة</a>
      <a href="#calendar"><span class="ic">🗓️</span>المناسبات</a>
      <a href="#settings"><span class="ic">⚙️</span>الإعدادات</a>
    </nav>
    <div style="height:1rem"></div>
    <div class="grid c2">
      <article class="card"><h3>📖 آية اليوم</h3><div id="daily-verse" class="quran-text" style="font-size:1.35rem">جارٍ التحميل…</div>
        <div class="toolbar" style="margin:.6rem 0 0"><span class="chip" id="verse-ref"></span><span class="spacer"></span>
        <button class="btn ghost sm" id="verse-copy">نسخ</button><button class="btn ghost sm" id="verse-share">مشاركة</button></div></article>
      <article class="card"><h3>📜 ${new Date().getHours() < 15 ? 'حديث الصباح' : 'حديث المساء'}</h3><div id="daily-hadith" style="font-family:Amiri,serif;font-size:1.15rem;line-height:2">جارٍ التحميل…</div>
        <div class="toolbar" style="margin:.6rem 0 0"><span class="chip">الأربعون النووية</span><span class="spacer"></span>
        <button class="btn ghost sm" id="hadith-copy">نسخ</button></div></article>
      <article class="card"><h3>📿 ذكر اليوم</h3>
        <p class="center" style="font-family:Amiri,serif;font-size:1.6rem;margin:.4rem 0">${dhikr}</p>
        <div class="center"><button class="counter-btn" id="dhikr-btn">٠</button>
        <div class="muted small">اضغط للعدّ — الهدف ١٠٠</div></div></article>
      <article class="card"><h3>💡 تذكرة اليوم</h3><p style="font-size:1.1rem">${reminder}</p>
        ${h.month === 9
          ? `<p><span class="chip on">🌙 نحن في رمضان — اليوم ${arNum(h.day)}</span></p><a class="btn gold sm" href="#ramadan">مركز رمضان</a>`
          : `<p><span class="chip">🌙 متبقي على رمضان: ${arNum(ramadanDays)} يوم (تقديري)</span></p><a class="btn ghost sm" href="#ramadan">مركز رمضان</a>`}
        ${s.lastRead ? `<p style="margin-top:.8rem"><a class="btn sm" href="#quran/${s.lastRead.surah}/${s.lastRead.ayah}">📖 أكمل القراءة: ${esc(s.lastRead.surahName)} — الآية ${arNum(s.lastRead.ayah)}</a></p>` : ''}
      </article>
    </div>
    <div style="height:1rem"></div>
    <section class="card"><h3>🕌 مواقيت اليوم</h3><div id="today-times">جارٍ التحميل…</div></section>`;

  // عدّاد الذكر
  let count = 0;
  const btn = el.querySelector('#dhikr-btn');
  btn.onclick = () => { count++; btn.textContent = arNum(count); if (count >= 100) btn.classList.add('done'); };

  // آية اليوم
  ayah(verseRef).then(a => {
    el.querySelector('#daily-verse').textContent = `﴿${a.text}﴾`;
    el.querySelector('#verse-ref').textContent = `${a.surah.name} — الآية ${arNum(a.numberInSurah)}`;
    const txt = `﴿${a.text}﴾ [${a.surah.name}: ${a.numberInSurah}]`;
    el.querySelector('#verse-copy').onclick = () => copyText(txt);
    el.querySelector('#verse-share').onclick = () => shareText('آية اليوم', txt);
  }).catch(() => { el.querySelector('#daily-verse').textContent = 'تعذّر تحميل الآية — تحقق من الاتصال.'; });

  // حديث اليوم من الأربعين النووية
  const nawawi = HADITH_BOOKS[0];
  hadithByNumber(nawawi, (doy % 42) + 1).then(hd => {
    const t = hadithText(nawawi, hd);
    el.querySelector('#daily-hadith').textContent = t;
    el.querySelector('#hadith-copy').onclick = () => copyText(t);
  }).catch(() => { el.querySelector('#daily-hadith').textContent = 'تعذّر تحميل الحديث — تحقق من الاتصال.'; });

  // المواقيت + العد التنازلي
  let timer = null;
  try {
    let data = await prayerTimes(s, now);
    const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowData = await prayerTimes(s, tomorrow).catch(() => null);
    const draw = async () => {
      const n = new Date();
      let np = nextPrayer(data.timings, n);
      if (np.tomorrow && tomorrowData) {
        const [fh, fm] = tomorrowData.timings.Fajr.split(':').map(Number);
        const at = new Date(n); at.setDate(at.getDate() + 1); at.setHours(fh, fm, 0, 0);
        np = { ...np, time: tomorrowData.timings.Fajr, at };
      }
      if (np.tomorrow && n.getHours() < 12) { /* بعد منتصف الليل: مواقيت اليوم الجديد */ }
      const name = PRAYERS.find(p => p.key === np.key).name;
      el.querySelector('#hero-prayer').innerHTML =
        `<span class="next">${np.tomorrow ? 'صلاة الفجر غدًا' : `الصلاة القادمة: ${name}`} — ${fmtTime12(np.time)}</span><br>
         <span class="count">${fmtCountdown(np.at - n)}</span>`;
      el.querySelector('#today-times').innerHTML = PRAYERS.map(p => `
        <div class="prayer-row ${p.key === np.key && !np.tomorrow ? 'next' : ''}">
          <span>${p.icon} ${p.name}</span><span class="t">${fmtTime12(data.timings[p.key])}</span></div>`).join('');
    };
    draw();
    timer = setInterval(draw, 1000);
  } catch {
    el.querySelector('#hero-prayer').innerHTML = '<span class="next">⚠️ تعذّر تحميل المواقيت — تحقق من الاتصال أو غيّر المدينة من الإعدادات.</span>';
    el.querySelector('#today-times').textContent = 'غير متاح حاليًا.';
  }
  return () => clearInterval(timer);
}
