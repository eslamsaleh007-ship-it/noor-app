// طبقة البيانات: AlAdhan للمواقيت، AlQuran Cloud للقرآن والصوت، Hadith API
import { cacheGet, cacheSet, locationOf, pad } from './core.js';

async function fetchJSON(url, { cacheKey = null, ttlMs = 0 } = {}) {
  if (cacheKey) {
    const hit = await cacheGet(cacheKey);
    if (hit && (!ttlMs || Date.now() - hit._t < ttlMs)) return hit.data;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (cacheKey) cacheSet(cacheKey, { data: json, _t: Date.now() });
  return json;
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
    const json = await fetchJSON(`https://api.aladhan.com/v1/timings/${ddmmyyyy(date)}?${params}`, { cacheKey: key });
    return json.data; // { timings, date:{hijri,gregorian}, meta }
  } catch (e) {
    if (settings.locationMode === 'geo') throw e;
    // بديل موثّق: المواقيت باسم المدينة
    const p2 = new URLSearchParams({ city: settings.city.nameEn, country: settings.city.country, method: settings.method, school: settings.school });
    const json = await fetchJSON(`https://api.aladhan.com/v1/timingsByCity/${ddmmyyyy(date)}?${p2}`, { cacheKey: key + ':city' });
    return json.data;
  }
}
export async function prayerRange(settings, start, days) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start); d.setDate(d.getDate() + i);
    try { out.push({ date: d, ...(await prayerTimes(settings, d)) }); }
    catch { out.push({ date: d, timings: null }); }
  }
  return out;
}
export function nextPrayer(timings, now = new Date()) {
  const order = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
  for (const key of order) {
    const [h, m] = timings[key].split(':').map(Number);
    const t = new Date(now); t.setHours(h, m, 0, 0);
    if (t > now) return { key, time: timings[key], at: t, tomorrow: false };
  }
  const [h, m] = timings.Fajr.split(':').map(Number);
  const t = new Date(now); t.setDate(t.getDate() + 1); t.setHours(h, m, 0, 0);
  return { key: 'Fajr', time: timings.Fajr, at: t, tomorrow: true };
}
export function currentPrayer(timings, now = new Date()) {
  const order = ['Isha', 'Maghrib', 'Asr', 'Dhuhr', 'Sunrise', 'Fajr'];
  for (const key of order) {
    const [h, m] = timings[key].split(':').map(Number);
    const t = new Date(now); t.setHours(h, m, 0, 0);
    if (now >= t) return key;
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
  const json = await fetchJSON(`${QURAN}/search/${encodeURIComponent(keyword)}/all/quran-simple`);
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
