/* =========================================================
   KLASİK OYUNLAR
   XOX · Yılan · Hafıza · Mayın Tarlası · Pong · Sayı Tahmini
   Refleks · 2048
   Hepsi lobby'deki oyuncu yapısını (insan/bot + zorluk) kullanır.
   ========================================================= */
(function () {
  "use strict";

  const { el, q, qa, sleep, shuffle, clamp, sfx } = window.App;
  const App = window.App;
  const NS = "http://www.w3.org/2000/svg";

  /* turn-başı yardımcı: sıra rozeti + skor çipleri */
  function turnBanner(cfg, idx, text) {
    return `<div class="turn-banner">
      <span class="dot" style="background:${cfg[idx].color}"></span>
      <span>${cfg[idx].name} · ${text}</span>
    </div>`;
  }
  function scoreChips(cfg, scores, active) {
    return `<div class="score-row">${cfg.map((p, i) =>
      `<span class="score-chip ${i === active ? "on" : ""}">
         <span class="dot" style="background:${p.color}"></span>${p.name}: <b>${scores[i]}</b>
       </span>`).join("")}</div>`;
  }

  /* =========================================================
     1. XOX — 2 kişi, 3 seviyeli minimax bot
     ========================================================= */
  App.register("xox", {
    title: "XOX",
    emoji: "❌",
    desc: "Klasik üç tahta. İkinci oyuncu bot ise zorluk seviyesini seç: Kolay rastgele oynar, Zor mükemmel oynar.",
    players: { min: 2, max: 2, bots: true, hotseat: true },
    start: function (ctx) {
      const cfg = ctx.config.slice();
      /* masa tek kişi ise 2. slot bot olur */
      if (App.config.players.length < 2 && cfg.length >= 2) {
        cfg[1] = { index: 1, name: "Oyuncu 2", color: App.slotColor(1), type: "bot", diff: "medium", human: false };
      }
      const bot = !cfg[1].human;
      let b = Array(9).fill(""), turn = 0, over = false;
      const wins = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

      ctx.body.innerHTML = `
        <div class="game-shell">
          <div id="xoxBanner"></div>
          <div class="xox-grid" id="xoxGrid"></div>
          <div class="msg neutral" id="xoxMsg">—</div>
          <div class="row">
            <button class="btn ghost sm" id="xoxReset">Yeniden Oyna</button>
            <button class="btn ghost sm" id="xoxMode">${bot ? "Rakip: " + App.botLabel(cfg[1].diff) : "Rakip: 2. İnsan"}</button>
          </div>
        </div>`;
      ctx.meta(App.cfgChips(cfg, bot ? "Bot: " + App.DIFFS[cfg[1].diff] : "Pass & Play"));

      const grid = q("#xoxGrid", ctx.body), msg = q("#xoxMsg", ctx.body), banner = q("#xoxBanner", ctx.body);

      const cells = [];
      for (let i = 0; i < 9; i++) {
        const c = el(`<button class="xox-cell"></button>`);
        c.addEventListener("click", () => play(i));
        grid.appendChild(c); cells.push(c);
      }

      function winnerOf() {
        for (const w of wins) if (b[w[0]] && b[w[0]] === b[w[1]] && b[w[1]] === b[w[2]]) return w;
        return null;
      }
      function moves() { return b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0); }

      function minimax(depth, isMax, me, other) {
        const w = winnerOf();
        if (w) return b[w[0]] === me ? 10 - depth : depth - 10;
        const m = moves();
        if (!m.length) return 0;
        let best = isMax ? -Infinity : Infinity;
        for (const i of m) {
          b[i] = isMax ? me : other;
          const v = minimax(depth + 1, !isMax, me, other);
          b[i] = "";
          best = isMax ? Math.max(best, v) : Math.min(best, v);
        }
        return best;
      }
      function bestMove(me, other) {
        const m = moves();
        if (!m.length) return -1;
        if (cfg[1].diff === "easy") return App.pick(m);                     /* rastgele */
        if (cfg[1].diff === "medium" && Math.random() < 0.4) return App.pick(m); /* hata payı */
        let bi = m[0], bv = -Infinity;
        for (const i of m) {
          b[i] = me;
          const v = minimax(0, false, me, other) + (Math.random() * 0.01);
          b[i] = "";
          if (v > bv) { bv = v; bi = i; }
        }
        return bi;
      }

      function paint() {
        cells.forEach((c, i) => {
          c.textContent = b[i];
          c.style.color = b[i] === "X" ? "#4a7c59" : "#c2703f";
          c.disabled = !!b[i] || over;
        });
        banner.innerHTML = turnBanner(cfg, turn, over ? "oyun bitti" : (bot && turn === 1 ? "bot oynuyor…" : "sıra sende"));
      }

      async function play(i) {
        if (over || b[i]) return;
        if (bot && turn === 1) return;
        b[i] = turn === 0 ? "X" : "O";
        sfx.play("place");
        paint();
        if (await finishCheck()) return;
        turn = 1 - turn; paint();
        if (bot && turn === 1 && !over) {
          await sleep(420);
          const m = bestMove("O", "X");
          if (m >= 0) { b[m] = "O"; sfx.play("place"); paint(); }
          if (await finishCheck()) return;
          turn = 0; paint();
        }
      }

      async function finishCheck() {
        const w = winnerOf();
        if (w) {
          over = true;
          w.forEach((i) => cells[i].classList.add("win"));
          const who = b[w[0]] === "X" ? 0 : 1;
          msg.className = "msg";
          msg.innerHTML = `🏆 <b>${cfg[who].name}</b> kazandı!`;
          sfx.play("win"); paint(); return true;
        }
        if (!moves().length) {
          over = true; msg.className = "msg warn"; msg.innerHTML = "🤝 Berabere.";
          sfx.play("ui"); paint(); return true;
        }
        return false;
      }

      function reset() {
        b = Array(9).fill(""); turn = 0; over = false;
        cells.forEach((c) => c.classList.remove("win"));
        msg.className = "msg neutral"; msg.textContent = "—";
        sfx.play("ui"); paint();
      }

      q("#xoxReset", ctx.body).onclick = reset;
      q("#xoxMode", ctx.body).onclick = () => App.back();
      paint();
      return () => {};
    },
  });

  /* =========================================================
     2. YILAN — sıralı pass & play, skor yarışı
     ========================================================= */
  App.register("snake", {
    title: "Yılan",
    emoji: "🐍",
    desc: "Her oyuncu bir koşu koşar, en yüksek skoru toplayan kazanır. Ok tuşları ya da ekran düğmeleri.",
    players: { min: 1, max: 4, bots: false, hotseat: true },
    start: function (ctx) {
      const cfg = ctx.config;
      const scores = cfg.map(() => 0);
      let idx = 0, snake, dir, nextDir, food, score, speed, alive, raf = null, timer = null;

      ctx.body.innerHTML = `
        <div class="game-shell">
          <div id="snakeBanner"></div>
          <canvas id="snakeCv" width="416" height="416"></canvas>
          <div class="msg neutral" id="snakeMsg">—</div>
          <div class="pad-keys">
            <button data-d="up">↑</button>
            <button data-d="left">←</button>
            <button data-d="down">↓</button>
            <button data-d="right">→</button>
          </div>
          <div id="snakeScores"></div>
        </div>`;
      ctx.meta(App.cfgChips(cfg, "Sırayla"));

      const cv = q("#snakeCv", ctx.body), g = cv.getContext("2d");
      const N = 21, CELL = cv.width / N;
      const banner = q("#snakeBanner", ctx.body), msg = q("#snakeMsg", ctx.body), sBox = q("#snakeScores", ctx.body);
      const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

      function reset() {
        snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
        dir = [1, 0]; nextDir = [1, 0]; score = 0; speed = 150; alive = true;
        placeFood();
        draw();
        banner.innerHTML = turnBanner(cfg, idx, "koşuda");
        msg.className = "msg neutral";
        msg.textContent = "Ok tuşlarıyla yönlendir. Yem yedikçe hızlanır.";
        sBox.innerHTML = scoreChips(cfg, scores, idx);
      }
      function placeFood() {
        do {
          food = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) };
        } while (snake.some((s) => s.x === food.x && s.y === food.y));
      }

      function step() {
        if (!alive) return;
        dir = nextDir;
        const head = { x: snake[0].x + dir[0], y: snake[0].y + dir[1] };
        if (head.x < 0 || head.y < 0 || head.x >= N || head.y >= N ||
            snake.some((s) => s.x === head.x && s.y === head.y)) {
          alive = false;
          scores[idx] += score;
          sfx.play("lose");
          sBox.innerHTML = scoreChips(cfg, scores, idx);
          if (idx < cfg.length - 1) {
            msg.className = "msg warn";
            msg.innerHTML = `<b>${cfg[idx].name}</b> ${score} skor aldı. Sıradaki: <b>${cfg[idx + 1].name}</b>`;
            banner.innerHTML = `<div class="turn-banner">Sıradaki oyuncu</div>`;
            stopLoop();
            setTimeout(() => {
              const b = el(`<div class="row"><button class="btn" id="nextPlayer">▶ ${cfg[idx + 1].name} başlasın</button></div>`);
              ctx.body.insertBefore(b, msg);
              q("#nextPlayer", b).onclick = () => { b.remove(); idx++; reset(); startLoop(); };
            }, 400);
          } else {
            finish();
          }
          draw();
          return;
        }
        snake.unshift(head);
        if (head.x === food.x && head.y === food.y) {
          score++; speed = Math.max(70, speed - 4);
          sfx.play("place");
          placeFood();
          restartLoop();
        } else snake.pop();
        draw();
      }

      function finish() {
        stopLoop();
        const best = Math.max.apply(null, scores);
        const winner = scores.indexOf(best);
        msg.className = "msg";
        msg.innerHTML = `🏆 <b>${cfg[winner].name}</b> birinci (${best} skor)`;
        banner.innerHTML = `<div class="turn-banner">Oyun bitti</div>`;
        sfx.play("win");
        sBox.innerHTML = scoreChips(cfg, scores, -1);
      }

      function draw() {
        g.fillStyle = "#f7f3ea"; g.fillRect(0, 0, cv.width, cv.height);
        g.strokeStyle = "rgba(120,105,80,.10)";
        for (let i = 0; i <= N; i++) {
          g.beginPath(); g.moveTo(i * CELL, 0); g.lineTo(i * CELL, cv.height); g.stroke();
          g.beginPath(); g.moveTo(0, i * CELL); g.lineTo(cv.width, i * CELL); g.stroke();
        }
        /* yem */
        g.fillStyle = "#c2703f";
        g.beginPath();
        g.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL * 0.36, 0, Math.PI * 2);
        g.fill();
        /* yılan */
        const col = cfg[idx].color;
        snake.forEach((s, i) => {
          g.fillStyle = i === 0 ? col : col + (i > 6 ? "55" : "cc");
          roundRect(g, s.x * CELL + 2, s.y * CELL + 2, CELL - 4, CELL - 4, 6);
        });
        /* skor */
        g.fillStyle = "#33302b";
        g.font = "bold 16px Segoe UI, sans-serif";
        g.fillText("Skor: " + score, 12, 24);
      }
      function roundRect(c, x, y, w, h, r) {
        c.beginPath();
        c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r);
        c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r);
        c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill();
      }

      function startLoop() { stopLoop(); timer = setInterval(step, speed); }
      function stopLoop() { if (timer) clearInterval(timer); timer = null; }
      function restartLoop() { if (timer) { clearInterval(timer); timer = setInterval(step, speed); } }

      function onKey(e) {
        const k = e.key;
        const map = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };
        const d = map[k];
        if (!d) return;
        e.preventDefault();
        const nd = DIRS[d];
        if (nd[0] === -dir[0] && nd[1] === -dir[1]) return;
        nextDir = nd;
      }
      document.addEventListener("keydown", onKey, { passive: false });
      qa("[data-d]", ctx.body).forEach((btn) => {
        btn.addEventListener("click", () => {
          const nd = DIRS[btn.dataset.d];
          if (!(nd[0] === -dir[0] && nd[1] === -dir[1])) nextDir = nd;
        });
      });

      reset(); startLoop();
      return () => { document.removeEventListener("keydown", onKey); stopLoop(); };
    },
  });

  /* =========================================================
     3. HAFIZA — sıralı eşleştirme, tur puanlı
     ========================================================= */
  App.register("memory", {
    title: "Hafıza",
    emoji: "🃏",
    desc: "Kartları eşleştir. Eşleşme bulursan puan senin ve sıra sende kalır; bulamazsan sıra geçer.",
    players: { min: 1, max: 4, bots: false, hotseat: true },
    start: function (ctx) {
      const cfg = ctx.config;
      const EMOJI = ["🍎", "🌙", "⭐", "🍀", "🎈", "🔑", "🎵", "🐟", "🌵", "🎁"];
      const pairCount = cfg.length > 2 ? 10 : 8;
      const deck = shuffle(EMOJI.slice(0, pairCount).concat(EMOJI.slice(0, pairCount)));
      const scores = cfg.map(() => 0);
      let idx = 0, flipped = [], matched = 0, lock = false, timer = null;

      ctx.body.innerHTML = `
        <div class="game-shell">
          <div id="memBanner"></div>
          <div class="mem-grid" id="memGrid"></div>
          <div class="msg neutral" id="memMsg">İki kart çevir, eşleştir.</div>
          <div id="memScores"></div>
        </div>`;
      ctx.meta(App.cfgChips(cfg, "Sırayla"));

      const grid = q("#memGrid", ctx.body), msg = q("#memMsg", ctx.body);
      const banner = q("#memBanner", ctx.body), sBox = q("#memScores", ctx.body);
      banner.innerHTML = turnBanner(cfg, idx, "sıra sende");
      sBox.innerHTML = scoreChips(cfg, scores, idx);

      deck.forEach((e, i) => {
        const c = el(`<div class="mem-card"><span>${e}</span></div>`);
        c.addEventListener("click", () => flip(c, e, i));
        grid.appendChild(c);
      });

      function flip(card, emoji, i) {
        if (lock || card.classList.contains("flipped") || card.classList.contains("done")) return;
        sfx.play("ui");
        card.classList.add("flipped");
        flipped.push({ card, emoji, i });
        if (flipped.length < 2) return;

        lock = true;
        const [a, b2] = flipped;
        if (a.emoji === b2.emoji) {
          setTimeout(() => {
            a.card.classList.add("done"); b2.card.classList.add("done");
            a.card.classList.remove("flipped"); b2.card.classList.remove("flipped");
            scores[idx]++; matched++;
            sfx.play("capture");
            flipped = []; lock = false;
            sBox.innerHTML = scoreChips(cfg, scores, idx);
            msg.className = "msg";
            msg.textContent = `${cfg[idx].name} eşleştirdi! (${scores[idx]} puan)`;
            if (matched === pairCount) {
              const best = Math.max.apply(null, scores);
              const w = scores.indexOf(best);
              banner.innerHTML = `<div class="turn-banner">Oyun bitti</div>`;
              msg.className = "msg";
              msg.innerHTML = `🏆 <b>${cfg[w].name}</b> kazandı (${best} puan)`;
              sBox.innerHTML = scoreChips(cfg, scores, -1);
              sfx.play("win");
            }
          }, 520);
        } else {
          setTimeout(() => {
            a.card.classList.remove("flipped"); b2.card.classList.remove("flipped");
            flipped = []; lock = false;
            idx = (idx + 1) % cfg.length;
            banner.innerHTML = turnBanner(cfg, idx, "sıra sende");
            sBox.innerHTML = scoreChips(cfg, scores, idx);
            msg.className = "msg neutral";
            msg.textContent = `${cfg[idx].name} oynuyor.`;
          }, 780);
        }
      }
      return () => {};
    },
  });

  /* =========================================================
     4. MAYIN TARLASI — tek kişilik klasik
     ========================================================= */
  App.register("mine", {
    title: "Mayın Tarlası",
    emoji: "💣",
    desc: "9×9 tarla, 10 mayın. Bayrakla işaretle, sayıları çözümle, patlamadan temizle.",
    players: { min: 1, max: 1, bots: false },
    start: function (ctx) {
      const N = 9, MINES = 10;
      let cells, opened, flagged, over, started, flags, t0, tick = null;

      ctx.body.innerHTML = `
        <div class="game-shell">
          <div class="row">
            <span class="chip">💣 <b id="mLeft">${MINES}</b></span>
            <span class="chip">⏱ <b id="mTime">0</b>s</span>
            <button class="btn ghost sm" id="mFlagMode">🏳 Bayrak: Kapalı</button>
            <button class="btn ghost sm" id="mReset">Yeni Oyun</button>
          </div>
          <div class="mine-grid" id="mGrid"></div>
          <div class="msg neutral" id="mMsg">Sol tık aç, sağ tık (veya bayrak modu) işaretle.</div>
        </div>`;
      ctx.meta(`<span class="chip accent">Tek oyuncu</span><span class="chip">10 mayın</span>`);

      const grid = q("#mGrid", ctx.body), msg = q("#mMsg", ctx.body);
      let flagMode = false;
      const cellsEls = [];

      function reset() {
        cells = []; opened = 0; flags = 0; over = false; started = false;
        grid.innerHTML = ""; cellsEls.length = 0;
        if (tick) clearInterval(tick); tick = null; t0 = 0;
        q("#mTime", ctx.body).textContent = "0";
        for (let i = 0; i < N * N; i++) {
          cells.push({ mine: false, open: false, flag: false, n: 0 });
          const c = el(`<div class="mine-cell"></div>`);
          c.addEventListener("click", () => reveal(i));
          c.addEventListener("contextmenu", (e) => { e.preventDefault(); toggleFlag(i); });
          grid.appendChild(c); cellsEls.push(c);
        }
        msg.className = "msg neutral";
        msg.textContent = "Sol tık aç, sağ tık (veya bayrak modu) işaretle.";
      }

      function neighbors(i) {
        const x = i % N, y = Math.floor(i / N), out = [];
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx, ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < N && ny < N) out.push(ny * N + nx);
          }
        return out;
      }

      function plant(safe) {
        let placed = 0;
        while (placed < MINES) {
          const i = Math.floor(Math.random() * N * N);
          if (i === safe || cells[i].mine) continue;
          cells[i].mine = true; placed++;
        }
        cells.forEach((c, i) => {
          c.n = neighbors(i).filter((j) => cells[j].mine).length;
        });
        started = true; t0 = 0;
        tick = setInterval(() => { t0++; q("#mTime", ctx.body).textContent = t0; }, 1000);
      }

      function reveal(i) {
        if (over) return;
        if (flagMode && !cells[i].open) { toggleFlag(i); return; }
        if (cells[i].flag || cells[i].open) return;
        if (!started) plant(i);
        if (cells[i].mine) { explode(i); return; }
        flood(i);
        checkWin();
        render();
      }

      function flood(i) {
        const stack = [i];
        while (stack.length) {
          const k = stack.pop();
          const c = cells[k];
          if (c.open || c.flag) continue;
          c.open = true; opened++;
          if (c.n === 0) neighbors(k).forEach((j) => { if (!cells[j].open) stack.push(j); });
        }
      }

      function toggleFlag(i) {
        if (over || cells[i].open) return;
        cells[i].flag = !cells[i].flag;
        flags += cells[i].flag ? 1 : -1;
        sfx.play("ui");
        q("#mLeft", ctx.body).textContent = MINES - flags;
        render();
      }

      function explode(i) {
        over = true; if (tick) clearInterval(tick);
        cells.forEach((c) => { if (c.mine) c.open = true; });
        cellsEls[i].classList.add("mine");
        msg.className = "msg bad";
        msg.innerHTML = "💥 <b>Patladın!</b> Yeni oyun dene.";
        sfx.play("lose");
        render();
      }

      function checkWin() {
        if (opened === N * N - MINES) {
          over = true; if (tick) clearInterval(tick);
          msg.className = "msg";
          msg.innerHTML = `🏆 <b>Tarı temizledin!</b> Süre: ${t0} sn`;
          sfx.play("win");
        }
      }

      function render() {
        cells.forEach((c, i) => {
          const e = cellsEls[i];
          e.className = "mine-cell" + (c.open ? " open" : "") + (c.flag ? " flag" : "");
          if (c.open && c.mine) e.classList.add("mine");
          e.textContent = c.open ? (c.mine ? "💣" : (c.n || "")) : (c.flag ? "🚩" : "");
          if (c.open && !c.mine && c.n) e.classList.add("m" + c.n);
          else e.classList.remove("m1","m2","m3","m4","m5","m6");
        });
      }

      q("#mReset", ctx.body).onclick = () => { sfx.play("ui"); reset(); };
      q("#mFlagMode", ctx.body).onclick = (e) => {
        flagMode = !flagMode;
        e.target.textContent = "🏳 Bayrak: " + (flagMode ? "Açık" : "Kapalı");
        sfx.play("ui");
      };

      reset();
      return () => { if (tick) clearInterval(tick); };
    },
  });

  /* =========================================================
     5. PONG — 1 insan + bot ya da 2 insan (W/S vs ↑/↓)
     ========================================================= */
  App.register("pong", {
    title: "Pong",
    emoji: "🏓",
    desc: "İki oyuncu ya da bot rakip. Zorluk, rakip yapay zekâsının paddle tepkisini belirler.",
    players: { min: 1, max: 2, bots: true, hotseat: true },
    start: function (ctx) {
      const cfg = ctx.config;
      const vsBot = cfg.length < 2 || !cfg[1].human;
      const botDiff = (!cfg.length || !cfg[1] || cfg[1].human) ? "medium" : cfg[1].diff;
      const cfg2 = vsBot
        ? [cfg[0], { index: 1, name: "Bot", color: "#c2703f", type: "bot", diff: botDiff, human: false }]
        : cfg;
      const score = [0, 0];
      let raf = null, over = false;

      ctx.body.innerHTML = `
        <div class="game-shell">
          <div class="score-row" id="pongScore"></div>
          <canvas id="pongCv" width="640" height="380"></canvas>
          <div class="msg neutral" id="pongMsg">5 sayıya ulaşan kazanır. Sol: W/S — Sağ: ↑/↓</div>
          <div class="pad-keys">
            <button data-p="0" data-d="-1">▲</button><button data-p="0" data-d="1">▼</button>
            ${vsBot ? "" : `<button data-p="1" data-d="-1">↑</button><button data-p="1" data-d="1">↓</button>`}
          </div>
          <button class="btn ghost sm" id="pongReset">Yeniden Oyna</button>
        </div>`;
      ctx.meta(App.cfgChips(cfg2, vsBot ? "Bot rakip: " + App.DIFFS[botDiff] : "2 İnsan"));

      const cv = q("#pongCv", ctx.body), g = cv.getContext("2d");
      const msg = q("#pongMsg", ctx.body), sBox = q("#pongScore", ctx.body);

      const W = cv.width, H = cv.height, PH = 74, PW = 11;
      const P = [
        { x: 12, y: H / 2 - PH / 2, s: 0, spd: 6.4 },
        { x: W - 12 - PW, y: H / 2 - PH / 2, s: 0, spd: 6.4 },
      ];
      const ball = { x: W / 2, y: H / 2, vx: 5.4, vy: 3.1, r: 7 };
      const keys = { w: false, s: false, up: false, down: false };

      function resetBall(dir) {
        ball.x = W / 2; ball.y = H / 2;
        ball.vx = 5.4 * dir; ball.vy = (Math.random() * 2 - 1) * 3.4;
      }
      function botSpeed() {
        return botDiff === "easy" ? 3.6 : botDiff === "medium" ? 5.4 : 7.4;
      }

      function loop() {
        if (over) return;
        /* kontroller */
        if (keys.w) P[0].y -= P[0].spd;
        if (keys.s) P[0].y += P[0].spd;
        if (!vsBot) {
          if (keys.up) P[1].y -= P[1].spd;
          if (keys.down) P[1].y += P[1].spd;
        } else {
          /* bot: topun yarısını takip et, zorluk tepkiyi sınırlar */
          const target = ball.y - PH / 2;
          const diff = cfg2[1].diff || "medium";
          if (diff === "easy") {
            if (Math.random() < 0.94) P[1].y += (target - P[1].y) * 0.05;
          } else if (diff === "medium") {
            P[1].y += clamp((target - P[1].y) * 0.14, -botSpeed(), botSpeed());
          } else {
            const aim = ball.vx > 0 ? target : H / 2 - PH / 2;
            P[1].y += clamp((aim - P[1].y) * 0.2, -botSpeed(), botSpeed());
          }
        }
        P.forEach((p) => (p.y = clamp(p.y, 0, H - PH)));

        ball.x += ball.vx; ball.y += ball.vy;
        if (ball.y - ball.r < 0 || ball.y + ball.r > H) { ball.vy *= -1; sfx.play("ui"); }
        if (ball.y - ball.r < 0) ball.y = ball.r;
        if (ball.y + ball.r > H) ball.y = H - ball.r;

        /* paddle çarpışması */
        P.forEach((p, i) => {
          if (ball.x - ball.r < p.x + PW && ball.x + ball.r > p.x &&
              ball.y > p.y - 6 && ball.y < p.y + PH + 6 &&
              (i === 0 ? ball.vx < 0 : ball.vx > 0)) {
            ball.vx = -ball.vx * 1.045;
            ball.vx = clamp(ball.vx, -12, 12);
            const off = (ball.y - (p.y + PH / 2)) / (PH / 2);
            ball.vy = off * 5.2 + ball.vy * 0.4;
            sfx.play("clack");
          }
        });

        if (ball.x < -30) { score[1]++; onPoint(1); }
        if (ball.x > W + 30) { score[0]++; onPoint(0); }

        draw();
        raf = requestAnimationFrame(loop);
      }

      function onPoint(who) {
        sfx.play(who === 0 ? "capture" : "hit");
        sBox.innerHTML = scoreChips(cfg2, score, -1);
        if (score[who] >= 5) {
          over = true;
          msg.className = "msg";
          msg.innerHTML = `🏆 <b>${cfg2[who].name}</b> kazandı (${score[0]} - ${score[1]})`;
          sfx.play("win");
          draw();
          return;
        }
        resetBall(who === 0 ? 1 : -1);
      }

      function draw() {
        g.fillStyle = "#2f3a34"; g.fillRect(0, 0, W, H);
        g.strokeStyle = "rgba(255,255,255,.22)"; g.setLineDash([8, 12]); g.lineWidth = 3;
        g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.setLineDash([]);
        g.fillStyle = "rgba(255,255,255,.85)";
        g.font = "bold 34px Segoe UI, sans-serif"; g.textAlign = "center";
        g.fillText(score[0], W / 2 - 70, 46); g.fillText(score[1], W / 2 + 70, 46);
        g.fillStyle = cfg2[0].color; roundRectG(g, P[0].x, P[0].y, PW, PH, 5);
        g.fillStyle = cfg2[1].color; roundRectG(g, P[1].x, P[1].y, PW, PH, 5);
        g.fillStyle = "#f4efe6";
        g.beginPath(); g.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); g.fill();
      }
      function roundRectG(c, x, y, w, h, r) {
        c.beginPath(); c.moveTo(x + r, y);
        c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill();
      }

      function onDown(e) {
        const k = e.key;
        if (k === "w" || k === "W") keys.w = true;
        if (k === "s" || k === "S") keys.s = true;
        if (k === "ArrowUp") { keys.up = true; e.preventDefault(); }
        if (k === "ArrowDown") { keys.down = true; e.preventDefault(); }
      }
      function onUp(e) {
        const k = e.key;
        if (k === "w" || k === "W") keys.w = false;
        if (k === "s" || k === "S") keys.s = false;
        if (k === "ArrowUp") keys.up = false;
        if (k === "ArrowDown") keys.down = false;
      }
      document.addEventListener("keydown", onDown);
      document.addEventListener("keyup", onUp);
      qa("[data-p]", ctx.body).forEach((b) => {
        const on = (e) => { e.preventDefault(); keys[b.dataset.p === "0" ? (b.dataset.d === "-1" ? "w" : "s") : (b.dataset.d === "-1" ? "up" : "down")] = true; };
        const off = (e) => { e.preventDefault(); keys[b.dataset.p === "0" ? (b.dataset.d === "-1" ? "w" : "s") : (b.dataset.d === "-1" ? "up" : "down")] = false; };
        b.addEventListener("pointerdown", on);
        b.addEventListener("pointerup", off);
        b.addEventListener("pointerleave", off);
      });
      q("#pongReset", ctx.body).onclick = () => {
        score[0] = score[1] = 0; over = false;
        P[0].y = P[1].y = H / 2 - PH / 2;
        resetBall(1);
        msg.className = "msg neutral"; msg.textContent = "5 sayıya ulaşan kazanır.";
        sBox.innerHTML = scoreChips(cfg2, score, -1);
        sfx.play("ui");
        if (raf) cancelAnimationFrame(raf);
        loop();
      };

      sBox.innerHTML = scoreChips(cfg2, score, -1);
      raf = requestAnimationFrame(loop);
      return () => {
        document.removeEventListener("keydown", onDown);
        document.removeEventListener("keyup", onUp);
        if (raf) cancelAnimationFrame(raf);
      };
    },
  });

  /* =========================================================
     6. SAYI TAHMİNİ — sıralı, ilk bilen kazanır
     ========================================================= */
  App.register("guess", {
    title: "Sayı Tahmini",
    emoji: "🔢",
    desc: "1 ile 100 arasında gizli sayı. Oyuncular sırayla tahmin eder, ilk bilen turu kazanır.",
    players: { min: 1, max: 4, bots: false, hotseat: true },
    start: function (ctx) {
      const cfg = ctx.config;
      const scores = cfg.map(() => 0);
      let idx = 0, secret = 0, tries = 0, history = [], round = 1, over = false;

      ctx.body.innerHTML = `
        <div class="game-shell">
          <div id="gBanner"></div>
          <div class="card-box">
            <div class="hint">Gizli sayı</div>
            <div class="guess-num">?</div>
            <div class="guess-log" id="gLog" style="margin:14px auto"></div>
            <div class="row">
              <input type="number" class="num-input" id="gIn" min="1" max="100" value="50">
              <button class="btn" id="gGo">Tahmin Et</button>
            </div>
            <div class="msg neutral" id="gMsg" style="margin-top:14px">—</div>
          </div>
          <div id="gScores"></div>
        </div>`;
      ctx.meta(App.cfgChips(cfg, "Tur " + round));

      const msg = q("#gMsg", ctx.body), logEl = q("#gLog", ctx.body);
      const banner = q("#gBanner", ctx.body), sBox = q("#gScores", ctx.body);
      const input = q("#gIn", ctx.body);

      function newRound() {
        secret = 1 + Math.floor(Math.random() * 100);
        tries = 0; history = [];
        logEl.innerHTML = "";
        banner.innerHTML = turnBanner(cfg, idx, "tur " + round);
        sBox.innerHTML = scoreChips(cfg, scores, idx);
        msg.className = "msg neutral";
        msg.textContent = `${cfg[idx].name}, tahminini gir.`;
      }

      function guess() {
        if (over) return;
        const v = clamp(+input.value || 0, 1, 100);
        input.value = v;
        tries++;
        sfx.play("place");
        if (v === secret) {
          scores[idx]++;
          msg.className = "msg";
          msg.innerHTML = `🎉 <b>${cfg[idx].name}</b> bildi! (${tries} deneme) +1 puan`;
          sfx.play("capture");
          sBox.innerHTML = scoreChips(cfg, scores, idx);
          over = true;
          setTimeout(() => {
            over = false; round++;
            idx = (idx + 1) % cfg.length;
            ctx.meta(App.cfgChips(cfg, "Tur " + round));
            newRound();
          }, 1400);
          return;
        }
        const dir = v < secret ? "↑ Daha büyük" : "↓ Daha küçük";
        history.push(`${v} ${v < secret ? "↑" : "↓"}`);
        logEl.innerHTML = history.map((h) => `<span>${h}</span>`).join("");
        msg.className = "msg warn";
        msg.textContent = dir;
        idx = (idx + 1) % cfg.length;
        banner.innerHTML = turnBanner(cfg, idx, "tur " + round);
        sBox.innerHTML = scoreChips(cfg, scores, idx);
        setTimeout(() => {
          if (!over) { msg.className = "msg neutral"; msg.textContent = `${cfg[idx].name}, tahminini gir.`; }
        }, 700);
      }

      q("#gGo", ctx.body).onclick = guess;
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") guess(); });
      newRound();
      return () => {};
    },
  });

  /* =========================================================
     7. REFLEKS — sıralı tepki ölçümü
     ========================================================= */
  App.register("reaction", {
    title: "Refleks",
    emoji: "⚡",
    desc: "Her oyuncu sırasıyla pad yeşile döndüğünde tıklar. En hızlı tepki veren kazanır.",
    players: { min: 1, max: 4, bots: false, hotseat: true },
    start: function (ctx) {
      const cfg = ctx.config;
      const results = cfg.map(() => null);
      let idx = 0, phase = "idle", t0 = 0, to = null;

      ctx.body.innerHTML = `
        <div class="game-shell">
          <div id="rBanner"></div>
          <div class="reaction-pad" id="rPad">Başlamak için tıkla</div>
          <div class="msg neutral" id="rMsg">Yeşile döndüğünde tıkla — erken tıklarsan o tur geçersiz.</div>
          <div id="rScores"></div>
          <button class="btn ghost sm" id="rReset">Yeniden Oyna</button>
        </div>`;
      ctx.meta(App.cfgChips(cfg, "Sırayla"));

      const pad = q("#rPad", ctx.body), msg = q("#rMsg", ctx.body);
      const banner = q("#rBanner", ctx.body), sBox = q("#rScores", ctx.body);

      function renderScores(active) {
        sBox.innerHTML = `<div class="score-row">${cfg.map((p, i) =>
          `<span class="score-chip ${i === active ? "on" : ""}">
            <span class="dot" style="background:${p.color}"></span>${p.name}: <b>${results[i] === null ? "—" : results[i] + " ms"}</b>
          </span>`).join("")}</div>`;
      }
      function startTurn() {
        if (idx >= cfg.length) return finish();
        banner.innerHTML = turnBanner(cfg, idx, "hazır mısın?");
        pad.className = "reaction-pad";
        pad.textContent = "Başlamak için tıkla";
        phase = "idle";
        renderScores(idx);
        msg.className = "msg neutral";
        msg.textContent = `${cfg[idx].name}: pad'e tıkla, yeşile dönünce tekrar tıkla.`;
      }
      function finish() {
        const valid = results.map((r, i) => ({ r, i })).filter((x) => x.r !== null);
        if (!valid.length) { msg.textContent = "Geçerli ölçüm yok."; return; }
        valid.sort((a, b) => a.r - b.r);
        const w = valid[0];
        banner.innerHTML = `<div class="turn-banner">Oyun bitti</div>`;
        pad.className = "reaction-pad";
        pad.innerHTML = `🏆 <b>${cfg[w.i].name}</b><br><span style="font-size:15px">${w.r} ms</span>`;
        msg.className = "msg";
        msg.innerHTML = valid.map((v) => `${cfg[v.i].name}: <b>${v.r} ms</b>`).join(" · ");
        renderScores(-1);
        sfx.play("win");
        phase = "done";
      }
      pad.addEventListener("click", () => {
        if (phase === "done") return;
        if (phase === "idle") {
          phase = "wait";
          pad.className = "reaction-pad";
          pad.textContent = "Bekle…";
          msg.className = "msg warn";
          msg.textContent = "Şimdi değil! Yeşile dönünce tıkla.";
          to = setTimeout(() => {
            phase = "go";
            pad.className = "reaction-pad ready";
            pad.textContent = "TIKLA!";
            t0 = performance.now();
            sfx.play("turn");
          }, 1400 + Math.random() * 3200);
          return;
        }
        if (phase === "wait") {
          clearTimeout(to);
          phase = "idle";
          pad.className = "reaction-pad early";
          pad.textContent = "Erken tıkladın!";
          msg.className = "msg bad";
          msg.textContent = "Bu tur geçersiz. Tekrar dene.";
          sfx.play("error");
          setTimeout(startTurn, 1100);
          return;
        }
        if (phase === "go") {
          const ms = Math.round(performance.now() - t0);
          results[idx] = ms;
          sfx.play("capture");
          msg.className = "msg";
          msg.innerHTML = `<b>${cfg[idx].name}</b>: ${ms} ms`;
          phase = "idle";
          idx++;
          setTimeout(startTurn, 1100);
        }
      });
      q("#rReset", ctx.body).onclick = () => {
        results.fill(null); idx = 0; clearTimeout(to);
        sfx.play("ui"); startTurn();
      };

      startTurn();
      return () => clearTimeout(to);
    },
  });

  /* =========================================================
     8. 2048 — sıralı skor yarışı
     ========================================================= */
  App.register("g2048", {
    title: "2048",
    emoji: "🧮",
    desc: "Kareleri kaydır, aynı sayıları birleştir. Her oyuncu kendi tahtasını oynar, en yüksek skor kazanır.",
    players: { min: 1, max: 4, bots: false, hotseat: true },
    start: function (ctx) {
      const cfg = ctx.config;
      const scores = cfg.map(() => []);
      let idx = 0, board, cur, over = false, lock = false;

      ctx.body.innerHTML = `
        <div class="game-shell">
          <div id="tBanner"></div>
          <div class="g2048" id="tGrid"></div>
          <div class="msg neutral" id="tMsg">Ok tuşları ya da düğmelerle kaydır.</div>
          <div class="pad-keys">
            <button data-mv="left">←</button><button data-mv="up">↑</button>
            <button data-mv="down">↓</button><button data-mv="right">→</button>
          </div>
          <div id="tScores"></div>
        </div>`;
      ctx.meta(App.cfgChips(cfg, "Sırayla"));

      const grid = q("#tGrid", ctx.body), msg = q("#tMsg", ctx.body);
      const banner = q("#tBanner", ctx.body), sBox = q("#tScores", ctx.body);
      const cellsEls = [];

      function newBoard() {
        board = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
        add(); add(); cur = 0; render();
        banner.innerHTML = turnBanner(cfg, idx, "oynuyor");
        sBox.innerHTML = scoreChips(cfg, scores.map((s, i) => s[i] || 0), idx);
        msg.className = "msg neutral";
        msg.textContent = `${cfg[idx].name} oynuyor — kaydır!`;
      }
      function add() {
        const empty = [];
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!board[r][c]) empty.push([r, c]);
        if (!empty.length) return;
        const [r, c] = empty[Math.floor(Math.random() * empty.length)];
        board[r][c] = Math.random() < 0.9 ? 2 : 4;
      }
      function slide(row) {
        const a = row.filter((v) => v);
        const out = [];
        let gained = 0;
        for (let i = 0; i < a.length; i++) {
          if (a[i] === a[i + 1]) { out.push(a[i] * 2); gained += a[i] * 2; i++; }
          else out.push(a[i]);
        }
        while (out.length < 4) out.push(0);
        return { out, gained };
      }
      function move(dir) {
        if (over || lock) return;
        const before = JSON.stringify(board);
        let gained = 0;
        const rot = {
          left: (b) => b,
          right: (b) => b.map((r) => r.slice().reverse()),
          up: (b) => b[0].map((_, i) => b.map((r) => r[i])),
          down: (b) => b[0].map((_, i) => b.map((r) => r[i]).reverse()),
        }[dir];

        let b = rot(board);
        b = b.map((row) => { const s = slide(row); gained += s.gained; return s.out; });
        /* geri çevir */
        let back;
        if (dir === "left") back = b;
        else if (dir === "right") back = b.map((r) => r.slice().reverse());
        else if (dir === "up") back = b[0].map((_, i) => b.map((r) => r[i]));
        else back = b[0].map((_, i) => b.map((r) => r[i]).reverse());
        board = back;

        if (JSON.stringify(board) === before) { sfx.play("error"); return; }
        cur += gained;
        add(); render();
        if (gained) { sfx.play("place"); bump(gained); } else sfx.play("ui");

        if (!movesAvailable()) {
          scores[idx][0] = cur;
          if (idx < cfg.length - 1) {
            over = true;
            msg.className = "msg warn";
            msg.innerHTML = `<b>${cfg[idx].name}</b> bitti: ${cur} skor. Sıradaki: <b>${cfg[idx + 1].name}</b>`;
            banner.innerHTML = `<div class="turn-banner">Sıradaki oyuncu</div>`;
            setTimeout(() => {
              const b2 = el(`<div class="row"><button class="btn" id="tNext">▶ ${cfg[idx + 1].name} başlasın</button></div>`);
              ctx.body.insertBefore(b2, msg);
              q("#tNext", b2).onclick = () => { b2.remove(); idx++; over = false; newBoard(); };
            }, 500);
          } else {
            scores[idx][0] = cur;
            const best = Math.max.apply(null, scores.map((s) => s[0] || 0));
            const w = scores.findIndex((s) => (s[0] || 0) === best);
            msg.className = "msg";
            msg.innerHTML = `🏆 <b>${cfg[w].name}</b> birinci (${best} skor)`;
            banner.innerHTML = `<div class="turn-banner">Oyun bitti</div>`;
            sBox.innerHTML = scoreChips(cfg, scores.map((s, i) => s[i] || 0), -1);
            sfx.play("win");
            over = true;
          }
        }
      }
      function bump() {
        cellsEls.forEach((e) => {
          if (!e) return;
          e.classList.add("bump");
          setTimeout(() => e.classList.remove("bump"), 180);
        });
      }
      function movesAvailable() {
        for (let r = 0; r < 4; r++)
          for (let c = 0; c < 4; c++) {
            if (!board[r][c]) return true;
            if (c < 3 && board[r][c] === board[r][c + 1]) return true;
            if (r < 3 && board[r][c] === board[r + 1][c]) return true;
          }
        return false;
      }
      function render() {
        grid.innerHTML = "";
        cellsEls.length = 0;
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
          const v = board[r][c];
          const d = document.createElement("div");
          if (v) d.textContent = v;
          if (v) d.className = "v" + Math.min(v, 2048);
          grid.appendChild(d);
          cellsEls.push(d);
        }
        sBox.innerHTML = scoreChips(cfg, scores.map((s, i) => i === idx ? cur : (s[i] || 0)), idx);
      }

      function onKey(e) {
        const map = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", d: "right", w: "up", s: "down" };
        const m = map[e.key];
        if (!m) return;
        e.preventDefault();
        move(m);
      }
      document.addEventListener("keydown", onKey, { passive: false });
      qa("[data-mv]", ctx.body).forEach((b) => b.addEventListener("click", () => move(b.dataset.mv)));

      /* kaydırma (mobil) */
      let sx = 0, sy = 0;
      grid.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
      grid.addEventListener("touchend", (e) => {
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
        move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
      }, { passive: true });

      newBoard();
      return () => document.removeEventListener("keydown", onKey);
    },
  });
})();
