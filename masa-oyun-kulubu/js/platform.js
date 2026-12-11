/* =========================================================
   MASA — platform çekirdeği
   · oyuncu yapılandırması (lobby)
   · oyun kayıt defteri + sahne yönlendirici
   · Web Audio tabanlı sentezlenmiş ses efektleri
   ========================================================= */
(function () {
  "use strict";

  const App = (window.App = {});

  /* ---------------------------------------------------
     Yardımcılar
     --------------------------------------------------- */
  App.el = function (html) {
    const d = document.createElement("div");
    d.innerHTML = html.trim();
    return d.firstElementChild;
  };
  App.q = (sel, root) => (root || document).querySelector(sel);
  App.qa = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  App.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  App.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  App.shuffle = function (arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };
  App.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  /* ---------------------------------------------------
     Ses motoru — Web Audio API ile sentez
     --------------------------------------------------- */
  const Sfx = (App.sfx = {
    ctx: null,
    muted: false,
    master: null,
    _noise: null,

    _ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") this.ctx.resume();
      return this.ctx;
    },

    _noiseBuffer(c) {
      if (!this._noise) {
        const len = c.sampleRate;
        const buf = c.createBuffer(1, len, c.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this._noise = buf;
      }
      return this._noise;
    },

    /* basit ton */
    tone(freq, dur, type, gain, when, slideTo) {
      const c = this._ensure(); if (!c) return;
      const t = c.currentTime + (when || 0);
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain || 0.15, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur + 0.05);
    },

    /* filtrelenmiş gürültü */
    noise(dur, type, f0, f1, gain, when) {
      const c = this._ensure(); if (!c) return;
      const t = c.currentTime + (when || 0);
      const src = c.createBufferSource();
      src.buffer = this._noiseBuffer(c);
      const flt = c.createBiquadFilter();
      flt.type = type || "bandpass";
      flt.frequency.setValueAtTime(f0, t);
      if (f1) flt.frequency.exponentialRampToValueAtTime(f1, t + dur);
      flt.Q.value = 1.1;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain || 0.2, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(flt); flt.connect(g); g.connect(this.master);
      src.start(t); src.stop(t + dur + 0.05);
    },

    play(name) {
      if (this.muted) return;
      if (!this._ensure()) return;
      switch (name) {
        case "ui":
          this.tone(660, 0.07, "sine", 0.06);
          break;
        case "place":
          this.tone(420, 0.12, "triangle", 0.10, 0, 620);
          break;
        case "roll":
          this.noise(0.55, "bandpass", 500, 2200, 0.16);
          this.tone(180, 0.5, "sawtooth", 0.03, 0, 90);
          break;
        case "clack":
          this.noise(0.07, "highpass", 1800, 0, 0.24);
          this.tone(320, 0.06, "square", 0.05);
          break;
        case "hit":
          this.tone(110, 0.2, "sine", 0.22, 0, 55);
          this.noise(0.16, "lowpass", 1400, 300, 0.18);
          break;
        case "capture":
          this.tone(523, 0.16, "triangle", 0.12, 0);
          this.tone(784, 0.22, "triangle", 0.12, 0.1);
          this.tone(1047, 0.3, "sine", 0.1, 0.2);
          break;
        case "march":
          this.noise(0.05, "bandpass", 900, 0, 0.1, 0);
          this.noise(0.05, "bandpass", 1100, 0, 0.1, 0.11);
          this.noise(0.05, "bandpass", 1300, 0, 0.1, 0.22);
          break;
        case "turn":
          this.tone(587, 0.1, "sine", 0.07);
          this.tone(880, 0.14, "sine", 0.06, 0.08);
          break;
        case "win":
          [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, "triangle", 0.12, i * 0.12));
          break;
        case "lose":
          [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.32, "sine", 0.12, i * 0.13));
          break;
        case "error":
          this.tone(200, 0.16, "square", 0.07, 0, 130);
          break;
        case "alliance":
          this.tone(660, 0.18, "sine", 0.09);
          this.tone(990, 0.24, "sine", 0.08, 0.12);
          break;
        case "break":
          this.tone(440, 0.2, "sawtooth", 0.08, 0, 220);
          break;
      }
    },

    toggle() {
      this.muted = !this.muted;
      if (!this.muted) this.play("ui");
      return this.muted;
    },
  });

  /* ---------------------------------------------------
     Oyuncu yapılandırması
     --------------------------------------------------- */
  App.DIFFS = {
    easy: "Kolay",
    medium: "Orta",
    hard: "Zor",
  };

  App.config = {
    players: [
      { name: "Oyuncu 1", type: "human", diff: "medium" },
      { name: "Bot 2", type: "bot", diff: "medium" },
    ],
  };

  App.playerName = (i) => {
    const player = App.config.players[i];
    return player && player.name && player.name.trim() ? player.name.trim() : "Oyuncu " + (i + 1);
  };

  App.botLabel = function (diff) {
    return "Bot · " + (App.DIFFS[diff] || "Orta");
  };

  /* ---------------------------------------------------
     Lobby arayüzü
     --------------------------------------------------- */
  const slotsEl = App.q("#slots");
  const countEl = App.q("#playerCount");
  const summaryEl = App.q("#lobbySummary");

  function renderSlots() {
    slotsEl.innerHTML = "";
    App.config.players.forEach((p, i) => {
      const isBot = p.type === "bot";
      const slot = App.el(`
        <div class="slot" style="animation-delay:${i * 45}ms">
          <div class="slot-top">
            <span class="dot" data-dot="${i}"></span>
          <span class="slot-name">Oyuncu ${i + 1}</span>
            <div class="type-toggle">
              <button data-type="human" class="${isBot ? "" : "on"}">İnsan</button>
              <button data-type="bot" class="${isBot ? "on" : ""}">Bot</button>
            </div>
          </div>
        <label class="player-name-field">
          <span>İsim</span>
          <input data-name maxlength="18" autocomplete="off" aria-label="Oyuncu ${i + 1} adı">
        </label>
          <div class="diff-row ${isBot ? "" : "locked"}" ${isBot ? "" : 'style="display:none"'}>
            <span>Zorluk</span>
            <select data-diff>
              ${Object.keys(App.DIFFS)
                .map((d) => `<option value="${d}" ${p.diff === d ? "selected" : ""}>${App.DIFFS[d]}</option>`)
                .join("")}
            </select>
          </div>
        </div>`);

      const nameInput = slot.querySelector("[data-name]");
      nameInput.value = p.name || "";
      nameInput.addEventListener("input", () => {
        p.name = nameInput.value.trim().slice(0, 18);
      });

      slot.querySelectorAll(".type-toggle button").forEach((b) => {
        b.addEventListener("click", () => {
          p.type = b.dataset.type;
          App.sfx.play("ui");
          renderSlots();
          updateSummary();
        });
      });
      const sel = slot.querySelector("[data-diff]");
      if (sel)
        sel.addEventListener("change", () => {
          p.diff = sel.value;
          App.sfx.play("ui");
          updateSummary();
        });

      slotsEl.appendChild(slot);
    });
    App.qa("[data-dot]", slotsEl).forEach((d) => {
      d.style.background = App.slotColor(+d.dataset.dot);
    });
  }

  App.slotColor = function (i) {
    return ["#4a7c59", "#c2703f", "#4a6fa5", "#8a6aa0"][i % 4];
  };

  /* Oyun başlığında gösterilecek yapı çipleri */
  App.cfgChips = function (cfg, note) {
    const humans = cfg.filter((p) => p.human).length;
    const bots = cfg.length - humans;
    let html = `<span class="chip accent">${cfg.length} oyuncu</span>`;
    if (humans) html += `<span class="chip">${humans} insan</span>`;
    if (bots) html += `<span class="chip warm">${bots} bot</span>`;
    if (note) html += `<span class="chip">${note}</span>`;
    return html;
  };

  function updateSummary() {
    const n = App.config.players.length;
    const bots = App.config.players.filter((p) => p.type === "bot").length;
    summaryEl.textContent = n + " oyuncu" + (bots ? " · " + bots + " bot" : "");
  }

  countEl.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-n]");
    if (!b) return;
    const n = +b.dataset.n;
    if (n === App.config.players.length) return;
    App.sfx.play("ui");
    while (App.config.players.length > n) App.config.players.pop();
    while (App.config.players.length < n)
      App.config.players.push({
        name: App.config.players.length === 0 ? "Oyuncu 1" : "Bot " + (App.config.players.length + 1),
        type: App.config.players.length === 0 ? "human" : "bot",
        diff: "medium",
      });
    App.qa("button", countEl).forEach((x) => x.classList.toggle("on", +x.dataset.n === n));
    renderSlots();
    updateSummary();
  });

  /* ---------------------------------------------------
     Oyun kayıt defteri
     --------------------------------------------------- */
  const games = (App.games = {});
  App.register = function (id, def) {
    def.id = id;
    games[id] = def;
  };

  const grid = App.q("#gamesGrid");

  App.renderCards = function () {
    grid.innerHTML = "";
    Object.keys(games).forEach((id) => {
      const g = games[id];
      const p = g.players || { min: 1, max: 1 };
      const range = p.min === p.max ? p.min + " oyuncu" : p.min + "-" + p.max + " oyuncu";
      const card = App.el(`
        <article class="gcard ${g.featured ? "featured" : ""}" data-game="${id}">
          <div class="ico">${g.emoji}</div>
          <div>
            <h3>${g.title}</h3>
            <p>${g.desc}</p>
            <div class="tags">
              ${g.featured ? '<span class="tag hot">Strateji</span>' : ""}
              <span class="tag">${range}</span>
              ${p.bots ? '<span class="tag">Bot destekli</span>' : ""}
              ${p.hotseat ? '<span class="tag">Pass &amp; Play</span>' : ""}
            </div>
          </div>
        </article>`);
      card.addEventListener("click", () => App.open(id));
      grid.appendChild(card);
    });
  };

  /* ---------------------------------------------------
     Sahne
     --------------------------------------------------- */
  const stage = App.q("#stage");
  const stageTitle = App.q("#stageTitle");
  const stageMeta = App.q("#stageMeta");
  const stageBody = App.q("#stageBody");
  let cleanup = null;

  App.meta = function (html) {
    stageMeta.innerHTML = html || "";
  };

  App.open = function (id) {
    const g = games[id];
    if (!g) return;
    if (typeof cleanup === "function") { try { cleanup(); } catch (e) {} cleanup = null; }

    const cfg = App.sanitize(g);
    stageTitle.textContent = g.title;
    stageMeta.innerHTML = "";
    stageBody.innerHTML = "";
    stage.hidden = false;
    document.body.style.overflow = "hidden";
    App.sfx.play("ui");

    try {
      cleanup = g.start({
        body: stageBody,
        meta: App.meta,
        config: cfg,
        sfx: App.sfx,
        back: App.back,
      }) || null;
    } catch (err) {
      stageBody.innerHTML = '<div class="msg bad">Oyun yüklenemedi: ' + err.message + "</div>";
      console.error(err);
    }
  };

  App.back = function () {
    if (typeof cleanup === "function") { try { cleanup(); } catch (e) {} cleanup = null; }
    stageBody.innerHTML = "";
    stageMeta.innerHTML = "";
    stage.hidden = true;
    document.body.style.overflow = "";
    App.sfx.play("ui");
  };

  /* Bir oyun için oyuncu listesini hazırla:
     oyunun desteklediği sayıya kırpılır, tip/diff korunur. */
  App.sanitize = function (g) {
    const p = g.players || { min: 1, max: 1 };
    let list = App.config.players.slice(0, p.max);
    while (list.length < p.min) list.push({ type: "human", diff: "medium" });
    return list.map((s, i) => ({
      index: i,
      name: s.name && s.name.trim() ? s.name.trim() : App.playerName(i),
      color: App.slotColor(i),
      type: p.bots === false ? "human" : s.type,
      diff: s.diff || "medium",
      human: (p.bots === false ? "human" : s.type) === "human",
    }));
  };

  /* ---------------------------------------------------
     Başlangıç
     --------------------------------------------------- */
  App.q("#backBtn").addEventListener("click", App.back);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !stage.hidden) App.back();
  });

  const soundBtn = App.q("#soundBtn");
  soundBtn.addEventListener("click", () => {
    const off = App.sfx.toggle();
    soundBtn.classList.toggle("off", off);
    soundBtn.textContent = off ? "🔇" : "🔊";
  });

  renderSlots();
  updateSummary();

  window.addEventListener("DOMContentLoaded", () => App.renderCards());
  if (document.readyState !== "loading") App.renderCards();
})();
