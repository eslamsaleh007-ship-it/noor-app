import { getSettings, saveSettings, esc, arNum, icon, copyText, shareText, toast, loadingHTML, errorHTML } from '../core.js';
import { surahList, surahText, juzText, hizbText, searchQuran, pageText } from '../api.js';
import { RECITERS } from '../data.js';
import { player } from '../player.js';
import { QIDX_J, QIDX_H, QIDX_P, at } from '../quran-index.js';

const quranLat = n => String(n).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); // أرقام لاتينية بلا فواصل آلاف (arNum باقية لأرقام الآيات داخل نص المصحف فقط)
const stripDiacritics = t => t.replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

export async function render(el, params = []) {
  if (params[0] === 'page') return renderMushaf(el, +params[1] || null);
  const [surahNo, ayahNo] = params.map(Number);
  if (surahNo >= 1 && surahNo <= 114) return renderReader(el, surahNo, ayahNo || null);
  return renderIndex(el);
}

async function renderIndex(el) {
  const s = await getSettings();
  const tabs = [['surah','السور'],['juz','الأجزاء'],['hizb','الأحزاب'],['page','الصفحات'],['bookmarks',`${icon('bookmark', 16)} المحفوظة`]];
  let tab = s.quranTab || 'surah';
  const lr = s.lastRead;
  const lrPct = lr?.total ? Math.min(100, Math.round(lr.ayah / lr.total * 100)) : null;
  el.innerHTML = `
    <div class="page-head quran-head"><h1><span class="page-ic">${icon('quran', 24)}</span>القرآن الكريم</h1><p>114 سورة — قراءة واستماع وبحث، وموضعك بيتحفظ تلقائيًا</p></div>
    ${lr ? `<a class="quran-continue" href="#quran/${lr.surah}/${lr.ayah}">
      <span class="quran-continue-ic">${icon('quran', 26)}</span>
      <span class="quran-continue-body"><span class="quran-continue-label">أكمل القراءة من حيث وقفت</span>
      <b class="quran-continue-surah">${esc(lr.surahName)}</b>
      <span class="quran-continue-meta">الآية ${quranLat(lr.ayah)}${lr.total ? ` من ${quranLat(lr.total)}` : ''}</span>
      ${lrPct != null ? `<span class="quran-progress"><i style="width:${lrPct}%"></i></span>` : ''}</span>
      <span class="quran-continue-go">${icon('chevron', 22)}</span></a>` : ''}
    <div class="quran-quick">
      <a class="quran-quick-btn" href="#quran/page/${s.lastPage || 1}">${icon('quran', 20)}<span>المصحف<small>صفحة ${quranLat(s.lastPage || 1)} من 604</small></span></a>
      <button class="quran-quick-btn" id="q-go-bookmarks">${icon('bookmark', 20)}<span>المحفوظة<small>${quranLat((s.bookmarks || []).length)} آية</small></span></button>
    </div>
    <div class="searchbar quran-search"><span class="quran-search-ic">${icon('search', 19)}</span><input id="q" type="search" aria-label="بحث في القرآن" placeholder="ابحث عن سورة أو رقم أو كلمة في القرآن…"></div>
    <div class="quran-tabs" id="q-tabs" role="tablist">${tabs.map(([k,l]) => `<button class="quran-tab ${k===tab?'on':''}" role="tab" aria-selected="${k===tab}" data-tab="${k}">${l}</button>`).join('')}</div>
    <div id="q-body">${loadingHTML('جارٍ تحميل فهرس السور…')}</div>`;
  const body = el.querySelector('#q-body');
  let surahs = [];
  try {
    surahs = await surahList();
    try { localStorage.setItem('noor-quran-surahs', JSON.stringify(surahs)); } catch {}
  } catch {
    try { surahs = JSON.parse(localStorage.getItem('noor-quran-surahs') || '[]'); } catch {}
    if (!surahs.length) { body.innerHTML = errorHTML(); return; }
  }
  const cleanName = t => t.replace(/^سُورَةُ\s*/, '').replace(/^سورة\s*/, '').replace(/ٱ/g, 'ا');
  const nameOf = n => cleanName(surahs[n-1]?.name || `سورة ${quranLat(n)}`);
  const row = (num, title, sub, href) => `<a class="surah-item quran-row" href="${href}" style="content-visibility:auto;contain-intrinsic-size:0 68px">
    <span class="surah-num"><span>${quranLat(num)}</span></span>
    <span class="quran-row-body"><b class="quran-row-title">${title}</b><span class="muted small quran-row-meta">${sub}</span></span>
    <span class="quran-row-chev">${icon('chevron', 18)}</span></a>`;
  const drawList = (items) => {
    let shown = 40;
    const paint = () => {
      body.innerHTML = items.length ? `<div class="surah-grid">${items.slice(0, shown).join('')}</div>
        ${items.length > shown ? '<div id="q-sentinel" class="state">جارٍ التحميل…</div>' : ''}`
        : '<div class="state">مفيش نتائج. جرّب اسم السورة أو رقمها.</div>';
      const sen = body.querySelector('#q-sentinel');
      if (sen && 'IntersectionObserver' in window) {
        new IntersectionObserver((es, ob) => { if (es[0].isIntersecting) { ob.disconnect(); shown += 40; paint(); } }).observe(sen);
      } else if (sen) { shown = items.length; paint(); }
    };
    paint();
  };
  const drawTab = async () => {
    el.querySelectorAll('[data-tab]').forEach(b => { b.className = `quran-tab ${b.dataset.tab===tab?'on':''}`; b.setAttribute('aria-selected', String(b.dataset.tab===tab)); });
    if (tab === 'surah') {
      const marked = new Set((s.bookmarks||[]).map(b => b.surah));
      drawList(surahs.map(x => row(x.number, `${esc(cleanName(x.name))}${marked.has(x.number)?` <span class="quran-marked-ic">${icon('bookmark', 15)}</span>`:''}`,
        `${x.revelationType === 'Meccan' ? 'مكية' : 'مدنية'}، ${quranLat(x.numberOfAyahs)} آية`, `#quran/${x.number}`)));
    } else if (tab === 'juz') {
      drawList(QIDX_J.map((v,i) => { const [sn,a,p] = at(v);
        return row(i+1, `الجزء ${quranLat(i+1)}`, `${esc(nameOf(sn))} ${quranLat(a)} · صفحة ${quranLat(p)}`, `#quran/${sn}/${a}`); }));
    } else if (tab === 'hizb') {
      drawList(QIDX_H.map((v,i) => { const [sn,a] = at(v);
        return row(i+1, `الحزب ${quranLat(i+1)}`, `${esc(nameOf(sn))} ${quranLat(a)} · الجزء ${quranLat(Math.ceil((i+1)/2))}`, `#quran/${sn}/${a}`); }));
    } else if (tab === 'page') {
      drawList(QIDX_P.map((v,i) => { const [sn,a] = at(v);
        return row(i+1, `صفحة ${quranLat(i+1)}`, `${esc(nameOf(sn))} ${quranLat(a)}`, `#quran/page/${i+1}`); }));
    } else {
      const st = await getSettings();
      body.innerHTML = st.bookmarks.length ? st.bookmarks.map((b, i) => `
        <div class="card quran-bookmark-card"><div class="quran-text quran-bookmark-text">﴿${esc(b.text)}﴾</div>
        <div class="toolbar quran-card-actions"><span class="chip">${esc(b.surahName)} — ${quranLat(b.ayah)}</span><span class="spacer"></span>
        <a class="btn ghost sm" href="#quran/${b.surah}/${b.ayah}">فتح</a>
        <button class="btn ghost sm" data-del="${i}">حذف</button></div></div>`).join('')
        : '<div class="state">لا آيات محفوظة بعد. اضغط على أي آية أثناء القراءة لحفظها.</div>';
      body.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
        const st2 = await getSettings();
        st2.bookmarks.splice(+b.dataset.del, 1);
        await saveSettings({ bookmarks: st2.bookmarks }); drawTab();
      });
    }
  };
  const tabScroll = {};
  el.querySelectorAll('[data-tab]').forEach(b => b.onclick = async () => {
    tabScroll[tab] = window.scrollY;
    tab = b.dataset.tab; saveSettings({ quranTab: tab });
    await drawTab();
    window.scrollTo(0, tabScroll[tab] || 0);
  });
  const bmBtn = el.querySelector('#q-go-bookmarks');
  if (bmBtn) bmBtn.onclick = () => el.querySelector('[data-tab="bookmarks"]')?.click();
  await drawTab();
  let searchTimer;
  el.querySelector('#q').addEventListener('input', e => {
    clearTimeout(searchTimer);
    const raw = e.target.value.trim();
    const q = raw.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    if (!q) { drawTab(); return; }
    if (/^\d+$/.test(q)) {
      const n = +q;
      const max = { surah: 114, juz: 30, hizb: 60, page: 604, bookmarks: (s.bookmarks || []).length }[tab];
      if (max && n >= 1 && n <= max) {
        const bm = tab === 'bookmarks' ? (s.bookmarks || [])[n - 1] : null;
        const href = bm ? `#quran/${bm.surah}/${bm.ayah}` : tab === 'surah' ? `#quran/${n}` : tab === 'page' ? `#quran/page/${n}`
          : tab === 'juz' ? `#quran/${at(QIDX_J[n-1])[0]}/${at(QIDX_J[n-1])[1]}`
          : `#quran/${at(QIDX_H[n-1])[0]}/${at(QIDX_H[n-1])[1]}`;
        location.hash = href;
      } else if (max) body.innerHTML = `<div class="state">أقصى رقم ${quranLat(max)}</div>`;
      return;
    }
    const norm = t => stripDiacritics(t).replace(/^ال/, '');
    const local = surahs.filter(x => norm(x.name).includes(norm(q)) || x.englishName.toLowerCase().includes(q.toLowerCase()));
    if (local.length && (q.length < 4 || local.some(x => norm(cleanName(x.name)) === norm(q)))) {
      drawList(local.map(x => row(x.number, esc(cleanName(x.name)),
        `${x.revelationType === 'Meccan' ? 'مكية' : 'مدنية'}، ${quranLat(x.numberOfAyahs)} آية`, `#quran/${x.number}`)));
      return;
    }
    searchTimer = setTimeout(async () => {
      body.innerHTML = loadingHTML('جارٍ البحث في القرآن…');
      try {
        const data = await searchQuran(q);
        let shown = 60;
        const drawMatches = () => {
          body.innerHTML = `<p class="muted">وُجدت ${quranLat(data.count)} نتيجة</p>` + data.matches.slice(0, shown).map(m => `
            <div class="card quran-result-card"><div class="quran-text quran-result-text">﴿${esc(m.text)}﴾</div>
            <div class="toolbar quran-card-actions"><span class="chip">${esc(m.surah.name)} — الآية ${quranLat(m.numberInSurah)}</span><span class="spacer"></span>
            <a class="btn ghost sm" href="#quran/${m.surah.number}/${m.numberInSurah}">فتح في المصحف</a></div></div>`).join('')
            + (data.matches.length > shown ? '<button class="btn ghost" id="more-results">عرض المزيد</button>' : '');
          body.querySelector('#more-results')?.addEventListener('click', () => { shown += 120; drawMatches(); });
        };
        drawMatches();
      } catch {
        body.innerHTML = local.length ? '' : '<div class="state">البحث في نص القرآن محتاج نت، البحث باسم السورة شغال.</div>';
        if (local.length) drawList(local.map(x => row(x.number, esc(cleanName(x.name)), '', `#quran/${x.number}`)));
      }
    }, 450);
  });
}

async function renderReader(el, surahNo, gotoAyah) {
  const s = await getSettings();
  el.innerHTML = `<div class="page-head"><h1><span class="page-ic">${icon('quran', 24)}</span>القرآن الكريم</h1></div>${loadingHTML('جارٍ تحميل السورة…')}`;
  let textData, audioData;
  try {
    [textData, audioData] = await Promise.all([surahText(surahNo), surahText(surahNo, s.reciter)]);
  } catch { el.innerHTML = errorHTML(); return; }
  const bookmarked = new Set(s.bookmarks.filter(b => b.surah === surahNo).map(b => b.ayah));

  el.innerHTML = `
    <div class="toolbar quran-reader-toolbar">
      <a class="btn ghost sm" href="#quran">→ الفهرس</a>
      ${surahNo > 1 ? `<a class="btn ghost sm" href="#quran/${surahNo - 1}">السورة السابقة</a>` : ''}
      ${surahNo < 114 ? `<a class="btn ghost sm" href="#quran/${surahNo + 1}">السورة التالية</a>` : ''}
      <span class="spacer"></span>
      <select id="reciter" class="quran-reciter-select" title="القارئ" aria-label="القارئ">${RECITERS.map(r =>
        `<option value="${r.id}" ${r.id === s.reciter ? 'selected' : ''}>${r.name}</option>`).join('')}</select>
      <button class="btn sm quran-ic-btn" id="play-all">${icon('play', 16)} استمع للسورة</button>
      <span class="toolbar quran-goto"><input id="goto-ayah" class="quran-goto-input" type="number" min="1" aria-label="رقم الآية" placeholder="آية"><button class="btn ghost sm" id="goto-btn">اذهب لآية</button></span>
      <button class="btn ghost sm" id="font-dec" title="تصغير الخط" aria-label="تصغير خط القرآن">A−</button>
      <button class="btn ghost sm" id="font-inc" title="تكبير الخط" aria-label="تكبير خط القرآن">A+</button>
      <button class="btn ghost sm quran-ic-only" id="read-mode" title="وضع القراءة الليلي" aria-label="تبديل وضع القراءة الليلي" aria-pressed="${s.readingMode === 'dark'}">${icon('moon', 18)}</button>
    </div>
    <article class="card ${s.readingMode === 'dark' ? 'reading-dark' : ''}" id="reader">
      <h2 class="center quran-surah-title">${esc(textData.name)}</h2>
      <p class="center muted small">${textData.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} — ${quranLat(textData.numberOfAyahs)} آية — الجزء ${quranLat(textData.ayahs[0].juz)}</p>
      ${surahNo !== 1 && surahNo !== 9 ? '<div class="basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>' : ''}
      <div class="quran-text" id="ayahs" style="font-size:${s.quranFontSize}px">
        ${textData.ayahs.map(a => `<span class="ayah ${bookmarked.has(a.numberInSurah) ? 'bookmarked' : ''}" role="button" tabindex="0" aria-label="${esc(textData.name)} — الآية ${quranLat(a.numberInSurah)}${bookmarked.has(a.numberInSurah) ? ' (محفوظة)' : ''}. اضغط لخيارات الآية" id="ayah-${a.numberInSurah}" data-n="${a.numberInSurah}">${esc(a.text)} <span class="ayah-mark">﴿${arNum(a.numberInSurah)}﴾</span></span>`).join(' ')}
      </div>
      <p class="muted small center">اضغط على آية لنسخها أو حفظها أو الاستماع منها</p>
    </article>
    <div id="ayah-menu"></div>`;

  const savePos = ayah => saveSettings({ lastRead: { surah: surahNo, ayah, surahName: textData.name, total: textData.numberOfAyahs } });
  if (gotoAyah) savePos(gotoAyah);
  if (gotoAyah && gotoAyah > 1) {
    const node = document.getElementById(`ayah-${gotoAyah}`);
    node?.scrollIntoView({ block: 'center' });
    node?.classList.add('resume-flash');
    setTimeout(() => node?.classList.remove('resume-flash'), 2600);
  }
  else if (s.readingScroll?.[surahNo]) setTimeout(() => window.scrollTo(0, s.readingScroll[surahNo]), 50);
  let scrollTimer, lastManualScroll = 0, lastSavedAyah = gotoAyah || null;
  // الآية اللي عند خط القراءة (40% من الشاشة) هي موضعك الحالي
  const currentAyah = () => {
    const line = window.innerHeight * 0.4;
    let cur = 1;
    for (const node of el.querySelectorAll('.ayah')) {
      if (node.getBoundingClientRect().top <= line) cur = +node.dataset.n; else break;
    }
    return cur;
  };
  const flushPos = async () => {
    const ayah = currentAyah();
    const st = await getSettings();
    const patch = { readingScroll: { ...st.readingScroll, [surahNo]: Math.round(window.scrollY) } };
    if (ayah !== lastSavedAyah) {
      lastSavedAyah = ayah;
      patch.lastRead = { surah: surahNo, ayah, surahName: textData.name, total: textData.numberOfAyahs };
    }
    saveSettings(patch);
  };
  const onScroll = () => {
    lastManualScroll = Date.now();
    // حفظ فوري لحظة ما الآية الظاهرة تتغير وهو ماشي في السورة،
    // عشان لو طلع فجأة أو التطبيق اتقفل يرجع لنفس الآية بالظبط
    const ayah = currentAyah();
    if (ayah !== lastSavedAyah) { lastSavedAyah = ayah; savePos(ayah); }
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(flushPos, 500);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  const onHide = () => { if (document.visibilityState === 'hidden') flushPos(); };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flushPos);

  player.onAyah = n => {
    el.querySelectorAll('.ayah.playing').forEach(x => x.classList.remove('playing'));
    if (n) {
      const node = document.getElementById(`ayah-${n}`);
      node?.classList.add('playing');
      if (Date.now() - lastManualScroll > 5000) node?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      savePos(n);
    }
  };
  (el.querySelector('#play-all') || {}).onclick = () => player.playSurah(audioData, gotoAyah || 1);
  (el.querySelector('#goto-btn') || {}).onclick = () => {
    const n = +el.querySelector('#goto-ayah').value;
    if (n >= 1 && n <= textData.ayahs.length) {
      document.getElementById(`ayah-${n}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      savePos(n);
    } else toast(`أقصى آية ${quranLat(textData.ayahs.length)}`);
  };
  (el.querySelector('#reciter') || {}).onchange = async e => {
    await saveSettings({ reciter: e.target.value });
    toast('تم تغيير القارئ');
    const y = window.scrollY;
    await renderReader(el, surahNo, gotoAyah);
    window.scrollTo(0, y);
  };
  const setFont = async d => {
    const st = await getSettings();
    const size = Math.min(48, Math.max(20, st.quranFontSize + d));
    el.querySelector('#ayahs').style.fontSize = `${size}px`;
    saveSettings({ quranFontSize: size });
  };
  (el.querySelector('#font-inc') || {}).onclick = () => setFont(2);
  (el.querySelector('#font-dec') || {}).onclick = () => setFont(-2);
  (el.querySelector('#read-mode') || {}).onclick = async () => {
    const st = await getSettings();
    const mode = st.readingMode === 'dark' ? 'light' : 'dark';
    el.querySelector('#reader').classList.toggle('reading-dark', mode === 'dark');
    el.querySelector('#read-mode')?.setAttribute('aria-pressed', String(mode === 'dark'));
    saveSettings({ readingMode: mode });
  };

  el.querySelector('#ayahs').addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const node = e.target.closest('.ayah');
    if (!node) return;
    e.preventDefault();
    node.click();
  });
  el.querySelector('#ayahs').addEventListener('click', async e => {
    const node = e.target.closest('.ayah');
    if (!node) return;
    const n = +node.dataset.n;
    const a = textData.ayahs[n - 1];
    const full = `﴿${a.text}﴾ [${textData.name}: ${n}]`;
    const menu = el.querySelector('#ayah-menu');
    menu.innerHTML = `<div class="card quran-ayah-menu"><b>${esc(textData.name)} — الآية ${quranLat(n)}</b>
      <div class="toolbar quran-card-actions">
        <button class="btn sm quran-ic-btn" id="m-play">${icon('play', 16)} استمع من هنا</button>
        <button class="btn ghost sm" id="m-copy">نسخ</button>
        <button class="btn ghost sm" id="m-share">مشاركة</button>
        <button class="btn ghost sm quran-ic-btn" id="m-book">${icon('bookmark', 16)} ${bookmarked.has(n) ? 'إلغاء الحفظ' : 'حفظ'}</button>
        <button class="btn ghost sm" id="m-pos">حفظ كموضع قراءة</button>
      </div></div>`;
    node.insertAdjacentElement('afterend', menu);
    menu.querySelector('#m-play').onclick = () => player.playSurah(audioData, n);
    menu.querySelector('#m-copy').onclick = () => copyText(full);
    menu.querySelector('#m-share').onclick = () => shareText(textData.name, full);
    menu.querySelector('#m-pos').onclick = () => { savePos(n); toast('تم حفظ موضع القراءة'); };
    menu.querySelector('#m-book').onclick = async () => {
      const st = await getSettings();
      const i = st.bookmarks.findIndex(b => b.surah === surahNo && b.ayah === n);
      if (i >= 0) { st.bookmarks.splice(i, 1); bookmarked.delete(n); toast('أُلغي الحفظ'); }
      else { st.bookmarks.push({ surah: surahNo, ayah: n, surahName: textData.name, text: a.text }); bookmarked.add(n); toast('حُفظت الآية'); }
      node.classList.toggle('bookmarked', bookmarked.has(n));
      await saveSettings({ bookmarks: st.bookmarks });
      menu.innerHTML = '';
    };
  });
  return () => { player.onAyah = null; window.removeEventListener('scroll', onScroll);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', flushPos);
    clearTimeout(scrollTimer); flushPos(); };
}

// ---------- وضع المصحف: 604 صفحة بعلامات واستئناف ----------
async function renderMushaf(el, pageParam) {
  const s = await getSettings();
  let page = Math.min(604, Math.max(1, pageParam || s.lastPage || 1));
  el.innerHTML = `<div class="page-head"><h1><span class="page-ic">${icon('quran', 24)}</span>المصحف الشريف</h1></div>${loadingHTML('جارٍ تحميل الصفحة…')}`;
  let data;
  try { data = await pageText(page); } catch { el.innerHTML = errorHTML(); return; }
  const firstAyah = data.ayahs[0];
  await saveSettings({ lastPage: page,
    ...(firstAyah?.surah ? { lastRead: { surah: firstAyah.surah.number, ayah: firstAyah.numberInSurah, surahName: firstAyah.surah.name } } : {}) });
  const marked = s.pageBookmarks.includes(page);
  const surahsOnPage = [...new Map(data.ayahs.map(a => [a.surah?.number, a.surah?.name])).values()].filter(Boolean);
  const juz = data.ayahs[0]?.juz;
  el.innerHTML = `
    <div class="toolbar quran-mushaf-toolbar">
      <a class="btn ghost sm" href="#quran">→ الفهرس</a>
      <span class="chip">الجزء ${quranLat(juz || 1)}</span>
      <span class="chip">${surahsOnPage.map(esc).join(' • ')}</span>
      <span class="spacer"></span>
      <button class="btn ${marked ? 'gold' : 'ghost'} sm quran-ic-btn" id="page-mark">${icon('bookmark', 16)} ${marked ? 'معلّمة' : 'علّم الصفحة'}</button>
    </div>
    <article class="card mushaf-page ${s.readingMode === 'dark' ? 'reading-dark' : ''}">
      <div class="quran-text" style="font-size:${s.quranFontSize}px;line-height:2.35">
        ${data.ayahs.map(a => `<span class="ayah" role="button" tabindex="0" aria-label="${esc(a.surah?.name || '')} — الآية ${quranLat(a.numberInSurah)}. اضغط لفتحها في السورة" data-s="${a.surah?.number}" data-n="${a.numberInSurah}">${esc(a.text)} <span class="ayah-mark">﴿${arNum(a.numberInSurah)}﴾</span></span>`).join(' ')}
      </div>
      <div class="mushaf-foot"><span>۞</span> صفحة ${quranLat(page)} من 604 <span>۞</span></div>
    </article>
    <div class="toolbar quran-mushaf-nav">
      <button class="btn" id="page-next" ${page >= 604 ? 'disabled' : ''}>الصفحة التالية ←</button>
      <span class="quran-page-jump">
        <input id="page-jump" class="quran-page-jump-input" type="number" min="1" max="604" aria-label="رقم صفحة المصحف" value="${page}">
        <button class="btn ghost sm" id="page-go">اذهب</button>
      </span>
      <button class="btn ghost" id="page-prev" ${page <= 1 ? 'disabled' : ''}>→ السابقة</button>
    </div>
    ${s.pageBookmarks.length ? `<section class="card quran-marked-pages"><h3>${icon('bookmark', 19)} صفحات معلّمة</h3>
      <div class="toolbar quran-marked-chips">${s.pageBookmarks.slice().sort((a,b)=>a-b).map(p =>
        `<a class="chip ${p === page ? 'on' : ''}" href="#quran/page/${p}">صفحة ${quranLat(p)}</a>`).join('')}</div></section>` : ''}
    <p class="muted small center">اسحب يمينًا/يسارًا للتنقل بين الصفحات — مكانك بيتحفظ تلقائيًا وترجع له زي ما سيبته.</p>`;
  const go = p => { location.hash = `#quran/page/${Math.min(604, Math.max(1, p))}`; };
  (el.querySelector('#page-next') || {}).onclick = () => go(page + 1);
  (el.querySelector('#page-prev') || {}).onclick = () => go(page - 1);
  (el.querySelector('#page-go') || {}).onclick = () => go(+el.querySelector('#page-jump').value || page);
  (el.querySelector('#page-mark') || {}).onclick = async () => {
    const st = await getSettings();
    const set = new Set(st.pageBookmarks);
    set.has(page) ? set.delete(page) : set.add(page);
    await saveSettings({ pageBookmarks: [...set] });
    toast(set.has(page) ? 'عُلّمت الصفحة' : 'أُزيلت العلامة');
    const btn = el.querySelector('#page-mark');
    if (btn) { const m = set.has(page); btn.innerHTML = `${icon('bookmark', 16)} ${m ? 'معلّمة' : 'علّم الصفحة'}`; btn.className = `btn ${m ? 'gold' : 'ghost'} sm quran-ic-btn`; }
  };
  el.querySelectorAll('.ayah').forEach(node => {
    node.onclick = () => { if (node.dataset.s) location.hash = `#quran/${node.dataset.s}/${node.dataset.n}`; };
    node.onkeydown = e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      node.click();
    };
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
