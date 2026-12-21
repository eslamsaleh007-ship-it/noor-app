// النواة: تخزين، إعدادات، أدوات تاريخ/هجري، كاش IndexedDB
export const isExtension = typeof chrome !== 'undefined' && !!chrome.storage?.local;

const DEFAULTS = {
  theme: 'system', fontSize: 16, quranFontSize: 30, readingMode: 'light',
  method: 5, school: 0, hijriAdjustment: 0,
  locationMode: 'city', city: { nameAr: 'القاهرة', nameEn: 'Cairo', country: 'EG', lat: 30.0444, lon: 31.2357, tz: 'Africa/Cairo' },
  geo: null,
  reciter: 'ar.alafasy', adhan: 'a9', adhanEnabled: true, persistentNotification: false, adhanVolume: 0.8,
  notifyBefore: 10,
  notifications: { prayer: true, before: true, azkar: true, quran: true, hadith: true, ramadan: true, occasions: true },
  azkarMorningTime: '06:00', azkarEveningTime: '17:00', quranReminderTime: '20:00', hadithTime: '09:00',
  lastRead: null, bookmarks: [], lastPage: 1, pageBookmarks: [], readingScroll: {}, azkarFavorites: [], hadithFavorites: [],
  playback: null, ramadan: { checklist: {}, fasting: {}, khatmaPages: 0, lastTen: {} },
  tasbeeh: { dhikr: 'سبحان الله', count: 0, total: 0 },
  notes: [], focus: { date: '', text: '' },
  newtabWidgets: { notes: true, ramadan: true, verse: true, shortcuts: true, search: true, azkar: true },
};

let cache = null;
export async function getSettings() {
  if (cache) return cache;
  let stored = {};
  if (isExtension) stored = (await chrome.storage.local.get('settings')).settings || {};
  else { try { stored = JSON.parse(localStorage.getItem('noor-settings') || '{}'); } catch {} }
  cache = deepMerge(structuredClone(DEFAULTS), stored);
  return cache;
}
export async function saveSettings(patch) {
  const s = await getSettings();
  Object.assign(s, patch);
  cache = s;
  if (isExtension) await chrome.storage.local.set({ settings: s });
  else localStorage.setItem('noor-settings', JSON.stringify(s));
  window.dispatchEvent(new CustomEvent('noor:settings', { detail: s }));
  // مزامنة مع خدمة الأذان الأصلية في تطبيق أندرويد
  try {
    const loc = locationOf(s);
    const nativeKey = [s.adhanEnabled, s.adhan, s.adhanVolume, loc.lat, loc.lon, loc.tz, s.method, s.school, s.notifyBefore].join('|');
    if (nativeKey !== saveSettings._lastNativeSync) {
      saveSettings._lastNativeSync = nativeKey;
      window.NoorBridge?.setAdhan(s.adhanEnabled, s.adhan, s.adhanVolume);
      window.NoorBridge?.setLocation(loc.lat, loc.lon, loc.tz || '', s.method, s.school, s.notifications?.before === false ? 0 : (s.notifyBefore || 0));
    }
  } catch {}
  if (isExtension) chrome.runtime.sendMessage({ type: 'settings-changed' }).catch(() => {});
  return s;
}
function deepMerge(base, over) {
  for (const k in over) {
    if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k] && typeof base[k] === 'object')
      deepMerge(base[k], over[k]);
    else if (over[k] !== undefined) base[k] = over[k];
  }
  return base;
}
export async function resetSettings() { saveSettings._lastNativeSync = null; /* resetSettings._sync */
  cache = structuredClone(DEFAULTS);
  if (isExtension) await chrome.storage.local.set({ settings: cache });
  else localStorage.removeItem('noor-settings');
  return cache;
}

// ---------- IndexedDB cache (بيانات كبيرة: سور، كتب حديث، مواقيت) ----------
let dbP = null;
function db() {
  if (!dbP) dbP = new Promise((res, rej) => {
    const r = indexedDB.open('noor-cache', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbP;
}
export async function cacheGet(key) {
  try {
    const d = await db();
    return await new Promise((res, rej) => {
      const q = d.transaction('kv').objectStore('kv').get(key);
      q.onsuccess = () => res(q.result?.v ?? null);
      q.onerror = () => rej(q.error);
    });
  } catch {
    try { const raw = localStorage.getItem('noor-cache:' + key); return raw ? JSON.parse(raw).v : null; }
    catch { return null; }
  }
}
export async function cacheSet(key, v) {
  try {
    const d = await db();
    await new Promise((res, rej) => {
      const q = d.transaction('kv', 'readwrite').objectStore('kv').put({ v, t: Date.now() }, key);
      q.onsuccess = () => res(); q.onerror = () => rej(q.error);
    });
  } catch {
    try { localStorage.setItem('noor-cache:' + key, JSON.stringify({ v, t: Date.now() })); } catch {}
  }
}
export async function cacheClear() {
  try {
    const d = await db();
    await new Promise((res) => { const q = d.transaction('kv', 'readwrite').objectStore('kv').clear(); q.onsuccess = q.onerror = () => res(); });
  } catch {}
}

// ---------- أدوات عامة ----------
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export const arNum = n => Number(n).toLocaleString('ar-EG');
export function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600);
}
export async function copyText(text, msg = 'تم النسخ ✓') {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { toast('تعذّر النسخ'); }
}
export function shareText(title, text) {
  if (navigator.share) navigator.share({ title, text }).catch(() => {});
  else copyText(text, 'تم نسخ النص للمشاركة ✓');
}
export const loadingHTML = (msg = 'جارٍ التحميل…') => `<div class="state"><div class="spinner"></div><p>${msg}</p></div>`;
export const errorHTML = (msg = 'حدث خطأ في الاتصال. تحقق من الإنترنت ثم حاول مرة أخرى.') =>
  `<div class="state error"><p>⚠️ ${esc(msg)}</p><button class="btn" onclick="location.reload()">إعادة المحاولة</button></div>`;

// ---------- التاريخ والهجري ----------
const hijriFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
const hijriMonthFmt = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { month: 'long' });
export function hijriParts(date = new Date(), adjustment = 0) {
  const d = new Date(date); d.setDate(d.getDate() + adjustment);
  const parts = {};
  for (const p of hijriFmt.formatToParts(d)) if (p.type !== 'literal') parts[p.type] = parseInt(p.value, 10);
  return { day: parts.day, month: parts.month, year: parts.year, monthName: hijriMonthFmt.format(d) };
}
export function hijriString(date = new Date(), adjustment = 0) {
  const h = hijriParts(date, adjustment);
  return `${arNum(h.day)} ${h.monthName} ${arNum(h.year)}هـ`;
}
export function gregorianString(date = new Date()) {
  return new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}
// إيجاد أول تاريخ ميلادي يوافق يوم/شهر هجري معين (بحث أمامي، تقديري حسب أم القرى)
export function nextHijriDate(month, day, from = new Date(), adjustment = 0) {
  const start = new Date(from); start.setHours(0, 0, 0, 0);
  for (let i = 0; i < 400; i++) {
    const d = new Date(start); d.setDate(d.getDate() + i);
    const h = hijriParts(d, adjustment);
    if (h.month === month && h.day === day) return d;
  }
  return null;
}
export function daysBetween(a, b) {
  const x = new Date(a); x.setHours(0, 0, 0, 0);
  const y = new Date(b); y.setHours(0, 0, 0, 0);
  return Math.round((y - x) / 86400000);
}
export const pad = n => String(n).padStart(2, '0');
export function fmtCountdown(ms) {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`;
}
export function fmtTime12(hhmm) {
  if (!hhmm) return '—';
  const [h, m] = hhmm.split(':').map(Number);
  const period = h < 12 ? 'ص' : 'م';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${arNum(h12)}:${pad(m).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d])} ${period}`;
}
export function dayOfYear(d = new Date()) {
  return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
}
export function qiblaBearing(lat, lon) {
  const kaabaLat = 21.422487, kaabaLon = 39.826206;
  const toRad = x => x * Math.PI / 180;
  const dLon = toRad(kaabaLon - lon);
  const y = Math.sin(dLon) * Math.cos(toRad(kaabaLat));
  const x = Math.cos(toRad(lat)) * Math.sin(toRad(kaabaLat)) - Math.sin(toRad(lat)) * Math.cos(toRad(kaabaLat)) * Math.cos(dLon);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
export function locationOf(s) {
  if (s.locationMode === 'geo' && s.geo) return { lat: s.geo.lat, lon: s.geo.lon, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, label: 'موقعك الحالي' };
  return { lat: s.city.lat, lon: s.city.lon, tz: s.city.tz, label: s.city.nameAr };
}
