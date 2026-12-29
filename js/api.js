// طبقة البيانات: AlAdhan للمواقيت، AlQuran Cloud للقرآن والصوت، Hadith API
import { cacheGet, cacheSet, locationOf, pad } from './core.js';

async function fetchJSON(url, opts = {}) {
  return (await fetchJSONWithMeta(url, opts)).data;
}
// زي fetchJSON بس بترجّع كمان وقت جلب البيانات فعلًا وهل جاية من الكاش (#87:
// المستخدم يعرف المواقيت دي اتحدثت امتى، مش تتقدّم القديمة كأنها جديدة)
async function fetchJSONWithMeta(url, { cacheKey = null, ttlMs = 0 } = {}) {
  if (cacheKey) {
    const hit = await cacheGet(cacheKey);
    if (hit && (!ttlMs || Date.now() - hit._t < ttlMs))
      return { data: hit.data, fetchedAt: hit._t || null, fromCache: true };
  }
  let json, lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 12000);
      let res; try { res = await fetch(url, { signal: ctrl.signal }); } finally { clearTimeout(to); }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      json = await res.json(); lastErr = null; break;
    } catch (e) { lastErr = e; await new Promise(r => setTimeout(r, 600 * (attempt + 1))); }
  }
  if (lastErr) {
    if (cacheKey) {
      const stale = await cacheGet(cacheKey);
      if (stale) return { data: stale.data, fetchedAt: stale._t || null, fromCache: true };
    }
    throw lastErr;
  }
  const fetchedAt = Date.now();
  if (cacheKey) cacheSet(cacheKey, { data: json, _t: fetchedAt });
  return { data: json, fetchedAt, fromCache: false };
}
const ddmmyyyy = d => `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;

// ---------- مواقيت الصلاة ----------
export async function prayerTimes(settings, date = new Date()) {
  const loc = locationOf(settings);
  const key = `prayer:${loc.lat},${loc.lon}:${ddmmyyyy(date)}:m${settings.method}s${settings.school}a${settings.hijriAdjustment}`;
  const params = new URLSearchParams({
    latitude: loc.lat, longitude: loc.lon, method: settings.method, school: settings.school, timezonestring: loc.tz,
  });
  if (settings.hijriAdjustment) { params.set('adjustment', settings.hijriAdjustment); params.set('calendarMethod', 'MATHEMATICAL'); }
  try {
    const { data, fetchedAt, fromCache } =
      await fetchJSONWithMeta(`https://api.aladhan.com/v1/timings/${ddmmyyyy(date)}?${params}`, { cacheKey: key });
    return { ...data.data, _fetchedAt: fetchedAt, _fromCache: fromCache }; // { timings, date, meta, _fetchedAt, _fromCache }
  } catch (e) {
    if (settings.locationMode === 'geo') throw e;
    // بديل موثّق: المواقيت باسم المدينة
    const p2 = new URLSearchParams({ city: settings.city.nameEn, country: settings.city.country, method: settings.method, school: settings.school });
    const { data, fetchedAt, fromCache } =
      await fetchJSONWithMeta(`https://api.aladhan.com/v1/timingsByCity/${ddmmyyyy(date)}?${p2}`, { cacheKey: key + ':city' });
    return { ...data.data, _fetchedAt: fetchedAt, _fromCache: fromCache };
  }
}
export async function prayerRange(settings, start, days) {
  return Promise.all(Array.from({ length: days }, async (_, i) => {
    const d = new Date(start); d.setDate(d.getDate() + i);
    try { return { ...(await prayerTimes(settings, d)), date: d }; }
    catch { return { date: d, timings: null }; }
  }));
}
// وقت صلاة بتوقيت مدينة المستخدم (loc.tz) مش توقيت الجهاز: بنحسب إزاحة
// المنطقة الزمنية عند لحظة الصلاة ونحوّلها لـepoch
function zonedToEpoch(y, mo, d, h, mi, tz) {
  const guess = Date.UTC(y, mo, d, h, mi, 0);
  if (!tz) return new Date(y, mo, d, h, mi, 0).getTime();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(guess));
  const p = {}; for (const x of parts) p[x.type] = +x.value;
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return guess - (asUTC - guess);
}
function zonedDateParts(date, tz) {
  if (!tz) return { y: date.getFullYear(), mo: date.getMonth(), d: date.getDate() };
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const p = {}; for (const x of parts) p[x.type] = +x.value;
  return { y: p.year, mo: p.month - 1, d: p.day };
}
export function nextPrayer(timings, now = new Date(), tz = null) {
  const order = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
  const { y, mo, d } = zonedDateParts(now, tz);
  for (const key of order) {
    const [h, m] = timings[key].split(':').map(Number);
    const at = new Date(zonedToEpoch(y, mo, d, h, m, tz));
    if (at > now) return { key, time: timings[key], at, tomorrow: false };
  }
  const [h, m] = timings.Fajr.split(':').map(Number);
  const at = new Date(zonedToEpoch(y, mo, d + 1, h, m, tz));
  return { key: 'Fajr', time: timings.Fajr, at, tomorrow: true };
}
export function currentPrayer(timings, now = new Date(), tz = null) {
  const order = ['Isha', 'Maghrib', 'Asr', 'Dhuhr', 'Sunrise', 'Fajr'];
  const { y, mo, d } = zonedDateParts(now, tz);
  for (const key of order) {
    const [h, m] = timings[key].split(':').map(Number);
    if (now.getTime() >= zonedToEpoch(y, mo, d, h, m, tz)) return key;
  }
  return 'Isha';
}

// ---------- القرآن ----------
const QURAN = 'https://api.alquran.cloud/v1';
export async function surahList() {
  const json = await fetchJSON(`${QURAN}/surah`, { cacheKey: 'quran:surah-list' });
  return json.data;
}
export async function surahText(n, edition = 'quran-uthmani') {
  const json = await fetchJSON(`${QURAN}/surah/${n}/${edition}`, { cacheKey: `quran:surah:${n}:${edition}` });
  return json.data;
}
export async function juzText(juz) {
  const json = await fetchJSON(`${QURAN}/juz/${juz}/quran-uthmani`, { cacheKey: `quran:juz:${juz}` });
  return json.data;
}
export async function hizbText(hizb) { // الحزب = ربعا حزب متتاليان
  const [a, b] = await Promise.all([1, 2].map(async i => {
    const q = (hizb - 1) * 2 + i;
    const json = await fetchJSON(`${QURAN}/hizbQuarter/${q}/quran-uthmani`, { cacheKey: `quran:hq:${q}` });
    return json.data;
  }));
  return { ayahs: [...a.ayahs, ...b.ayahs] };
}
export async function pageText(page) {
  const json = await fetchJSON(`${QURAN}/page/${page}/quran-uthmani`, { cacheKey: `quran:page:${page}` });
  return json.data;
}
export async function ayah(ref) {
  const json = await fetchJSON(`${QURAN}/ayah/${ref}/quran-uthmani`, { cacheKey: `quran:ayah:${ref}` });
  return json.data;
}
export async function searchQuran(keyword) {
  const json = await fetchJSON(`${QURAN}/search/${encodeURIComponent(keyword)}/all/quran-simple`, { cacheKey: `quran:search:${keyword}`, ttlMs: 7 * 864e5 });
  return json.data;
}

// ---------- الحديث ----------
const HADITH = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions';
export const HADITH_BOOKS = [
  { id: 'nawawi', name: 'الأربعون النووية', author: 'الإمام النووي', edition: 'ara-nawawi', count: 42, grade: 'أحاديث جامعة لقواعد الإسلام' },
  { id: 'bukhari', name: 'صحيح البخاري', author: 'الإمام البخاري', edition: 'ara-bukhari', count: 7589, grade: 'صحيح — أصح كتاب بعد كتاب الله' },
  { id: 'muslim', name: 'صحيح مسلم', author: 'الإمام مسلم', edition: 'ara-muslim', count: 7563, grade: 'صحيح' },
  { id: 'riyad', name: 'رياض الصالحين', author: 'الإمام النووي', edition: null, count: 1896, grade: 'تخريج كل حديث مذكور معه' },
];
export async function hadithByNumber(book, n) {
  if (book.id === 'riyad') {
    const all = await riyadBook();
    return all.hadiths.find(h => h.idInBook === n) || null;
  }
  const json = await fetchJSON(`${HADITH}/${book.edition}/${n}.min.json`, { cacheKey: `hadith:${book.id}:${n}` });
  return json.hadiths?.[0] || null;
}
export async function hadithBook(book) { // الكتاب كاملًا (للبحث والتصفح) — يُخزّن في IndexedDB
  if (book.id === 'riyad') return riyadBook();
  return fetchJSON(`${HADITH}/${book.edition}.min.json`, { cacheKey: `hadith:book:${book.id}` });
}
async function riyadBook() {
  return fetchJSON('https://cdn.jsdelivr.net/gh/AhmedBaset/hadith-json@v1.2.0/db/by_book/other_books/riyad_assalihin.json',
    { cacheKey: 'hadith:book:riyad' });
}
export function hadithText(book, h) {
  if (!h) return '';
  return book.id === 'riyad' ? h.arabic : h.text;
}
export function hadithNumber(book, h) {
  return book.id === 'riyad' ? h.idInBook : h.hadithnumber;
}
