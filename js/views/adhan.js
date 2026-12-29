import { getSettings, saveSettings, toast, isExtension, icon } from '../core.js';
import { ADHANS } from '../data.js';
import { player } from '../player.js';

const adhanNum = n => String(n).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

export async function render(el) {
  const s = await getSettings();
  el.innerHTML = `
    <div class="page-head adhan-head"><h1><span class="page-ic">${icon('volume')}</span>الأذان</h1><p>اختر صوت المؤذن المفضل، وفعّل التنبيه عند دخول وقت الصلاة</p></div>
    <div class="grid c2 adhan-grid">
      ${ADHANS.map(a => `
        <article class="card adhan-card">
          <h3 class="adhan-name"><span class="adhan-name-ic">${icon('mic', 20)}</span>${a.name}</h3>
          <div class="toolbar adhan-actions">
            <button class="btn ghost sm adhan-preview" data-preview="${a.id}">${icon('play', 16)} استماع</button>
            <button class="btn sm adhan-select ${s.adhan === a.id ? 'gold' : ''}" data-select="${a.id}">${s.adhan === a.id ? `${icon('check', 16)} المختار حاليًا` : 'اختيار'}</button>
          </div>
        </article>`).join('')}
    </div>
    <div class="adhan-spacer"></div>
    <section class="card adhan-settings"><h3 class="adhan-sec-title"><span class="adhan-sec-ic">${icon('bell', 20)}</span>إعدادات الأذان والتنبيه</h3>
      <div class="setting-row adhan-row"><span class="adhan-row-label">تشغيل الأذان عند دخول الوقت</span>
        <span class="switch"><input type="checkbox" id="adhan-on" ${s.adhanEnabled ? 'checked' : ''}><i></i></span></div>
      <div class="setting-row adhan-row"><span class="adhan-row-label">إشعار عند دخول الوقت</span>
        <span class="switch"><input type="checkbox" id="notify-on" ${s.notifications.prayer ? 'checked' : ''}><i></i></span></div>
      <div class="setting-row adhan-row"><span class="adhan-row-label">تنبيه قبل الصلاة بـ (دقائق)</span>
        <select class="adhan-before" id="before">${[0,5,10,15,20,30].map(v =>
          `<option value="${v}" ${v === s.notifyBefore ? 'selected' : ''}>${v === 0 ? 'بدون' : adhanNum(v)}</option>`).join('')}</select></div>
      <label class="adhan-label">مستوى صوت الأذان: <span id="vol-label">${adhanNum(Math.round(s.adhanVolume * 100))}%</span></label>
      <input class="adhan-range" type="range" id="vol" min="0" max="1" step="0.05" value="${s.adhanVolume}">
      <p class="muted small adhan-note">${isExtension
        ? 'يعمل الأذان في الخلفية حتى لو كانت صفحة الإضافة مغلقة، ما دام المتصفح يعمل. قد تمنع بعض أنظمة التشغيل الصوت التلقائي إذا كان الجهاز في وضع الصامت.'
        : 'فعّل الإشعار الثابت من زر الجرس فوق عشان يظهر معاد الأذان الجاي والتايمر على طول، وعند دخول الوقت يوصلك إشعار ويشتغل الأذان لو التطبيق مفتوح.'}</p>
      <p class="muted small adhan-credit">التسجيلات تُبث من AlAdhan CDN وتُنسب لأصحابها.</p>
    </section>`;

  el.querySelectorAll('[data-preview]').forEach(b => b.onclick = () => {
    const a = ADHANS.find(x => x.id === b.dataset.preview);
    player.playUrl(a.url, `الأذان — ${a.name}`, { preview: true });
    player.audio.volume = s.adhanVolume;
  });
  el.querySelectorAll('[data-select]').forEach(b => b.onclick = async () => {
    await saveSettings({ adhan: b.dataset.select });
    toast('تم اختيار المؤذن'); render(el);
  });
  (el.querySelector('#adhan-on') || {}).onchange = e => saveSettings({ adhanEnabled: e.target.checked });
  (el.querySelector('#notify-on') || {}).onchange = async e => {
    const st = await getSettings();
    saveSettings({ notifications: { ...st.notifications, prayer: e.target.checked } });
  };
  (el.querySelector('#before') || {}).onchange = e => saveSettings({ notifyBefore: +e.target.value });
  (el.querySelector('#vol') || {}).oninput = e => {
    (el.querySelector('#vol-label') || {}).textContent = `${adhanNum(Math.round(e.target.value * 100))}%`;
    saveSettings({ adhanVolume: +e.target.value });
  };
}
