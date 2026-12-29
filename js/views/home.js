import { getSettings, gregorianString, fmtCountdown, fmtTime12, dayOfYear, arNum, esc, copyText, shareText, locationOf, nextHijriDate, daysBetween, hijriParts } from '../core.js';
import { prayerTimes, nextPrayer, ayah, hadithByNumber, HADITH_BOOKS, hadithText } from '../api.js';
import { PRAYERS, DAILY_VERSES, DAILY_DHIKR, DAILY_REMINDERS } from '../data.js';

// أيقونات SVG خط واحد موحدة (stroke 1.8) — اللون من CSS بـ currentColor
const svg = (inner, size = 28) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const ICONS = {
  quran: svg('<path d="M12 6c-1.5-1.6-3.8-2.4-7-2.4v14.8c3.2 0 5.5.8 7 2.4 1.5-1.6 3.8-2.4 7-2.4V3.6c-3.2 0-5.5.8-7 2.4z"/><path d="M12 6v14.8"/>'),
  prayer: svg('<path d="M12 3v2.2"/><path d="M12 5.2c2.6 1.7 4.2 3.6 4.2 6H7.8c0-2.4 1.6-4.3 4.2-6z"/><path d="M5 21v-9.8h14V21"/><path d="M3.5 21h17"/><path d="M10 21v-3.4a2 2 0 0 1 4 0V21"/>'),
  azkar: svg('<circle cx="12" cy="12" r="7.5" stroke-dasharray="0.1 3.4"/><circle cx="12" cy="19.5" r="1.6"/><path d="M12 21.1v1.4"/>'),
  hadith: svg('<path d="M7 4h11a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H7"/><path d="M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2"/><path d="M10 8.5h5.5M10 12h5.5M10 15.5h3.5"/>'),
  ramadan: svg('<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>'),
  qibla: svg('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
  calendar: svg('<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  // ترس حقيقي: حلقة مسننة + مركز
  settings: svg('<circle cx="12" cy="12" r="3.1"/><path d="M12 2.6l1.1 2.7 2.8-.8 1 2.8 2.9.3-.3 2.9 2.5 1.5-1.7 2.4 1.7 2.4-2.5 1.5.3 2.9-2.9.3-1 2.8-2.8-.8L12 21.4l-1.1-2.7-2.8.8-1-2.8-2.9-.3.3-2.9L2 16.4l1.7-2.4L2 11.6l2.5-1.5-.3-2.9 2.9-.3 1-2.8 2.8.8z"/>'),
  pin: svg('<path d="M12 21s-6.5-5.4-6.5-10.4a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21z"/><circle cx="12" cy="10.4" r="2.3"/>', 15),
  verse: svg('<path d="M12 6c-1.5-1.6-3.8-2.4-7-2.4v14.8c3.2 0 5.5.8 7 2.4 1.5-1.6 3.8-2.4 7-2.4V3.6c-3.2 0-5.5.8-7 2.4z"/><path d="M12 6v14.8"/>', 20),
  scroll: svg('<path d="M7 4h11a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H7"/><path d="M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2"/><path d="M10 8.5h5.5M10 12h5.5M10 15.5h3.5"/>', 20),
  beads: svg('<circle cx="12" cy="12" r="7.5" stroke-dasharray="0.1 3.4"/><circle cx="12" cy="19.5" r="1.6"/><path d="M12 21.1v1.4"/>', 20),
  lamp: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 1 3.5 10.9c-.7.5-1 1.2-1 2.1h-5c0-.9-.3-1.6-1-2.1A6 6 0 0 1 12 3z"/>', 20),
  moon: svg('<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>', 16),
};
// توحيد أرقام الشاشة الرئيسية على اللاتيني، من غير فواصل آلاف
const lat = v => String(v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,٬]/g, '');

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
  const loc = locationOf(s);
  // اسم المدينة من البيانات الموجودة: المدينة المختارة/المقربة، ولو وضع الموقع فاسمها لو متخزن
  const cityName = loc.label !== 'موقعك الحالي' ? loc.label : (s.city?.nameAr || loc.label);

  el.innerHTML = `
    <div class="home-scroll">
    <section class="hero home-hero">
      <div class="home-hero-top">
        <span class="home-salam">السلام عليكم ورحمة الله وبركاته</span>
        <span class="home-city">${ICONS.pin}${esc(cityName)}</span>
      </div>
      <div class="home-hijri">${h.day} ${esc(h.monthName)} ${h.year}هـ</div>
      <div class="home-greg">${lat(gregorianString(now))}</div>
      <div class="home-orn" aria-hidden="true"><i></i><b></b><i></i></div>
      <div id="hero-prayer"><span class="next">جارٍ تحميل مواقيت الصلاة…</span></div>
      <div class="home-strip" id="today-times"></div>
    </section>

    <nav class="quick home-quick" aria-label="أقسام نور">
      <a href="#quran"><span class="ic">${ICONS.quran}</span>القرآن</a>
      <a href="#prayer"><span class="ic">${ICONS.prayer}</span>المواقيت</a>
      <a href="#azkar"><span class="ic">${ICONS.azkar}</span>الأذكار</a>
      <a href="#hadith"><span class="ic">${ICONS.hadith}</span>الحديث</a>
      <a href="#ramadan"><span class="ic">${ICONS.ramadan}</span>رمضان</a>
      <a href="#qibla"><span class="ic">${ICONS.qibla}</span>القبلة</a>
      <a href="#calendar"><span class="ic">${ICONS.calendar}</span>المناسبات</a>
      <a href="#settings"><span class="ic">${ICONS.settings}</span>الإعدادات</a>
    </nav>

    <article class="card home-verse">
      <h3><span class="home-h-ic">${ICONS.verse}</span>آية اليوم</h3>
      <div id="daily-verse" class="quran-text">جارٍ التحميل…</div>
      <div class="toolbar home-toolbar"><span class="chip" id="verse-ref"></span><span class="spacer"></span>
      <button class="btn ghost sm" id="verse-copy">نسخ</button><button class="btn ghost sm" id="verse-share">مشاركة</button></div>
    </article>

    <div class="grid c2 home-grid">
      <article class="card home-card"><h3><span class="home-h-ic">${ICONS.scroll}</span>${new Date().getHours() < 15 ? 'حديث الصباح' : 'حديث المساء'}</h3>
        <div id="daily-hadith" class="home-hadith">جارٍ التحميل…</div>
        <div class="toolbar home-toolbar"><span class="chip">الأربعون النووية</span><span class="spacer"></span>
        <button class="btn ghost sm" id="hadith-copy">نسخ</button></div></article>
      <article class="card home-card"><h3><span class="home-h-ic">${ICONS.beads}</span>ذكر اليوم</h3>
        <p class="center home-dhikr">${dhikr}</p>
        <div class="center"><button class="counter-btn" id="dhikr-btn" aria-live="polite" aria-label="عدّاد ذكر اليوم — اضغط للعدّ، الهدف 100">0</button>
        <div class="muted small">اضغط للعدّ — الهدف 100</div></div></article>
      <article class="card home-card"><h3><span class="home-h-ic">${ICONS.lamp}</span>تذكرة اليوم</h3>
        <p class="home-reminder">${reminder}</p>
        ${h.month === 9
          ? `<p><span class="chip on">${ICONS.moon} نحن في رمضان — اليوم ${lat(arNum(h.day))}</span></p><a class="btn gold sm" href="#ramadan">مركز رمضان</a>`
          : `<p><span class="chip">${ICONS.moon} متبقي على رمضان: ${lat(arNum(ramadanDays))} يوم (تقديري)</span></p><a class="btn ghost sm" href="#ramadan">مركز رمضان</a>`}
        ${s.lastRead ? `<p class="home-continue"><a class="btn sm" href="#quran/${s.lastRead.surah}/${s.lastRead.ayah}">أكمل القراءة: ${esc(s.lastRead.surahName)} — الآية ${lat(arNum(s.lastRead.ayah))}</a></p>` : ''}
      </article>
    </div>
    </div>`;

  // عدّاد الذكر
  const dhikrKey = 'noor-dhikr-' + new Date().toDateString();
  let count = +(localStorage.getItem(dhikrKey) || 0);
  const btn = el.querySelector('#dhikr-btn');
  btn.textContent = lat(arNum(count)); if (count >= 100) btn.classList.add('done');
  btn.onclick = () => { count++; localStorage.setItem(dhikrKey, count); btn.textContent = lat(arNum(count)); if (count >= 100) btn.classList.add('done'); };

  // آية اليوم
  ayah(verseRef).then(a => {
    const dv = el.querySelector('#daily-verse'); if (!dv) return; dv.textContent = `﴿${a.text}﴾`;
    (el.querySelector('#verse-ref') || {}).textContent = `${a.surah.name} — الآية ${lat(arNum(a.numberInSurah))}`;
    const txt = `﴿${a.text}﴾ [${a.surah.name}: ${a.numberInSurah}]`;
    (el.querySelector('#verse-copy') || {}).onclick = () => copyText(txt);
    (el.querySelector('#verse-share') || {}).onclick = () => shareText('آية اليوم', txt);
  }).catch(() => { const dv = el.querySelector('#daily-verse'); if (dv) dv.textContent = 'تعذّر تحميل الآية — تحقق من الاتصال.'; });

  // حديث اليوم من الأربعين النووية
  const nawawi = HADITH_BOOKS[0];
  hadithByNumber(nawawi, (doy % 42) + 1).then(hd => {
    const t = hadithText(nawawi, hd);
    (el.querySelector('#daily-hadith') || {}).textContent = t;
    (el.querySelector('#hadith-copy') || {}).onclick = () => copyText(t);
  }).catch(() => { (el.querySelector('#daily-hadith') || {}).textContent = 'تعذّر تحميل الحديث — تحقق من الاتصال.'; });

  // المواقيت + العد التنازلي
  let timer = null;
  try {
    let data = await prayerTimes(s, now);
    const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowData = await prayerTimes(s, tomorrow).catch(() => null);
    const draw = async () => {
      const n = new Date();
      let np = nextPrayer(data.timings, n, loc.tz);
      if (np.tomorrow && tomorrowData) {
        np = { ...np, time: tomorrowData.timings.Fajr };
      }
      const name = PRAYERS.find(p => p.key === np.key).name;
      const npKey = np.key + np.at.getTime();
      if (draw._lastNpKey === npKey) {
        const c = el.querySelector('#hero-prayer .count');
        if (c) { c.textContent = fmtCountdown(np.at - n); return; }
      }
      draw._lastNpKey = npKey;
      (el.querySelector('#hero-prayer') || {}).innerHTML =
        `<div class="home-next">${np.tomorrow ? 'صلاة الفجر غدًا' : `الصلاة القادمة: ${name}`} <span class="home-next-time">${lat(fmtTime12(np.time))}</span></div>
         <div class="count">${fmtCountdown(np.at - n)}</div>
         <div class="home-count-label">متبقي على الأذان</div>`;
      (el.querySelector('#today-times') || {}).innerHTML = PRAYERS.map(p => `
        <div class="home-strip-item ${p.key === np.key && !np.tomorrow ? 'next' : ''}">
          <span class="home-strip-name">${p.name}</span><span class="home-strip-time">${lat(fmtTime12(data.timings[p.key]))}</span></div>`).join('');
    };
    draw();
    timer = setInterval(draw, 1000);
  } catch {
    (el.querySelector('#hero-prayer') || {}).innerHTML = '<span class="next">تعذّر تحميل المواقيت — تحقق من الاتصال أو غيّر المدينة من الإعدادات.</span>';
    (el.querySelector('#today-times') || {}).textContent = '';
  }
  return () => clearInterval(timer);
}
