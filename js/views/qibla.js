import { getSettings, locationOf, qiblaBearing, arNum, esc, toast } from '../core.js';

const DIRS = ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'];
export async function render(el) {
  const s = await getSettings();
  const loc = locationOf(s);
  const bearing = qiblaBearing(loc.lat, loc.lon);
  const dirName = DIRS[Math.round(bearing / 45) % 8];
  el.innerHTML = `
    <div class="page-head"><h1>🧭 اتجاه القبلة</h1><p>من ${esc(loc.label)} نحو الكعبة المشرفة</p></div>
    <section class="card center">
      <p>اتجاه القبلة: <b>${arNum(Math.round(bearing))}°</b> من الشمال — نحو <b>${dirName}</b></p>
      <div class="compass">
        <div class="dial" id="dial">
          <span class="needle">⬆️</span><span class="kaaba">🕋</span>
          <span class="dir" style="top:6px;right:50%;transform:translateX(50%)">ش</span>
          <span class="dir" style="bottom:6px;right:50%;transform:translateX(50%)">ج</span>
          <span class="dir" style="right:10px;top:50%;transform:translateY(-50%)">غ</span>
          <span class="dir" style="left:10px;top:50%;transform:translateY(-50%)">ق</span>
        </div>
      </div>
      <p id="compass-status" class="muted">البوصلة ثابتة على اتجاه القبلة. فعّل بوصلة الجهاز إن توفرت لتوجيه حي.</p>
      <button class="btn" id="enable-compass">تفعيل بوصلة الجهاز</button>
      <p class="muted small">للمعايرة: حرّك الجهاز على شكل رقم ٨ بعيدًا عن المعادن والمغناطيس. على الكمبيوتر غالبًا لا توجد بوصلة، فاستخدم الزاوية مع بوصلة هاتفك أو خريطة: القبلة ${arNum(Math.round(bearing))}° من الشمال.</p>
    </section>`;
  const dial = el.querySelector('#dial');
  // الوضع الثابت: تدوير القرص بحيث يشير السهم لاتجاه القبلة نسبة للشمال أعلى الشاشة
  dial.style.transform = `rotate(${-bearing}deg)`;
  let handler = null;
  el.querySelector('#enable-compass').onclick = async () => {
    const start = () => {
      handler = e => {
        let heading = e.webkitCompassHeading;
        if (heading == null && e.alpha != null) heading = 360 - e.alpha;
        if (heading == null) return;
        dial.style.transform = `rotate(${heading - bearing}deg)`;
        el.querySelector('#compass-status').textContent = 'وجّه أعلى الجهاز حتى تستقر الكعبة 🕋 في الأعلى — هذا اتجاه القبلة.';
      };
      window.addEventListener('deviceorientationabsolute', handler, true);
      window.addEventListener('deviceorientation', handler, true);
      el.querySelector('#compass-status').textContent = 'جارٍ قراءة البوصلة… إن لم تتحرك فجهازك لا يحتوي بوصلة.';
    };
    if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
      try { if (await DeviceOrientationEvent.requestPermission() === 'granted') start(); else toast('لم يُمنح إذن البوصلة'); }
      catch { toast('تعذّر تفعيل البوصلة'); }
    } else start();
  };
  return () => {
    if (handler) {
      window.removeEventListener('deviceorientationabsolute', handler, true);
      window.removeEventListener('deviceorientation', handler, true);
    }
  };
}
