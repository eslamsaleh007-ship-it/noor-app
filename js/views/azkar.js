import { getSettings, saveSettings, esc, arNum, copyText, toast } from '../core.js';
import { AZKAR, AZKAR_CATEGORIES, TASBEEH_LIST } from '../azkar-data.js';

export async function render(el, params = []) {
  const s = await getSettings();
  const cat = AZKAR[params[0]] ? params[0] : (new Date().getHours() < 15 ? 'morning' : 'evening');
  const items = AZKAR[cat];
  const favs = new Set(s.azkarFavorites);

  el.innerHTML = `
    <div class="page-head"><h1>📿 الأذكار والأدعية</h1><p>أذكار موثقة من حصن المسلم وكتب السنة مع المصدر وعدد التكرار</p></div>
    <div class="toolbar">${AZKAR_CATEGORIES.map(c =>
      `<a class="chip ${c.id === cat ? 'on' : ''}" href="#azkar/${c.id}">${c.icon} ${c.name}</a>`).join('')}
      <a class="chip ${params[0] === 'fav' ? 'on' : ''}" href="#azkar/fav">⭐ المفضلة</a></div>
    <section class="card" style="margin-bottom:1rem"><h3>📿 المسبحة الإلكترونية</h3>
      <div class="toolbar" style="justify-content:center">${TASBEEH_LIST.map(t =>
        `<button class="chip ${s.tasbeeh.dhikr === t ? 'on' : ''}" data-tasbeeh="${esc(t)}">${t}</button>`).join('')}</div>
      <div class="center">
        <div style="font-family:Amiri,serif;font-size:1.7rem" id="tasbeeh-name">${esc(s.tasbeeh.dhikr)}</div>
        <button class="counter-btn" id="tasbeeh-btn" style="width:130px;height:130px;font-size:2rem">${arNum(s.tasbeeh.count)}</button>
        <div class="muted small">المجموع الكلي: <span id="tasbeeh-total">${arNum(s.tasbeeh.total)}</span>
          — <button class="btn ghost sm" id="tasbeeh-reset">تصفير العدّاد</button></div>
      </div></section>
    <div id="azkar-list"></div>`;

  // المسبحة
  let tasbeeh = { ...s.tasbeeh };
  const tBtn = el.querySelector('#tasbeeh-btn');
  const persistTasbeeh = () => saveSettings({ tasbeeh });
  tBtn.onclick = () => {
    tasbeeh.count++; tasbeeh.total++;
    tBtn.textContent = arNum(tasbeeh.count);
    el.querySelector('#tasbeeh-total').textContent = arNum(tasbeeh.total);
    if (navigator.vibrate && tasbeeh.count % 33 === 0) navigator.vibrate(60);
    persistTasbeeh();
  };
  el.querySelector('#tasbeeh-reset').onclick = () => { tasbeeh.count = 0; tBtn.textContent = '٠'; persistTasbeeh(); };
  el.querySelectorAll('[data-tasbeeh]').forEach(b => b.onclick = () => {
    tasbeeh = { ...tasbeeh, dhikr: b.dataset.tasbeeh, count: 0 };
    el.querySelector('#tasbeeh-name').textContent = tasbeeh.dhikr;
    tBtn.textContent = '٠';
    el.querySelectorAll('[data-tasbeeh]').forEach(x => x.classList.toggle('on', x === b));
    persistTasbeeh();
  });

  // قائمة الأذكار
  const listEl = el.querySelector('#azkar-list');
  const draw = (list, catId) => {
    listEl.innerHTML = list.length ? list.map((a, i) => `
      <article class="card dhikr-card" style="margin-bottom:.8rem">
        <div class="dhikr-text">${esc(a.text)}</div>
        ${a.virtue ? `<div class="muted small">✨ ${esc(a.virtue)}</div>` : ''}
        <div class="toolbar" style="margin:0">
          <span class="chip">المصدر: ${esc(a.source)}</span>
          <span class="chip">التكرار: ${arNum(a.count)}</span>
          <span class="spacer"></span>
          <button class="btn ghost sm" data-copy="${i}">نسخ</button>
          <button class="btn ghost sm" data-fav="${catId}:${i}">${favs.has(`${catId}:${i}`) ? '⭐' : '☆'} مفضلة</button>
        </div>
        <div class="center"><button class="counter-btn" data-count="${i}" data-target="${a.count}">${arNum(a.count)}</button>
        <div class="progress" style="margin-top:.5rem"><div data-bar="${i}" style="width:0%"></div></div></div>
      </article>`).join('')
      : '<div class="state">لا عناصر هنا بعد.</div>';
    listEl.querySelectorAll('[data-count]').forEach(btn => {
      let left = +btn.dataset.target;
      btn.onclick = () => {
        if (left > 0) left--;
        btn.textContent = left === 0 ? '✓' : arNum(left);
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
      toast(set.has(key) ? 'أُضيف للمفضلة ⭐' : 'أُزيل من المفضلة');
      render(el, params);
    });
  };

  if (params[0] === 'fav') {
    const favItems = [...favs].map(key => {
      const [c, i] = key.split(':');
      return AZKAR[c]?.[+i] ? { ...AZKAR[c][+i], _cat: c, _i: +i } : null;
    }).filter(Boolean);
    listEl.innerHTML = '';
    if (!favItems.length) listEl.innerHTML = '<div class="state">لا أذكار مفضلة بعد — اضغط ☆ على أي ذكر لإضافته.</div>';
    else draw(favItems.map(f => f), 'fav');
    // إصلاح مفاتيح المفضلة في وضع العرض
    listEl.querySelectorAll('[data-fav]').forEach((b, idx) => b.dataset.fav = `${favItems[idx]._cat}:${favItems[idx]._i}`);
  } else draw(items, cat);
}
