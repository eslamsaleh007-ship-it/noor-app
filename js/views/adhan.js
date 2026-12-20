import { getSettings, saveSettings, toast, isExtension } from '../core.js';
import { ADHANS } from '../data.js';
import { player } from '../player.js';

export async function render(el) {
  const s = await getSettings();
  el.innerHTML = `
    <div class="page-head"><h1>🔊 الأذان</h1><p>اختر صوت المؤذن المفضل، وفعّل التنبيه عند دخول وقت الصلاة</p></div>
    <div class="grid c2">
      ${ADHANS.map(a => `
        <article class="card">
          <h3>🎙️ ${a.name}</h3>
          <div class="toolbar" style="margin:0">
            <button class="btn ghost sm" data-preview="${a.id}">▶ استماع</button>
            <button class="btn sm ${s.adhan === a.id ? 'gold' : ''}" data-select="${a.id}">${s.adhan === a.id ? '✓ المختار حاليًا' : 'اختيار'}</button>
          </div>
        </article>`).join('')}
    </div>
    <div style="height:1rem"></div>
    <section class="card"><h3>إعدادات الأذان والتنبيه</h3>
      <div class="setting-row"><span>تشغيل الأذان عند دخول الوقت</span>
        <span class="switch"><input type="checkbox" id="adhan-on" ${s.adhanEnabled ? 'checked' : ''}><i></i></span></div>
      <div class="setting-row"><span>إشعار عند دخول الوقت</span>
        <span class="switch"><input type="checkbox" id="notify-on" ${s.notifications.prayer ? 'checked' : ''}><i></i></span></div>
      <div class="setting-row"><span>تنبيه قبل الصلاة بـ (دقائق)</span>
        <select id="before" style="width:auto">${[0,5,10,15,20,30].map(v =>
          `<option value="${v}" ${v === s.notifyBefore ? 'selected' : ''}>${v === 0 ? 'بدون' : v}</option>`).join('')}</select></div>
      <label>مستوى صوت الأذان: <span id="vol-label">${Math.round(s.adhanVolume * 100)}٪</span></label>
      <input type="range" id="vol" min="0" max="1" step="0.05" value="${s.adhanVolume}">
      <p class="muted small">${isExtension
        ? 'يعمل الأذان في الخلفية حتى لو كانت صفحة الإضافة مغلقة، ما دام المتصفح يعمل. قد تمنع بعض أنظمة التشغيل الصوت التلقائي إذا كان الجهاز في وضع الصامت.'
        : 'فعّل الإشعار الثابت من زر الجرس فوق عشان يظهر معاد الأذان الجاي والتايمر على طول، وعند دخول الوقت يوصلك إشعار ويشتغل الأذان لو التطبيق مفتوح.'}</p>
      <p class="muted small">التسجيلات تُبث من AlAdhan CDN وتُنسب لأصحابها.</p>
    </section>`;

  el.querySelectorAll('[data-preview]').forEach(b => b.onclick = () => {
    const a = ADHANS.find(x => x.id === b.dataset.preview);
    player.playUrl(a.url, `الأذان — ${a.name}`);
    player.audio.volume = s.adhanVolume;
  });
  el.querySelectorAll('[data-select]').forEach(b => b.onclick = async () => {
    await saveSettings({ adhan: b.dataset.select });
    toast('تم اختيار المؤذن ✓'); render(el);
  });
  el.querySelector('#adhan-on').onchange = e => saveSettings({ adhanEnabled: e.target.checked });
  el.querySelector('#notify-on').onchange = async e => {
    const st = await getSettings();
    saveSettings({ notifications: { ...st.notifications, prayer: e.target.checked } });
  };
  el.querySelector('#before').onchange = e => saveSettings({ notifyBefore: +e.target.value });
  el.querySelector('#vol').oninput = e => {
    el.querySelector('#vol-label').textContent = `${Math.round(e.target.value * 100)}٪`;
    saveSettings({ adhanVolume: +e.target.value });
  };
}
