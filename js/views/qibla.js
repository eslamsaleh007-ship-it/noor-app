import { getSettings, locationOf, qiblaBearing, esc, toast, icon } from '../core.js';

const qiblaNum = n => String(n).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const DIRS = ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'];
export async function render(el) {
  const s = await getSettings();
  const loc = locationOf(s);
  const bearing = qiblaBearing(loc.lat, loc.lon);
  const dirName = DIRS[Math.round(bearing / 45) % 8];
  el.innerHTML = `
    <div class="page-head qibla-head"><h1><span class="page-ic">${icon('qibla')}</span>اتجاه القبلة</h1><p>من ${esc(loc.label)} نحو الكعبة المشرفة</p></div>
    <section class="card center qibla-card">
      <p class="qibla-bearing">اتجاه القبلة: <b>${qiblaNum(Math.round(bearing))}°</b> من الشمال — نحو <b>${dirName}</b></p>
      <div class="compass qibla-compass">
        <div class="dial qibla-dial" id="dial">
          <span class="needle qibla-needle" aria-hidden="true"></span><span class="kaaba qibla-kaaba">${icon('kaaba', 30)}</span>
          <span class="dir qibla-dir qibla-dir-n">ش</span>
          <span class="dir qibla-dir qibla-dir-s">ج</span>
          <span class="dir qibla-dir qibla-dir-w">غ</span>
          <span class="dir qibla-dir qibla-dir-e">ق</span>
        </div>
      </div>
      <p id="compass-status" class="muted qibla-status">البوصلة ثابتة على اتجاه القبلة. فعّل بوصلة الجهاز إن توفرت لتوجيه حي.</p>
      <button class="btn qibla-enable" id="enable-compass">${icon('qibla', 18)} تفعيل بوصلة الجهاز</button>
      <p class="muted small qibla-note">للمعايرة: حرّك الجهاز على شكل رقم 8 بعيدًا عن المعادن والمغناطيس. على الكمبيوتر غالبًا لا توجد بوصلة، فاستخدم الزاوية مع بوصلة هاتفك أو خريطة: القبلة ${qiblaNum(Math.round(bearing))}° من الشمال.</p>
    </section>`;
  const dial = el.querySelector('#dial');
  // الوضع الثابت: تدوير القرص بحيث يشير السهم لاتجاه القبلة نسبة للشمال أعلى الشاشة
  dial.style.transform = `rotate(${-bearing}deg)`;
  let handler = null;
  (el.querySelector('#enable-compass') || {}).onclick = async () => {
    const start = () => {
      handler = e => {
        let heading = e.webkitCompassHeading;
        if (heading == null && e.alpha != null) heading = 360 - e.alpha;
        if (heading == null) return;
        dial.style.transform = `rotate(${heading - bearing}deg)`;
        (el.querySelector('#compass-status') || {}).textContent = 'وجّه أعلى الجهاز حتى تستقر الكعبة في الأعلى — هذا اتجاه القبلة.';
      };
      window.addEventListener('deviceorientationabsolute', handler, true);
      window.addEventListener('deviceorientation', handler, true);
      (el.querySelector('#compass-status') || {}).textContent = 'جارٍ قراءة البوصلة… إن لم تتحرك فجهازك لا يحتوي بوصلة.';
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
