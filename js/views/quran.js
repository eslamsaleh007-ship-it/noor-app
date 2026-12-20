import { getSettings, saveSettings, esc, arNum, copyText, shareText, toast, loadingHTML, errorHTML } from '../core.js';
import { surahList, surahText, juzText, hizbText, searchQuran, pageText } from '../api.js';
import { RECITERS } from '../data.js';
import { player } from '../player.js';

const stripDiacritics = t => t.replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

export async function render(el, params = []) {
  if (params[0] === 'page') return renderMushaf(el, +params[1] || null);
  const [surahNo, ayahNo] = params.map(Number);
  if (surahNo >= 1 && surahNo <= 114) return renderReader(el, surahNo, ayahNo || null);
  return renderIndex(el);
}

async function renderIndex(el) {
  const s = await getSettings();
  el.innerHTML = `
    <div class="page-head"><h1>📖 القرآن الكريم</h1><p>١١٤ سورة — قراءة واستماع وبحث وحفظ موضع القراءة</p></div>
    <div class="toolbar">
      <a class="btn gold" href="#quran/page/${s.lastPage || 1}">📖 افتح المصحف — صفحة ${arNum(s.lastPage || 1)}</a>
      ${s.lastRead ? `<a class="btn" href="#quran/${s.lastRead.surah}/${s.lastRead.ayah}">▶ أكمل: ${esc(s.lastRead.surahName)} — الآية ${arNum(s.lastRead.ayah)}</a>` : ''}
    </div>
    <div class="toolbar">
      <div class="searchbar"><input id="q" type="search" placeholder="ابحث عن سورة أو كلمة في القرآن…"></div>
      <select id="mode" style="width:auto"><option value="surah">السور</option><option value="juz">الأجزاء</option><option value="hizb">الأحزاب</option><option value="bookmarks">🔖 المحفوظة</option></select>
    </div>
    <div id="q-body">${loadingHTML('جارٍ تحميل فهرس السور…')}</div>`;
  const body = el.querySelector('#q-body');
  let surahs = [];
  try { surahs = await surahList(); } catch { body.innerHTML = errorHTML(); return; }

  const drawSurahs = (list) => {
    body.innerHTML = list.length ? `<div class="surah-grid">${list.map(x => `
      <a class="surah-item" href="#quran/${x.number}">
        <span class="surah-num"><span>${arNum(x.number)}</span></span>
        <span><b>${esc(x.name)}</b><br><span class="muted small">${x.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} — ${arNum(x.numberOfAyahs)} آية</span></span>
      </a>`).join('')}</div>` : '<div class="state">لا نتائج مطابقة.</div>';
  };
  const drawParts = (count, label, kind) => {
    body.innerHTML = `<div class="surah-grid">${Array.from({ length: count }, (_, i) => `
      <a class="surah-item" href="#" data-part="${kind}:${i + 1}">
        <span class="surah-num"><span>${arNum(i + 1)}</span></span><span><b>${label} ${arNum(i + 1)}</b></span></a>`).join('')}</div>`;
    body.querySelectorAll('[data-part]').forEach(a => a.onclick = async e => {
      e.preventDefault();
      const [k, n] = a.dataset.part.split(':');
      body.innerHTML = loadingHTML(`جارٍ تحميل ${label} ${arNum(n)}…`);
      try {
        const data = k === 'juz' ? await juzText(+n) : await hizbText(+n);
        body.innerHTML = `<div class="toolbar"><button class="btn ghost sm" id="back">→ عودة</button><b>${label} ${arNum(n)}</b></div>
          <article class="card quran-text" style="font-size:${s.quranFontSize}px">${data.ayahs.map(a =>
            `<span class="ayah" data-s="${a.surah?.number || ''}" data-a="${a.numberInSurah}">${esc(a.text)} <span class="ayah-mark">﴿${arNum(a.numberInSurah)}﴾</span></span>`).join(' ')}</article>`;
        body.querySelector('#back').onclick = () => drawParts(count, label, kind);
      } catch { body.innerHTML = errorHTML(); }
    });
  };
  const drawBookmarks = async () => {
    const st = await getSettings();
    body.innerHTML = st.bookmarks.length ? st.bookmarks.map((b, i) => `
      <div class="card" style="margin-bottom:.7rem"><div class="quran-text" style="font-size:1.3rem">﴿${esc(b.text)}﴾</div>
      <div class="toolbar" style="margin:.5rem 0 0"><span class="chip">${esc(b.surahName)} — ${arNum(b.ayah)}</span><span class="spacer"></span>
      <a class="btn ghost sm" href="#quran/${b.surah}/${b.ayah}">فتح</a>
      <button class="btn ghost sm" data-del="${i}">حذف</button></div></div>`).join('')
      : '<div class="state">لا آيات محفوظة بعد. اضغط على أي آية أثناء القراءة لحفظها.</div>';
    body.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const st2 = await getSettings();
      st2.bookmarks.splice(+b.dataset.del, 1);
      await saveSettings({ bookmarks: st2.bookmarks }); drawBookmarks();
    });
  };

  drawSurahs(surahs);
  el.querySelector('#mode').onchange = e => {
    const v = e.target.value;
    if (v === 'surah') drawSurahs(surahs);
    else if (v === 'juz') drawParts(30, 'الجزء', 'juz');
    else if (v === 'hizb') drawParts(60, 'الحزب', 'hizb');
    else drawBookmarks();
  };
  let searchTimer;
  el.querySelector('#q').addEventListener('input', e => {
    clearTimeout(searchTimer);
    const q = e.target.value.trim();
    if (!q) { drawSurahs(surahs); return; }
    const local = surahs.filter(x => stripDiacritics(x.name).includes(stripDiacritics(q)) || x.englishName.toLowerCase().includes(q.toLowerCase()) || String(x.number) === q);
    if (local.length && q.length < 4) { drawSurahs(local); return; }
    searchTimer = setTimeout(async () => {
      body.innerHTML = loadingHTML('جارٍ البحث في القرآن…');
      try {
        const data = await searchQuran(q);
        body.innerHTML = `<p class="muted">وُجدت ${arNum(data.count)} نتيجة</p>` + data.matches.slice(0, 60).map(m => `
          <div class="card" style="margin-bottom:.7rem"><div class="quran-text" style="font-size:1.25rem">﴿${esc(m.text)}﴾</div>
          <div class="toolbar" style="margin:.5rem 0 0"><span class="chip">${esc(m.surah.name)} — الآية ${arNum(m.numberInSurah)}</span><span class="spacer"></span>
          <a class="btn ghost sm" href="#quran/${m.surah.number}/${m.numberInSurah}">فتح في المصحف</a></div></div>`).join('');
      } catch { if (local.length) drawSurahs(local); else body.innerHTML = '<div class="state">لا نتائج. جرّب كلمة أخرى.</div>'; }
    }, 450);
  });
}

async function renderReader(el, surahNo, gotoAyah) {
  const s = await getSettings();
  el.innerHTML = `<div class="page-head"><h1>📖 القرآن الكريم</h1></div>${loadingHTML('جارٍ تحميل السورة…')}`;
  let textData, audioData;
  try {
    [textData, audioData] = await Promise.all([surahText(surahNo), surahText(surahNo, s.reciter)]);
  } catch { el.innerHTML = errorHTML(); return; }
  const bookmarked = new Set(s.bookmarks.filter(b => b.surah === surahNo).map(b => b.ayah));

  el.innerHTML = `
    <div class="toolbar">
      <a class="btn ghost sm" href="#quran">→ الفهرس</a>
      ${surahNo > 1 ? `<a class="btn ghost sm" href="#quran/${surahNo - 1}">السورة السابقة</a>` : ''}
      ${surahNo < 114 ? `<a class="btn ghost sm" href="#quran/${surahNo + 1}">السورة التالية</a>` : ''}
      <span class="spacer"></span>
      <select id="reciter" style="width:auto" title="القارئ">${RECITERS.map(r =>
        `<option value="${r.id}" ${r.id === s.reciter ? 'selected' : ''}>${r.name}</option>`).join('')}</select>
      <button class="btn sm" id="play-all">▶ استمع للسورة</button>
      <button class="btn ghost sm" id="font-dec" title="تصغير الخط">A−</button>
      <button class="btn ghost sm" id="font-inc" title="تكبير الخط">A+</button>
      <button class="btn ghost sm" id="read-mode" title="وضع القراءة الليلي">🌙</button>
    </div>
    <article class="card ${s.readingMode === 'dark' ? 'reading-dark' : ''}" id="reader">
      <h2 class="center" style="font-family:Amiri,serif;font-size:2rem">${esc(textData.name)}</h2>
      <p class="center muted small">${textData.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} — ${arNum(textData.numberOfAyahs)} آية — الجزء ${arNum(textData.ayahs[0].juz)}</p>
      ${surahNo !== 1 && surahNo !== 9 ? '<div class="basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>' : ''}
      <div class="quran-text" id="ayahs" style="font-size:${s.quranFontSize}px">
        ${textData.ayahs.map(a => `<span class="ayah ${bookmarked.has(a.numberInSurah) ? 'bookmarked' : ''}" id="ayah-${a.numberInSurah}" data-n="${a.numberInSurah}">${esc(a.text)} <span class="ayah-mark">﴿${arNum(a.numberInSurah)}﴾</span></span>`).join(' ')}
      </div>
      <p class="muted small center">اضغط على آية لنسخها أو حفظها أو الاستماع منها</p>
    </article>
    <div id="ayah-menu"></div>`;

  const savePos = ayah => saveSettings({ lastRead: { surah: surahNo, ayah, surahName: textData.name } });
  savePos(gotoAyah || 1);
  if (gotoAyah && gotoAyah > 1) document.getElementById(`ayah-${gotoAyah}`)?.scrollIntoView({ block: 'center' });
  else if (s.readingScroll?.[surahNo]) window.scrollTo(0, s.readingScroll[surahNo]);
  let scrollTimer;
  const onScroll = () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(async () => {
      const st = await getSettings();
      saveSettings({ readingScroll: { ...st.readingScroll, [surahNo]: Math.round(window.scrollY) } });
    }, 400);
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  player.onAyah = n => {
    el.querySelectorAll('.ayah.playing').forEach(x => x.classList.remove('playing'));
    if (n) {
      const node = document.getElementById(`ayah-${n}`);
      node?.classList.add('playing');
      node?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      savePos(n);
    }
  };
  el.querySelector('#play-all').onclick = () => player.playSurah(audioData, gotoAyah || 1);
  el.querySelector('#reciter').onchange = async e => {
    await saveSettings({ reciter: e.target.value });
    toast('تم تغيير القارئ');
    renderReader(el, surahNo, gotoAyah);
  };
  const setFont = async d => {
    const st = await getSettings();
    const size = Math.min(48, Math.max(20, st.quranFontSize + d));
    el.querySelector('#ayahs').style.fontSize = `${size}px`;
    saveSettings({ quranFontSize: size });
  };
  el.querySelector('#font-inc').onclick = () => setFont(2);
  el.querySelector('#font-dec').onclick = () => setFont(-2);
  el.querySelector('#read-mode').onclick = async () => {
    const st = await getSettings();
    const mode = st.readingMode === 'dark' ? 'light' : 'dark';
    el.querySelector('#reader').classList.toggle('reading-dark', mode === 'dark');
    saveSettings({ readingMode: mode });
  };

  el.querySelector('#ayahs').addEventListener('click', async e => {
    const node = e.target.closest('.ayah');
    if (!node) return;
    const n = +node.dataset.n;
    const a = textData.ayahs[n - 1];
    const full = `﴿${a.text}﴾ [${textData.name}: ${n}]`;
    const menu = el.querySelector('#ayah-menu');
    menu.innerHTML = `<div class="card" style="margin-top:1rem"><b>${esc(textData.name)} — الآية ${arNum(n)}</b>
      <div class="toolbar" style="margin:.6rem 0 0">
        <button class="btn sm" id="m-play">▶ استمع من هنا</button>
        <button class="btn ghost sm" id="m-copy">نسخ</button>
        <button class="btn ghost sm" id="m-share">مشاركة</button>
        <button class="btn ghost sm" id="m-book">${bookmarked.has(n) ? 'إلغاء الحفظ' : '🔖 حفظ'}</button>
        <button class="btn ghost sm" id="m-pos">حفظ كموضع قراءة</button>
      </div></div>`;
    menu.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    menu.querySelector('#m-play').onclick = () => player.playSurah(audioData, n);
    menu.querySelector('#m-copy').onclick = () => copyText(full);
    menu.querySelector('#m-share').onclick = () => shareText(textData.name, full);
    menu.querySelector('#m-pos').onclick = () => { savePos(n); toast('تم حفظ موضع القراءة ✓'); };
    menu.querySelector('#m-book').onclick = async () => {
      const st = await getSettings();
      const i = st.bookmarks.findIndex(b => b.surah === surahNo && b.ayah === n);
      if (i >= 0) { st.bookmarks.splice(i, 1); bookmarked.delete(n); toast('أُلغي الحفظ'); }
      else { st.bookmarks.push({ surah: surahNo, ayah: n, surahName: textData.name, text: a.text }); bookmarked.add(n); toast('حُفظت الآية 🔖'); }
      node.classList.toggle('bookmarked', bookmarked.has(n));
      await saveSettings({ bookmarks: st.bookmarks });
      menu.innerHTML = '';
    };
  });
  return () => { player.onAyah = null; window.removeEventListener('scroll', onScroll); };
}

// ---------- وضع المصحف: ٦٠٤ صفحة بعلامات واستئناف ----------
async function renderMushaf(el, pageParam) {
  const s = await getSettings();
  let page = Math.min(604, Math.max(1, pageParam || s.lastPage || 1));
  el.innerHTML = `<div class="page-head"><h1>📖 المصحف الشريف</h1></div>${loadingHTML('جارٍ تحميل الصفحة…')}`;
  let data;
  try { data = await pageText(page); } catch { el.innerHTML = errorHTML(); return; }
  await saveSettings({ lastPage: page });
  const marked = s.pageBookmarks.includes(page);
  const surahsOnPage = [...new Map(data.ayahs.map(a => [a.surah?.number, a.surah?.name])).values()].filter(Boolean);
  const juz = data.ayahs[0]?.juz;
  el.innerHTML = `
    <div class="toolbar">
      <a class="btn ghost sm" href="#quran">→ الفهرس</a>
      <span class="chip">الجزء ${arNum(juz || 1)}</span>
      <span class="chip">${surahsOnPage.map(esc).join(' • ')}</span>
      <span class="spacer"></span>
      <button class="btn ${marked ? 'gold' : 'ghost'} sm" id="page-mark">${marked ? '🔖 معلّمة' : '🔖 علّم الصفحة'}</button>
    </div>
    <article class="card mushaf-page ${s.readingMode === 'dark' ? 'reading-dark' : ''}">
      <div class="quran-text" style="font-size:${s.quranFontSize}px;line-height:2.35">
        ${data.ayahs.map(a => `<span class="ayah" data-s="${a.surah?.number}" data-n="${a.numberInSurah}">${esc(a.text)} <span class="ayah-mark">﴿${arNum(a.numberInSurah)}﴾</span></span>`).join(' ')}
      </div>
      <div class="mushaf-foot"><span>۞</span> صفحة ${arNum(page)} من ٦٠٤ <span>۞</span></div>
    </article>
    <div class="toolbar" style="justify-content:space-between;margin-top:1rem">
      <button class="btn" id="page-next" ${page >= 604 ? 'disabled' : ''}>الصفحة التالية ←</button>
      <span style="display:flex;gap:.4rem;align-items:center">
        <input id="page-jump" type="number" min="1" max="604" value="${page}" style="width:90px;text-align:center">
        <button class="btn ghost sm" id="page-go">اذهب</button>
      </span>
      <button class="btn ghost" id="page-prev" ${page <= 1 ? 'disabled' : ''}>→ السابقة</button>
    </div>
    ${s.pageBookmarks.length ? `<section class="card" style="margin-top:1rem"><h3>🔖 صفحات معلّمة</h3>
      <div class="toolbar" style="margin:0">${s.pageBookmarks.slice().sort((a,b)=>a-b).map(p =>
        `<a class="chip ${p === page ? 'on' : ''}" href="#quran/page/${p}">صفحة ${arNum(p)}</a>`).join('')}</div></section>` : ''}
    <p class="muted small center">اسحب يمينًا/يسارًا للتنقل بين الصفحات — مكانك بيتحفظ تلقائيًا وترجع له زي ما سيبته.</p>`;
  const go = p => { location.hash = `#quran/page/${Math.min(604, Math.max(1, p))}`; };
  el.querySelector('#page-next').onclick = () => go(page + 1);
  el.querySelector('#page-prev').onclick = () => go(page - 1);
  el.querySelector('#page-go').onclick = () => go(+el.querySelector('#page-jump').value || page);
  el.querySelector('#page-mark').onclick = async () => {
    const st = await getSettings();
    const set = new Set(st.pageBookmarks);
    set.has(page) ? set.delete(page) : set.add(page);
    await saveSettings({ pageBookmarks: [...set] });
    toast(set.has(page) ? 'عُلّمت الصفحة 🔖' : 'أُزيلت العلامة');
    renderMushaf(el, page);
  };
  el.querySelectorAll('.ayah').forEach(node => node.onclick = () => {
    if (node.dataset.s) location.hash = `#quran/${node.dataset.s}/${node.dataset.n}`;
  });
  let touchX = null;
  const onTouchStart = e => { touchX = e.touches[0].clientX; };
  const onTouchEnd = e => {
    if (touchX == null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 70) go(page + (dx > 0 ? 1 : -1)); // RTL: سحب يمين = التالية
    touchX = null;
  };
  el.addEventListener('touchstart', onTouchStart, { passive: true });
  el.addEventListener('touchend', onTouchEnd, { passive: true });
  const onKey = e => {
    if (e.key === 'ArrowLeft') go(page + 1);
    if (e.key === 'ArrowRight') go(page - 1);
  };
  window.addEventListener('keydown', onKey);
  return () => {
    el.removeEventListener('touchstart', onTouchStart);
    el.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('keydown', onKey);
  };
}
