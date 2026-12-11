/* =========================================================
   DÜNYA HAKİMİYETİ — kapsamlı Risk / fetih stratejisi
   · 42 bölge, 6 kıta, deniz rotaları (SVG harita)
   · Takviye → Saldırı → Tahkimat tur döngüsü
   · Animasyonlu zar sistemi + Web Audio sesleri
   · Diplomasi / ittifak / ateşkes
   · 3 seviyeli bot yapay zekâsı
   ========================================================= */
(function () {
  "use strict";

  const { el, q, qa, sleep, shuffle, pick, clamp, sfx } = window.App;

  /* ---------------------------------------------------
     HARİTA VERİSİ
     --------------------------------------------------- */
  const COLS = 10, ROWS = 6;
  const CW = 90, CH = 76, OX = 50, OY = 52;
  const MAP_W = 1000, MAP_H = 560;

  /* Her kıta sabit bir renk taşır; oyuncu rengi bölgelerin üzerinde görünür. */
  const CONTINENTS = {
    na: { name: "Kuzey Amerika", bonus: 5, color: "#d4d943", label: [180, 32] },
    sa: { name: "Güney Amerika", bonus: 3, color: "#e74a36", label: [315, 535] },
    eu: { name: "Avrupa",       bonus: 5, color: "#34afd0", label: [520, 96] },
    af: { name: "Afrika",       bonus: 3, color: "#a98718", label: [500, 328] },
    as: { name: "Asya",         bonus: 7, color: "#68c875", label: [820, 32] },
    oc: { name: "Okyanusya",    bonus: 2, color: "#a83bb3", label: [885, 545] },
  };

  /* [anahtar, bölge adı, kıta] */
  const TERR = [
    // Kuzey Amerika (8)
    ["0,0", "Alaska", "na"], ["1,0", "Kuzeybatı", "na"], ["2,0", "Grönland", "na"],
    ["0,1", "Batı Kanada", "na"], ["1,1", "Orta Kanada", "na"], ["2,1", "Doğu Kanada", "na"],
    ["0,2", "Batı ABD", "na"], ["1,2", "Meksika", "na"],
    // Güney Amerika (5)
    ["0,3", "Kolombiya", "sa"], ["1,3", "Venezuela", "sa"], ["0,4", "Peru", "sa"],
    ["1,4", "Brezilya", "sa"], ["0,5", "Arjantin", "sa"],
    // Avrupa (7)
    ["4,1", "Britanya", "eu"], ["5,1", "Kuzey Avrupa", "eu"], ["6,1", "İskandinavya", "eu"],
    ["4,2", "Batı Avrupa", "eu"], ["5,2", "Orta Avrupa", "eu"], ["6,2", "Doğu Avrupa", "eu"],
    ["6,3", "Güney Avrupa", "eu"],
    // Afrika (6)
    ["4,4", "Kuzey Afrika", "af"], ["5,4", "Libya", "af"], ["6,4", "Mısır", "af"],
    ["4,5", "Batı Afrika", "af"], ["5,5", "Orta Afrika", "af"], ["6,5", "Doğu Afrika", "af"],
    // Asya (12)
    ["7,0", "Sibirya", "as"], ["8,0", "Ural", "as"], ["9,0", "Kamçatka", "as"],
    ["7,1", "Moğolistan", "as"], ["8,1", "Orta Asya", "as"], ["9,1", "Japonya", "as"],
    ["7,2", "Anadolu", "as"], ["8,2", "Orta Doğu", "as"], ["9,2", "Doğu Asya", "as"],
    ["7,3", "İran", "as"], ["8,3", "Hindistan", "as"], ["7,4", "Arabistan", "as"],
    // Okyanusya (4)
    ["8,4", "Endonezya", "oc"], ["9,4", "Yeni Gine", "oc"],
    ["8,5", "Batı Avustralya", "oc"], ["9,5", "Doğu Avustralya", "oc"],
  ];

  /* deniz rotaları (kıta dışı geçişler) */
  const SEA = [
    ["2,0", "4,1"], ["2,1", "4,1"], ["4,1", "4,2"], ["9,0", "9,1"],
    ["1,2", "1,3"], ["1,4", "4,5"], ["0,0", "9,0"], ["7,4", "8,4"],
    ["8,4", "8,5"], ["9,4", "9,5"],
  ];

  const P_COLORS = [
    { main: "#4a7c59", dark: "#335c41" },
    { main: "#c2703f", dark: "#93502a" },
    { main: "#4a6fa5", dark: "#35517c" },
    { main: "#8a6aa0", dark: "#654d77" },
  ];

  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

  /* ---------------------------------------------------
     Harita kurulumu
     --------------------------------------------------- */
  /* ---------------------------------------------------
     HARİTA PARÇALARI — VORONOI
     Kutu ızgarası yerine bölgeler bitişik, gerçek harita
     gibi düzensiz ve organik çokgenler olur. Her hücre,
     komşularının dik açortaylarıyla kesilir; kenarlar
     ortak anahtarla Bézier'e çevrildiği için komşular
     birebir örtüşür — dikişsiz bir kıta mozaiği çıkar.
     --------------------------------------------------- */
  function hash01(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  }
  const r2 = (v) => Math.round(v * 100) / 100;

  /* P'yi (ax,ay)'e en yakın tutan yarı düzlemle poligonu kes */
  function clipHalf(poly, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const c = (bx * bx + by * by - ax * ax - ay * ay) / 2;
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const P = poly[i], Q = poly[(i + 1) % poly.length];
      const dp = P.x * dx + P.y * dy - c;
      const dq = Q.x * dx + Q.y * dy - c;
      const pin = dp <= 0, qin = dq <= 0;
      if (pin) out.push(P);
      if (pin !== qin) {
        const t = dp / (dp - dq);
        out.push({ x: P.x + t * (Q.x - P.x), y: P.y + t * (Q.y - P.y) });
      }
    }
    return out;
  }

  /* Her ortak kenarı kanonik yönde bir kez tanımla; iki bölge kenarı
     ters yönde aynı eğriyi izlediği için arada boşluk oluşmaz. */
  function cellPath(poly) {
    if (!poly.length) return "";
    const points = poly.map((p) => ({ x: r2(p.x), y: r2(p.y) }));
    let d = `M${points[0].x},${points[0].y}`;
    for (let i = 0; i < points.length; i++) {
      const P = points[i], Q = points[(i + 1) % points.length];
      const pFirst = P.x < Q.x || (P.x === Q.x && P.y <= Q.y);
      const A = pFirst ? P : Q, B = pFirst ? Q : P;
      const dx = B.x - A.x, dy = B.y - A.y;
      const len = Math.hypot(dx, dy);
      if (len < 3) { d += `L${Q.x},${Q.y}`; continue; }

      const nx = -dy / len, ny = dx / len;
      const edgeKey = `${A.x},${A.y}:${B.x},${B.y}`;
      const amp = Math.min(11, Math.max(2.5, len * 0.095));
      const bend = (hash01(edgeKey + "curve") - 0.5) * 2 * amp;
      const ripple = (hash01(edgeKey + "ripple") - 0.5) * amp * 0.22;
      const a1 = bend - ripple, a2 = bend + ripple;
      const c1 = { x: A.x + dx / 3 + nx * a1, y: A.y + dy / 3 + ny * a1 };
      const c2 = { x: A.x + (dx * 2) / 3 + nx * a2, y: A.y + (dy * 2) / 3 + ny * a2 };
      const C1 = pFirst ? c1 : c2, C2 = pFirst ? c2 : c1;
      d += `C${r2(C1.x)},${r2(C1.y)} ${r2(C2.x)},${r2(C2.y)} ${Q.x},${Q.y}`;
    }
    return d + "Z";
  }

  function buildTerritories() {
    const list = TERR.map(([key, name, cont], i) => {
      const [c, r] = key.split(",").map(Number);
      return {
        id: i, key, name, cont, col: c, row: r,
        x: OX + c * CW + CW / 2,
        y: OY + r * CH + CH / 2,
        adj: [],
      };
    });
    const byKey = {};
    list.forEach((t) => (byKey[t.key] = t));

    const seaSet = new Set(SEA.map((p) => p.slice().sort().join("|")));
    const pk = (a, b) => [a, b].sort().join("|");
    const add = (a, b, isSea) => {
      if (a.adj.some((x) => x.to === b.id)) return;
      a.adj.push({ to: b.id, sea: isSea });
      b.adj.push({ to: a.id, sea: isSea });
    };

    list.forEach((t) => {
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr]) => {
        const n = byKey[t.col + dc + "," + (t.row + dr)];
        if (!n) return;
        add(t, n, seaSet.has(pk(t.key, n.key)));
      });
    });
    SEA.forEach(([a, b]) => { if (byKey[a] && byKey[b]) add(byKey[a], byKey[b], true); });

    /* ---------- Voronoi hücreleri ---------- */
    const sites = [];
    const idxOf = {};
    const terrKeys = new Set(list.map((t) => t.key));
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const key = c + "," + r;
        const land = terrKeys.has(key);
        idxOf[key] = sites.length;
        let x = OX + c * CW + CW / 2;
        let y = OY + r * CH + CH / 2;
        if (r >= 3 && c <= 1) x += 175;
        if (r >= 4 && c >= 4 && c <= 6) y -= 38;
        if (c >= 7 && c <= 9 && r <= 4) x += [-35, 0, 25][c - 7];
        if (c >= 8 && r >= 4) { x += 35; y += 48; }
        const caspianNudges = {
          "7,2": [16, 0], "8,1": [-44, 34], "7,3": [20, -18],
          "8,2": [-34, 8], "8,0": [-30, 18],
        };
        if (caspianNudges[key]) {
          x += caspianNudges[key][0];
          y += caspianNudges[key][1];
        }
        /* Anadolu, Güney Avrupa ve Doğu Avrupa merkezlerini istenen sıraya al. */
        const regionPositions = {
          "7,2": [635, 318],  // Anadolu → eski Güney Avrupa konumu
          "6,3": [635, 242],  // Güney Avrupa → Avrupa içi konum
          "6,2": [706, 242],  // Doğu Avrupa → eski Anadolu konumu
        };
        if (regionPositions[key]) [x, y] = regionPositions[key];
        sites.push({
          x: x + (land ? (hash01("x" + key) - 0.5) * 5 : 0),
          y: y + (land ? (hash01("y" + key) - 0.5) * 4 : 0),
        });
      }
    }
    sites.push({ x: 758, y: 230 });
    for (let c = -1; c <= COLS; c++) {
      sites.push({ x: OX + c * CW + CW / 2, y: OY - CH / 2 });
      sites.push({ x: OX + c * CW + CW / 2, y: OY + ROWS * CH + CH / 2 });
    }
    for (let r = 0; r < ROWS; r++) {
      sites.push({ x: OX - CW / 2, y: OY + r * CH + CH / 2 });
      sites.push({ x: OX + COLS * CW + CW / 2, y: OY + r * CH + CH / 2 });
    }

    const pad = Math.max(CW, CH) * 0.9;
    const rect = [
      { x: OX - pad, y: OY - pad },
      { x: OX + COLS * CW + pad, y: OY - pad },
      { x: OX + COLS * CW + pad, y: OY + ROWS * CH + pad },
      { x: OX - pad, y: OY + ROWS * CH + pad },
    ];

    list.forEach((t) => {
      const i = idxOf[t.key];
      let poly = rect;
      for (let j = 0; j < sites.length && poly.length >= 3; j++) {
        if (j === i) continue;
        poly = clipHalf(poly, sites[i].x, sites[i].y, sites[j].x, sites[j].y);
      }
      if (poly.length < 3) poly = rect;
      t.poly = poly;
      t.path = cellPath(poly);
      t.x = sites[i].x;
      t.y = sites[i].y;
    });
    return list;
  }

  /* ---------------------------------------------------
     Oyun
     --------------------------------------------------- */
  App.register("risk", {
    title: "Dünya Hakimiyeti",
    emoji: "🌍",
    desc: "42 bölge, 6 kıta. Takviye ver, zar at, kıtayı tamamla, haritayı fethet. Diplomasi kur ya da sırtından bıçakla.",
    featured: true,
    players: { min: 2, max: 4, bots: true, hotseat: true },
    start: startRisk,
  });

  function startRisk(ctx) {
    const { body, meta, config } = ctx;

    /* oyuncu listesi — masa tek kişi ise karşısına bot koy */
    let cfg = config.slice();
    if (App.config.players.length < 2 && cfg.length >= 2) {
      cfg[1] = {
        index: 1, name: "Oyuncu 2", color: App.slotColor(1),
        type: "bot", diff: "medium", human: false,
      };
    }
    const players = cfg.map((p, i) => Object.assign({}, p, {
      index: i,
      color: P_COLORS[i].main,
      dark: P_COLORS[i].dark,
      alive: true,
    }));

    const T = buildTerritories();

    /* ---------- durum ---------- */
    const st = {
      terr: T.map(() => ({ owner: 0, troops: 2, protection: 0, rebellion: 0 })),
      turn: 0, phase: 0, bonus: 0, sel: null,
      allies: new Set(),          // "a|b"
      coins: {},                  // oyuncu başına para
      ban: {},                    // "a|b" -> kaç tur saldıramaz
      turns: {},                  // oyuncu başına tamamlanan tur
      over: false, busy: false, botTurn: false, buyMode: false, protectMode: false, revoltMode: false,
      log: [], event: null,
    };
    players.forEach((p) => { st.turns[p.index] = 0; st.coins[p.index] = 6; });

    const key = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
    const isAllied = (a, b) => a !== b && st.allies.has(key(a, b));
    const canAttack = (a, b) => {
      if (isAllied(a, b)) return false;
      const k = a + "|" + b;
      return st.ban[k] === undefined || st.turns[a] >= st.ban[k];
    };

    /* ---------- arayüz iskeleti ---------- */
    body.innerHTML = `
      <div class="risk-layout">
        <div class="risk-main">
          <div class="board-wrap" id="boardWrap">
            <svg id="mapSvg" viewBox="0 0 ${MAP_W} ${MAP_H}" preserveAspectRatio="xMidYMid meet"></svg>
            <div class="battle-panel" id="battlePanel" hidden></div>
            <div class="dice-tray" id="diceTray" hidden>
              <div class="dice-side atk"><span class="lbl">Saldıran</span><div class="dice-row" id="atkDice"></div></div>
              <span class="dice-vs">VS</span>
              <div class="dice-side def"><span class="lbl">Savunan</span><div class="dice-row" id="defDice"></div></div>
            </div>
          </div>

          <div class="phasebar" id="phaseBar">
            <div class="ph" data-p="0"><span class="n">1</span>Takviye</div>
            <div class="ph" data-p="1"><span class="n">2</span>Saldırı</div>
            <div class="ph" data-p="2"><span class="n">3</span>Tahkimat</div>
          </div>
          <div class="risk-event" id="riskEvent" aria-live="polite"></div>

          <div class="row" id="actionRow">
            <button class="btn ghost sm" id="btnAuto" hidden>Otomatik dağıt</button>
            <button class="btn" id="btnNext" hidden>Saldırıyı Bitir →</button>
            <button class="btn warm" id="btnEnd" hidden>Turu Bitir ⚑</button>
            <button class="btn revolt-btn" id="btnSuppress" hidden>🚨 Ayaklanmayı bastır</button>
            <button class="btn ghost sm" id="btnDip">🤝 Diplomasi</button>
          </div>

          <div class="msg neutral" id="riskMsg">—</div>
        </div>

        <aside class="risk-side">
          <div class="side-card">
            <h4>Sıra</h4>
            <div class="turn-card">
              <span class="big-dot" id="turnDot"></span>
              <div>
                <div class="t-name" id="turnName">—</div>
                <div class="t-sub" id="turnSub">—</div>
              </div>
            </div>
            <div class="bonus-line" id="bonusLine"><span>Kullanılabilir takviye</span><b id="bonusVal">0</b></div>
            <div class="bonus-line money-line"><span>Hazine</span><b id="moneyVal">🪙 6</b></div>
            <button class="btn ghost sm buy-troop" id="buyTroopBtn">🪙 3 karşılığı asker al</button>
            <button class="btn ghost sm buy-troop" id="protectTerritoryBtn">🛡️ 5 🪙 karşılığı koruma</button>
          </div>

          <div class="side-card">
            <h4>Kıtalar</h4>
            <div class="cont-list" id="contList"></div>
          </div>

          <div class="side-card">
            <h4>İttifaklar</h4>
            <div id="allyList" class="hint">Henüz ittifak yok.</div>
          </div>

          <div class="side-card">
            <h4>Not defteri</h4>
            <div class="log-box" id="logBox"></div>
          </div>
        </aside>
      </div>`;

    /* ---------- referanslar ---------- */
    const svg = q("#mapSvg", body);
    const boardWrap = q("#boardWrap", body);
    const phaseBar = q("#phaseBar", body);
    const msgEl = q("#riskMsg", body);
    let btnAuto = q("#btnAuto", body);
    let btnNext = q("#btnNext", body);
    let btnEnd = q("#btnEnd", body);
    let btnDip = q("#btnDip", body);
    let btnSuppress = q("#btnSuppress", body);
    const bonusVal = q("#bonusVal", body);
    const moneyVal = q("#moneyVal", body);
    const buyTroopBtn = q("#buyTroopBtn", body);
    const protectTerritoryBtn = q("#protectTerritoryBtn", body);
    const turnDot = q("#turnDot", body);
    const turnName = q("#turnName", body);
    const turnSub = q("#turnSub", body);
    const contList = q("#contList", body);
    const allyList = q("#allyList", body);
    const logBox = q("#logBox", body);
    const battlePanel = q("#battlePanel", body);
    const diceTray = q("#diceTray", body);
    const atkDiceRow = q("#atkDice", body);
    const defDiceRow = q("#defDice", body);

    meta(`<span class="chip">42 bölge · 6 kıta</span>
          <span class="chip accent">${players.length} oyuncu</span>`);

    /* =======================================================
       SVG HARİTA ÇİZİMİ
       ======================================================= */
    const SVGNS = "http://www.w3.org/2000/svg";
    const mk = (n, attrs) => {
      const e = document.createElementNS(SVGNS, n);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      return e;
    };

    const gBack = mk("g", { class: "backplates" });
    const gRoutes = mk("g", { class: "routes" });
    const gLabels = mk("g", { class: "labels" });
    const gRegions = mk("g", { class: "regions" });
    const gShields = mk("g", { class: "shields" });
    const gFrame = mk("g", { class: "frame" });
    svg.appendChild(gBack);
    svg.appendChild(gLabels);
    svg.appendChild(gRoutes);
    svg.appendChild(gRegions);
    svg.appendChild(gShields);
    svg.appendChild(gFrame);

    /* kıta plakaları: hücrelerin birleşimi + kalın aynı renk
       kontur → kıtanın dışında ince bir kıyı hâlesi kalır */
    Object.keys(CONTINENTS).forEach((ck) => {
      const col = CONTINENTS[ck].color;
      const plate = mk("g", {
        fill: col, stroke: col, "stroke-width": 5,
        "stroke-linejoin": "round", "stroke-linecap": "round", opacity: 0.22,
      });
      T.filter((t) => t.cont === ck).forEach((t) => plate.appendChild(mk("path", { d: t.path })));
      gBack.appendChild(plate);
      const lb = CONTINENTS[ck].label;
      const tx = mk("text", { x: lb[0], y: lb[1], class: "clabel" });
      tx.textContent = CONTINENTS[ck].name;
      gLabels.appendChild(tx);
    });
    const caspianLabel = mk("text", { x: 758, y: 234, class: "sea-label" });
    caspianLabel.textContent = "HAZAR DENİZİ";
    gLabels.appendChild(caspianLabel);

    /* Sade harita çerçevesi: oyun alanı ve bağlantı çizgileri öne çıksın. */
    const INK = "#9bb9c2";

    /* İnce kenarlık */
    gFrame.appendChild(mk("rect", {
      x: 8, y: 8, width: 984, height: 544, rx: 10,
      fill: "none", stroke: INK, "stroke-width": 2, opacity: 0.8,
    }));

    /* deniz rotaları */
    SEA.forEach(([a, b]) => {
      const A0 = T.find((t) => t.key === a), B0 = T.find((t) => t.key === b);
      if (!A0 || !B0) return;
      /* kutup rotası Alaska ↔ Kamçatka: haritanın üstünden dolanır */
      const polar = (a === "0,0" && b === "9,0") || (a === "9,0" && b === "0,0");
      const A = polar ? { x: A0.x, y: 32 } : A0;
      const B = polar ? { x: B0.x, y: 32 } : B0;
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
      const dx = B.x - A.x, dy = B.y - A.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      /* Güney Atlantik rotası pusulayı rahatsız etmesin diye kuzeye kavislenir */
      const southAtl = (a === "1,4" && b === "4,5") || (a === "4,5" && b === "1,4");
      const bow = polar ? 0 : southAtl ? -0.30 : 0.16;
      const cx = mx + nx * len * bow, cy = my + ny * len * bow - (polar ? 10 : 0);
      gRoutes.appendChild(mk("path", {
        d: `M${A.x},${A.y} Q${cx},${cy} ${B.x},${B.y}`,
        class: "searoute flow",
      }));
    });

    /* bölgeler */
    const nodes = [];
    const defs = mk("defs", {});
    svg.appendChild(defs);
    T.forEach((t) => {
      const d = t.path;
      const clipId = "rgclip" + t.id;
      const cp = mk("clipPath", { id: clipId });
      cp.appendChild(mk("path", { d }));
      defs.appendChild(cp);

      const g = mk("g", { class: "rg", "data-id": t.id });
      const fill = mk("path", { d, class: "fill", fill: CONTINENTS[t.cont].color });
      const tint = mk("path", { d, class: "tint", fill: "#fff", "fill-opacity": 0.44 });
      const halo = mk("path", { d, class: "halo", stroke: "#888", "clip-path": `url(#${clipId})` });
      const edge = mk("path", { d, class: "edge" });

      const name = mk("text", {
        x: t.x, y: t.y + 22, class: "name",
        "text-anchor": "middle",
        "textLength": Math.min(70, t.name.length * 4.8),
        "lengthAdjust": "spacingAndGlyphs",
      });
      name.textContent = t.name;

      const badge = mk("g", { class: "badge", transform: `translate(${t.x},${t.y - 5})` });
      const bc = mk("circle", { r: 15, fill: "#888", stroke: "#fff", "stroke-width": 2.5 });
      const bt = mk("text", { y: 5 });
      bt.textContent = "2";
      badge.appendChild(bc);
      badge.appendChild(bt);
      const protectMark = mk("path", {
        d: `M${t.x + 23},${t.y - 26} l7,3 v6 c0,5 -4,8 -7,10 c-3,-2 -7,-5 -7,-10 v-6 z`,
        class: "protect-marker", display: "none",
      });
      const revoltMark = mk("g", { class: "revolt-mark", transform: `translate(${t.x + 26},${t.y + 1})`, display: "none" });
      revoltMark.appendChild(mk("circle", { r: 10, class: "revolt-dot" }));
      const revoltText = mk("text", { y: 4, class: "revolt-count" });
      revoltText.textContent = "2";
      revoltMark.appendChild(revoltText);

      const title = mk("title");
      g.appendChild(fill); g.appendChild(tint);
      g.appendChild(halo); g.appendChild(edge); g.appendChild(protectMark); g.appendChild(revoltMark);
      g.appendChild(name); g.appendChild(badge); g.appendChild(title);

      g.addEventListener("click", () => onRegion(t.id));
      g.addEventListener("mouseenter", () => { if (!st.busy) showTip(t.id); });
      g.addEventListener("mouseleave", hideTip);

      gRegions.appendChild(g);
      nodes.push({ g, tint, halo, bc, bt, protectMark, revoltMark, revoltText, title });
    });

    function showTip(id) {
      const t = T[id], o = st.terr[id], p = players[o.owner];
      nodes[id].title.textContent =
        `${t.name} · ${CONTINENTS[t.cont].name}\nSahibi: ${p.name} (${p.type === "bot" ? App.botLabel(p.diff) : "İnsan"})\nBirim: ${o.troops}\nKoruma: ${o.protection ? "var" : "yok"}\nAyaklanma: ${o.rebellion ? `${o.rebellion} tur kaldı` : "yok"}\nKomşu: ${t.adj.length}`;
    }
    function hideTip() {}

    /* =======================================================
       RENDER
       ======================================================= */
    function ownOf(pi) {
      const out = [];
      st.terr.forEach((t, i) => { if (t.owner === pi) out.push(i); });
      return out;
    }

    function continentOwners() {
      const res = {};
      Object.keys(CONTINENTS).forEach((c) => {
        const cells = T.filter((t) => t.cont === c);
        const owners = {};
        cells.forEach((t) => (owners[st.terr[t.id].owner] = (owners[st.terr[t.id].owner] || 0) + 1));
        const full = Object.keys(owners).filter((o) => owners[o] === cells.length);
        res[c] = { complete: full.length ? +full[0] : null, count: cells.length };
      });
      return res;
    }

    function continentBonusOf(pi) {
      const co = continentOwners();
      let b = 0;
      Object.keys(co).forEach((c) => { if (co[c].complete === pi) b += CONTINENTS[c].bonus; });
      return b;
    }

    function reinforcementsFor(pi) {
      const n = ownOf(pi).length;
      const base = Math.max(3, Math.floor(n / 3));
      return base + continentBonusOf(pi) + (st.turns[pi] === 0 ? 5 : 0);
    }

    function attackableFrom(id) {
      const o = st.terr[id];
      if (o.troops < 2) return [];
      return T[id].adj
        .map((a) => a.to)
        .filter((n) => st.terr[n].owner !== o.owner && canAttack(o.owner, st.terr[n].owner));
    }

    function fortifiableFrom(id) {
      const o = st.terr[id];
      if (o.troops < 2) return [];
      const seen = new Set([id]);
      const queue = [id];
      while (queue.length) {
        const current = queue.shift();
        T[current].adj.forEach((edge) => {
          const next = edge.to;
          if (st.terr[next].owner === o.owner && !seen.has(next)) {
            seen.add(next);
            queue.push(next);
          }
        });
      }
      seen.delete(id);
      return Array.from(seen).filter((n) => st.terr[n].troops > 0);
    }

    function shieldSpots() {
      const out = [];
      st.allies.forEach((k) => {
        const [a, b] = k.split("|").map(Number);
        const spots = [];
        T.forEach((t) => {
          t.adj.forEach((x) => {
            const o = T[x.to];
            const oa = st.terr[t.id].owner, ob = st.terr[o.id].owner;
            if ((oa === a && ob === b) || (oa === b && ob === a))
              spots.push({ x: (t.x + o.x) / 2, y: (t.y + o.y) / 2 });
          });
        });
        /* yakın sınır noktalarını birleştir → temiz kalkan zinciri */
        spots.sort((p, q) => p.x - q.x || p.y - q.y);
        const kept = [];
        spots.forEach((s) => {
          if (!kept.some((k2) => Math.hypot(k2.x - s.x, k2.y - s.y) < 95)) kept.push(s);
        });
        kept.forEach((s) => out.push({ x: Math.round(s.x), y: Math.round(s.y), a, b }));
      });
      return out;
    }

    function render() {
      /* sahne kapatıldıysa (ESC / geri) sessizce çık */
      if (!q("#turnName", body)) return;
      const cur = players[st.turn];
      const co = continentOwners();

      T.forEach((t, i) => {
        const o = st.terr[i], p = players[o.owner], n = nodes[i];
        n.tint.setAttribute("fill", p.color);
        n.halo.setAttribute("stroke", p.color);
        n.bc.setAttribute("fill", p.color);
        n.bt.textContent = o.troops;
        n.protectMark.setAttribute("display", o.protection ? "block" : "none");
        n.revoltMark.setAttribute("display", o.rebellion ? "inline" : "none");
        n.revoltText.textContent = o.rebellion ? String(o.rebellion) : "";

        const g = n.g;
        g.classList.toggle("rebelling", o.rebellion > 0);
        g.classList.toggle("sel", st.sel === i);
        g.classList.remove("target", "ally", "dim");

        if (st.phase === 1 && st.sel !== null && st.sel !== i) {
          const selOwner = st.terr[st.sel].owner;
          const adj = T[st.sel].adj.some((a) => a.to === i);
          if (adj && o.owner !== selOwner) {
            if (isAllied(selOwner, o.owner)) g.classList.add("ally");
            else if (canAttack(selOwner, o.owner)) g.classList.add("target");
            else g.classList.add("dim");
          }
        }
        if (st.phase === 2 && st.sel !== null && st.sel !== i) {
          const reachable = fortifiableFrom(st.sel).includes(i);
          if (reachable && o.owner === st.terr[st.sel].owner) g.classList.add("target");
        }
      });

      /* ittifak kalkanları */
      gShields.innerHTML = "";
      shieldSpots().forEach((s) => {
        const g = mk("g", { transform: `translate(${s.x},${s.y}) scale(.92)`, class: "march-unit" });
        g.appendChild(mk("path", {
          d: "M0,-11 L8,-7 V1 C8,7 0,11 0,11 C0,11 -8,7 -8,1 V-7 Z",
          fill: "rgba(255,253,249,.95)", stroke: "#4a7c59", "stroke-width": 2,
        }));
        g.appendChild(mk("path", { d: "M-4,0 L-1,4 L5,-4", fill: "none", stroke: "#4a7c59", "stroke-width": 2.4, "stroke-linecap": "round" }));
        gShields.appendChild(g);
      });

      /* faz çubuğu */
      qa(".ph", phaseBar).forEach((e, i) => {
        e.classList.toggle("on", i === st.phase);
        e.classList.toggle("done", i < st.phase);
      });

      /* yan kartlar */
      turnDot.style.background = cur.color;
      turnName.textContent = cur.name;
      turnSub.textContent = (cur.type === "bot" ? App.botLabel(cur.diff) : "İnsan oyuncu") +
        (st.busy ? " · oynuyor…" : "");
      bonusVal.textContent = st.phase === 0 ? st.bonus : "—";
      q("#bonusLine", body).style.opacity = st.phase === 0 ? 1 : 0.55;
      moneyVal.textContent = `🪙 ${st.coins[st.turn]}`;
      const eventEl = q("#riskEvent", body);
      if (eventEl && st.event) eventEl.innerHTML = `<span class="event-icon">${st.event.icon}</span><span><b>${st.event.title}</b><small>${st.event.text}</small></span><span class="event-tag">TUR OLAYI</span>`;
      const ownRevolts = ownOf(st.turn).filter((id) => st.terr[id].rebellion > 0);
      btnSuppress.hidden = !cur.human || st.busy || st.over || !ownRevolts.length;
      btnSuppress.disabled = st.coins[st.turn] < 4;
      btnSuppress.classList.toggle("armed", st.revoltMode);
      btnSuppress.textContent = st.revoltMode ? "Ayaklanma olan toprağı seç · 4 🪙" : `🚨 Ayaklanmayı bastır · 4 🪙 (${ownRevolts.length})`;
      buyTroopBtn.hidden = !(cur.human && !st.busy && !st.over && st.phase === 0);
      buyTroopBtn.disabled = st.coins[st.turn] < 3;
      buyTroopBtn.classList.toggle("armed", st.buyMode);
      buyTroopBtn.textContent = st.buyMode ? "Bir bölge seç · 3 🪙" : "🪙 3 karşılığı asker al";
      protectTerritoryBtn.hidden = !(cur.human && !st.busy && !st.over);
      protectTerritoryBtn.disabled = st.coins[st.turn] < 5;
      protectTerritoryBtn.classList.toggle("armed", st.protectMode);
      protectTerritoryBtn.textContent = st.protectMode ? "Korunacak bölgeyi seç · 5 🪙" : "🛡️ 5 🪙 karşılığı koruma";

      contList.innerHTML = Object.keys(CONTINENTS).map((c) => {
        const info = co[c];
        const mine = info.complete !== null;
        return `<div class="cont-item ${mine ? "done" : ""}">
          <span class="cont-swatch" style="background:${CONTINENTS[c].color}"></span>
          <span class="c-name">${CONTINENTS[c].name}</span>
          <span class="c-bonus">+${CONTINENTS[c].bonus}</span>
          <span class="c-own">${mine ? players[info.complete].name : info.count + " bölge"}</span>
        </div>`;
      }).join("");

      allyList.innerHTML = st.allies.size
        ? Array.from(st.allies).map((k) => {
            const [a, b] = k.split("|").map(Number);
            return `<div class="ally-chip" style="margin:0 6px 6px 0">🛡 ${players[a].name} ↔ ${players[b].name}</div>`;
          }).join("")
        : '<span class="hint">Henüz ittifak yok.</span>';

      /* düğmeler */
      const human = cur.human && !st.busy && !st.over;
      btnAuto.hidden = !(human && st.phase === 0 && st.bonus > 0);
      btnNext.hidden = !(human && st.phase === 1);
      btnEnd.hidden = !(human && st.phase === 2);
      btnDip.disabled = st.busy || st.over;

      updateMsg();
    }

    function updateMsg() {
      const cur = players[st.turn];
      if (st.over) return;
      if (st.revoltMode) {
        msgEl.className = "msg warn";
        msgEl.textContent = "Kırmızı ünlemli kendi toprağına tıkla; 4 🪙 ödeyerek ayaklanmayı bastır.";
        return;
      }
      if (st.botTurn) {
        msgEl.className = "msg neutral";
        msgEl.textContent = `${cur.name} düşünüyor…`;
        return;
      }
      if (st.protectMode) {
        msgEl.className = "msg neutral";
        msgEl.textContent = "Koruma kurmak için kendi bölgelerinden birine tıkla. İlk saldırıda +1 savunma askeri sağlar.";
        return;
      }
      if (st.phase === 0) {
        msgEl.className = "msg";
        msgEl.textContent = st.buyMode
          ? "Satın aldığın askeri yerleştirmek için kendi bölgelerinden birine tıkla."
          : `${st.bonus} takviye birimini dağıt; 3 🪙 karşılığında ek asker alabilirsin. (Kıtalar: +${continentBonusOf(st.turn)} bonus)`;
      } else if (st.phase === 1) {
        msgEl.className = "msg warn";
        msgEl.textContent = st.sel === null
          ? "Saldırmak için bir bölgeni seç, sonra kırmızı halkalı komşuya tıkla."
          : `${T[st.sel].name} seçildi — hedef bölgeyi tıkla.`;
      } else {
        msgEl.className = "msg neutral";
        msgEl.textContent = st.sel === null
          ? "Tahkimat: kendi topraklarından kesintisiz bir hatla bağlı herhangi bir bölgeye asker kaydırabilirsin."
          : `${T[st.sel].name} → kendi bölgelerinle bağlı hedefi seç.`;
      }
    }

    function log(html) {
      st.log.unshift(html);
      if (st.log.length > 60) st.log.pop();
      logBox.innerHTML = st.log.map((s) => `<div class="lg">${s}</div>`).join("");
    }

    function triggerTurnEvent(pi) {
      const choices = [
        { icon: "📡", title: "Sınır keşfi", text: "İstihbarat ekibi +1 takviye buldu.", apply: () => { st.bonus += 1; } },
        { icon: "🪙", title: "Ticaret panayırı", text: "Pazar hareketli: hazineye +2 para.", apply: () => { st.coins[pi] += 2; } },
        { icon: "🧑‍🤝‍🧑", title: "Gönüllü birlikler", text: "En zayıf bölgen +1 asker kazandı.", apply: () => {
          const owned = ownOf(pi);
          if (!owned.length) return;
          const exposed = owned.filter((id) => T[id].adj.some((a) => st.terr[a.to].owner !== pi));
          const pool = exposed.length ? exposed : owned;
          const target = pool.reduce((best, id) => st.terr[id].troops < st.terr[best].troops ? id : best, pool[0]);
          st.terr[target].troops++;
        } },
      ];
      st.event = pick(choices);
      st.event.apply();
      log(`<b>${st.event.icon} Tur olayı — ${st.event.title}:</b> ${st.event.text}`);
    }

    function maybeStartRebellion(pi) {
      const owned = ownOf(pi);
      if (!owned.length || owned.some((id) => st.terr[id].rebellion > 0) || Math.random() >= 0.18) return;
      const border = owned.filter((id) => T[id].adj.some((a) => st.terr[a.to].owner !== pi));
      const pool = border.length ? border : owned;
      const id = pick(pool);
      st.terr[id].rebellion = 2;
      log(`<b>🚨 Ayaklanma başladı:</b> ${T[id].name} karıştı. 4 🪙 ödeyip kendi turun boyunca bastır; bastırmazsan 2 turun sonunda asker kaybedeceksin.`);
    }

    function botSuppressRebellion(pi) {
      const active = ownOf(pi).filter((id) => st.terr[id].rebellion > 0);
      if (!active.length || st.coins[pi] < 4) return;
      const id = active.sort((a, b) => st.terr[a].troops - st.terr[b].troops)[0];
      st.coins[pi] -= 4;
      st.terr[id].rebellion = 0;
      log(`<b>🤖 ${players[pi].name} ayaklanmayı bastırdı:</b> ${T[id].name}.`);
    }

    /* =======================================================
       BÖLGE TIKLAMA
       ======================================================= */
    function onRegion(id) {
      if (st.over || st.busy || st.botTurn) return;
      const cur = players[st.turn];
      if (!cur.human) return;
      const o = st.terr[id];

      if (st.revoltMode) {
        if (o.owner !== st.turn || !o.rebellion) return deny("Ayaklanma işaretli kendi toprağını seç.");
        if (st.coins[st.turn] < 4) return deny("Ayaklanmayı bastırmak için 4 🪙 gerekli.");
        st.coins[st.turn] -= 4;
        o.rebellion = 0;
        st.revoltMode = false;
        log(`<b>🕊️ Ayaklanma bastırıldı:</b> ${T[id].name} yeniden düzene kavuştu.`);
        sfx.play("capture"); render(); return;
      }

      if (st.protectMode) {
        if (o.owner !== st.turn) return deny("Yalnızca kendi bölgene koruma kurabilirsin.");
        if (o.protection) return deny("Bu bölgede zaten koruma var.");
        if (st.coins[st.turn] < 5) { st.protectMode = false; return deny("Koruma kurmak için 5 🪙 gerekli."); }
        st.coins[st.turn] -= 5;
        o.protection = 1;
        st.protectMode = false;
        log(`<b>🛡️ Koruma kuruldu:</b> ${T[id].name} ilk saldırıda 1 ek savunma askeri kazanacak.`);
        sfx.play("place");
        render();
        return;
      }

      if (st.phase === 0) {
        if (o.owner !== st.turn) return deny("Bu bölge sana ait değil.");
        if (st.buyMode) {
          if (st.coins[st.turn] < 3) { st.buyMode = false; return deny("Bir asker için 3 🪙 gerekli."); }
          st.coins[st.turn] -= 3;
          st.terr[id].troops++;
          st.buyMode = false;
          pop(id); sfx.play("place"); render();
          return;
        }
        if (st.bonus <= 0) return;
        st.terr[id].troops++;
        st.bonus--;
        pop(id);
        sfx.play("place");
        if (st.bonus <= 0) { st.sel = null; setPhase(1); }
        render();
        return;
      }

      if (st.phase === 1) {
        if (st.sel === null) {
          if (o.owner !== st.turn) return deny("Önce kendi bölgeni seç.");
          if (attackableFrom(id).length === 0) return deny("Bu bölgeden saldıracak geçerli komşu yok.");
          st.sel = id; sfx.play("ui"); render(); return;
        }
        if (id === st.sel) { st.sel = null; render(); return; }
        if (o.owner === st.turn) {
          if (attackableFrom(id).length) { st.sel = id; sfx.play("ui"); render(); }
          else deny("Bu bölgeden saldıracak komşu yok.");
          return;
        }
        if (!T[st.sel].adj.some((a) => a.to === id)) return deny("Komşu olmayan bölgeye saldıramazsın.");
        if (isAllied(st.turn, o.owner)) return deny(`Bu oyuncuyla ittifakın var — önce ittifakı boz.`);
        if (!canAttack(st.turn, o.owner)) return deny("İhlal sonrası 1 tur bekleme süresi var.");
        openBattle(st.sel, id);
        return;
      }

      if (st.phase === 2) {
        if (st.sel === null) {
          if (o.owner !== st.turn) return deny("Kaynak bölge sana ait olmalı.");
          if (fortifiableFrom(id).length === 0) return deny("Komşu kendi bölgen yok.");
          st.sel = id; sfx.play("ui"); render(); return;
        }
        if (id === st.sel) { st.sel = null; render(); return; }
        if (o.owner !== st.turn) return deny("Hedef de senin bölgen olmalı.");
        if (!fortifiableFrom(st.sel).includes(id)) return deny("Hedefe yalnızca kendi bölgelerinin oluşturduğu kesintisiz bir yoldan ulaşabilirsin.");
        openMove(st.sel, id, () => { st.sel = null; render(); });
        return;
      }
    }

    function deny(text) {
      msgEl.className = "msg bad";
      msgEl.textContent = text;
      sfx.play("error");
      setTimeout(updateMsg, 1400);
    }

    function pop(id) {
      const g = nodes[id].g;
      g.classList.remove("pop");
      void g.offsetWidth;
      g.classList.add("pop");
    }

    function setPhase(p) {
      st.phase = p;
      st.sel = null;
      if (p === 0) st.bonus = reinforcementsFor(st.turn);
      render();
    }

    /* =======================================================
       ZAR SİSTEMİ
       ======================================================= */
    const roll = (n) => shuffle(Array.from({ length: n }, (_, i) => i + 1)).map(() => 1 + Math.floor(Math.random() * 6)).sort((a, b) => b - a);

    function makeDie(side, value) {
      const d = el(`<div class="die ${side}">${'<span class="pip"></span>'.repeat(9)}</div>`);
      if (value != null) setPips(d, value);
      return d;
    }
    function setPips(die, v) {
      const set = PIPS[v] || [];
      qa(".pip", die).forEach((p, i) => p.classList.toggle("on", set.indexOf(i) >= 0));
    }

    async function animateDice(A, D) {
      diceTray.hidden = false;
      atkDiceRow.innerHTML = ""; defDiceRow.innerHTML = "";
      A.forEach(() => { const d = makeDie("atk"); d.classList.add("rolling"); atkDiceRow.appendChild(d); });
      D.forEach(() => { const d = makeDie("def"); d.classList.add("rolling"); defDiceRow.appendChild(d); });
      sfx.play("roll");
      await sleep(640);
      qa(".die", atkDiceRow).forEach((d, i) => { d.classList.remove("rolling"); setPips(d, A[i]); });
      qa(".die", defDiceRow).forEach((d, i) => { d.classList.remove("rolling"); setPips(d, D[i]); });
      sfx.play("clack");
      await sleep(400);
    }

    function markDice(A, D, al, dl) {
      const ad = qa(".die", atkDiceRow), dd = qa(".die", defDiceRow);
      ad.forEach((d, i) => d.classList.add(i < al ? "loser" : "winner"));
      dd.forEach((d, i) => d.classList.add(i < dl ? "loser" : "winner"));
    }

    function estimateChance(aT, dT, rounds) {
      rounds = rounds || 50;
      let win = 0;
      for (let r = 0; r < rounds; r++) {
        let a = aT, d = dT, guard = 0;
        while (a > 1 && d > 0 && guard++ < 70) {
          const A = roll(Math.min(3, a - 1)), D = roll(Math.min(2, d));
          const n = Math.min(A.length, D.length);
          for (let i = 0; i < n; i++) { if (A[i] > D[i]) a--; else d--; }
        }
        if (d <= 0) win++;
      }
      return win / rounds;
    }

    function lossTag(id, n) {
      const t = mk("text", { x: T[id].x, y: T[id].y - 24, class: "loss-tag" });
      t.textContent = "-" + n;
      gRegions.appendChild(t);
      const g = nodes[id].g;
      g.classList.remove("hit"); void g.offsetWidth; g.classList.add("hit");
      if (t.animate) {
        const an = t.animate(
          [{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(-26px)", opacity: 0 }],
          { duration: 950, easing: "ease-out" }
        );
        an.onfinish = () => t.remove();
      } else setTimeout(() => t.remove(), 950);
    }

    async function march(fromId, toId, count, color) {
      const A = T[fromId], B = T[toId];
      const g = mk("g", { class: "march-unit", transform: `translate(${A.x},${A.y})` });
      for (let i = 0; i < Math.min(count, 6); i++) {
        g.appendChild(mk("circle", {
          cx: (i % 3) * 9 - 9, cy: Math.floor(i / 3) * 9 - 4, r: 4.5,
          fill: color, stroke: "#fff", "stroke-width": 1.5,
        }));
      }
      gRegions.appendChild(g);
      sfx.play("march");
      const dx = B.x - A.x, dy = B.y - A.y;
      if (g.animate) {
        const an = g.animate(
          [{ transform: `translate(${A.x}px,${A.y}px)` }, { transform: `translate(${B.x}px,${B.y}px)` }],
          { duration: 720, easing: "cubic-bezier(.4,0,.2,1)" }
        );
        an.onfinish = () => g.remove();
      } else setTimeout(() => g.remove(), 720);
      await sleep(740);
    }

    /* =======================================================
       SAVAŞ
       ======================================================= */
    let battle = null;

    function openBattle(from, to) {
      battle = { from, to, done: false };
      st.busy = true;
      render();
      renderBattle();
      battlePanel.hidden = false;
      sfx.play("ui");
    }

    function renderBattle() {
      if (!battle) return;
      const a = st.terr[battle.from], d = st.terr[battle.to];
      const chance = Math.round(estimateChance(a.troops, d.troops + (d.protection ? 1 : 0), 40) * 100);
      battlePanel.innerHTML = `
        <div class="battle-title">⚔ ${T[battle.from].name}
          <span class="vs">→</span> ${T[battle.to].name}</div>
        <div class="battle-stat">
          <span>Saldıran <b style="color:${players[a.owner].color}">${a.troops}</b></span>
          <span>Savunan <b style="color:${players[d.owner].color}">${d.troops}</b></span>
          ${d.protection ? '<span>🛡️ Koruma: +1 savunma</span>' : ""}
          <span>Fethetme şansı <b>%${chance}</b></span>
        </div>
        <div class="battle-tech">📊 Yaklaşık oran: 40 hızlı simülasyon. Saldıran en çok 3, savunan en çok 2 zar atar; eşitlik savunana yazılır.</div>
        <div class="battle-actions">
          <button class="btn sm" id="bRoll" ${a.troops < 2 ? "disabled" : ""}>🎲 Zar At</button>
          <button class="btn warm sm" id="bAuto" ${a.troops < 2 ? "disabled" : ""}>Taarruz</button>
          <button class="btn ghost sm" id="bClose">Vazgeç</button>
        </div>
        <div class="move-panel" id="movePanel" hidden></div>`;

      q("#bRoll", battlePanel).onclick = () => singleRound();
      q("#bAuto", battlePanel).onclick = () => autoFight();
      q("#bClose", battlePanel).onclick = () => closeBattle();
    }

    function closeBattle() {
      battlePanel.hidden = true;
      battlePanel.innerHTML = "";
      diceTray.hidden = true;
      battle = null;
      st.busy = false;
      render();
    }

    async function singleRound() {
      if (!battle || st.terr[battle.from].troops < 2) return;
      const res = await battleRound();
      if (!res) return;
      if (res.captured) { showMovePanel(); return; }
      if (st.terr[battle.from].troops < 2) { log(`<b>Saldırı durdu</b> — ${T[battle.from].name} bölgesinde 1 birim kaldı.`); closeBattle(); return; }
      renderBattle();
    }

    async function autoFight() {
      if (!battle) return;
      let guard = 0;
      while (battle && st.terr[battle.from].troops > 1 && guard++ < 40) {
        const res = await battleRound();
        if (!res) return;
        if (res.captured) { showMovePanel(); return; }
        await sleep(160);
      }
      if (battle) { log(`<b>Taarruz durdu</b>`); closeBattle(); }
    }

    async function battleRound() {
      if (!battle) return null;
      const from = battle.from, to = battle.to;
      const a = st.terr[from], d = st.terr[to];
      if (d.protection > 0) {
        d.protection--;
        d.troops++;
        log(`<b>🛡️ Koruma devrede:</b> ${T[to].name} +1 savunma askeri kazandı.`);
        render();
      }
      const aN = Math.min(3, a.troops - 1), dN = Math.max(1, Math.min(2, d.troops));
      if (aN < 1 || dN < 1) return null;

      const A = roll(aN), D = roll(dN);
      await animateDice(A, D);

      const n = Math.min(A.length, D.length);
      let al = 0, dl = 0;
      for (let i = 0; i < n; i++) { if (A[i] > D[i]) dl++; else al++; }
      a.troops -= al; d.troops -= dl;
      markDice(A, D, al, dl);
      if (al) lossTag(from, al);
      if (dl) lossTag(to, dl);
      sfx.play("hit");
      render();
      await sleep(560);

      log(`<b>Zar:</b> ${T[from].name} [${A.join(",")}] → ${T[to].name} [${D.join(",")}] · ` +
          `kayıp ${al} / savunma ${dl}`);

      if (d.troops <= 0) {
        const newOwner = a.owner;
        d.owner = newOwner;
        sfx.play("capture");
        log(`<b>✔ ${T[to].name} fethedildi!</b> (${players[newOwner].name})`);
        render();
        checkVictory();
        if (st.over) {
          /* oyun bitti: birlikler otomatik yürüsün */
          const n = Math.max(1, a.troops - 1);
          a.troops -= n; d.troops = n;
          closeBattle();
          return { captured: true };
        }
        return { captured: true };
      }
      return { captured: false };
    }

    function showMovePanel() {
      if (!battle) return;
      const mp = q("#movePanel", battlePanel);
      if (!mp) return;
      const a = st.terr[battle.from];
      const max = Math.max(1, a.troops - 1);
      mp.hidden = false;
      mp.innerHTML = `
        <div class="mv-head"><span>İleri yürü</span><span><b id="mvVal">${max}</b> / ${a.troops - 1}</span></div>
        <input type="range" id="mvRange" min="1" max="${max}" value="${max}">
        <div class="row" style="margin-top:10px">
          <button class="btn sm" id="mvGo">Birlikleri Gönder →</button>
        </div>`;
      const r = q("#mvRange", mp);
      r.addEventListener("input", () => {
        q("#mvVal", mp).textContent = r.value;
        r.style.setProperty("--p", ((r.value - 1) / Math.max(1, max - 1)) * 100 + "%");
      });
      r.style.setProperty("--p", "100%");
      q("#mvGo", mp).onclick = async () => {
        const n = +r.value;
        const from = battle.from, to = battle.to;
        a.troops -= n;
        st.terr[to].troops = n;
        mp.innerHTML = `<div class="hint">Birlikler yürüyor…</div>`;
        await march(from, to, n, players[a.owner].color);
        sfx.play("place");
        st.sel = st.terr[to].troops > 1 ? to : null;
        closeBattle();
      };
      q("#bRoll", battlePanel).disabled = true;
      q("#bAuto", battlePanel).disabled = true;
    }

    /* =======================================================
       TAŞIMA (tahkimat)
       ======================================================= */
    function openMove(from, to, done) {
      const a = st.terr[from], max = Math.max(1, a.troops - 1);
      battlePanel.hidden = false;
      st.busy = true;
      battlePanel.innerHTML = `
        <div class="battle-title">🚚 ${T[from].name} <span class="vs">→</span> ${T[to].name}</div>
        <div class="move-panel" style="border:none;padding-top:0">
          <div class="mv-head"><span>Kaydırılacak asker</span><span><b id="mvVal">${max}</b> / ${a.troops - 1}</span></div>
          <input type="range" id="mvRange" min="1" max="${max}" value="${max}">
          <div class="row" style="margin-top:12px">
            <button class="btn sm" id="mvGo">Kaydır</button>
            <button class="btn ghost sm" id="mvCancel">Vazgeç</button>
          </div>
        </div>`;
      const r = q("#mvRange", battlePanel);
      r.style.setProperty("--p", "100%");
      r.addEventListener("input", () => {
        q("#mvVal", battlePanel).textContent = r.value;
        r.style.setProperty("--p", ((r.value - 1) / Math.max(1, max - 1)) * 100 + "%");
      });
      q("#mvGo", battlePanel).onclick = async () => {
        const n = +r.value;
        a.troops -= n; st.terr[to].troops += n;
        battlePanel.innerHTML = `<div class="hint">Birlikler yürüyor…</div>`;
        await march(from, to, n, players[st.terr[from].owner].color);
        sfx.play("place");
        battlePanel.hidden = true; battlePanel.innerHTML = "";
        st.busy = false;
        log(`<b>Tahkimat:</b> ${n} birim ${T[from].name} → ${T[to].name}`);
        done && done();
        render();
      };
      q("#mvCancel", battlePanel).onclick = () => {
        battlePanel.hidden = true; battlePanel.innerHTML = "";
        st.busy = false;
        done && done();
        render();
      };
    }

    /* =======================================================
       TUR AKIŞI
       ======================================================= */
    btnAuto.onclick = () => {
      if (st.phase !== 0 || st.bonus <= 0) return;
      const own = ownOf(st.turn);
      const borders = own.filter((id) =>
        T[id].adj.some((a) => st.terr[a.to].owner !== st.turn)
      );
      const pool = borders.length ? borders : own;
      let guard = 0;
      while (st.bonus > 0 && guard++ < 200) {
        const id = pool[Math.floor(Math.random() * pool.length)];
        st.terr[id].troops++; st.bonus--;
      }
      sfx.play("place");
      setPhase(1);
    };

    buyTroopBtn.onclick = () => {
      if (st.phase !== 0 || st.coins[st.turn] < 3) return;
      st.buyMode = !st.buyMode;
      st.protectMode = false;
      st.sel = null;
      render();
    };
    protectTerritoryBtn.onclick = () => {
      if (st.coins[st.turn] < 5) return;
      st.protectMode = !st.protectMode;
      st.buyMode = false;
      st.sel = null;
      render();
    };
    btnSuppress.onclick = () => {
      if (st.coins[st.turn] < 4) return;
      st.revoltMode = !st.revoltMode;
      st.protectMode = false; st.buyMode = false; st.sel = null;
      render();
    };

    btnNext.onclick = () => { if (st.phase === 1) { sfx.play("ui"); setPhase(2); } };
    btnEnd.onclick = () => { if (st.phase === 2) endTurn(); };

    async function endTurn() {
      const cur = st.turn;
      st.turns[cur]++;
      ownOf(cur).forEach((id) => {
        const region = st.terr[id];
        if (!region.rebellion) return;
        region.rebellion--;
        if (region.rebellion <= 0) {
          region.rebellion = 0;
          region.troops = Math.max(0, region.troops - 1);
          log(`<b>⚠️ Ayaklanma büyüdü:</b> ${T[id].name} 1 asker kaybetti. Hedefte 0 asker varsa düşman burayı alabilir.`);
        }
      });
      const income = Math.max(2, Math.floor(ownOf(cur).length / 6));
      st.coins[cur] += income;
      log(`<b>🪙 Gelir:</b> ${players[cur].name} +${income} para kazandı.`);
      Object.keys(st.ban).forEach((k) => {
        const [a] = k.split("|").map(Number);
        if (a === cur && st.turns[cur] >= st.ban[k]) delete st.ban[k];
      });

      let next = (st.turn + 1) % players.length;
      let guard = 0;
      while (!players[next].alive && guard++ < players.length) next = (next + 1) % players.length;
      st.turn = next;
      st.sel = null;
      st.buyMode = false;
      st.protectMode = false;
      st.revoltMode = false;
      setPhase(0);
      triggerTurnEvent(next);
      maybeStartRebellion(next);
      sfx.play("turn");
      log(`— <b>${players[next].name}</b> turu başladı.`);
      render();

      if (!players[next].human) await runBotTurn();
    }

    function checkVictory() {
      if (st.over) return; /* sahne kapandıysa zafer ekranı açma */
      players.forEach((p) => { if (ownOf(p.index).length === 0) p.alive = false; });
      const alive = players.filter((p) => p.alive);
      const humansAlive = alive.filter((p) => p.human);
      if (alive.length <= 1 || humansAlive.length === 0) {
        finish(alive[0] || players[0]);
      }
    }

    function finish(winner) {
      st.over = true;
      st.busy = true;
      battlePanel.hidden = true;
      diceTray.hidden = true;
      const humanWon = winner.human;
      msgEl.className = "msg " + (humanWon ? "" : "bad");
      msgEl.innerHTML = humanWon
        ? `🏆 <b>${winner.name}</b> haritayı ele geçirdi!`
        : `💀 <b>${winner.name}</b> zaferi kazandı — insan oyuncular elendi.`;
      q("#actionRow", body).innerHTML =
        `<button class="btn" id="btnRestart">Yeniden Oyna</button>
         <button class="btn ghost" id="btnToHub">Ana Menü</button>`;
      q("#btnRestart", body).onclick = () => restart();
      q("#btnToHub", body).onclick = () => window.App.back();
      humanWon ? sfx.play("win") : sfx.play("lose");
      log(humanWon ? `<b>ZAFER!</b>` : `<b>Yenilgi.</b>`);
      render();
    }

    function restart() {
      st.allies.clear();
      st.ban = {};
      players.forEach((p) => { p.alive = true; st.turns[p.index] = 0; });
      players.forEach((p) => { st.coins[p.index] = 6; });
      st.buyMode = false;
      st.protectMode = false;
      st.revoltMode = false;
      st.turn = 0; st.phase = 0; st.sel = null; st.over = false; st.busy = false;
      st.botTurn = false;
      st.log = [];
      deal();
      rebuildActions();
      logBox.innerHTML = "";
      log("<b>Yeni oyun.</b> Harita yeniden dağıtıldı.");
      setPhase(0);
      triggerTurnEvent(st.turn);
      maybeStartRebellion(st.turn);
      render();
      if (!players[st.turn].human) runBotTurn();
    }

    function rebuildActions() {
      q("#actionRow", body).innerHTML = `
        <button class="btn ghost sm" id="btnAuto" hidden>Otomatik dağıt</button>
        <button class="btn" id="btnNext" hidden>Saldırıyı Bitir →</button>
        <button class="btn warm" id="btnEnd" hidden>Turu Bitir ⚑</button>
        <button class="btn revolt-btn" id="btnSuppress" hidden>🚨 Ayaklanmayı bastır</button>
        <button class="btn ghost sm" id="btnDip">🤝 Diplomasi</button>`;
      rebind();
    }

    function rebind() {
      const a = q("#btnAuto", body), n = q("#btnNext", body), e = q("#btnEnd", body), d = q("#btnDip", body);
      const r = q("#btnSuppress", body);
      a.onclick = btnAuto.onclick; n.onclick = btnNext.onclick; e.onclick = btnEnd.onclick;
      r.onclick = btnSuppress.onclick;
      d.onclick = openDiplomacy;
      btnAuto = a; btnNext = n; btnEnd = e; btnDip = d; btnSuppress = r;
    }

    /* =======================================================
       DİPLOMASİ
       ======================================================= */
    function openDiplomacy() {
      if (st.over) return;
      sfx.play("ui");
      const veil = el(`<div class="modal-veil"></div>`);
      const cur = players[st.turn];
      const strength = players.map((p) => ownOf(p.index).reduce((s, i) => s + st.terr[i].troops, 0));
      const maxStr = Math.max.apply(null, strength) || 1;

      const rows = players.filter((p) => p.index !== cur.index).map((p) => {
        const k = key(cur.index, p.index);
        const allied = st.allies.has(k);
        const banned = st.ban[cur.index + "|" + p.index] !== undefined && st.turns[cur.index] < st.ban[cur.index + "|" + p.index];
        return `<div class="dip-row">
          <span class="dot" style="background:${p.color}"></span>
          <div class="d-name">${p.name}
            <span class="d-status">${p.type === "bot" ? App.botLabel(p.diff) : "İnsan"}${allied ? " · 🛡 İttifakta" : banned ? " · ⏳ 1 tur bekleme" : ""}</span>
            <div class="strength-bar"><i style="width:${(strength[p.index] / maxStr) * 100}%;background:${p.color}"></i></div>
          </div>
          <div class="dip-actions">
            ${allied
              ? `<button class="btn ghost sm" data-break="${p.index}">İttifakı Boz</button>`
              : `<button class="btn sm" data-ally="${p.index}">İttifak Teklifi</button>`}
          </div>
        </div>`;
      }).join("");

      veil.appendChild(el(`<div class="modal">
        <h3>🤝 Diplomasi Masası</h3>
        <p class="sub">${cur.name} olarak diğer oyuncularla ittifak kurabilirsin. Müttefikler birbirine saldıramaz; ittifakı bozan oyuncu 1 tur boyunca o kişiye saldıramaz.</p>
        ${rows || '<div class="hint">Başka oyuncu yok.</div>'}
        <div class="row" style="margin-top:16px;justify-content:flex-end">
          <button class="btn ghost sm" id="dipClose">Kapat</button>
        </div>
      </div>`));

      veil.addEventListener("click", (e) => { if (e.target === veil) veil.remove(); });
      q("#dipClose", veil).onclick = () => veil.remove();
      qa("[data-ally]", veil).forEach((b) => (b.onclick = () => proposeAlliance(+b.dataset.ally, veil)));
      qa("[data-break]", veil).forEach((b) => (b.onclick = () => breakAlliance(+b.dataset.break, veil)));
      body.appendChild(veil);
    }

    function proposeAlliance(otherIdx, veil) {
      const me = st.turn, other = players[otherIdx];
      veil.remove();
      const k = key(me, otherIdx);

      const accept = (why) => {
        st.allies.add(k);
        sfx.play("alliance");
        log(`<b>🤝 İttifak:</b> ${players[me].name} ↔ ${other.name} ${why ? "(" + why + ")" : ""}`);
        render();
      };
      const refuse = () => {
        sfx.play("error");
        log(`${other.name} ittifak teklifini <b>reddetti</b>.`);
      };

      if (other.human) {
        const v2 = el(`<div class="modal-veil"></div>`);
        v2.appendChild(el(`<div class="modal">
          <h3>İttifak Teklifi</h3>
          <p class="sub"><b>${players[me].name}</b>, sana ittifak teklif ediyor. Müttefikler birbirine saldıramaz.</p>
          <div class="row" style="justify-content:flex-end">
            <button class="btn ghost sm" id="tNo">Reddet</button>
            <button class="btn sm" id="tYes">Kabul Et</button>
          </div>
        </div>`));
        q("#tYes", v2).onclick = () => { v2.remove(); accept("kabul edildi"); };
        q("#tNo", v2).onclick = () => { v2.remove(); refuse(); };
        body.appendChild(v2);
        return;
      }

      const verdict = botAccepts(other, players[me]);
      verdict ? accept("bot kabul etti") : refuse();
    }

    function botAccepts(bot, from) {
      const str = (p) => ownOf(p.index).reduce((s, i) => s + st.terr[i].troops, 0);
      const mine = str(bot), theirs = str(from);
      const others = players.filter((p) => p.alive && p.index !== bot.index && p.index !== from.index);
      const strongestOther = others.length ? Math.max.apply(null, others.map(str)) : 0;

      if (bot.diff === "easy") return Math.random() < 0.5;
      if (bot.diff === "medium") return theirs <= mine * 1.25 || strongestOther > mine * 1.15;
      /* zor: stratejik — ya daha zayıf bir müttefik ister, ya da üçüncü bir güçlü oyuncuya karşı */
      const useful = theirs < mine * 1.15 || strongestOther > Math.max(mine, theirs);
      return useful && Math.random() < 0.8;
    }

    function breakAlliance(otherIdx, veil) {
      const me = st.turn;
      const k = key(me, otherIdx);
      st.allies.delete(k);
      st.ban[me + "|" + otherIdx] = st.turns[me] + 1;
      sfx.play("break");
      log(`<b>⚡ İhlal:</b> ${players[me].name}, ${players[otherIdx].name} ile ittifakı bozdu — 1 tur saldıramaz.`);
      veil.remove();
      render();
    }

    /* =======================================================
       BOT YAPAY ZEKÂSI
       ======================================================= */
    const D = {
      borderScore(id, pi) {
        const enemies = T[id].adj.filter((a) => st.terr[a.to].owner !== pi);
        return enemies.length;
      },
      enemiesOf(id, pi) {
        return T[id].adj.map((a) => a.to).filter((n) => st.terr[n].owner !== pi);
      },
      ownAdjacent(id, pi) {
        return T[id].adj.map((a) => a.to).filter((n) => st.terr[n].owner === pi);
      },
    };

    async function runBotTurn() {
      const p = players[st.turn];
      st.busy = true; st.botTurn = true; render();
      await sleep(520);
      if (st.over) return;
      botSuppressRebellion(p.index);
      render();

      /* diplomasi teklifi (orta/zor botlar) */
      if (p.diff !== "easy" && players.filter((x) => x.alive).length >= 3) await botMaybePropose(p);
      if (st.over) return;

      /* 1) takviye */
      setPhase(0);
      await sleep(280);
      if (st.over) return;
      await botReinforce(p);
      if (st.over) return;

      /* 2) saldırı */
      setPhase(1);
      await sleep(340);
      if (st.over) return;
      await botAttack(p);
      if (st.over) return;

      /* 3) tahkimat */
      setPhase(2);
      await sleep(300);
      if (st.over) return;
      await botFortify(p);
      if (st.over) return;

      st.busy = false;
      st.botTurn = false;
      await sleep(360);
      if (!st.over) await endTurn();
    }

    async function botReinforce(p) {
      const own = ownOf(p.index);
      const bought = Math.min(2, Math.floor(st.coins[p.index] / 3));
      if (bought > 0) { st.coins[p.index] -= bought * 3; st.bonus += bought; }
      if (!own.length || st.bonus <= 0) return;
      let pool;
      if (p.diff === "easy") {
        pool = own; /* plansız: rastgele bölgelere */
      } else if (p.diff === "medium") {
        const b = own.filter((id) => D.borderScore(id, p.index) > 0);
        pool = b.length ? b : own;
        pool.sort((a, c) => D.borderScore(c, p.index) - D.borderScore(a, p.index));
        pool = pool.slice(0, Math.max(2, Math.ceil(pool.length / 2)));
      } else {
        pool = hardReinforceTargets(p, own);
      }

      let guard = 0;
      while (st.bonus > 0 && !st.over && guard++ < 300) {
        const id = p.diff === "easy"
          ? own[Math.floor(Math.random() * own.length)]
          : pool.length ? pool[guard % pool.length] : own[0];
        st.terr[id].troops++;
        st.bonus--;
        if (guard % 4 === 0) { pop(id); render(); await sleep(70); }
      }
      sfx.play("place");
      render();
    }

    /* zor bot: kıta tamamlama → sınır yığını → fırsat saldırısı */
    function hardReinforceTargets(p, own) {
      const co = continentOwners();
      const borders = own.filter((id) => D.borderScore(id, p.index) > 0);
      const scored = borders.map((id) => {
        let s = D.borderScore(id, p.index) * 6;
        /* kendi kıtasını tamamlamaya yakın mı? */
        const c = T[id].cont;
        if (co[c].complete === null) {
          const cells = T.filter((t) => t.cont === c);
          const mineHere = cells.filter((t) => st.terr[t.id].owner === p.index).length;
          if (cells.length - mineHere <= 3) s += 24;
          if (T[id].adj.some((a) => st.terr[a.to].owner !== p.index && T[a.to].cont === c)) s += 18;
        } else if (co[c].complete === p.index) s += 10; /* koru */
        /* fırsat: ele geçirilebilir komşu */
        D.enemiesOf(id, p.index).forEach((n) => {
          const chance = estimateChance(st.terr[id].troops + 2, st.terr[n].troops, 25);
          if (chance > 0.45) s += chance * 22;
        });
        return { id, s };
      });
      scored.sort((a, b) => b.s - a.s);
      if (!scored.length) return own;
      const top = scored.slice(0, Math.max(1, Math.ceil(scored.length / 2)));
      return top.map((x) => x.id);
    }

    async function botAttack(p) {
      let guard = 0;
      while (!st.over && guard++ < 10) {
        const move = pickBotAttack(p);
        if (!move) break;
        st.sel = move.from;
        render();
        await sleep(220);

        battle = { from: move.from, to: move.to, done: false };
        st.busy = true;
        renderBattle();
        battlePanel.hidden = false;
        await sleep(320);

        let rounds = 0;
        while (battle && st.terr[move.from].troops > 1 && rounds++ < 25) {
          const res = await battleRound();
          if (!res) break;
          if (res.captured) break;
          await sleep(p.diff === "hard" ? 220 : 320);
        }
        if (battle && st.terr[move.to].owner === p.index) {
          const a = st.terr[move.from];
          const n = Math.max(1, a.troops - 1);
          a.troops -= n;
          st.terr[move.to].troops = n;
          await march(move.from, move.to, n, p.color);
          st.sel = st.terr[move.to].troops > 1 ? move.to : null;
        }
        closeBattle();
        await sleep(240);
      }
      st.sel = null;
      render();
    }

    function pickBotAttack(p) {
      const own = ownOf(p.index);
      const cands = [];
      own.forEach((from) => {
        if (st.terr[from].troops < 2) return;
        D.enemiesOf(from, p.index).forEach((to) => {
          const target = players[st.terr[to].owner];
          if (!target.alive) return;
          if (isAllied(p.index, target.index)) {
            if (p.diff !== "hard") return;              /* zor bot ihaneti düşünebilir */
            if (!canAttack(p.index, target.index)) return;
          } else if (!canAttack(p.index, target.index)) return;

          const a = st.terr[from].troops, d = st.terr[to].troops;
          if (p.diff === "easy") {
            /* plansız: çoğu zaman saldırmaz, bazen rastgele */
            if (Math.random() < 0.45) return;
            cands.push({ from, to, score: Math.random() * 10 });
            return;
          }
          const chance = estimateChance(a, d, p.diff === "hard" ? 60 : 30);
          const adv = a - d;
          if (p.diff === "medium") {
            if (adv < 2 || chance < 0.5) return;
            cands.push({ from, to, score: chance * 10 + adv });
            return;
          }
          /* ZOR: olasılık + kıta + zayıf hedef + ihanet değeri */
          if (chance < 0.3 && adv < 3) return;
          let s = chance * 40;
          const c = T[to].cont;
          const cells = T.filter((t) => t.cont === c);
          const after = cells.filter((t) => (t.id === to ? p.index : st.terr[t.id].owner)).length;
          if (after === cells.length) s += 34;               /* kıtayı tamamlıyor */
          const victimStr = ownOf(target.index).reduce((x, i) => x + st.terr[i].troops, 0);
          const myStr = own.reduce((x, i) => x + st.terr[i].troops, 0);
          if (victimStr < myStr * 0.6) s += 16;              /* zayıf oyuncuyu hedefle */
          if (st.allies.has(key(p.index, target.index))) s += 12; /* ihanet fırsatı */
          if (a - d < 2) s -= 14;
          cands.push({ from, to, score: s });
        });
      });
      if (!cands.length) return null;
      cands.sort((a, b) => b.score - a.score);
      const best = cands[0];
      /* ihanet: ittifak bozuluyorsa önce boz */
      const targetOwner = st.terr[best.to].owner;
      if (p.diff === "hard" && st.allies.has(key(p.index, targetOwner))) {
        st.allies.delete(key(p.index, targetOwner));
        st.ban[p.index + "|" + targetOwner] = st.turns[p.index] + 1;
        sfx.play("break");
        log(`<b>⚡ İhlal:</b> ${p.name}, ${players[targetOwner].name} ile ittifakı bozdu (1 tur bekleme).`);
      }
      return best;
    }

    async function botFortify(p) {
      const own = ownOf(p.index);
      if (!own.length) return;
      const interior = own.filter((id) => D.borderScore(id, p.index) === 0 && st.terr[id].troops > 3);
      if (!interior.length) return;

      let from = null, to = null, best = -1;
      interior.forEach((id) => {
        D.ownAdjacent(id, p.index).forEach((n) => {
          let gain = D.borderScore(n, p.index) * 4 - st.terr[n].troops;
          if (p.diff === "easy") gain = Math.random() * 5;
          if (gain > best) { best = gain; from = id; to = n; }
        });
      });
      if (from === null || to === null) return;

      const n = Math.max(1, st.terr[from].troops - (p.diff === "hard" ? 1 : 2));
      st.terr[from].troops -= n;
      st.terr[to].troops += n;
      await march(from, to, n, p.color);
      log(`<b>${p.name}</b> tahkimat: ${n} birim ${T[from].name} → ${T[to].name}`);
      render();
    }

    async function botMaybePropose(p) {
      const others = players.filter((x) => x.alive && x.index !== p.index && !st.allies.has(key(p.index, x.index)));
      if (!others.length) return;
      const str = (q2) => ownOf(q2.index).reduce((s, i) => s + st.terr[i].troops, 0);
      const mine = str(p);
      /* hedef: kendine en yakın güçteki oyuncu (dengiyle ittifak) */
      others.sort((a, b) => Math.abs(str(a) - mine) - Math.abs(str(b) - mine));
      const target = others[0];
      const chance = p.diff === "hard" ? 0.45 : 0.25;
      if (Math.random() > chance) return;

      const verdict = target.human ? await askHuman(target, p) : botAccepts(target, p);
      const k = key(p.index, target.index);
      if (verdict) {
        st.allies.add(k);
        sfx.play("alliance");
        log(`<b>🤝 İttifak:</b> ${p.name} ↔ ${target.name} ${target.human ? "(kabul edildi)" : "(bot kabul etti)"}`);
      } else {
        log(`${p.name} → ${target.name} ittifak teklifi <b>reddedildi</b>.`);
      }
      render();
    }

    function askHuman(target, from) {
      return new Promise((resolve) => {
        const v = el(`<div class="modal-veil"></div>`);
        v.appendChild(el(`<div class="modal">
          <h3>İttifak Teklifi</h3>
          <p class="sub"><b>${from.name}</b> (${from.type === "bot" ? App.botLabel(from.diff) : "İnsan"}), sana ittifak teklif ediyor.</p>
          <div class="row" style="justify-content:flex-end">
            <button class="btn ghost sm" id="hNo">Reddet</button>
            <button class="btn sm" id="hYes">Kabul Et</button>
          </div>
        </div>`));
        q("#hYes", v).onclick = () => { v.remove(); resolve(true); };
        q("#hNo", v).onclick = () => { v.remove(); resolve(false); };
        body.appendChild(v);
      });
    }

    /* =======================================================
       BAŞLANGIÇ
       ======================================================= */
    function deal() {
      const ids = shuffle(T.map((t) => t.id));
      ids.forEach((id, i) => {
        st.terr[id].owner = i % players.length;
        st.terr[id].troops = 2;
        st.terr[id].protection = 0;
        st.terr[id].rebellion = 0;
      });
      /* herkesin en az 1 bölgesi olsun */
      players.forEach((p, pi) => {
        if (!ownOf(pi).length && ids[pi] !== undefined) st.terr[ids[pi]].owner = pi;
      });
    }

    function boot() {
      st.terr = T.map(() => ({ owner: 0, troops: 2, protection: 0, rebellion: 0 }));
      st.allies.clear(); st.ban = {};
      players.forEach((p) => { p.alive = true; st.turns[p.index] = 0; });
      players.forEach((p) => { st.coins[p.index] = 6; });
      st.buyMode = false;
      st.protectMode = false;
      st.revoltMode = false;
      st.turn = 0; st.phase = 0; st.sel = null; st.over = false; st.busy = false;
      st.botTurn = false; st.log = [];
      deal();
      logBox.innerHTML = "";
      log(`<b>Oyun başladı.</b> ${players.length} oyuncu, 42 bölge.`);
      setPhase(0);
      triggerTurnEvent(st.turn);
      maybeStartRebellion(st.turn);
      render();
      if (!players[st.turn].human) runBotTurn();
    }

    /* ilk bağlantılar */
    rebind();
    boot();

    return function cleanup() {
      st.over = true;
      qa(".modal-veil", body).forEach((m) => m.remove());
    };
  }
})();
