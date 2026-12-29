import { getSettings, saveSettings, esc, icon, copyText, shareText, loadingHTML, toast } from '../core.js';
import { HADITH_BOOKS, hadithByNumber, hadithBook, hadithText, hadithNumber } from '../api.js';
import { KNOWLEDGE, SEERAH } from '../data.js';

const hadithLat = n => String(n).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); // أرقام لاتينية بلا فواصل آلاف
const strip = t => t.replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

export async function render(el, params = []) {
  const book = HADITH_BOOKS.find(b => b.id === params[0]);
  if (book) return renderBook(el, book);
  const s = await getSettings();
  el.innerHTML = `
    <div class="page-head"><h1><span class="page-ic">${icon('hadith', 24)}</span>الحديث الشريف والمعرفة الإسلامية</h1><p>نصوص موثقة من كتب السنة مع التخريج المذكور في المصدر</p></div>
    <div class="grid c2">${HADITH_BOOKS.map(b => `
      <article class="card hadith-book-card"><h3>${icon('hadith', 19)}${b.name}</h3>
        <p class="muted">${b.author} — ${hadithLat(b.count)} حديث</p>
        <p><span class="chip">${b.grade}</span></p>
        <a class="btn sm" href="#hadith/${b.id}">تصفح الكتاب</a></article>`).join('')}
    </div>
    <div class="hadith-spacer"></div>
    ${s.hadithFavorites.length ? `<section class="card hadith-favorites"><h3>${icon('star', 19)} أحاديث محفوظة</h3>
      ${s.hadithFavorites.map((f, i) => `<div class="hadith-fav-item">
        <div class="hadith-fav-text">${esc(f.text.slice(0, 300))}${f.text.length > 300 ? '…' : ''}</div>
        <span class="chip">${esc(f.bookName)} — ${hadithLat(f.number)}</span>
        <button class="btn ghost sm" data-delfav="${i}">حذف</button></div>`).join('')}</section>
      <div class="hadith-spacer"></div>` : ''}
    <div class="grid c2">
      <section class="card hadith-knowledge"><h3>${icon('leaf', 19)} أساسيات إسلامية</h3>
        ${KNOWLEDGE.map(k => `<details class="hadith-details">
          <summary class="hadith-summary">${k.title}</summary><p class="muted">${k.body}</p></details>`).join('')}
      </section>
      <section class="card hadith-seerah"><h3>${icon('kaaba', 19)} من السيرة النبوية</h3>
        ${SEERAH.map(k => `<details class="hadith-details">
          <summary class="hadith-summary">${k.title}</summary><p class="muted">${k.body}</p></details>`).join('')}
      </section>
    </div>`;
  el.querySelectorAll('[data-delfav]').forEach(b => b.onclick = async () => {
    const st = await getSettings();
    st.hadithFavorites.splice(+b.dataset.delfav, 1);
    await saveSettings({ hadithFavorites: st.hadithFavorites });
    render(el, params);
  });
}

async function renderBook(el, book) {
  el.innerHTML = `
    <div class="toolbar hadith-book-head"><a class="btn ghost sm" href="#hadith">→ كل الكتب</a><b>${book.name}</b>
      <span class="chip">${book.grade}</span></div>
    <div class="toolbar hadith-book-tools">
      <div class="searchbar"><input id="hq" type="search" aria-label="بحث في الكتاب" placeholder="ابحث في ${book.name}… (يُحمّل الكتاب مرة واحدة ثم يُحفظ)"></div>
      <input id="hnum" class="hadith-num-input" type="number" aria-label="رقم الحديث" min="1" max="${book.count}" placeholder="رقم الحديث">
      <button class="btn sm" id="hgo">عرض</button>
    </div>
    <div id="h-body">${loadingHTML('جارٍ تحميل الحديث الأول…')}</div>`;
  const body = el.querySelector('#h-body');
  let current = 1, fullBook = null;

  const drawHadith = (h) => {
    if (!h) { body.innerHTML = '<div class="state">لم يُوجد حديث بهذا الرقم.</div>'; return; }
    const text = hadithText(book, h), num = hadithNumber(book, h);
    current = num;
    body.innerHTML = `<article class="card hadith-card">
      <div class="toolbar hadith-card-head"><span class="chip">${book.name} — حديث ${hadithLat(num)}</span>
      <span class="spacer"></span>
      <button class="btn ghost sm" id="h-prev" ${num <= 1 ? 'disabled' : ''}>→ السابق</button>
      <button class="btn ghost sm" id="h-next" ${num >= book.count ? 'disabled' : ''}>التالي ←</button></div>
      <div class="hadith-text">${esc(text)}</div>
      <div class="toolbar hadith-card-actions">
        <button class="btn ghost sm" id="h-copy">نسخ</button>
        <button class="btn ghost sm" id="h-share">مشاركة</button>
        <button class="btn ghost sm hadith-ic-btn" id="h-fav">${icon('star', 16)} حفظ</button>
      </div></article>`;
    body.querySelector('#h-prev').onclick = () => show(num - 1);
    body.querySelector('#h-next').onclick = () => show(num + 1);
    body.querySelector('#h-copy').onclick = () => copyText(`${text}\n[${book.name}: ${num}]`);
    body.querySelector('#h-share').onclick = () => shareText(book.name, `${text}\n[${book.name}: ${num}]`);
    body.querySelector('#h-fav').onclick = async () => {
      const st = await getSettings();
      if (!st.hadithFavorites.some(f => f.book === book.id && f.number === num)) {
        st.hadithFavorites.push({ book: book.id, bookName: book.name, number: num, text });
        await saveSettings({ hadithFavorites: st.hadithFavorites });
      }
      toast('حُفظ الحديث');
    };
  };
  const show = async n => {
    body.innerHTML = loadingHTML('جارٍ التحميل…');
    try { drawHadith(await hadithByNumber(book, n)); }
    catch { body.innerHTML = '<div class="state error">تعذّر التحميل — تحقق من الاتصال.</div>'; }
  };
  show(1);
  (el.querySelector('#hgo') || {}).onclick = () => {
    const n = +el.querySelector('#hnum').value;
    if (n >= 1 && n <= book.count) show(n); else toast(`أدخل رقمًا بين 1 و${hadithLat(book.count)}`);
  };

  let timer;
  el.querySelector('#hq').addEventListener('input', e => {
    clearTimeout(timer);
    const q = e.target.value.trim();
    if (q.length < 3) return;
    timer = setTimeout(async () => {
      body.innerHTML = loadingHTML(fullBook ? 'جارٍ البحث…' : 'جارٍ تحميل الكتاب للبحث (مرة واحدة فقط)…');
      try {
        if (!fullBook) fullBook = await hadithBook(book);
        const list = fullBook.hadiths || [];
        const nq = strip(q);
        const results = list.filter(h => strip(hadithText(book, h)).includes(nq)).slice(0, 40);
        body.innerHTML = results.length ? `<p class="muted">${hadithLat(results.length)} نتيجة${results.length === 40 ? ' (أول 40)' : ''}</p>` +
          results.map(h => `<article class="card hadith-result-card">
            <span class="chip">حديث ${hadithLat(hadithNumber(book, h))}</span>
            <div class="hadith-result-text">${esc(hadithText(book, h).slice(0, 500))}</div>
            <button class="btn ghost sm" data-open="${hadithNumber(book, h)}">عرض كاملًا</button></article>`).join('')
          : '<div class="state">لا نتائج مطابقة.</div>';
        body.querySelectorAll('[data-open]').forEach(b => b.onclick = () => show(+b.dataset.open));
      } catch { body.innerHTML = '<div class="state error">تعذّر تحميل الكتاب — تحقق من الاتصال.</div>'; }
    }, 500);
  });
}
