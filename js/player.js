// مشغّل الصوت: تلاوة آية-بآية مع إبراز الآية، تكرار، سرعة، استئناف
import { esc, getSettings, saveSettings } from './core.js';
import { RECITERS } from './data.js';

class Player {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.queue = []; this.index = 0; this.title = ''; this.surah = null;
    this.repeat = 'off'; // off | ayah | surah
    this.onAyah = null;
    this.audio.addEventListener('ended', () => this.next(true));
    this.audio.addEventListener('timeupdate', () => this.renderProgress());
    this.audio.addEventListener('play', () => this.renderState());
    this.audio.addEventListener('pause', () => { this.renderState(); this.persist(); });
  }
  mount() {
    if (document.getElementById('player')) return;
    const bar = document.createElement('div');
    bar.id = 'player'; bar.className = 'player hidden';
    bar.innerHTML = `
      <button class="pbtn main" id="p-toggle" title="تشغيل / إيقاف">▶</button>
      <div class="p-info"><div id="p-title" class="p-title"></div>
        <div class="p-progress"><div id="p-fill"></div></div>
        <div id="p-sub" class="p-sub"></div></div>
      <button class="pbtn" id="p-prev" title="الآية السابقة">⏮</button>
      <button class="pbtn" id="p-next" title="الآية التالية">⏭</button>
      <select id="p-speed" title="سرعة التشغيل">
        <option value="0.75">٠٫٧٥×</option><option value="1" selected>١×</option>
        <option value="1.25">١٫٢٥×</option><option value="1.5">١٫٥×</option><option value="2">٢×</option>
      </select>
      <button class="pbtn" id="p-repeat" title="التكرار">🔁</button>
      <button class="pbtn" id="p-close" title="إغلاق">✕</button>`;
    document.body.appendChild(bar);
    bar.querySelector('#p-toggle').onclick = () => this.toggle();
    bar.querySelector('#p-next').onclick = () => this.next(false);
    bar.querySelector('#p-prev').onclick = () => this.prev();
    bar.querySelector('#p-close').onclick = () => this.stop();
    bar.querySelector('#p-speed').onchange = e => { this.audio.playbackRate = +e.target.value; };
    bar.querySelector('#p-repeat').onclick = e => {
      this.repeat = this.repeat === 'off' ? 'ayah' : this.repeat === 'ayah' ? 'surah' : 'off';
      e.currentTarget.textContent = this.repeat === 'ayah' ? '🔂' : '🔁';
      e.currentTarget.classList.toggle('active', this.repeat !== 'off');
      e.currentTarget.title = this.repeat === 'ayah' ? 'تكرار الآية' : this.repeat === 'surah' ? 'تكرار السورة' : 'التكرار: إيقاف';
    };
    bar.querySelector('.p-progress').onclick = e => {
      if (!this.audio.duration) return;
      const r = e.currentTarget.getBoundingClientRect();
      this.audio.currentTime = this.audio.duration * (1 - (e.clientX - r.left) / r.width); // RTL
    };
  }
  async playSurah(surahData, startAyah = 1) {
    this.mount();
    const s = await getSettings();
    this.surah = surahData.number;
    this.title = `${surahData.name} — ${RECITERS.find(r => r.id === s.reciter)?.name || ''}`;
    this.queue = surahData.ayahs.map(a => ({ url: a.audio, fallback: a.audioSecondary?.[0], numberInSurah: a.numberInSurah, global: a.number }));
    this.index = Math.max(0, startAyah - 1);
    document.getElementById('player').classList.remove('hidden');
    this.loadCurrent(true);
  }
  playUrl(url, title) { // للأذان والمعاينة
    this.mount();
    this.queue = [{ url, numberInSurah: null }]; this.index = 0; this.surah = null; this.title = title;
    document.getElementById('player').classList.remove('hidden');
    this.loadCurrent(true);
  }
  loadCurrent(autoplay) {
    const item = this.queue[this.index];
    if (!item) return this.stop();
    this.audio.src = item.url;
    this.audio.onerror = () => { if (item.fallback && this.audio.src !== item.fallback) { this.audio.src = item.fallback; if (autoplay) this.audio.play().catch(() => {}); } };
    document.getElementById('p-title').textContent = this.title;
    document.getElementById('p-sub').textContent = item.numberInSurah
      ? `الآية ${item.numberInSurah} من ${this.queue.length}` : '';
    if (this.onAyah) this.onAyah(item.numberInSurah);
    if (autoplay) this.audio.play().catch(() => {});
    this.renderState(); this.persist();
  }
  toggle() { this.audio.paused ? this.audio.play().catch(() => {}) : this.audio.pause(); }
  next(auto) {
    if (auto && this.repeat === 'ayah') { this.audio.currentTime = 0; this.audio.play().catch(() => {}); return; }
    if (this.index < this.queue.length - 1) { this.index++; this.loadCurrent(true); }
    else if (auto && this.repeat === 'surah') { this.index = 0; this.loadCurrent(true); }
    else if (auto) { this.renderState(); this.persist(); }
  }
  prev() { if (this.audio.currentTime > 3) this.audio.currentTime = 0; else if (this.index > 0) { this.index--; this.loadCurrent(true); } }
  stop() {
    this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load();
    document.getElementById('player')?.classList.add('hidden');
    if (this.onAyah) this.onAyah(null);
  }
  renderState() {
    const b = document.getElementById('p-toggle');
    if (b) b.textContent = this.audio.paused ? '▶' : '⏸';
  }
  renderProgress() {
    const f = document.getElementById('p-fill');
    if (f && this.audio.duration) f.style.width = `${this.audio.currentTime / this.audio.duration * 100}%`;
  }
  async persist() {
    if (!this.surah) return;
    const item = this.queue[this.index];
    if (item) saveSettings({ playback: { surah: this.surah, ayah: item.numberInSurah, at: Date.now() } });
  }
}
export const player = new Player();
