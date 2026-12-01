/* Moksha Patam — game client.
 * Modes:
 *   host   – this tab owns the game state and relays it to friends (PeerJS / WebRTC)
 *   client – connected to a host; sends actions, renders state it receives
 *   local  – everyone plays on this one device
 */
(() => {
  'use strict';

  const M = window.MOKSHA;
  const HI = M.HI;
  const I18N = window.MOKSHA_I18N;
  const GOAL = M.GOAL;
  const VIRT = new Set(M.VIRTUES);
  const VICE = new Set(M.VICES);
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const PREFIX = 'moksha-sopan-v1-';
  const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const COLORS = ['#ff9933', '#ff6fa3', '#2ad1c9', '#7ad65a', '#8f7dff', '#ffd54a', '#ff5d5d', '#e9e6ff'];
  const MAX_PLAYERS = COLORS.length;
  const NAME_MAX = 40;
  const REACTS = ['🙏', '✨', '😂', '🔥', '🐍', '🪜', '❤️', '😮'];
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STEP_MS = REDUCED ? 60 : 190;
  const PEER_OPTS = {
    debug: 1,
    config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] },
  };

  // ---------- storage ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode / full */ } },
  };
  function rid(n, chars = 'abcdefghijklmnopqrstuvwxyz0123456789') {
    const a = new Uint32Array(n); crypto.getRandomValues(a);
    return [...a].map((x) => chars[x % chars.length]).join('');
  }
  function d6() {
    const a = new Uint32Array(1);
    do { crypto.getRandomValues(a); } while (a[0] >= 4294967292);
    return 1 + (a[0] % 6);
  }

  const myPid = store.get('moksha-pid', null) || (() => { const v = rid(12); store.set('moksha-pid', v); return v; })();
  let myName = store.get('moksha-name', '');
  let myColor = store.get('moksha-color', null) || COLORS[Math.floor(Math.random() * COLORS.length)];

  // ================= LANGUAGE =================
  let lang = store.get('moksha-lang', null) || ((navigator.language || '').toLowerCase().startsWith('hi') ? 'hi' : 'en');
  function t(key, vars) {
    let s = (I18N[lang] && I18N[lang][key]) ?? I18N.en[key] ?? key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
    return s;
  }
  // Same as t(), but HTML-escapes the substituted values.
  function th(key, vars) {
    const safe = {};
    if (vars) for (const k in vars) safe[k] = String(vars[k]).startsWith('\u0000') ? String(vars[k]).slice(1) : esc(vars[k]);
    return t(key, safe);
  }
  const raw = (html) => '\u0000' + html; // mark a value as already-safe HTML for th()

  const sqName = (n) => (lang === 'hi' ? M.SQUARES[n].d : M.SQUARES[n].n);
  const sqGloss = (n) => (lang === 'hi' ? HI.SQUARES[n][0] : M.SQUARES[n].e);
  const sqText = (n) => (lang === 'hi' ? HI.SQUARES[n][1] : M.SQUARES[n].t);
  const sqQ = (n) => (lang === 'hi' ? HI.SQUARES[n][2] : M.SQUARES[n].q);
  const rowName = (r) => (lang === 'hi' ? HI.ROWS[r].name : M.ROWS[r].name);
  const rowTheme = (r) => (lang === 'hi' ? HI.ROWS[r].theme : M.ROWS[r].theme);
  const skName = (n) => `<i class="sk">${esc(sqName(n))}</i>`;

  function applyStatic() {
    document.documentElement.lang = lang;
    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $$('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    $('#howto-list').innerHTML = (I18N[lang].how || I18N.en.how).map((h) => `<li>${h}</li>`).join('');
    $$('.lang-toggle [data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
    $('#btn-lang').textContent = lang === 'hi' ? 'A' : 'अ';
    $('#board').classList.toggle('hi', lang === 'hi');
  }

  function setLang(l) {
    if (l === lang) return;
    lang = l; store.set('moksha-lang', l);
    applyStatic();
    buildLabels();
    refreshLobby();
    if (window.__paintSoundMenu) window.__paintSoundMenu();
    if (mode) setNet(netKey);
    if (state) {
      renderAll();
      if (lastCard) showCard(lastCard.n, lastCard.ev); else showIntro();
    }
  }

  // ---------- runtime ----------
  let mode = null;           // 'host' | 'client' | 'local'
  let state = null;
  let roomCode = null;
  let peer = null;
  const conns = new Map();   // host: pid -> DataConnection
  let hostConn = null;       // client: connection to host
  let reconnectTimer = null;
  let busyUntil = 0;
  let lastSeq = 0;
  let firstState = true;
  let animating = false;
  const queue = [];
  let display = {};          // pid -> square currently drawn
  const offlineTimers = new Map();
  let localDraft = [];       // local-mode lobby players
  let lastCard = null;       // { n, ev } for re-render on language change
  let jpPid = null;          // whose journey the journey panel shows

  // ================= SOUND =================
  // All sounds are synthesised (no audio files): a small room reverb gives them an organic, acoustic feel.
  const Sound = {
    ctx: null, out: null, rev: null, noiseBuf: null, drone: null,
    muted: store.get('moksha-muted', false),
    ac() {
      if (!this.ctx) {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
        const a = this.ctx = new C();
        this.out = a.createDynamicsCompressor();
        this.out.threshold.value = -14; this.out.ratio.value = 3;
        this.out.connect(a.destination);
        this.rev = a.createConvolver();
        this.rev.buffer = this.impulse(2.6, 2.8);
        const rg = a.createGain(); rg.gain.value = 0.5;
        this.rev.connect(rg).connect(this.out);
        const len = a.sampleRate * 2;
        this.noiseBuf = a.createBuffer(1, len, a.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    fx() { return this.muted ? null : this.ac(); },
    impulse(sec, decay) {
      const a = this.ctx, len = Math.floor(a.sampleRate * sec), b = a.createBuffer(2, len, a.sampleRate);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
      return b;
    },
    // output bus with optional reverb send
    bus(wet = 0.2, gain = 1) {
      const a = this.ctx, g = a.createGain(); g.gain.value = gain;
      g.connect(this.out);
      if (wet) { const s = a.createGain(); s.gain.value = wet; g.connect(s); s.connect(this.rev); }
      return g;
    },
    noise(t, dur, dest, filters, env) {
      const a = this.ctx, src = a.createBufferSource();
      src.buffer = this.noiseBuf; src.loop = true;
      let node = src;
      for (const [type, f, q] of filters) { const bq = a.createBiquadFilter(); bq.type = type; bq.frequency.value = f; bq.Q.value = q ?? 0.7; node.connect(bq); node = bq; }
      const g = a.createGain(); node.connect(g); g.connect(dest);
      env(g.gain, t);
      src.start(t, Math.random()); src.stop(t + dur + 0.05);
      return g;
    },
    osc(t, dur, dest, type, f, env, f2) {
      const a = this.ctx, o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      o.connect(g); g.connect(dest); env(g.gain, t);
      o.start(t); o.stop(t + dur + 0.05);
      return o;
    },
    perc(peak, decay, attack = 0.002) {
      return (p, t) => { p.setValueAtTime(0.0001, t); p.exponentialRampToValueAtTime(peak, t + attack); p.exponentialRampToValueAtTime(0.0001, t + decay); };
    },

    // a single wooden knock: click + hollow body resonance + low thump
    knock(t, amp, body, dest) {
      this.noise(t, 0.04, dest, [['bandpass', body * 2.2, 2.5]], this.perc(0.55 * amp, 0.03, 0.001));
      this.osc(t, 0.09, dest, 'sine', body, this.perc(0.22 * amp, 0.08), body * 0.94);
      this.osc(t, 0.07, dest, 'sine', 150, this.perc(0.25 * amp, 0.06), 110);
    },
    // die landing: one soft, muffled wooden "tok" with a tiny settle (no rolling clatter)
    dice() {
      const a = this.fx(); if (!a) return;
      const dest = this.bus(0.18, 0.7), t = a.currentTime + 0.8;
      const soft = (tt, amp, body) => {
        this.osc(tt, 0.14, dest, 'sine', body, this.perc(0.2 * amp, 0.13, 0.004), body * 0.92);
        this.osc(tt, 0.1, dest, 'sine', 120, this.perc(0.18 * amp, 0.09, 0.004), 95);
        this.noise(tt, 0.03, dest, [['lowpass', 1400, 0.7]], this.perc(0.06 * amp, 0.025, 0.002));
      };
      soft(t, 1, 520);
      soft(t + 0.11, 0.35, 560);
    },
    // a soft wooden tap as the token steps
    step() {
      const a = this.fx(); if (!a) return;
      this.knock(a.currentTime, 0.16, 1250 + Math.random() * 250, this.bus(0.1, 0.8));
    },
    // snake: a breathy hiss with a little tongue flutter, and a low slither
    snake() {
      const a = this.fx(); if (!a) return;
      const dest = this.bus(0.25, 1), t = a.currentTime;
      const hiss = this.noise(t, 1.5, dest, [['highpass', 3800, 0.7], ['peaking', 6800, 1.2]], (p, tt) => {
        p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.16, tt + 0.18);
        p.setValueAtTime(0.16, tt + 0.9); p.exponentialRampToValueAtTime(0.0001, tt + 1.45);
      });
      const lfo = a.createOscillator(), lg = a.createGain();
      lfo.frequency.value = 11; lg.gain.value = 0.05; lfo.connect(lg); lg.connect(hiss.gain);
      lfo.start(t); lfo.stop(t + 1.5);
      this.noise(t + 0.1, 1.2, dest, [['lowpass', 500, 0.8]], (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.07, tt + 0.3); p.exponentialRampToValueAtTime(0.0001, tt + 1.2); });
    },
    // halo: a warm, rising choir-like shimmer with soft bells (ladder)
    halo() {
      const a = this.fx(); if (!a) return;
      const dest = this.bus(0.65, 0.8), t = a.currentTime;
      const pad = (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.028, tt + 0.45); p.setValueAtTime(0.028, tt + 1.0); p.exponentialRampToValueAtTime(0.0001, tt + 2.6); };
      [293.66, 440, 587.33, 739.99].forEach((f) => { [-4, 4].forEach((c) => this.osc(t, 2.7, dest, 'sine', f * Math.pow(2, c / 1200), pad)); this.osc(t, 2.7, dest, 'triangle', f * 2, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.006, tt + 0.6); p.exponentialRampToValueAtTime(0.0001, tt + 2.4); }); });
      [880, 1108.73, 1318.51, 1760, 2217.46].forEach((f, i) => this.bell(f, 0.035, 1.6, dest, t + 0.12 + i * 0.11));
    },
    // temple bell: inharmonic partials with long decay
    bell(f, g = 0.1, len = 3, dest = null, at = null) {
      const a = this.ctx; if (!a) return;
      dest = dest || this.bus(0.45, 1);
      const t = at ?? a.currentTime;
      [[1, 1, 1], [2.0, 0.55, 0.7], [2.76, 0.4, 0.55], [4.07, 0.22, 0.4], [5.4, 0.15, 0.3], [0.5, 0.35, 1.1]].forEach(([r, k, d]) =>
        this.osc(t, len * d, dest, 'sine', f * r, this.perc(g * k, len * d, 0.003)));
    },
    born() { const a = this.fx(); if (!a) return; this.bell(659.25, 0.08, 2.6); this.bell(987.77, 0.05, 2.2, null, a.currentTime + 0.22); },
    chime() { if (this.fx()) this.bell(1318.5, 0.035, 1.8); },
    // shankh (conch): breathy, swelling horn tone that bends up into pitch
    conch(at) {
      const a = this.ctx, t = at, dest = this.bus(0.55, 1);
      const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 820; f.Q.value = 1.1;
      const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      const g = a.createGain(); f.connect(lp); lp.connect(g); g.connect(dest);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.55);
      g.gain.setValueAtTime(0.32, t + 1.9); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      const vib = a.createOscillator(), vg = a.createGain(); vib.frequency.value = 5.2; vg.gain.value = 2.2; vib.connect(vg);
      [[233.08, 1], [466.16, 0.35], [699.24, 0.12]].forEach(([fr, k]) => {
        const o = a.createOscillator(), og = a.createGain(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(fr * 0.9, t); o.frequency.exponentialRampToValueAtTime(fr, t + 0.4);
        vg.connect(o.frequency); og.gain.value = k; o.connect(og); og.connect(f); o.start(t); o.stop(t + 2.9);
      });
      vib.start(t); vib.stop(t + 2.9);
      this.noise(t, 2.8, dest, [['bandpass', 1300, 1.5]], (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.03, tt + 0.5); p.exponentialRampToValueAtTime(0.0001, tt + 2.8); });
    },
    win() {
      const a = this.fx(); if (!a) return;
      this.conch(a.currentTime + 0.05);
      this.bell(329.63, 0.14, 5, null, a.currentTime + 2.4);
    },
    // tanpura drone (Pa – Sa' – Sa' – Sa) under the recitation
    droneStart() {
      const a = this.ac(); if (!a || this.drone) return;
      const g = a.createGain(); g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.9, a.currentTime + 1.2);
      g.connect(this.bus(0.5, 1));
      const sa = 130.81, pattern = [sa * 0.75, sa * 2, sa * 2, sa];
      let i = 0;
      const pluck = () => {
        const t = a.currentTime + 0.02, fr = pattern[i++ % 4];
        const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
        lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(700, t + 2.2);
        const eg = a.createGain(); eg.gain.setValueAtTime(0.0001, t); eg.gain.exponentialRampToValueAtTime(0.03, t + 0.02); eg.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
        lp.connect(eg); eg.connect(g);
        [-3, 3].forEach((c) => { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr * Math.pow(2, c / 1200); o.connect(lp); o.start(t); o.stop(t + 3.3); });
      };
      pluck();
      this.drone = { g, timer: setInterval(pluck, 650) };
    },
    droneStop() {
      if (!this.drone) return;
      const { g, timer } = this.drone, a = this.ctx;
      this.drone = null;
      g.gain.cancelScheduledValues(a.currentTime);
      g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 1.5);
      setTimeout(() => { clearInterval(timer); try { g.disconnect(); } catch { /* ignore */ } }, 1600);
    },
  };

  // Shloka recitation with the device's Hindi voice (Web Speech API), over the tanpura drone.
  const Recite = {
    // 'recorded' (audio files, browser voice for verses without one) | 'browser' | 'off'
    mode: store.get('moksha-recite-mode', null) || (store.get('moksha-recite', true) ? 'recorded' : 'off'),
    drone: store.get('moksha-drone', true),
    get on() { return this.mode !== 'off'; },
    token: 0,
    voice() {
      if (!('speechSynthesis' in window)) return null;
      const vs = speechSynthesis.getVoices();
      return vs.find((v) => /^hi/i.test(v.lang) && /google/i.test(v.name))
        || vs.find((v) => /^hi/i.test(v.lang) && /(swara|madhur|lekha|kalpana|hemant)/i.test(v.name))
        || vs.find((v) => /^hi/i.test(v.lang))
        || vs.find((v) => /^(sa|mr|ne)/i.test(v.lang)) || null;
    },
    warned: false,
    // Browsers load voices asynchronously; wait briefly for them before deciding there are none.
    ready() {
      if (!('speechSynthesis' in window)) return Promise.resolve();
      if (speechSynthesis.getVoices().length) return Promise.resolve();
      return new Promise((res) => {
        const done = () => { speechSynthesis.removeEventListener?.('voiceschanged', done); res(); };
        speechSynthesis.addEventListener?.('voiceschanged', done);
        setTimeout(done, 2000);
      });
    },
    clip: null,
    // Play a recorded file for this verse; resolves false if it can't play.
    playFile(sh, my) {
      return new Promise((res) => {
        const el = new Audio(sh.audio);
        this.clip = el;
        el.onended = () => { if (my === this.token) this.done(); };
        el.onerror = () => res(false);
        if (this.drone) Sound.droneStart();
        this.paint(sh.ref, true);
        setTimeout(() => {
          if (my !== this.token) return res(true);
          el.play().then(() => res(true)).catch(() => res(false));
        }, 1200);
      });
    },
    async speak(sh, quiet) {
      if (this.mode === 'recorded' && sh.audio) {
        const my = ++this.token;
        if ('speechSynthesis' in window) speechSynthesis.cancel();
        if (this.clip) { this.clip.pause(); this.clip = null; }
        if (await this.playFile(sh, my)) return true;
        Sound.droneStop(); this.paint(null, false);
      }
      await this.ready();
      const v = this.voice();
      if (!v) {
        if (!quiet || !this.warned) { this.warned = true; toast(t('noVoice'), 8000); }
        return false;
      }
      const my = ++this.token;
      speechSynthesis.cancel();
      if (this.drone) Sound.droneStart();
      this.paint(sh.ref, true);
      const lines = sh.dev.split(/[।॥\n]+/).map((s) => s.trim()).filter(Boolean);
      setTimeout(() => {
        if (my !== this.token) return;
        lines.forEach((line, i) => {
          const u = new SpeechSynthesisUtterance(line);
          u.voice = v; u.lang = v.lang; u.rate = 0.7; u.pitch = 0.85; u.volume = 1;
          if (i === lines.length - 1) u.onend = u.onerror = () => { if (my === this.token) this.done(); };
          speechSynthesis.speak(u);
        });
      }, 1300);
      return true;
    },
    stop() {
      this.token++;
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      if (this.clip) { this.clip.pause(); this.clip = null; }
      this.done();
    },
    done() { Sound.droneStop(); this.paint(null, false); },
    playing: null,
    paint(ref, on) {
      this.playing = on ? ref : null;
      $$('.recite').forEach((b) => { const p = on && b.dataset.ref === ref; b.classList.toggle('playing', p); b.textContent = p ? t('stopRecite') : t('recite'); });
    },
  };
  if ('speechSynthesis' in window) { speechSynthesis.getVoices(); speechSynthesis.addEventListener?.('voiceschanged', () => {}); }

  // ================= GEOMETRY =================
  const rowOf = (n) => Math.floor((n - 1) / 9);
  function cellXY(n) {
    const r = rowOf(n), c = (n - 1) % 9;
    return { x: r % 2 === 0 ? c : 8 - c, y: 7 - r, r };
  }
  function center(n) { const { x, y } = cellXY(n); return [x * 100 + 50, y * 100 + 50]; }

  // ================= BOARD =================
  const tracks = {};
  const SNAKE_COLORS = [
    ['#37c77d', '#0f5b35', '#b6f5cf'], ['#e5506a', '#6d1424', '#ffc2cc'], ['#9d72ff', '#3a2177', '#dccdff'],
    ['#f39237', '#76380a', '#ffd9b0'], ['#2bb7dc', '#0b4b63', '#bfeeff'],
  ];

  function buildBoard() {
    let html = '';
    for (let n = 1; n <= 72; n++) {
      const { x, y, r } = cellXY(n);
      html += `<button type="button" class="cell${n === GOAL ? ' goal' : ''}" data-n="${n}"
        style="left:${(x / 9) * 100}%;top:${(y / 8) * 100}%;--hue:${M.ROWS[r].hue}"><span class="cell-in"></span></button>`;
    }
    const cells = $('#cells');
    cells.innerHTML = html;
    $$('.cell', cells).forEach((el) => {
      const n = +el.dataset.n;
      el.addEventListener('click', () => showCard(n));
      el.addEventListener('mouseenter', () => focusPath(n));
      el.addEventListener('mouseleave', () => focusPath(null));
    });
    buildLabels();
    drawPaths();
  }

  function buildLabels() {
    let labels = '';
    for (let n = 1; n <= 72; n++) {
      const sq = M.SQUARES[n];
      const { x, y, r } = cellXY(n);
      const pos = `left:${(x / 9) * 100}%;top:${(y / 8) * 100}%;--hue:${M.ROWS[r].hue}`;
      const [a, b, c] = lang === 'hi' ? [sq.d, HI.SQUARES[n][0], sq.n] : [sq.n, sq.e, sq.d];
      const mark = VIRT.has(n) ? '<i class="mk virt"></i>' : VICE.has(n) ? '<i class="mk vice"></i>' : '';
      const extra = n === GOAL ? '<span class="sunmark" aria-hidden="true"></span>' : n === 1 ? `<span class="start-tag">${esc(t('chartStart'))}</span>` : '';
      labels += `<div class="label${n === GOAL ? ' goal' : ''}" style="${pos}">${extra}<span class="num">${n}</span>${mark}<span class="lt"><span class="la">${esc(a)}</span><span class="lb">${esc(b)}</span><span class="lc">${esc(c)}</span></span></div>`;
    }
    $('#labels').innerHTML = labels;
    $$('.cell').forEach((el) => { const n = +el.dataset.n; el.setAttribute('aria-label', `${n}: ${sqName(n)}, ${sqGloss(n)}`); });
    const lotus = (hue) => `<svg viewBox="0 0 24 16" aria-hidden="true"><g fill="${hue}" stroke="#fff" stroke-opacity=".35" stroke-width=".6">
      <path d="M12 1c2.6 2.6 2.6 9.4 0 13-2.6-3.6-2.6-10.4 0-13z"/><path d="M4.2 4.8c3.4.6 6.4 5 7.8 9.2-4-1.2-7.6-4.6-7.8-9.2z" opacity=".85"/>
      <path d="M19.8 4.8c-3.4.6-6.4 5-7.8 9.2 4-1.2 7.6-4.6 7.8-9.2z" opacity=".85"/><path d="M1 10c3.2-.6 7.6 1.6 11 4-4.2.8-8.6-.6-11-4z" opacity=".7"/>
      <path d="M23 10c-3.2-.6-7.6 1.6-11 4 4.2.8 8.6-.6 11-4z" opacity=".7"/></g></svg>`;
    $('#chakras').innerHTML = M.ROWS.map((row, i) =>
      `<div class="chakra" style="--hue:${row.hue}" title="${esc(rowName(i))} · ${esc(rowTheme(i))}">${lotus(row.hue)}<span>${esc(rowName(i))}</span></div>`).reverse().join('');
  }

  function drawPaths() {
    let html = `<defs><filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#140c3c" flood-opacity=".5"/></filter></defs>`;
    for (const [a, b] of Object.entries(M.LADDERS)) html += ladderSVG(+a, +b);
    let i = 0;
    for (const [a, b] of Object.entries(M.SNAKES)) html += snakeSVG(+a, +b, i++);
    const svg = $('#paths');
    svg.innerHTML = html;
    $$('[data-track]', svg).forEach((p) => { tracks[p.dataset.track] = p; });
  }

  function ladderSVG(a, b) {
    const [x1, y1] = center(a), [x2, y2] = center(b);
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, px = -uy, py = ux;
    const w = 11, inset = 20;
    const sx = x1 + ux * inset, sy = y1 + uy * inset, ex = x2 - ux * inset, ey = y2 - uy * inset;
    const n = Math.max(2, Math.floor((L - 2 * inset) / 28));
    const f = (v) => v.toFixed(1);
    let rungs = '';
    for (let k = 1; k < n; k++) {
      const tt = k / n, cx = sx + (ex - sx) * tt, cy = sy + (ey - sy) * tt;
      rungs += `M${f(cx + px * w)} ${f(cy + py * w)}L${f(cx - px * w)} ${f(cy - py * w)}`;
    }
    const rails = `M${f(sx + px * w)} ${f(sy + py * w)}L${f(ex + px * w)} ${f(ey + py * w)}M${f(sx - px * w)} ${f(sy - py * w)}L${f(ex - px * w)} ${f(ey - py * w)}`;
    return `<g class="ladder" data-from="${a}" filter="url(#shadow)">
      <path d="${rungs}" stroke="#c48d2c" stroke-width="4.5" stroke-linecap="round" fill="none"/>
      <path d="${rails}" stroke="#7a5216" stroke-width="7.5" stroke-linecap="round" fill="none" opacity=".55"/>
      <path d="${rails}" stroke="#eec46a" stroke-width="5" stroke-linecap="round" fill="none"/>
      <path d="${rails}" stroke="#fff3c6" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".75"/>
      <path data-track="${a}" d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="none"/>
    </g>`;
  }

  function snakeSVG(a, b, i) {
    const [x1, y1] = center(a), [x2, y2] = center(b);
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, px = -uy, py = ux;
    const waves = Math.max(1.2, L / 190), amp = Math.min(30, 12 + L / 30), phase = (i % 2) * Math.PI;
    const pts = [];
    const N = 90;
    for (let k = 0; k <= N; k++) {
      const tt = k / N;
      const env = Math.pow(Math.sin(Math.PI * tt), 0.6);
      const off = amp * env * Math.sin(tt * waves * 2 * Math.PI + phase);
      pts.push([x1 + dx * tt + px * off, y1 + dy * tt + py * off]);
    }
    const P = (arr) => 'M' + arr.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L');
    const tailStart = Math.floor(N * 0.78);
    const d = P(pts), dTail = P(pts.slice(tailStart)), dBody = P(pts.slice(0, tailStart + 1));
    const [c, dark, light] = SNAKE_COLORS[i % SNAKE_COLORS.length];
    const ang = (Math.atan2(pts[0][1] - pts[3][1], pts[0][0] - pts[3][0]) * 180) / Math.PI;
    return `<g class="snake" data-from="${a}" filter="url(#shadow)">
      <path d="${dTail}" stroke="${dark}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="${dTail}" stroke="${c}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="${dBody}" stroke="${dark}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="${dBody}" stroke="${c}" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="${d}" stroke="${light}" stroke-width="3" stroke-dasharray="1.5 9" stroke-linecap="round" fill="none" opacity=".85"/>
      <g transform="translate(${x1.toFixed(1)} ${y1.toFixed(1)}) rotate(${ang.toFixed(1)})">
        <path d="M22 0 L31 0 M31 0 L36 -4 M31 0 L36 4" stroke="#ff3355" stroke-width="2" stroke-linecap="round" fill="none"/>
        <ellipse cx="4" cy="0" rx="19" ry="13" fill="${dark}"/>
        <ellipse cx="5" cy="0" rx="16" ry="10.5" fill="${c}"/>
        <circle cx="10" cy="-5.5" r="3.6" fill="#fff8d8"/><circle cx="10" cy="5.5" r="3.6" fill="#fff8d8"/>
        <circle cx="11.2" cy="-5.5" r="1.8" fill="#111"/><circle cx="11.2" cy="5.5" r="1.8" fill="#111"/>
      </g>
      <path data-track="${a}" d="${d}" fill="none" stroke="none"/>
    </g>`;
  }

  function focusPath(n) {
    const svg = $('#paths');
    $$('g.hot', svg).forEach((g) => g.classList.remove('hot'));
    if (n && (M.LADDERS[n] || M.SNAKES[n])) {
      const g = svg.querySelector(`g[data-from="${n}"]`);
      if (g) { g.classList.add('hot'); svg.classList.add('focus'); return; }
    }
    svg.classList.remove('focus');
  }

  // ================= DICE =================
  const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] };
  let spins = 0;
  function buildDice() {
    $('#dice').innerHTML = [1, 2, 3, 4, 5, 6].map((v) =>
      `<div class="face f${v}">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => `<i class="${PIPS[v].includes(k) ? 'p' : ''}"></i>`).join('')}</div>`).join('');
  }
  function rollDice(v) {
    return new Promise((res) => {
      const dice = $('#dice');
      spins += 2;
      const [rx, ry] = ROT[v];
      const jitter = REDUCED ? 0 : 360;
      dice.style.transform = `rotateX(${spins * jitter + rx}deg) rotateY(${spins * jitter + ry}deg)`;
      const wrap = dice.parentElement;
      wrap.classList.remove('rolling'); void wrap.offsetWidth; wrap.classList.add('rolling');
      setTimeout(res, REDUCED || document.hidden ? 120 : 980);
    });
  }

  // ================= TOKENS =================
  const OFFS = { 1: [[0, 0]], 2: [[-17, 0], [17, 0]], 3: [[-17, -12], [17, -12], [0, 14]], 4: [[-17, -13], [17, -13], [-17, 14], [17, 14]] };
  function offsetFor(k, total) {
    if (total <= 4) return OFFS[total][k];
    const a = (k / total) * Math.PI * 2;
    return [Math.cos(a) * 24, Math.sin(a) * 22];
  }
  function setTokenAt(el, x, y) { el.style.left = `${(x / 900) * 100}%`; el.style.top = `${(y / 800) * 100}%`; }
  function tokenEl(pid) { return $('#tokens').querySelector(`[data-pid="${CSS.escape(pid)}"]`); }

  function placeTokens() {
    const layer = $('#tokens');
    const players = state ? state.players : [];
    const groups = {};
    for (const p of players) {
      const sq = display[p.pid] ?? p.pos;
      if (sq > 0) (groups[sq] ||= []).push(p);
    }
    const keep = new Set();
    for (const p of players) {
      keep.add(p.pid);
      let el = tokenEl(p.pid);
      if (!el) {
        el = document.createElement('div');
        el.className = 'token'; el.dataset.pid = p.pid;
        layer.appendChild(el);
      }
      el.style.setProperty('--c', p.color);
      el.textContent = (p.name || '?').trim().charAt(0).toUpperCase();
      el.title = p.name;
      el.classList.toggle('active', state.turn === p.pid && !state.over);
      const sq = display[p.pid] ?? p.pos;
      el.hidden = !(sq > 0);
      if (!(sq > 0) || el.classList.contains('sliding')) continue;
      const g = groups[sq], k = g.indexOf(p);
      const [cx, cy] = center(sq), [ox, oy] = offsetFor(k, g.length);
      setTokenAt(el, cx + ox, cy + oy);
    }
    $$('.token', layer).forEach((el) => { if (!keep.has(el.dataset.pid)) el.remove(); });
  }

  function syncDisplay() {
    display = {};
    if (state) for (const p of state.players) display[p.pid] = p.pos;
    placeTokens();
  }

  function slide(pid, from) {
    return new Promise((res) => {
      const track = tracks[from], el = tokenEl(pid);
      if (!track || !el || document.hidden) return res();
      const L = track.getTotalLength(), dur = REDUCED ? 200 : 1150, t0 = performance.now();
      el.classList.add('sliding');
      const step = (now) => {
        const tt = Math.min(1, (now - t0) / dur);
        const e = tt < 0.5 ? 2 * tt * tt : 1 - Math.pow(-2 * tt + 2, 2) / 2;
        const pt = track.getPointAtLength(e * L);
        setTokenAt(el, pt.x, pt.y);
        if (tt < 1) requestAnimationFrame(step);
        else { el.classList.remove('sliding'); res(); }
      };
      requestAnimationFrame(step);
    });
  }

  function flashCell(n) {
    const el = $(`.cell[data-n="${n}"]`);
    if (!el) return;
    el.classList.remove('landed'); void el.offsetWidth; el.classList.add('landed');
  }

  // ================= CARD =================
  function showIntro() {
    lastCard = null;
    const card = $('#card');
    card.style.setProperty('--hue', '#f2c65b');
    card.innerHTML = `<h3>${esc(t('boardTitle'))}</h3>
      <p class="card-intro">${t('boardIntro1')}</p>
      <p class="card-intro" style="margin-top:10px">${esc(t('boardIntro2'))}</p>`;
  }

  function shlokaFor(n, ev) {
    const G = M.GITA || {};
    return G[n] || (ev && ev.via && G[ev.viaFrom]) || null;
  }

  function shlokaHTML(sh) {
    if (!sh) return '';
    const playing = Recite.playing === sh.ref;
    return `<div class="shloka">
      <div class="shloka-head"><span class="shloka-ref">${esc(t('gitaRef', { ref: sh.ref }))}</span>
        <button type="button" class="recite${playing ? ' playing' : ''}" data-ref="${esc(sh.ref)}">${esc(playing ? t('stopRecite') : t('recite'))}</button></div>
      <p class="shloka-dev">${esc(sh.dev)}</p>
      <p class="shloka-iast">${esc(sh.iast)}</p>
      <p class="shloka-mean">${esc(lang === 'hi' ? sh.hi : sh.en)}</p>
      ${sh.credit ? `<p class="shloka-credit">🎙 ${esc(t('chantBy'))} <a href="${esc(sh.credit.url)}" target="_blank" rel="noopener">${esc(sh.credit.by)}</a> · Wikimedia Commons · <a href="${esc(sh.credit.licenseUrl)}" target="_blank" rel="noopener">${esc(sh.credit.license)}</a></p>` : ''}
    </div>`;
  }

  function showCard(n, ev) {
    lastCard = { n, ev };
    const sq = M.SQUARES[n], r = rowOf(n), row = M.ROWS[r];
    const card = $('#card');
    card.style.setProperty('--hue', row.hue);
    let banner = '';
    if (ev && ev.via) {
      const f = ev.viaFrom;
      const vars = { sq: raw(`<b class="sk">${esc(sqName(f))}</b>`), n: f, gloss: sqGloss(f).toLowerCase(), name: raw(`<b>${esc(ev.name)}</b>`), to: n };
      banner = `<div class="banner ${ev.via === 'ladder' ? 'up' : 'down'}">${th(ev.via === 'ladder' ? 'ladderBanner' : 'snakeBanner', vars)}<small>${esc(sqText(f))}</small></div>`;
    }
    let exit = '';
    if (M.LADDERS[n]) exit = `<p class="exit up">${th('exitUp', { to: M.LADDERS[n], sq: raw(skName(M.LADDERS[n])) })}</p>`;
    else if (M.SNAKES[n]) exit = `<p class="exit down">${th('exitDown', { to: M.SNAKES[n], sq: raw(skName(M.SNAKES[n])) })}</p>`;
    const who = ev ? `<span class="who"><i class="dot" style="--c:${ev.color}"></i>${esc(t('isHere', { name: ev.name }))}</span>` : `<span>${esc(rowName(r))}</span>`;
    const hi = lang === 'hi';
    const tag = VIRT.has(n) ? `<span class="chip-s virt">${esc(t('lgVirtue'))}</span>` : VICE.has(n) ? `<span class="chip-s vice">${esc(t('lgVice'))}</span>` : '';
    card.innerHTML = `${banner}
      <div class="card-head"><span class="card-num">${n} ${tag}</span>${who}</div>
      <div class="card-dev">${sq.d}</div>
      ${hi
        ? `<h2 class="card-name hi">${esc(HI.SQUARES[n][0])}</h2><div class="card-eng iast">${esc(sq.n)}</div>`
        : `<h2 class="card-name">${esc(sq.n)}</h2><div class="card-eng">${esc(sq.e)}</div>`}
      <p class="card-text">${esc(sqText(n))}</p>
      ${exit}
      <div class="reflect"><span>${esc(t('reflect'))}</span><p>${esc(sqQ(n))}</p></div>
      ${shlokaHTML(shlokaFor(n, ev))}`;
    card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
  }

  // ================= GAME ENGINE (host / local) =================
  function newState() {
    return { v: 2, gid: rid(10), started: Date.now(), players: [], turn: null, over: false, seq: 0, ev: null, feed: [], winners: [], sixes: 0 };
  }
  function migrate(s) {
    if (!s.gid) s.gid = rid(10);
    if (!s.started) s.started = Date.now();
    for (const p of s.players) if (!Array.isArray(p.j)) p.j = [];
    return s;
  }
  const colorTaken = (s, c, pid) => s.players.some((p) => p.color === c && p.pid !== pid);
  function pushFeed(s, entry) {
    s.feed.push({ ...entry, ts: Date.now() });
    if (s.feed.length > 150) s.feed.splice(0, s.feed.length - 150);
  }

  function upsertPlayer(s, { pid, name, color }) {
    name = String(name || '').trim().slice(0, NAME_MAX) || 'Seeker';
    color = COLORS.includes(color) ? color : COLORS[0];
    let p = s.players.find((x) => x.pid === pid);
    if (p) {
      p.name = name;
      if (color !== p.color && !colorTaken(s, color, pid)) p.color = color;
      if (!p.online) { p.online = true; pushFeed(s, { k: 'sys', c: 'back', name }); }
      return 'back';
    }
    if (s.players.length >= MAX_PLAYERS) return 'full';
    if (colorTaken(s, color, pid)) color = COLORS.find((c) => !colorTaken(s, c, pid));
    p = { pid, name, color, pos: 0, done: false, place: 0, online: true, j: [] };
    s.players.push(p);
    pushFeed(s, { k: 'sys', c: 'joined', name });
    if (s.over) { s.over = false; s.turn = pid; }
    if (!s.turn) s.turn = pid;
    return 'new';
  }

  function advanceTurn(s) {
    s.sixes = 0;
    const ps = s.players;
    if (!ps.length) { s.turn = null; return; }
    const idx = ps.findIndex((p) => p.pid === s.turn);
    for (let k = 1; k <= ps.length; k++) {
      const p = ps[(idx + k + ps.length) % ps.length];
      if (!p.done && p.online) { s.turn = p.pid; return; }
    }
    const anyActive = ps.find((p) => !p.done);
    if (!anyActive) { s.turn = null; s.over = true; } else s.turn = anyActive.pid;
  }

  function doRoll(s, pid, r) {
    const p = s.players.find((x) => x.pid === pid);
    if (!p || s.turn !== pid || p.done || s.over) return null;
    s.seq++;
    const ev = { seq: s.seq, pid, name: p.name, color: p.color, roll: r, from: p.pos, path: [], via: null, viaFrom: 0, to: p.pos, note: '', extra: false, win: false };
    if (p.pos === 0) {
      if (r === 6) { ev.path = [1, 2, 3, 4, 5, 6]; p.pos = 6; ev.note = 'born'; }
      else ev.note = 'wait';
    } else {
      const target = p.pos + r;
      if (target > 72) ev.note = 'over';
      else { for (let i = p.pos + 1; i <= target; i++) ev.path.push(i); p.pos = target; }
    }
    const land = ev.path.length ? p.pos : 0;
    if (land) {
      if (M.LADDERS[land]) { ev.via = 'ladder'; ev.viaFrom = land; p.pos = M.LADDERS[land]; }
      else if (M.SNAKES[land]) { ev.via = 'snake'; ev.viaFrom = land; p.pos = M.SNAKES[land]; }
    }
    ev.to = p.pos;
    if (p.pos === GOAL) {
      p.done = true; s.winners.push(pid); p.place = s.winners.length;
      ev.win = true; ev.place = p.place;
    }
    // Journey record: r=roll, f=from, l=landing square (0 if no move), v=L/S, t=final, n=note
    (p.j ||= []).push({ r, f: ev.from, l: land, v: ev.via === 'ladder' ? 'L' : ev.via === 'snake' ? 'S' : '', t: p.pos, n: ev.note ? ev.note[0] : '' });
    pushFeed(s, { k: 'move', name: p.name, color: p.color, roll: r, from: ev.from, to: ev.to, via: ev.via, viaFrom: ev.viaFrom, note: ev.note, win: ev.win });
    if (r === 6 && !p.done && s.sixes < 2) { s.sixes++; ev.extra = true; }
    else advanceTurn(s);
    if (s.players.every((x) => x.done)) { s.over = true; s.turn = null; }
    s.ev = ev;
    return ev;
  }

  function animMs(ev) { return 1050 + ev.path.length * STEP_MS + (ev.via ? 1450 : 0) + 450; }

  function actRoll(pid) {
    if (Date.now() < busyUntil) return;
    const ev = doRoll(state, pid, d6());
    if (!ev) return;
    busyUntil = Date.now() + animMs(ev);
    commit();
  }

  function actChat(pid, text) {
    text = String(text || '').trim().slice(0, 200);
    if (!text) return;
    const p = state.players.find((x) => x.pid === pid);
    if (!p) return;
    pushFeed(state, { k: 'chat', name: p.name, color: p.color, text });
    commit();
  }

  function actRestart() {
    saveJournals(); // keep the finished journey
    for (const p of state.players) { p.pos = 0; p.done = false; p.place = 0; p.j = []; }
    state.gid = rid(10); state.started = Date.now();
    state.winners = []; state.over = false; state.sixes = 0; state.ev = null;
    state.turn = (state.players.find((p) => p.online) || state.players[0] || {}).pid || null;
    pushFeed(state, { k: 'sys', c: 'new' });
    busyUntil = 0;
    commit();
  }

  function actRemove(pid) {
    const i = state.players.findIndex((p) => p.pid === pid);
    if (i < 0) return;
    const [p] = state.players.splice(i, 1);
    if (state.turn === pid) {
      state.turn = (state.players[i] || state.players[0] || {}).pid || null;
      const cur = state.players.find((x) => x.pid === state.turn);
      if (cur && (cur.done || !cur.online)) advanceTurn(state);
    }
    pushFeed(state, { k: 'sys', c: 'left', name: p.name });
    const c = conns.get(pid);
    if (c) { try { c.send({ t: 'kicked' }); } catch { /* ignore */ } setTimeout(() => { try { c.close(); } catch { /* ignore */ } }, 300); conns.delete(pid); }
    commit();
  }

  function commit() {
    if (mode === 'host') {
      store.set(`moksha-host-${roomCode}`, state);
      store.set('moksha-last-host', roomCode);
      const msg = { t: 'state', s: state };
      for (const c of conns.values()) if (c.open) { try { c.send(msg); } catch { /* ignore */ } }
    } else if (mode === 'local') {
      store.set('moksha-local', state);
    }
    applyState(state);
  }

  // ================= JOURNEYS (save + stats) =================
  function jstats(j) {
    const s = { rolls: j.length, ups: 0, downs: 0, virt: [], vice: [], peak: 0, moves: 0 };
    for (const e of j) {
      if (e.v === 'L') s.ups++;
      if (e.v === 'S') s.downs++;
      if (e.l) {
        s.moves++;
        if (VIRT.has(e.l)) s.virt.push(e.l);
        if (VICE.has(e.l)) s.vice.push(e.l);
      }
      s.peak = Math.max(s.peak, e.t || 0, e.l || 0);
    }
    return s;
  }

  function entryFor(p) {
    return {
      id: `${state.gid}:${p.pid}`, gid: state.gid, pid: p.pid, name: p.name, color: p.color,
      mode, room: roomCode, started: state.started || Date.now(), updated: Date.now(),
      j: p.j || [], done: !!p.done, place: p.place || 0, pos: p.pos || 0,
    };
  }

  function saveJournals() {
    if (!state || !state.gid) return;
    const mine = mode === 'local' ? state.players : state.players.filter((p) => p.pid === myPid);
    const list = store.get('moksha-journals', []);
    let changed = false;
    for (const p of mine) {
      if (!p.j || !p.j.length) continue;
      const e = entryFor(p);
      const i = list.findIndex((x) => x.id === e.id);
      if (i >= 0) { if (list[i].j.length === e.j.length && list[i].name === e.name) continue; list[i] = e; }
      else list.unshift(e);
      changed = true;
    }
    if (!changed) return;
    list.sort((a, b) => b.updated - a.updated);
    store.set('moksha-journals', list.slice(0, 60));
  }

  // ================= NETWORK: HOST =================
  function startHost(code, saved) {
    mode = 'host'; roomCode = code;
    state = migrate(saved || newState());
    state.players.forEach((p) => { p.online = p.pid === myPid; });
    upsertPlayer(state, { pid: myPid, name: myName, color: myColor });
    const cur = state.players.find((p) => p.pid === state.turn);
    if (cur && !cur.online) advanceTurn(state);
    enterGame();
    openHostPeer(0);
    commit();
  }

  function openHostPeer(attempt) {
    if (typeof Peer === 'undefined') { setNet('error', t('tLib')); return; }
    setNet(attempt ? 'reclaiming' : 'connecting');
    const p = new Peer(PREFIX + roomCode, PEER_OPTS);
    peer = p;
    p.on('open', () => { if (peer === p) setNet('online'); });
    p.on('connection', (conn) => {
      conn.on('data', (m) => hostOnMessage(conn, m));
      const drop = () => hostOnClose(conn);
      conn.on('close', drop);
      conn.on('error', drop);
    });
    p.on('disconnected', () => {
      if (peer !== p || mode !== 'host') return;
      setNet('reconnecting');
      setTimeout(() => { if (peer === p && !p.destroyed && p.disconnected) { try { p.reconnect(); } catch { /* ignore */ } } }, 2000);
    });
    p.on('error', (err) => {
      if (peer !== p || mode !== 'host') return;
      if (err.type === 'unavailable-id') {
        p.destroy();
        if (attempt < 20) setTimeout(() => { if (mode === 'host' && peer === p) openHostPeer(attempt + 1); }, 4000);
        else setNet('error', t('tBusy'));
      } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
        setNet('reconnecting');
      } else console.warn('[peer]', err.type, err);
    });
  }

  function hostOnMessage(conn, m) {
    if (mode !== 'host' || !m || typeof m !== 'object') return;
    if (m.t === 'hello') {
      const pid = String(m.pid || '').slice(0, 24);
      if (!pid || pid === myPid) return;
      conn.pid = pid;
      const old = conns.get(pid);
      if (old && old !== conn) { try { old.close(); } catch { /* ignore */ } }
      conns.set(pid, conn);
      clearTimeout(offlineTimers.get(pid));
      const res = upsertPlayer(state, { pid, name: m.name, color: m.color });
      if (res === 'full') { try { conn.send({ t: 'full' }); } catch { /* ignore */ } }
      else Sound.chime();
      commit();
      return;
    }
    const pid = conn.pid;
    if (!pid || conns.get(pid) !== conn) return;
    if (m.t === 'roll') actRoll(pid);
    else if (m.t === 'chat') actChat(pid, m.text);
    else if (m.t === 'react') hostReact(pid, m.e);
  }

  function hostOnClose(conn) {
    if (mode !== 'host' || !conn.pid || conns.get(conn.pid) !== conn) return;
    conns.delete(conn.pid);
    const p = state.players.find((x) => x.pid === conn.pid);
    if (!p) return;
    p.online = false;
    commit();
    clearTimeout(offlineTimers.get(p.pid));
    offlineTimers.set(p.pid, setTimeout(() => {
      if (mode === 'host' && !p.online && state.turn === p.pid) { advanceTurn(state); commit(); }
    }, 20000));
  }

  function hostReact(pid, e) {
    if (!REACTS.includes(e)) return;
    const p = state.players.find((x) => x.pid === pid);
    if (!p) return;
    const msg = { t: 'react', name: p.name, color: p.color, e };
    for (const c of conns.values()) if (c.open) { try { c.send(msg); } catch { /* ignore */ } }
    showReact(msg);
  }

  // ================= NETWORK: CLIENT =================
  function startClient(code) {
    mode = 'client'; roomCode = code; state = null;
    enterGame();
    if (typeof Peer === 'undefined') { setNet('error', t('tLib')); return; }
    setNet('connecting');
    const p = new Peer(PEER_OPTS);
    peer = p;
    p.on('open', () => { if (peer === p) connectHost(); });
    p.on('error', (err) => {
      if (peer !== p || mode !== 'client') return;
      if (err.type === 'peer-unavailable') {
        setNet('host-missing');
        hostConn = null;
        retryConnect(4000);
      } else if (['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'].includes(err.type)) {
        setNet('reconnecting');
      } else console.warn('[peer]', err.type, err);
    });
    p.on('disconnected', () => {
      if (peer !== p || mode !== 'client') return;
      setTimeout(() => { if (peer === p && !p.destroyed && p.disconnected) { try { p.reconnect(); } catch { /* ignore */ } } }, 2000);
    });
  }

  function connectHost() {
    if (mode !== 'client' || !peer || peer.destroyed || peer.disconnected) { retryConnect(3000); return; }
    if (hostConn && hostConn.open) return;
    const c = peer.connect(PREFIX + roomCode, { reliable: true });
    hostConn = c;
    c.on('open', () => {
      if (hostConn !== c) return;
      setNet('online');
      c.send({ t: 'hello', pid: myPid, name: myName, color: myColor });
    });
    c.on('data', (m) => { if (hostConn === c) clientOnMessage(m); });
    const drop = () => {
      if (hostConn !== c) return;
      hostConn = null;
      if (mode === 'client') { setNet('reconnecting'); retryConnect(2500); renderTurn(); }
    };
    c.on('close', drop);
    c.on('error', drop);
    setTimeout(() => { if (hostConn === c && !c.open) { try { c.close(); } catch { /* ignore */ } hostConn = null; retryConnect(500); } }, 10000);
  }

  function retryConnect(ms) {
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => { if (mode === 'client') connectHost(); }, ms);
  }

  function clientOnMessage(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'state' && m.s) applyState(migrate(m.s));
    else if (m.t === 'react') showReact(m);
    else if (m.t === 'full') toast(t('tFull'));
    else if (m.t === 'kicked') { toast(t('tKicked')); leave(true); }
  }

  // ================= ACTIONS =================
  function send(m) {
    if (mode === 'client') {
      if (hostConn && hostConn.open) hostConn.send(m);
      else toast(t('tNotConn'));
      return;
    }
    if (!state) return;
    if (m.t === 'roll') actRoll(mode === 'local' ? state.turn : myPid);
    else if (m.t === 'chat') actChat(mode === 'local' ? (state.turn || state.players[0]?.pid) : myPid, m.text);
    else if (m.t === 'react') {
      if (mode === 'host') hostReact(myPid, m.e);
      else { const p = state.players.find((x) => x.pid === state.turn) || state.players[0]; if (p) showReact({ name: p.name, color: p.color, e: m.e }); }
    }
  }

  // ================= RENDER =================
  function applyState(s) {
    state = s;
    if (firstState) {
      firstState = false;
      lastSeq = s.ev ? s.ev.seq : 0;
      syncDisplay();
      if (s.ev && s.ev.path && s.ev.path.length) showCard(s.ev.to, s.ev);
    } else if (s.ev && s.ev.seq > lastSeq) {
      lastSeq = s.ev.seq;
      queue.push(s.ev);
      runQueue();
    } else if (s.ev && s.ev.seq < lastSeq) {
      lastSeq = s.ev.seq;
    }
    if (!animating && !queue.length) syncDisplay();
    saveJournals();
    renderAll();
  }

  async function runQueue() {
    if (animating) return;
    animating = true;
    renderTurn();
    while (queue.length) {
      const ev = queue.shift();
      try { await playEvent(ev); } catch (e) { console.error(e); }
    }
    animating = false;
    syncDisplay();
    renderAll();
  }

  const whoName = (ev) => (mode !== 'local' && ev.pid === myPid ? t('youName') : ev.name);

  async function playEvent(ev) {
    Sound.dice();
    await rollDice(ev.roll);
    const pid = ev.pid;
    if (!ev.path.length) {
      if (ev.note === 'wait') toast(t('tWait', { name: whoName(ev), r: ev.roll }));
      else if (ev.note === 'over') toast(t('tOver', { name: whoName(ev), r: ev.roll }));
      await sleep(250);
      return;
    }
    if (ev.note === 'born') { Sound.born(); toast(t('tBorn', { name: ev.name })); }
    for (const sq of ev.path) {
      display[pid] = sq;
      placeTokens();
      Sound.step();
      await sleep(document.hidden ? 0 : STEP_MS);
    }
    if (ev.via) {
      flashCell(ev.viaFrom);
      focusPath(ev.viaFrom);
      await sleep(document.hidden ? 0 : 220);
      if (ev.via === 'ladder') Sound.halo(); else Sound.snake();
      await slide(pid, ev.viaFrom);
      focusPath(null);
      display[pid] = ev.to;
      placeTokens();
    }
    flashCell(ev.to);
    showCard(ev.to, ev);
    if (ev.win) { Sound.win(); celebrate(ev); }
    else if (ev.extra) toast(t('tAgain', { name: whoName(ev) }));
    if (Recite.on && !document.hidden) {
      const sh = shlokaFor(ev.to, ev);
      if (sh) setTimeout(() => Recite.speak(sh, true), ev.win ? 2600 : 200);
    }
    await sleep(document.hidden ? 0 : 200);
  }

  function renderAll() {
    if (!state) return;
    renderPlayers();
    renderFeed();
    renderTurn();
    renderJourney();
    placeTokens();
  }

  function renderTurn() {
    const btn = $('#btn-roll');
    if (!state) {
      $('#turn-text').textContent = t('connecting');
      $('#turn-sub').textContent = t('lookingRoom', { code: roomCode || '' });
      btn.disabled = true; btn.textContent = t('rollDie');
      return;
    }
    const s = state;
    const cur = s.players.find((p) => p.pid === s.turn);
    let text, sub = '', can = false;
    if (!s.players.length) text = t('waitingSeekers');
    else if (s.over || !cur) {
      text = t('complete');
      sub = mode === 'client' ? t('waitHost') : t('startNew');
    } else {
      const mine = mode === 'local' || cur.pid === myPid;
      text = mode === 'local' ? t('turnOf', { name: cur.name }) : mine ? t('yourTurn') : t('turnOf', { name: cur.name });
      sub = cur.pos === 0 ? t('needSix') : t('onSq', { n: cur.pos, sq: sqName(cur.pos) });
      if (!cur.online && mode !== 'local') sub += ` · ${t('offline')}`;
      can = mine && (mode !== 'client' || !!(hostConn && hostConn.open));
    }
    $('#turn-text').textContent = text;
    $('#turn-sub').textContent = sub;
    $('#turn-dot').style.setProperty('--c', cur ? cur.color : 'transparent');
    $('#turn-dot').hidden = !cur;
    const av = $('#turn-avatar');
    av.hidden = !cur;
    if (cur) { av.style.setProperty('--c', cur.color); av.textContent = cur.name.trim().charAt(0).toUpperCase(); av.title = cur.name; }
    $('#turn-text').title = text;
    btn.disabled = !can || animating;
    btn.classList.toggle('ready', can && !animating);
    btn.textContent = cur && cur.pos === 0 ? t('rollSix') : t('rollDie');
    $('#btn-skip').hidden = !(mode === 'host' && cur && !cur.online);
  }

  function renderPlayers() {
    const ul = $('#players');
    const isHost = mode === 'host' || mode === 'local';
    ul.innerHTML = state.players.map((p) => {
      let status;
      if (p.done) status = t('liberated', { p: p.place });
      else if (!p.pos) status = t('awaiting');
      else status = `${p.pos} · ${sqName(p.pos)}`;
      const you = mode !== 'local' && p.pid === myPid ? ` <span class="p-you">${esc(t('you'))}</span>` : '';
      const online = mode === 'local' ? '' : `<i class="online${p.online ? '' : ' off'}"></i>`;
      const kick = isHost && p.pid !== myPid && !(mode === 'local' && p.pid === 'L0')
        ? `<button class="kick" data-kick="${esc(p.pid)}" aria-label="✕ ${esc(p.name)}">✕</button>` : '';
      return `<li class="${p.pid === state.turn && !state.over ? 'turn' : ''}${p.done ? ' p-done' : ''}">
        <i class="dot" style="--c:${p.color}"></i>
        <div class="p-main"><div class="p-name">${esc(p.name)}${you}</div><div class="p-status">${esc(status)}</div></div>
        ${online}${kick}</li>`;
    }).join('');
    $('#host-tools').hidden = !isHost;
  }

  function renderFeed() {
    const ol = $('#feed');
    const atBottom = ol.scrollHeight - ol.scrollTop - ol.clientHeight < 30;
    ol.innerHTML = state.feed.map((f) => {
      const who = raw(`<b style="--c:${esc(f.color || 'inherit')}">${esc(f.name)}</b>`);
      if (f.k === 'sys') return `<li class="sys">${f.c ? th(`sys_${f.c}`, { name: f.name || '' }) : esc(f.text)}</li>`;
      if (f.k === 'chat') return `<li class="chat"><b style="--c:${esc(f.color)}">${esc(f.name)}</b>: ${esc(f.text)}</li>`;
      let s = th('fRolled', { name: who, r: raw(`<b>${f.roll}</b>`) });
      if (f.note === 'wait') s += esc(t('fWait'));
      else if (f.note === 'over') s += esc(t('fOver', { n: f.from }));
      else {
        if (f.note === 'born') s += esc(t('fBorn'));
        if (f.via === 'ladder') s += ` · 🪜 ${skName(f.viaFrom)} ${esc(t('fLifts'))}`;
        else if (f.via === 'snake') s += ` · 🐍 ${skName(f.viaFrom)} ${esc(t('fDrops'))}`;
        else s += ' →';
        s += ` <b>${f.to}</b> ${skName(f.to)}`;
        if (f.win) s += ` ✦ <b>${esc(t('fMoksha'))}</b>`;
      }
      return `<li class="${f.win ? 'win' : ''}">${s}</li>`;
    }).join('');
    if (atBottom || ol.dataset.init !== '1') { ol.scrollTop = ol.scrollHeight; ol.dataset.init = '1'; }
  }

  // ---- journey panel ----
  function jpPlayer() {
    if (!state || !state.players.length) return null;
    let p = state.players.find((x) => x.pid === jpPid);
    if (!p) {
      p = (mode !== 'local' && state.players.find((x) => x.pid === myPid)) || state.players.find((x) => x.pid === state.turn) || state.players[0];
      jpPid = p.pid;
    }
    return p;
  }

  function sparkSVG(j, w = 320, h = 84) {
    const pts = [[0, 0, '']];
    for (const e of j) {
      if (!e.l) continue;
      pts.push([pts.length, e.l, 'r']);
      if (e.v) pts.push([pts.length, e.t, e.v]);
    }
    const n = Math.max(pts.length - 1, 8);
    const X = (i) => 6 + (i / n) * (w - 12), Y = (v) => h - 6 - (v / 72) * (h - 12);
    let out = `<line x1="0" x2="${w}" y1="${Y(GOAL)}" y2="${Y(GOAL)}" stroke="#f2c65b" stroke-dasharray="3 4" stroke-width="1" opacity=".7"/>`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1, k] = pts[i];
      const col = k === 'L' ? '#ffd66b' : k === 'S' ? '#ff7d93' : 'rgba(255,255,255,.75)';
      out += `<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X(x1)}" y2="${Y(y1)}" stroke="${col}" stroke-width="${k === 'r' ? 1.6 : 2.6}" stroke-linecap="round"/>`;
    }
    for (let i = 1; i < pts.length; i++) {
      const [x, v, k] = pts[i];
      if (k !== 'r') continue;
      const c = VIRT.has(v) ? '#8fe3b0' : VICE.has(v) ? '#ff9fae' : null;
      if (c) out += `<circle cx="${X(x)}" cy="${Y(v)}" r="2.8" fill="${c}"/>`;
    }
    return out;
  }

  function chipList(nums, cls) {
    if (!nums.length) return `<span class="none">${esc(t('noneYet'))}</span>`;
    const counts = new Map();
    nums.forEach((n) => counts.set(n, (counts.get(n) || 0) + 1));
    return [...counts].map(([n, c]) => `<button type="button" class="chip-s ${cls}" data-sq="${n}">${esc(sqName(n))}${c > 1 ? ` <small>×${c}</small>` : ''}</button>`).join('');
  }

  function renderJourney() {
    const p = jpPlayer();
    const who = $('#jp-who');
    if (!p) { who.innerHTML = ''; $('#jp-stats').innerHTML = ''; $('#jp-spark').innerHTML = ''; $('#jp-lists').innerHTML = ''; return; }
    who.innerHTML = state.players.length > 1 ? state.players.map((x) =>
      `<button type="button" class="${x.pid === p.pid ? 'on' : ''}" data-jp="${esc(x.pid)}" title="${esc(x.name)}"><i class="dot" style="--c:${x.color}"></i><span>${esc(x.name)}</span></button>`).join('') : '';
    const s = jstats(p.j || []);
    $('#jp-stats').innerHTML = [
      ['up', s.ups, 'sUps', '🪜'], ['down', s.downs, 'sDowns', '🐍'], ['', s.peak || '–', 'sPeak', ''],
      ['virt', s.virt.length, 'sVirt', ''], ['vice', s.vice.length, 'sVice', ''], ['', s.rolls, 'sRolls', ''],
    ].map(([c, v, k, ic]) => `<div class="stat ${c}"><b>${ic ? `${ic} ` : ''}${v}</b><span>${esc(t(k))}</span></div>`).join('');
    const moved = (p.j || []).some((e) => e.l);
    $('#jp-spark').innerHTML = moved ? sparkSVG(p.j || [])
      : `<text x="160" y="47" text-anchor="middle" fill="rgba(255,255,255,.55)" font-size="13" font-family="Jost, sans-serif">${esc(t('sparkEmpty'))}</text>`;
    $('#jp-lists').innerHTML = `<div><h4>${esc(t('virtMet'))}</h4><div class="chips">${chipList(s.virt, 'virt')}</div></div>
      <div><h4>${esc(t('viceMet'))}</h4><div class="chips">${chipList(s.vice, 'vice')}</div></div>`;
  }

  const NET_COLORS = { connecting: '#f2c65b', online: '#5bd68a', reconnecting: '#f2a33a', reclaiming: '#f2a33a', 'host-missing': '#f2a33a', error: '#ff5d5d', local: '#8f7dff' };
  let netKey = 'connecting';
  function setNet(k, msg) {
    netKey = k;
    const label = t(`net_${k}`);
    $('#net-text').textContent = label;
    $('#net').style.setProperty('--net', NET_COLORS[k] || '#888');
    $('#net').title = msg || label;
    if (msg) toast(msg);
    if (mode === 'client' && !state) {
      $('#turn-sub').textContent = k === 'host-missing' ? t('roomNotOpen', { code: roomCode }) : t('lookingRoom', { code: roomCode });
    }
  }

  // ================= FLOWCHART EXPORT =================
  const FONT_TITLE = "'Cinzel','Tiro Devanagari Hindi',serif";
  const FONT_SERIF = "'EB Garamond','Tiro Devanagari Hindi',serif";
  const FONT_DEV = "'Tiro Devanagari Sanskrit','Tiro Devanagari Hindi',serif";
  const FONT_UI = "'Jost','Noto Sans Devanagari',sans-serif";
  const FONT_HI = "'Tiro Devanagari Hindi','Noto Sans Devanagari',serif";

  async function loadFonts() {
    try {
      await Promise.all([
        document.fonts.load(`700 30px ${FONT_TITLE}`), document.fonts.load(`italic 500 20px ${FONT_SERIF}`),
        document.fonts.load(`20px ${FONT_DEV}`, 'अ'), document.fonts.load(`20px ${FONT_HI}`, 'अ'),
        document.fonts.load(`500 16px ${FONT_UI}`), document.fonts.load(`600 16px ${FONT_UI}`),
      ]);
    } catch { /* draw with fallbacks */ }
  }

  function rrect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function fitText(c, s, maxW) {
    if (c.measureText(s).width <= maxW) return s;
    while (s.length > 1 && c.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }
  function wrapText(c, s, maxW) {
    const words = s.split(' '), lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (c.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }
  function arrow(c, x1, y1, x2, y2, color, width, dash) {
    const a = Math.atan2(y2 - y1, x2 - x1), hl = 10 + width;
    c.save();
    c.strokeStyle = color; c.fillStyle = color; c.lineWidth = width; c.lineCap = 'round';
    c.setLineDash(dash || []);
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2 - Math.cos(a) * hl * 0.6, y2 - Math.sin(a) * hl * 0.6); c.stroke();
    c.setLineDash([]);
    c.beginPath(); c.moveTo(x2, y2);
    c.lineTo(x2 - hl * Math.cos(a - 0.45), y2 - hl * Math.sin(a - 0.45));
    c.lineTo(x2 - hl * Math.cos(a + 0.45), y2 - hl * Math.sin(a + 0.45));
    c.closePath(); c.fill();
    c.restore();
  }
  function pill(c, x, y, text, fg, bg, font) {
    c.font = font;
    const w = c.measureText(text).width + 14;
    c.fillStyle = bg; rrect(c, x - w / 2, y - 11, w, 22, 11); c.fill();
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y + 1);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }

  async function renderChart(entry) {
    await loadFonts();
    const hi = lang === 'hi';
    const C = {
      bg: '#fbf6ea', ink: '#2b2340', muted: '#6f6585', line: '#e2d6bb', gold: '#b8862a', goldBg: '#fff3d1',
      green: '#2f8f62', greenBg: '#e4f4ea', red: '#c23f58', redBg: '#fbe5ea', roll: '#8f86a8', head1: '#2e2870', head2: '#4b3a8a',
    };
    const W = 1240, PAD = 50, COLS = 5, NW = 204, NH = 80, GX = (W - PAD * 2 - COLS * NW) / (COLS - 1), GY = 60;
    const s = jstats(entry.j);

    // nodes & edges
    const nodes = [{ kind: 'start' }], edges = [];
    for (const e of entry.j) {
      if (!e.l) continue;
      const kind = e.l === GOAL ? 'goal' : VIRT.has(e.l) ? 'virtue' : VICE.has(e.l) ? 'vice' : 'plain';
      nodes.push({ n: e.l, kind });
      edges.push({ type: e.n === 'b' ? 'born' : 'roll', r: e.r });
      if (e.v) {
        nodes.push({ n: e.t, kind: e.t === GOAL ? 'goal' : e.v === 'L' ? 'up' : 'down' });
        edges.push({ type: e.v });
      }
    }
    const rows = Math.ceil(nodes.length / COLS);

    // measure the lists
    const meas = document.createElement('canvas').getContext('2d');
    const listFont = `19px ${hi ? FONT_HI : FONT_SERIF}`;
    meas.font = listFont;
    const listLine = (nums) => {
      if (!nums.length) return t('noneYet');
      const counts = new Map(); nums.forEach((n) => counts.set(n, (counts.get(n) || 0) + 1));
      return [...counts].map(([n, c]) => `${sqName(n)} (${n})${c > 1 ? ` ×${c}` : ''}`).join(',  ');
    };
    const vLines = wrapText(meas, listLine(s.virt), W - PAD * 2 - 40);
    const xLines = wrapText(meas, listLine(s.vice), W - PAD * 2 - 40);

    const headH = 170, statsY = headH + 28, statsH = 88;
    const altY = statsY + statsH + 54, altH = 210;
    const flowTitleY = altY + altH + 60, flowY = flowTitleY + 26;
    const flowH = rows * (NH + GY) - GY;
    const listY = flowY + flowH + 60;
    const listH = 40 + (vLines.length + xLines.length) * 28 + 60;
    const H = listY + listH + 70;

    const scale = Math.min(2, 16000 / H);
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
    const c = cv.getContext('2d');
    c.scale(scale, scale);

    // background
    c.fillStyle = C.bg; c.fillRect(0, 0, W, H);
    const hg = c.createLinearGradient(0, 0, W, headH);
    hg.addColorStop(0, C.head1); hg.addColorStop(1, C.head2);
    c.fillStyle = hg; c.fillRect(0, 0, W, headH);
    // sun motif
    const sg = c.createRadialGradient(W - 110, 85, 4, W - 110, 85, 70);
    sg.addColorStop(0, '#fff6d6'); sg.addColorStop(0.45, '#ffd36b'); sg.addColorStop(1, 'rgba(242,163,58,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(W - 110, 85, 70, 0, 7); c.fill();

    c.fillStyle = '#ffe39a'; c.font = `22px ${FONT_DEV}`; c.fillText('मोक्ष पटम्', PAD, 52);
    c.fillStyle = '#ffffff'; c.font = `700 34px ${hi ? FONT_HI : FONT_TITLE}`;
    c.fillText(fitText(c, t('chartTitle', { name: entry.name }), W - PAD * 2 - 200), PAD, 100);
    c.font = `500 18px ${FONT_UI}`; c.fillStyle = '#d9d1ef';
    const date = new Date(entry.started || entry.updated).toLocaleDateString(hi ? 'hi-IN' : undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    const result = entry.done ? t('rDone', { p: entry.place }) : entry.pos ? t('rAt', { n: `${entry.pos} · ${sqName(entry.pos)}` }) : t('rUnborn');
    c.fillText(`${date}   ·   ${result}`, PAD, 138);
    c.fillStyle = entry.color; c.beginPath(); c.arc(W - 110, 85, 16, 0, 7); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke();

    // stats tiles
    const tiles = [[t('sRolls'), s.rolls, C.ink], [t('sUps'), s.ups, C.gold], [t('sDowns'), s.downs, C.red], [t('sVirt'), s.virt.length, C.green], [t('sVice'), s.vice.length, '#c2672f'], [t('sPeak'), s.peak || '–', C.ink]];
    const tw = (W - PAD * 2 - 5 * 14) / 6;
    tiles.forEach(([label, val, col], i) => {
      const x = PAD + i * (tw + 14);
      c.fillStyle = '#ffffff'; rrect(c, x, statsY, tw, statsH, 14); c.fill();
      c.strokeStyle = C.line; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = col; c.font = `700 34px ${FONT_TITLE}`; c.textAlign = 'center';
      c.fillText(String(val), x + tw / 2, statsY + 46);
      c.fillStyle = C.muted; c.font = `500 15px ${FONT_UI}`;
      c.fillText(hi ? label : label.toUpperCase(), x + tw / 2, statsY + 72);
      c.textAlign = 'left';
    });

    // altitude chart
    c.fillStyle = C.ink; c.font = `600 20px ${hi ? FONT_HI : FONT_TITLE}`; c.fillText(t('cAlt'), PAD, altY - 16);
    const ax = PAD + 40, aw = W - PAD * 2 - 40, ay = altY, ah = altH;
    for (let r = 0; r < 8; r++) {
      const y0 = ay + ah - ((r + 1) * 9 / 72) * ah;
      c.fillStyle = M.ROWS[r].hue + '22'; c.fillRect(ax, y0, aw, (9 / 72) * ah);
    }
    c.strokeStyle = C.line; c.lineWidth = 1; c.strokeRect(ax, ay, aw, ah);
    c.fillStyle = C.muted; c.font = `13px ${FONT_UI}`; c.textAlign = 'right';
    [0, 18, 36, 54, 72].forEach((v) => c.fillText(String(v), ax - 8, ay + ah - (v / 72) * ah + 4));
    c.textAlign = 'left';
    const gy = ay + ah - (GOAL / 72) * ah;
    c.save(); c.setLineDash([6, 6]); c.strokeStyle = C.gold; c.beginPath(); c.moveTo(ax, gy); c.lineTo(ax + aw, gy); c.stroke(); c.restore();
    c.fillStyle = C.gold; c.font = `600 13px ${FONT_UI}`; c.fillText(`68 · ${sqName(GOAL)}`, ax + 6, gy - 6);
    const pts = [[0, 0, '']];
    for (const e of entry.j) { if (!e.l) continue; pts.push([pts.length, e.l, 'r']); if (e.v) pts.push([pts.length, e.t, e.v]); }
    const nX = Math.max(pts.length - 1, 10);
    const PX = (i) => ax + 10 + (i / nX) * (aw - 20), PY = (v) => ay + ah - (v / 72) * ah;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1, k] = pts[i];
      c.strokeStyle = k === 'L' ? C.gold : k === 'S' ? C.red : C.roll;
      c.lineWidth = k === 'r' ? 2 : 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(PX(x0), PY(y0)); c.lineTo(PX(x1), PY(y1)); c.stroke();
    }
    for (let i = 1; i < pts.length; i++) {
      const [x, v, k] = pts[i];
      if (k !== 'r') continue;
      c.fillStyle = VIRT.has(v) ? C.green : VICE.has(v) ? C.red : '#ffffff';
      c.strokeStyle = VIRT.has(v) || VICE.has(v) ? '#fff' : C.roll; c.lineWidth = 1.5;
      c.beginPath(); c.arc(PX(x), PY(v), 4.5, 0, 7); c.fill(); c.stroke();
    }

    // flowchart
    c.fillStyle = C.ink; c.font = `600 20px ${hi ? FONT_HI : FONT_TITLE}`; c.fillText(t('cPath'), PAD, flowTitleY);
    // legend
    const legend = [[C.greenBg, C.green, t('lgVirtue')], [C.redBg, C.red, t('lgVice')], [C.goldBg, C.gold, `🪜 ${t('lgLadder')}`], ['#f6eef8', '#9b7bb8', `🐍 ${t('lgSnake')}`]];
    let lx = W - PAD;
    c.font = `500 14px ${FONT_UI}`;
    for (let i = legend.length - 1; i >= 0; i--) {
      const [bg, fg, label] = legend[i];
      const w = c.measureText(label).width + 30;
      lx -= w;
      c.fillStyle = bg; rrect(c, lx, flowTitleY - 18, w - 8, 24, 12); c.fill();
      c.strokeStyle = fg; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = fg; c.fillText(label, lx + 10, flowTitleY - 1);
      lx -= 6;
    }
    const pos = (i) => {
      const row = Math.floor(i / COLS), k = i % COLS, col = row % 2 ? COLS - 1 - k : k;
      return { x: PAD + col * (NW + GX), y: flowY + row * (NH + GY), row };
    };
    // edges first
    for (let i = 1; i < nodes.length; i++) {
      const a = pos(i - 1), b = pos(i), e = edges[i - 1];
      const col = e.type === 'L' ? C.gold : e.type === 'S' ? C.red : C.roll;
      const width = e.type === 'L' || e.type === 'S' ? 4 : 2.2;
      const dash = e.type === 'S' ? [8, 6] : null;
      let x1, y1, x2, y2;
      if (a.row === b.row) {
        const right = b.x > a.x;
        x1 = right ? a.x + NW : a.x; x2 = right ? b.x : b.x + NW; y1 = y2 = a.y + NH / 2;
      } else { x1 = x2 = a.x + NW / 2; y1 = a.y + NH; y2 = b.y; }
      arrow(c, x1, y1, x2, y2, col, width, dash);
      const label = e.type === 'L' ? '🪜' : e.type === 'S' ? '🐍' : e.type === 'born' ? '6 🪷' : `+${e.r}`;
      const bg = e.type === 'L' ? C.goldBg : e.type === 'S' ? C.redBg : '#ffffff';
      pill(c, (x1 + x2) / 2, (y1 + y2) / 2, label, col, bg, `600 14px ${FONT_UI}`);
    }
    // nodes
    nodes.forEach((nd, i) => {
      const { x, y } = pos(i);
      let fill = '#ffffff', stroke = C.line, tag = '', tagCol = C.muted;
      if (nd.kind === 'start') { fill = C.head1; stroke = C.head1; }
      else if (nd.kind === 'virtue') { fill = C.greenBg; stroke = C.green; tag = t('lgVirtue'); tagCol = C.green; }
      else if (nd.kind === 'vice') { fill = C.redBg; stroke = C.red; tag = t('lgVice'); tagCol = C.red; }
      else if (nd.kind === 'up') { fill = C.goldBg; stroke = C.gold; tag = '▲'; tagCol = C.gold; }
      else if (nd.kind === 'down') { fill = '#f6eef8'; stroke = '#9b7bb8'; tag = '▼'; tagCol = '#9b7bb8'; }
      if (nd.kind === 'goal') {
        const g = c.createLinearGradient(x, y, x, y + NH); g.addColorStop(0, '#fff0bd'); g.addColorStop(1, '#f2c65b');
        fill = g; stroke = C.gold; tag = t('mokshaTag'); tagCol = '#7a5410';
      }
      c.save();
      c.shadowColor = 'rgba(60,40,100,.12)'; c.shadowBlur = 10; c.shadowOffsetY = 3;
      c.fillStyle = fill; rrect(c, x, y, NW, NH, 16); c.fill();
      c.restore();
      c.strokeStyle = stroke; c.lineWidth = nd.kind === 'plain' ? 1.5 : 2.2; rrect(c, x, y, NW, NH, 16); c.stroke();
      if (nd.kind === 'start') {
        c.fillStyle = '#ffe39a'; c.font = `700 22px ${hi ? FONT_HI : FONT_TITLE}`; c.textAlign = 'center';
        c.fillText(t('chartStart'), x + NW / 2, y + 36);
        c.fillStyle = '#d9d1ef'; c.font = `15px ${FONT_UI}`; c.fillText(t('chartBegin'), x + NW / 2, y + 60);
        c.textAlign = 'left';
        return;
      }
      const hue = M.ROWS[rowOf(nd.n)].hue;
      c.fillStyle = hue; c.beginPath(); c.arc(x + 26, y + NH / 2, 17, 0, 7); c.fill();
      c.fillStyle = rowOf(nd.n) >= 7 || rowOf(nd.n) === 2 ? '#2b2340' : '#ffffff';
      c.font = `700 15px ${FONT_TITLE}`; c.textAlign = 'center'; c.fillText(String(nd.n), x + 26, y + NH / 2 + 5); c.textAlign = 'left';
      c.fillStyle = C.ink;
      c.font = hi ? `24px ${FONT_DEV}` : `italic 600 22px ${FONT_SERIF}`;
      c.fillText(fitText(c, sqName(nd.n), NW - 60), x + 52, y + 38);
      c.fillStyle = C.muted; c.font = `14px ${hi ? FONT_HI : FONT_UI}`;
      c.fillText(fitText(c, sqGloss(nd.n), NW - 60), x + 52, y + 60);
      if (tag) {
        c.font = `600 11px ${FONT_UI}`; c.fillStyle = tagCol; c.textAlign = 'right';
        c.fillText(hi ? tag : tag.toUpperCase(), x + NW - 10, y + 16); c.textAlign = 'left';
      }
    });

    // lists
    let ly = listY;
    c.fillStyle = '#ffffff'; rrect(c, PAD, ly - 30, W - PAD * 2, listH - 20, 16); c.fill();
    c.strokeStyle = C.line; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = C.green; c.font = `600 18px ${FONT_UI}`; c.fillText(`${t('virtMet')} (${s.virt.length})`, PAD + 20, ly + 4);
    ly += 30; c.fillStyle = C.ink; c.font = listFont;
    vLines.forEach((l) => { c.fillText(l, PAD + 20, ly); ly += 28; });
    ly += 14;
    c.fillStyle = C.red; c.font = `600 18px ${FONT_UI}`; c.fillText(`${t('viceMet')} (${s.vice.length})`, PAD + 20, ly);
    ly += 30; c.fillStyle = C.ink; c.font = listFont;
    xLines.forEach((l) => { c.fillText(l, PAD + 20, ly); ly += 28; });

    // footer
    c.fillStyle = C.muted; c.font = `14px ${FONT_UI}`; c.textAlign = 'center';
    c.fillText(`Moksha Patam · ${t('subtitle')}`, W / 2, H - 28);
    c.textAlign = 'left';
    return cv;
  }

  const fileName = (entry) => {
    const d = new Date(entry.started || entry.updated);
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return `moksha-patam-${String(entry.name).replace(/[\\/:*?"<>|\s]+/g, '-')}-${ymd}.png`;
  };

  async function downloadChart(entry) {
    if (!entry.j.some((e) => e.l)) { toast(t('tNoMoves')); return; }
    const cv = await renderChart(entry);
    cv.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fileName(entry);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast(t('tSaved'));
    }, 'image/png');
  }

  let chartEntry = null;
  async function openChart(entry) {
    if (!entry.j.some((e) => e.l)) { toast(t('tNoMoves')); return; }
    chartEntry = entry;
    $('#chart-title').textContent = t('chartTitle', { name: entry.name });
    const cv = await renderChart(entry);
    $('#chart-img').src = cv.toDataURL('image/png');
    $('#chart-img').alt = t('chartTitle', { name: entry.name });
    $('#chart-modal').hidden = false;
  }

  function liveEntry() {
    const p = jpPlayer();
    return p ? entryFor(p) : null;
  }

  // ================= UI EFFECTS =================
  function toast(text, ms = 3200) {
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = text;
    const box = $('#toast');
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, ms);
  }

  function showReact(m) {
    const el = document.createElement('div');
    el.className = 'floater';
    el.style.left = `${10 + Math.random() * 80}vw`;
    el.innerHTML = `${esc(m.e)}<small style="background:${esc(m.color)}cc;color:#111">${esc(m.name)}</small>`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  let celPid = null;
  function celebrate(ev) {
    celPid = ev.pid;
    const mine = mode !== 'local' && ev.pid === myPid;
    $('#cel-title').textContent = mine ? t('celYou') : t('celOther', { name: ev.name });
    $('#cel-text').textContent = `${t('celText')} ${ev.place === 1 ? t('celFirst') : t('celNth', { p: ev.place })}`;
    const petals = $('#petals');
    petals.innerHTML = '';
    const tints = [['#ffd1e0', '#ff7fa8'], ['#fff3c6', '#f2c65b'], ['#ffe0c2', '#ff9933'], ['#f2e6ff', '#b58cff']];
    for (let i = 0; i < (REDUCED ? 0 : 46); i++) {
      const p = document.createElement('span');
      const [a, b] = tints[i % tints.length];
      p.className = 'petal';
      p.style.left = `${Math.random() * 100}%`;
      p.style.background = `linear-gradient(135deg, ${a}, ${b})`;
      p.style.animationDuration = `${4 + Math.random() * 5}s`;
      p.style.animationDelay = `${Math.random() * 3}s`;
      p.style.transform = `scale(${0.6 + Math.random() * 0.8})`;
      petals.appendChild(p);
    }
    $('#celebrate').hidden = false;
  }

  function stars() {
    const cv = $('#stars'), x = cv.getContext('2d');
    let w, h, st = [];
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    function resize() {
      w = innerWidth; h = innerHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      st = Array.from({ length: Math.round((w * h) / 6000) }, () => ({
        x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.2 + 0.2,
        p: Math.random() * Math.PI * 2, s: 0.3 + Math.random() * 1.2, warm: Math.random() < 0.2,
      }));
      if (REDUCED) draw(0);
    }
    function draw(tm) {
      x.clearRect(0, 0, w, h);
      for (const s of st) {
        x.globalAlpha = 0.2 + 0.6 * Math.abs(Math.sin(s.p + (tm / 1000) * s.s * 0.5));
        x.fillStyle = s.warm ? '#ffe2a8' : '#ffffff';
        x.beginPath(); x.arc(s.x, s.y, s.r, 0, 7); x.fill();
      }
    }
    let last = 0;
    function loop(tm) { if (tm - last > 50) { draw(tm); last = tm; } requestAnimationFrame(loop); }
    addEventListener('resize', resize);
    resize();
    if (!REDUCED) requestAnimationFrame(loop);
  }

  // ================= SCREENS =================
  function enterGame() {
    firstState = true; lastSeq = 0; display = {}; queue.length = 0; animating = false; jpPid = null;
    $('#tokens').innerHTML = '';
    $('#lobby').hidden = true;
    $('#game').hidden = false;
    $('#room-code').textContent = roomCode || '';
    const local = mode === 'local';
    $('#btn-invite').hidden = local;
    $('#chat').hidden = local;
    if (local) setNet('local');
    showIntro();
    renderTurn();
    window.scrollTo(0, 0);
  }

  function teardown() {
    saveJournals();
    Recite.stop();
    mode = null;
    clearTimeout(reconnectTimer);
    offlineTimers.forEach((tm) => clearTimeout(tm)); offlineTimers.clear();
    try { hostConn && hostConn.close(); } catch { /* ignore */ }
    hostConn = null;
    conns.forEach((c) => { try { c.close(); } catch { /* ignore */ } });
    conns.clear();
    try { peer && peer.destroy(); } catch { /* ignore */ }
    peer = null;
    state = null; roomCode = null; busyUntil = 0; lastCard = null;
    queue.length = 0; animating = false; display = {};
    $('#tokens').innerHTML = '';
  }

  function leave(force) {
    if (!force && mode === 'host' && !confirm(t('cClose'))) return;
    teardown();
    history.replaceState(null, '', location.pathname);
    $('#game').hidden = true;
    $('#lobby').hidden = false;
    $('#celebrate').hidden = true;
    refreshLobby();
  }

  // ================= LOBBY =================
  let inviteCode = '';
  const normCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  function readName() {
    const input = $('#name');
    const v = input.value.trim().slice(0, NAME_MAX);
    if (!v) {
      input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake');
      input.focus();
      toast(t('tName'));
      return false;
    }
    myName = v; store.set('moksha-name', v);
    Sound.ac();
    return true;
  }

  function goRoom(code) {
    history.replaceState(null, '', `?room=${code}`);
    const saved = store.get(`moksha-host-${code}`, null);
    if (saved) startHost(code, saved); else startClient(code);
  }

  function renderSwatches() {
    $('#swatches').innerHTML = COLORS.map((c) =>
      `<button type="button" class="swatch${c === myColor ? ' on' : ''}" style="--c:${c}" data-c="${c}" role="radio" aria-checked="${c === myColor}" aria-label="${c}"></button>`).join('');
  }

  function renderLocalList() {
    const all = [{ name: ($('#name').value.trim() || t('youName')), color: myColor, me: true }, ...localDraft];
    $('#local-list').innerHTML = all.map((p, i) =>
      `<div class="local-item"><i class="dot" style="--c:${p.color}"></i><span>${esc(p.name)}${p.me ? ` <span class="p-you">${esc(t('you'))}</span>` : ''}</span>${p.me ? '' : `<button data-rm="${i - 1}" aria-label="✕">✕</button>`}</div>`).join('');
  }

  function renderSaved() {
    const list = store.get('moksha-journals', []);
    $('#saved-count').textContent = list.length ? String(list.length) : '';
    if (!list.length) { $('#saved-list').innerHTML = `<p class="saved-empty">${esc(t('noSaved'))}</p>`; return; }
    $('#saved-list').innerHTML = list.map((e, i) => {
      const s = jstats(e.j);
      const d = new Date(e.started || e.updated).toLocaleDateString(lang === 'hi' ? 'hi-IN' : undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      const res = e.done ? t('rDone', { p: e.place }) : e.pos ? t('rAt', { n: e.pos }) : t('rUnborn');
      return `<div class="saved-item"><i class="dot" style="--c:${e.color}"></i>
        <div class="si-main"><div class="si-name">${esc(e.name)}</div><div class="si-meta">${esc(d)} · 🪜${s.ups} 🐍${s.downs} · ${esc(res)}</div></div>
        <button class="btn small" data-view="${i}">${esc(t('view'))}</button>
        <button class="kick" data-del="${i}" aria-label="${esc(t('del'))}" title="${esc(t('del'))}">✕</button></div>`;
    }).join('');
  }

  function refreshLobby() {
    const params = new URLSearchParams(location.search);
    inviteCode = normCode(params.get('room'));
    const hostingInvite = inviteCode && store.get(`moksha-host-${inviteCode}`, null);
    $('#invite').hidden = !inviteCode || !!hostingInvite;
    $('#invite-text').innerHTML = th('invited', { code: raw(`<b>${esc(inviteCode)}</b>`) });
    $('#btn-join-invite').hidden = !inviteCode || !!hostingInvite;
    $('#btn-create').classList.toggle('primary', !inviteCode);
    if (inviteCode) $('#join-code').value = inviteCode;

    let resume = '';
    const last = hostingInvite ? inviteCode : store.get('moksha-last-host', null);
    if (last && store.get(`moksha-host-${last}`, null)) {
      resume += `<div class="resume-item"><span>${th('roomSaved', { code: last })}</span><button class="btn small primary" data-resume-host="${esc(last)}">${esc(t('reopen'))}</button></div>`;
    }
    const loc = store.get('moksha-local', null);
    if (loc && loc.players && loc.players.length && !loc.over) {
      resume += `<div class="resume-item"><span>${esc(t('localInProgress'))}</span><button class="btn small" data-resume-local>${esc(t('resume'))}</button></div>`;
    }
    $('#resume').innerHTML = resume;
    renderLocalList();
    renderSaved();
  }

  function setupLobby() {
    $('#name').value = myName;
    renderSwatches();
    $('#swatches').addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      myColor = b.dataset.c; store.set('moksha-color', myColor);
      renderSwatches(); renderLocalList();
    });
    $('#name').addEventListener('input', renderLocalList);
    $$('.lang-toggle [data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
    $$('.tab').forEach((tb) => tb.addEventListener('click', () => {
      $$('.tab').forEach((x) => x.classList.toggle('on', x === tb));
      $$('.tabpane').forEach((p) => { p.hidden = p.dataset.pane !== tb.dataset.tab; });
    }));

    $('#btn-create').addEventListener('click', () => {
      if (!readName()) return;
      const code = rid(5, CODE_CHARS);
      history.replaceState(null, '', `?room=${code}`);
      startHost(code, null);
      setTimeout(() => toast(t('tCreated'), 4500), 600);
    });
    $('#btn-join').addEventListener('click', () => {
      if (!readName()) return;
      const code = normCode($('#join-code').value);
      if (code.length < 4) { const i = $('#join-code'); i.classList.remove('shake'); void i.offsetWidth; i.classList.add('shake'); i.focus(); return; }
      goRoom(code);
    });
    $('#join-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btn-join').click(); });
    $('#btn-join-invite').addEventListener('click', () => { if (readName()) goRoom(inviteCode); });

    $('#resume').addEventListener('click', (e) => {
      const h = e.target.closest('[data-resume-host]');
      if (h) { if (!readName()) return; goRoom(h.dataset.resumeHost); return; }
      if (e.target.closest('[data-resume-local]')) {
        if (!readName()) return;
        mode = 'local'; roomCode = null;
        state = migrate(store.get('moksha-local', null) || newState());
        enterGame();
        commit();
      }
    });

    $('#saved-list').addEventListener('click', (e) => {
      const list = store.get('moksha-journals', []);
      const v = e.target.closest('[data-view]');
      if (v) { const entry = list[+v.dataset.view]; if (entry) openChart(entry); return; }
      const d = e.target.closest('[data-del]');
      if (d && confirm(t('cDel'))) { list.splice(+d.dataset.del, 1); store.set('moksha-journals', list); renderSaved(); }
    });

    const addLocal = () => {
      const input = $('#local-name');
      const name = input.value.trim().slice(0, NAME_MAX);
      if (!name) { input.focus(); return; }
      if (localDraft.length + 1 >= MAX_PLAYERS) { toast(t('tMax', { n: MAX_PLAYERS })); return; }
      const used = new Set([myColor, ...localDraft.map((p) => p.color)]);
      localDraft.push({ name, color: COLORS.find((c) => !used.has(c)) || COLORS[0] });
      input.value = ''; input.focus();
      renderLocalList();
    };
    $('#btn-local-add').addEventListener('click', addLocal);
    $('#local-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') addLocal(); });
    $('#local-list').addEventListener('click', (e) => {
      const b = e.target.closest('[data-rm]'); if (!b) return;
      localDraft.splice(+b.dataset.rm, 1); renderLocalList();
    });
    $('#btn-local-start').addEventListener('click', () => {
      if (!readName()) return;
      mode = 'local'; roomCode = null;
      state = newState();
      [{ name: myName, color: myColor }, ...localDraft].forEach((p, i) => upsertPlayer(state, { pid: `L${i}`, ...p }));
      state.feed = [{ k: 'sys', c: 'begins', ts: Date.now() }];
      enterGame();
      commit();
    });

    refreshLobby();
  }

  // ================= GAME CONTROLS =================
  function setupGame() {
    $('#btn-roll').addEventListener('click', () => { if (!$('#btn-roll').disabled) { Sound.ac(); send({ t: 'roll' }); } });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { $('#chart-modal').hidden = true; return; }
      if ($('#game').hidden || e.repeat) return;
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (e.code === 'Space' || e.key === 'Enter') {
        if (!$('#celebrate').hidden) { $('#celebrate').hidden = true; e.preventDefault(); return; }
        if (!$('#btn-roll').disabled) { e.preventDefault(); send({ t: 'roll' }); }
      }
    });
    $('#chat').addEventListener('submit', (e) => {
      e.preventDefault();
      const i = $('#chat-input');
      if (!i.value.trim()) return;
      send({ t: 'chat', text: i.value });
      i.value = '';
    });
    $('#reacts').innerHTML = REACTS.map((r) => `<button type="button" data-r="${r}" aria-label="${r}">${r}</button>`).join('');
    let lastReact = 0;
    $('#reacts').addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]'); if (!b) return;
      if (Date.now() - lastReact < 500) return;
      lastReact = Date.now();
      send({ t: 'react', e: b.dataset.r });
    });
    $('#players').addEventListener('click', (e) => {
      const b = e.target.closest('[data-kick]'); if (!b || !state) return;
      const p = state.players.find((x) => x.pid === b.dataset.kick);
      if (p && confirm(t('cRemove', { name: p.name }))) actRemove(p.pid);
    });
    $('#btn-restart').addEventListener('click', () => { if (state && confirm(t('cRestart'))) actRestart(); });
    $('#btn-skip').addEventListener('click', () => { if (mode === 'host' && state) { advanceTurn(state); commit(); } });
    $('#btn-invite').addEventListener('click', async () => {
      const url = `${location.origin}${location.pathname}?room=${roomCode}`;
      const text = `Moksha Patam 🪷 ${t('room')} ${roomCode}`;
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        try { await navigator.share({ title: 'Moksha Patam', text, url }); return; } catch { /* fall through */ }
      }
      try { await navigator.clipboard.writeText(url); toast(t('tCopied')); }
      catch { toast(t('tShare', { url }), 8000); }
    });
    const board = $('#board');
    if (store.get('moksha-dim', false)) board.classList.add('dim');
    $('#btn-paths').addEventListener('click', () => {
      board.classList.toggle('dim');
      store.set('moksha-dim', board.classList.contains('dim'));
    });
    const muteBtn = $('#btn-mute');
    const paintMute = () => { muteBtn.textContent = Sound.muted ? '🔇' : '🔊'; };
    paintMute();
    muteBtn.addEventListener('click', () => {
      Sound.muted = !Sound.muted; store.set('moksha-muted', Sound.muted);
      if (window.__paintSoundMenu) window.__paintSoundMenu(); else paintMute();
      toast(t(Sound.muted ? 'soundOff' : 'soundOn'));
      if (!Sound.muted) Sound.chime();
    });
    // ---- Sound menu (ॐ): recitation source, tanpura drone, sound effects ----
    const omBtn = $('#btn-recite'), menu = $('#sound-menu');
    const gitaList = Object.values(M.GITA);
    const refs = new Set(gitaList.map((s) => s.ref));
    const recorded = new Set(gitaList.filter((s) => s.audio).map((s) => s.ref));
    const paintMenu = () => {
      const vals = { recite: Recite.mode, drone: Recite.drone ? 'on' : 'off', fx: Sound.muted ? 'off' : 'on' };
      $$('.seg', menu).forEach((seg) => $$('button', seg).forEach((b) => b.classList.toggle('on', b.dataset.v === vals[seg.dataset.seg])));
      $('#sm-note').textContent = Recite.mode === 'recorded' ? t('smNoteRec', { n: recorded.size, total: refs.size })
        : Recite.mode === 'browser' ? t('smNoteBrowser') : t('smNoteOff');
      omBtn.classList.toggle('off', !Recite.on);
      paintMute();
    };
    window.__paintSoundMenu = paintMenu; // re-run on language change
    paintMenu();
    const closeMenu = () => { menu.hidden = true; omBtn.setAttribute('aria-expanded', 'false'); };
    omBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
      omBtn.setAttribute('aria-expanded', String(!menu.hidden));
      if (!menu.hidden) paintMenu();
    });
    document.addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('.menu-wrap')) closeMenu(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
    menu.addEventListener('click', (e) => {
      const b = e.target.closest('.seg button');
      if (b) {
        const which = b.closest('.seg').dataset.seg, v = b.dataset.v;
        Sound.ac();
        if (which === 'recite') {
          Recite.mode = v; store.set('moksha-recite-mode', v);
          if (v === 'off') Recite.stop();
          else if (v === 'browser') Recite.ready().then(() => { if (!Recite.voice() && Recite.mode !== 'off') toast(t('noVoice'), 8000); });
        } else if (which === 'drone') {
          Recite.drone = v === 'on'; store.set('moksha-drone', Recite.drone);
          if (!Recite.drone) Sound.droneStop();
        } else if (which === 'fx') {
          Sound.muted = v === 'off'; store.set('moksha-muted', Sound.muted);
          if (!Sound.muted) Sound.chime();
        }
        paintMenu();
        return;
      }
      if (e.target.closest('#sm-test')) {
        const sample = M.GITA[19];
        if (Recite.playing) { Recite.stop(); return; }
        if (Recite.mode === 'off') { toast(t('smNoteOff')); return; }
        Recite.speak(sample);
      }
    });
    $('#card').addEventListener('click', (e) => {
      const b = e.target.closest('.recite'); if (!b) return;
      if (Recite.playing === b.dataset.ref) { Recite.stop(); return; }
      const sh = Object.values(M.GITA).find((s) => s.ref === b.dataset.ref);
      if (sh) { Sound.ac(); Recite.speak(sh); }
    });
    $('#btn-lang').addEventListener('click', () => setLang(lang === 'hi' ? 'en' : 'hi'));
    $('#btn-leave').addEventListener('click', () => leave(false));
    $('#btn-cel-close').addEventListener('click', () => { $('#celebrate').hidden = true; });
    $('#btn-cel-chart').addEventListener('click', () => {
      $('#celebrate').hidden = true;
      if (state && celPid) { jpPid = celPid; renderJourney(); const e = liveEntry(); if (e) openChart(e); }
    });

    // journey panel
    $('#jp-who').addEventListener('click', (e) => {
      const b = e.target.closest('[data-jp]'); if (!b) return;
      jpPid = b.dataset.jp; renderJourney();
    });
    $('#jp-lists').addEventListener('click', (e) => {
      const b = e.target.closest('[data-sq]'); if (b) showCard(+b.dataset.sq);
    });
    $('#btn-chart').addEventListener('click', () => { const e = liveEntry(); if (e) openChart(e); });
    $('#btn-dl').addEventListener('click', () => { const e = liveEntry(); if (e) downloadChart(e); });

    // modal
    $('#btn-chart-close').addEventListener('click', () => { $('#chart-modal').hidden = true; });
    $('#chart-modal').addEventListener('click', (e) => { if (e.target.id === 'chart-modal') $('#chart-modal').hidden = true; });
    $('#btn-chart-dl').addEventListener('click', () => { if (chartEntry) downloadChart(chartEntry); });
  }

  // ================= BOOT =================
  buildDice();
  buildBoard();
  applyStatic();
  setupLobby();
  setupGame();
  stars();
})();
