// النواة: تخزين، إعدادات، أدوات تاريخ/هجري، كاش IndexedDB
export const isExtension = typeof chrome !== 'undefined' && !!chrome.storage?.local;

const DEFAULTS = {
  theme: 'system', fontSize: 16, quranFontSize: 30, readingMode: 'light',
  method: 5, school: 0, hijriAdjustment: 0,
  locationMode: 'city', cityPicked: false, city: { nameAr: 'القاهرة', nameEn: 'Cairo', country: 'EG', lat: 30.0444, lon: 31.2357, tz: 'Africa/Cairo' },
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
    const nativeKey = [s.adhanEnabled, s.adhan, s.adhanVolume, s.notifications?.prayer, loc.lat, loc.lon, loc.tz, s.method, s.school, s.notifyBefore].join('|');
    if (nativeKey !== saveSettings._lastNativeSync) {
      saveSettings._lastNativeSync = nativeKey;
      window.NoorBridge?.setAdhan(s.adhanEnabled, s.adhan, s.adhanVolume);
      window.NoorBridge?.setNotifications(s.notifications?.prayer !== false);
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
// ---------- تصدير/استيراد البيانات (#86): ملف JSON واحد ينقل كل حاجة لجهاز جديد ----------
export async function exportData() {
  const s = await getSettings();
  const dhikr = {};
  try {
    Object.keys(localStorage).filter(k => /^noor-dhikr-\d{4}-\d{2}-\d{2}$/.test(k))
      .forEach(k => { dhikr[k] = localStorage.getItem(k); });
  } catch {}
  return { app: 'noor', format: 1, exportedAt: new Date().toISOString(), settings: s, dhikr };
}
export async function importData(data) {
  if (!data || data.app !== 'noor' || data.format !== 1 ||
      !data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings))
    throw new Error('bad-format');
  // دمج فوق الافتراضي: أي مفاتيح ناقصة أو قديمة ترجع لافتراضيها بدل ما تكسر الواجهة
  cache = deepMerge(structuredClone(DEFAULTS), data.settings);
  if (isExtension) await chrome.storage.local.set({ settings: cache });
  else localStorage.setItem('noor-settings', JSON.stringify(cache));
  try {
    for (const [k, v] of Object.entries(data.dhikr || {}))
      if (/^noor-dhikr-\d{4}-\d{2}-\d{2}$/.test(k) && /^\d+$/.test(String(v)))
        localStorage.setItem(k, String(v));
  } catch {}
  // المستورد لازم يوصل للخدمة الأصلية (أذان/إشعار/موقع) زي إعادة الضبط بالظبط
  saveSettings._lastNativeSync = null;
  await saveSettings({});
  return cache;
}
export async function resetSettings() {
  saveSettings._lastNativeSync = null;
  cache = structuredClone(DEFAULTS);
  if (isExtension) await chrome.storage.local.set({ settings: cache });
  else localStorage.removeItem('noor-settings');
  // إعادة الضبط لازم توصل للخدمة الأصلية (أذان/إشعار/موقع) مش الواجهة بس
  await saveSettings({});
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
    Object.keys(localStorage).filter(k => k.indexOf('noor-cache:') === 0).forEach(k => localStorage.removeItem(k));
    const cutoff = Date.now() - 2 * 864e5;
    Object.keys(localStorage).filter(k => k.indexOf('noor-dhikr-') === 0)
      .forEach(k => { const t = Date.parse(k.slice(11)); if (!isNaN(t) && t < cutoff) localStorage.removeItem(k); });
  } catch {}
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

// زرار الموقع: أول ضغطة في أندرويد بتطلب الإذن، فبنحفظ إعادة المحاولة
// وMainActivity بيناديها بعد منح الإذن بدل ما الضغطة تضيع
export function requestGeo(onOk, onErr) {
  const attempt = () => {
    if (!navigator.geolocation) return onErr && onErr();
    navigator.geolocation.getCurrentPosition(onOk, () => onErr && onErr(), { timeout: 10000 });
  };
  window.__noorGeoRetry = attempt;
  try { window.NoorBridge?.requestLocation(); } catch {}
  if (!window.NoorBridge) attempt();
}

// ---------- أيقونات SVG خط واحد موحدة لكل الواجهات ----------
const ICON_PATHS = {
  home: '<path d="M4 11.5L12 4l8 7.5"/><path d="M6 9.8V20h12V9.8"/><path d="M10 20v-5h4v5"/>',
  quran: '<path d="M12 6c-1.5-1.6-3.8-2.4-7-2.4v14.8c3.2 0 5.5.8 7 2.4 1.5-1.6 3.8-2.4 7-2.4V3.6c-3.2 0-5.5.8-7 2.4z"/><path d="M12 6v14.8"/>',
  prayer: '<path d="M12 3v2.2"/><path d="M12 5.2c2.6 1.7 4.2 3.6 4.2 6H7.8c0-2.4 1.6-4.3 4.2-6z"/><path d="M5 21v-9.8h14V21"/><path d="M3.5 21h17"/><path d="M10 21v-3.4a2 2 0 0 1 4 0V21"/>',
  azkar: '<circle cx="12" cy="12" r="7.5" stroke-dasharray="0.1 3.4"/><circle cx="12" cy="19.5" r="1.6"/><path d="M12 21.1v1.4"/>',
  hadith: '<path d="M7 4h11a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H7"/><path d="M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2"/><path d="M10 8.5h5.5M10 12h5.5M10 15.5h3.5"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  qibla: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  settings: '<circle cx="12" cy="12" r="3.1"/><path d="M12 2.6l1.1 2.7 2.8-.8 1 2.8 2.9.3-.3 2.9 2.5 1.5-1.7 2.4 1.7 2.4-2.5 1.5.3 2.9-2.9.3-1 2.8-2.8-.8L12 21.4l-1.1-2.7-2.8.8-1-2.8-2.9-.3.3-2.9L2 16.4l1.7-2.4L2 11.6l2.5-1.5-.3-2.9 2.9-.3 1-2.8 2.8.8z"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>',
  pin: '<path d="M12 21s-6.5-5.4-6.5-10.4a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21z"/><circle cx="12" cy="10.4" r="2.3"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  bookmark: '<path d="M7 3.5h10V21l-5-3.6L7 21z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2L19 19M19 5l-1.8 1.8M6.8 17.2L5 19"/>',
  sunrise: '<path d="M6 18a6 6 0 0 1 12 0"/><path d="M12 6V3M5.6 8.6L4 7M18.4 8.6L20 7M3 21h18M3 18h2M19 18h2"/>',
  sunset: '<path d="M6 18a6 6 0 0 1 12 0"/><path d="M12 3v3M5.6 8.6L4 7M18.4 8.6L20 7M3 21h18M3 18h2M19 18h2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  plane: '<path d="M3 11l18-7-6 17-3.5-7.5z"/><path d="M11.5 13.5L21 4"/>',
  food: '<path d="M5 3v7M8.5 3v7M6.7 3v18M5 10h3.5"/><path d="M17 3c-1.8 1.6-2.5 4.5-2.5 7 0 2 .9 3 2.5 3v8"/>',
  shield: '<path d="M12 3l7 2.5V11c0 4.8-3 8.3-7 10-4-1.7-7-5.2-7-10V5.5z"/><path d="M9 11.5l2.2 2.2L15.5 9.5"/>',
  hands: '<path d="M7 11V6.5a1.8 1.8 0 0 1 3.6 0V10M13.4 10V6.5a1.8 1.8 0 0 1 3.6 0V11"/><path d="M7 11c-1.8-.8-3.4.3-3 2 .5 2.4 2.6 6.5 8 6.5s7.5-4.1 8-6.5c.4-1.7-1.2-2.8-3-2"/>',
  kaaba: '<path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/><path d="M5.2 9.6l6.8 3.4 6.8-3.4"/>',
  play: '<path d="M7 4.5l13 7.5-13 7.5z"/>',
  pause: '<path d="M7 4.5v15M17 4.5v15"/>',
  volume: '<path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z"/><path d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5"/><path d="M4.5 20h15"/>',
  upload: '<path d="M12 15V4M7 8l5-5 5 5"/><path d="M4.5 20h15"/>',
  palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.1"/><circle cx="12" cy="7.5" r="1.1"/><circle cx="16" cy="10" r="1.1"/><path d="M12 21c4 0 9-2.2 9-6"/>',
  headphones: '<path d="M4.5 15v-3a7.5 7.5 0 0 1 15 0v3"/><rect x="3.5" y="14" width="4" height="6.5" rx="1.8"/><rect x="16.5" y="14" width="4" height="6.5" rx="1.8"/>',
  database: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.8"/><path d="M4.5 5.5v13c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-13"/><path d="M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8"/>',
  menu: '<path d="M4.5 7h15M4.5 12h15M4.5 17h15"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  check: '<path d="M4.5 12.5l5 5L19.5 7"/>',
  warn: '<path d="M12 3.5L22 20H2z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.2" r=".6"/>',
  leaf: '<path d="M5 19C5 10 11 4.5 20 4c.5 9-4.5 15-13.5 15"/><path d="M5 19c2-5.5 5.5-9.5 10-12"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>',
  chevron: '<path d="M14.5 5L8 12l6.5 7"/>',
  gift: '<rect x="4" y="10" width="16" height="4"/><path d="M6 14v7h12v-7M12 10v11"/><path d="M12 10a2.8 2.8 0 1 1 2.8-2.8c0 1.8-2.8 2.8-2.8 2.8zm0 0a2.8 2.8 0 1 0-2.8-2.8C9.2 9 12 10 12 10z"/>',
};
export function icon(name, size = 22) {
  const inner = ICON_PATHS[name] || ICON_PATHS.sparkle;
  return `<svg class="ic-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
