import { getSettings, hijriString, hijriParts, nextHijriDate, daysBetween, arNum } from '../core.js';
import { OCCASIONS } from '../data.js';

export async function render(el) {
  const s = await getSettings();
  const now = new Date();
  const h = hijriParts(now, s.hijriAdjustment);
  const upcoming = OCCASIONS.map(o => {
    const date = nextHijriDate(o.month, o.day, now, s.hijriAdjustment);
    return { ...o, date, days: daysBetween(now, date) };
  }).sort((a, b) => a.days - b.days);
  // الأيام البيض القادمة
  const whiteDays = [13, 14, 15].map(d => {
    let date = nextHijriDate(h.month, d, now, s.hijriAdjustment);
    if (!date || daysBetween(now, date) > 35) date = nextHijriDate(h.month % 12 + 1, d, now, s.hijriAdjustment);
    return { day: d, date };
  }).filter(x => x.date);

  el.innerHTML = `
    <div class="page-head"><h1>🗓️ التقويم والمناسبات الإسلامية</h1>
    <p>اليوم: ${hijriString(now, s.hijriAdjustment)} — ${new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now)}</p></div>
    <section class="hero">
      <div class="hijri">${upcoming[0].icon} ${upcoming[0].name}</div>
      <div>بعد ${arNum(upcoming[0].days)} يوم — ${new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(upcoming[0].date)} (تقديري)</div>
    </section>
    <div style="height:1rem"></div>
    <div class="grid c3">${upcoming.map(o => `
      <article class="card center">
        <div style="font-size:2rem">${o.icon}</div><h3>${o.name}</h3>
        <p class="muted">${arNum(o.day)} / ${arNum(o.month)} هـ<br>
        ${new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }).format(o.date)}</p>
        <span class="chip ${o.days === 0 ? 'on' : ''}">${o.days === 0 ? 'اليوم 🎉' : `بعد ${arNum(o.days)} يوم`}</span>
      </article>`).join('')}
    </div>
    <div style="height:1rem"></div>
    <section class="card"><h3>🌕 الأيام البيض (صيام ١٣ و١٤ و١٥ من كل شهر هجري)</h3>
      <div class="toolbar">${whiteDays.map(w => `<span class="chip">${arNum(w.day)} ${h.monthName}: ${new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'short' }).format(w.date)}</span>`).join('')}</div>
      <p class="muted small">قال ﷺ: «صيام ثلاثة أيام من كل شهر صيام الدهر كله» (متفق عليه).</p>
    </section>
    <p class="muted small">⚠️ التواريخ الهجرية هنا تقديرية وفق تقويم أم القرى، وقد تختلف يومًا واحدًا حسب ثبوت رؤية الهلال في بلدك. يمكنك ضبط الفرق من الإعدادات (تعديل التاريخ الهجري).</p>`;
}
