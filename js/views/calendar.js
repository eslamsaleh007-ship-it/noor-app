import { getSettings, hijriString, hijriParts, nextHijriDate, daysBetween, icon } from '../core.js';
import { OCCASIONS } from '../data.js';

const calNum = n => String(n).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const fmt = (d, opts) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', opts).format(d);
// أيقونات المناسبات جاية من الداتا إيموجي — خريطة محلية لاسم أيقونة SVG من غير تغيير الداتا
const OCC_ICON = { '🌙': 'moon', '🕌': 'prayer', '✨': 'sparkle', '🌌': 'star', '🌕': 'moon', '⭐': 'star', '🎉': 'gift', '🕋': 'kaaba', '🤲': 'hands', '🐑': 'gift' };
const occIcon = (o, size) => icon(OCC_ICON[o?.icon] || 'calendar', size);

export async function render(el) {
  const s = await getSettings();
  const now = new Date();
  const h = hijriParts(now, s.hijriAdjustment);
  const upcoming = OCCASIONS.map(o => {
    const date = nextHijriDate(o.month, o.day, now, s.hijriAdjustment);
    return { ...o, date, days: date ? daysBetween(now, date) : null };
  }).filter(o => o.date).sort((a, b) => a.days - b.days);
  // الأيام البيض القادمة
  const whiteDays = [13, 14, 15].map(d => {
    let date = nextHijriDate(h.month, d, now, s.hijriAdjustment);
    if (!date || daysBetween(now, date) > 35) date = nextHijriDate(h.month % 12 + 1, d, now, s.hijriAdjustment);
    return { day: d, date };
  }).filter(x => x.date);

  el.innerHTML = `
    <div class="page-head cal-head"><h1><span class="page-ic">${icon('calendar')}</span>التقويم والمناسبات الإسلامية</h1>
    <p>اليوم: ${calNum(hijriString(now, s.hijriAdjustment))} — ${fmt(now, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
    <section class="hero cal-hero">
      <div class="hijri cal-hero-name">${upcoming[0] ? `<span class="cal-hero-ic">${occIcon(upcoming[0], 26)}</span>` : ''}${upcoming[0]?.name || 'لا مناسبة قادمة'}</div>
      <div class="cal-hero-meta">${upcoming[0] ? `بعد ${calNum(upcoming[0].days)} يوم — ${fmt(upcoming[0].date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} (تقديري)` : ''}</div>
    </section>
    <div class="cal-spacer"></div>
    <div class="grid c3 cal-grid">${upcoming.map(o => `
      <article class="card center cal-card">
        <div class="cal-card-ic">${occIcon(o, 34)}</div><h3 class="cal-card-name">${o.name}</h3>
        <p class="muted cal-card-date">${calNum(o.day)} / ${calNum(o.month)} هـ<br>
        ${fmt(o.date, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <span class="chip cal-chip ${o.days === 0 ? 'on' : ''}">${o.days === 0 ? `${icon('gift', 15)} اليوم` : `بعد ${calNum(o.days)} يوم`}</span>
      </article>`).join('')}
    </div>
    <div class="cal-spacer"></div>
    <section class="card cal-white"><h3 class="cal-sec-title"><span class="cal-sec-ic">${icon('moon', 20)}</span>الأيام البيض (صيام 13 و14 و15 من كل شهر هجري)</h3>
      <div class="toolbar cal-white-days">${whiteDays.map(w => `<span class="chip cal-chip">${calNum(w.day)} ${h.monthName}: ${fmt(w.date, { weekday: 'long', day: 'numeric', month: 'short' })}</span>`).join('')}</div>
      <p class="muted small cal-white-hadith">قال ﷺ: «صيام ثلاثة أيام من كل شهر صيام الدهر كله» (متفق عليه).</p>
    </section>
    <p class="muted small cal-note"><span class="cal-note-ic">${icon('warn', 16)}</span>التواريخ الهجرية هنا تقديرية وفق تقويم أم القرى، وقد تختلف يومًا واحدًا حسب ثبوت رؤية الهلال في بلدك. يمكنك ضبط الفرق من الإعدادات (تعديل التاريخ الهجري).</p>`;
}
