import { getSettings, saveSettings, esc, arNum, copyText, toast, icon } from '../core.js';
import { AZKAR, AZKAR_CATEGORIES, TASBEEH_LIST } from '../azkar-data.js';

// أيقونات التصنيفات SVG بدل إيموجي الداتا (الداتا نفسها من غير تغيير)
const CAT_ICONS = {
  morning: 'sunrise', evening: 'sunset', afterPrayer: 'prayer', sleep: 'moon',
  wake: 'clock', daily: 'azkar', travel: 'plane', food: 'food',
  protection: 'shield', general: 'hands', fav: 'star',
};

// ترتيب العرض بس: من الأصغر تكرارًا للأكبر، والـ100 في الآخر خالص للختم بيها.
// الداتا نفسها ما بتتلمسش، و_i هو موضع الذكر الأصلي عشان مفاتيح المفضلة
// المحفوظة عند المستخدم تفضل بتشاور على نفس الذكر. الترتيب ثابت (stable)
// فاللي عددهم واحد بيضلوا بترتيبهم الأصلي.
const byCountAsc = list => list
  .map((a, i) => ({ ...a, _i: a._i ?? i, _pos: i }))
  .sort((x, y) => (x.count - y.count) || (x._pos - y._pos));

export async function render(el, params = []) {
  const s = await getSettings();
  const cat = AZKAR[params[0]] ? params[0] : (new Date().getHours() < 15 ? 'morning' : 'evening');
  const items = AZKAR[cat];
  const favs = new Set(s.azkarFavorites);

  el.innerHTML = `
    <div class="page-head"><h1><span class="home-h-ic">${icon('azkar', 22)}</span>الأذكار والأدعية</h1><p>أذكار موثقة من حصن المسلم وكتب السنة مع المصدر وعدد التكرار</p></div>
    <div class="azkar-cats" id="azkar-cats">${AZKAR_CATEGORIES.map(c =>
      `<button class="azkar-cat ${c.id === cat ? 'on' : ''}" data-cat="${c.id}"><span class="azkar-cat-ic">${icon(CAT_ICONS[c.id] || 'azkar', 22)}</span><span>${c.name}</span></button>`).join('')}
      <button class="azkar-cat ${params[0] === 'fav' ? 'on' : ''}" data-cat="fav"><span class="azkar-cat-ic">${icon('star', 22)}</span><span>المفضلة</span></button></div>
    <section class="card tasbeeh-card" id="tasbeeh-card"><h3><span class="home-h-ic">${icon('azkar', 20)}</span>المسبحة الإلكترونية</h3>
      <div class="tasbeeh-choices">${TASBEEH_LIST.map(t =>
        `<button class="tasbeeh-choice ${s.tasbeeh.dhikr === t ? 'on' : ''}" data-tasbeeh="${esc(t)}">${t}</button>`).join('')}</div>
      <div class="tasbeeh-wrap">
        <div class="tasbeeh-name" id="tasbeeh-name">${esc(s.tasbeeh.dhikr)}</div>
        <button class="counter-btn" id="tasbeeh-btn" aria-live="polite" aria-label="عدّاد التسبيح — اضغط للعدّ">${arNum(s.tasbeeh.count)}</button>
        <div class="tasbeeh-meta muted small">المجموع الكلي: <span id="tasbeeh-total">${arNum(s.tasbeeh.total)}</span>
          — <button class="btn ghost sm" id="tasbeeh-reset">تصفير العدّاد</button></div>
      </div></section>
    <div class="azkar-back" id="azkar-back" style="display:none">
      <button class="btn ghost sm" id="azkar-back-btn">→ كل التصنيفات</button>
      <h2 class="azkar-cat-title" id="azkar-cat-title"></h2>
    </div>
    <div id="azkar-list"></div>`;

  // المسبحة
  let tasbeeh = { ...s.tasbeeh };
  const tBtn = el.querySelector('#tasbeeh-btn');
  const persistTasbeeh = () => saveSettings({ tasbeeh });
  tBtn.onclick = () => {
    tasbeeh.count++; tasbeeh.total++;
    tBtn.textContent = arNum(tasbeeh.count);
    (el.querySelector('#tasbeeh-total') || {}).textContent = arNum(tasbeeh.total);
    if (navigator.vibrate) navigator.vibrate(tasbeeh.count % 33 === 0 ? 70 : 12);
    persistTasbeeh();
  };
  (el.querySelector('#tasbeeh-reset') || {}).onclick = () => { tasbeeh.count = 0; tBtn.textContent = '٠'; persistTasbeeh(); };
  el.querySelectorAll('[data-tasbeeh]').forEach(b => b.onclick = () => {
    tasbeeh = { ...tasbeeh, dhikr: b.dataset.tasbeeh, count: 0 };
    (el.querySelector('#tasbeeh-name') || {}).textContent = tasbeeh.dhikr;
    tBtn.textContent = '٠';
    el.querySelectorAll('[data-tasbeeh]').forEach(x => x.classList.toggle('on', x === b));
    persistTasbeeh();
  });

  // قائمة الأذكار
  const listEl = el.querySelector('#azkar-list');
  const draw = (list, catId) => {
    listEl.innerHTML = list.length ? list.map((a, i) => `
      <article class="card dhikr-card azkar-card">
        <div class="dhikr-text">${esc(a.text)}</div>
        ${a.virtue ? `<div class="azkar-virtue muted small">${icon('sparkle', 14)}<span>${esc(a.virtue)}</span></div>` : ''}
        <div class="toolbar azkar-card-bar">
          <span class="chip">المصدر: ${esc(a.source)}</span>
          <span class="chip">التكرار: ${arNum(a.count)}</span>
          <span class="spacer"></span>
          <button class="btn ghost sm" data-copy="${i}">نسخ</button>
          <button class="btn ghost sm azkar-fav ${favs.has(a._cat ? `${a._cat}:${a._i}` : `${catId}:${a._i ?? i}`) ? 'fav-on' : ''}" data-fav="${catId}:${a._i ?? i}">${icon('star', 16)} مفضلة</button>
        </div>
        <div class="center"><button class="counter-btn" data-count="${i}" data-target="${a.count}" aria-live="polite" aria-label="عدّاد الذكر — المتبقي ${arNum(a.count)} من ${arNum(a.count)}">${arNum(a.count)}</button>
        <div class="progress azkar-progress"><div data-bar="${i}" style="width:0%"></div></div></div>
      </article>`).join('')
      : '<div class="state">لا عناصر هنا بعد.</div>';
    listEl.querySelectorAll('[data-count]').forEach(btn => {
      let left = +btn.dataset.target;
      btn.onclick = () => {
        if (left > 0) left--;
        if (left === 0) btn.innerHTML = icon('check', 30); else btn.textContent = arNum(left);
        btn.setAttribute('aria-label', left === 0 ? 'اكتمل الذكر' : `عدّاد الذكر — المتبقي ${arNum(left)} من ${arNum(+btn.dataset.target)}`);
        btn.classList.toggle('done', left === 0);
        const bar = listEl.querySelector(`[data-bar="${btn.dataset.count}"]`);
        if (bar) bar.style.width = `${(1 - left / +btn.dataset.target) * 100}%`;
        if (left === 0 && navigator.vibrate) navigator.vibrate(50);
      };
    });
    listEl.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => copyText(list[+b.dataset.copy].text));
    listEl.querySelectorAll('[data-fav]').forEach(b => b.onclick = async () => {
      const st = await getSettings();
      const key = b.dataset.fav;
      const set = new Set(st.azkarFavorites);
      set.has(key) ? set.delete(key) : set.add(key);
      await saveSettings({ azkarFavorites: [...set] });
      toast(set.has(key) ? 'أُضيف للمفضلة' : 'أُزيل من المفضلة');
      favs.has(key) ? favs.delete(key) : favs.add(key);
      b.classList.toggle('fav-on', favs.has(key));
      b.innerHTML = `${icon('star', 16)} مفضلة`;
    });
  };

  const showCat = async catId => {
    // صفحة خاصة بالتصنيف لوحده
    el.querySelector('#tasbeeh-card').style.display = 'none';
    el.querySelector('#azkar-cats').style.display = 'none';
    const back = el.querySelector('#azkar-back');
    back.style.display = '';
    const catMeta = AZKAR_CATEGORIES.find(c => c.id === catId);
    (el.querySelector('#azkar-cat-title') || {}).innerHTML =
      catId === 'fav'
        ? `${icon('star', 22)}<span>المفضلة</span>`
        : `${icon(CAT_ICONS[catId] || 'azkar', 22)}<span>${esc(catMeta.name)}</span>`;
    window.scrollTo(0, 0);
    try { history.replaceState(null, '', `#azkar/${catId}`); } catch {}
    if (catId === 'fav') {
      const st = await getSettings();
      const favItems = st.azkarFavorites.map(key => {
        const [c, i] = key.split(':');
        return AZKAR[c]?.[+i] ? { ...AZKAR[c][+i], _cat: c, _i: +i } : null;
      }).filter(Boolean);
      if (!favItems.length) listEl.innerHTML = '<div class="state">لا أذكار مفضلة بعد — اضغط زر المفضلة على أي ذكر لإضافته.</div>';
      else {
        const sorted = byCountAsc(favItems);
        draw(sorted, 'fav');
        listEl.querySelectorAll('[data-fav]').forEach((b, idx) => b.dataset.fav = `${sorted[idx]._cat}:${sorted[idx]._i}`);
      }
    } else draw(byCountAsc(AZKAR[catId]), catId);
  };
  el.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => showCat(b.dataset.cat));
  (el.querySelector('#azkar-back-btn') || {}).onclick = () => {
    el.querySelector('#tasbeeh-card').style.display = '';
    el.querySelector('#azkar-cats').style.display = '';
    el.querySelector('#azkar-back').style.display = 'none';
    listEl.innerHTML = '';
    try { history.replaceState(null, '', '#azkar'); } catch {}
    window.scrollTo(0, 0);
  };
  if (params[0]) showCat(params[0]);
}
