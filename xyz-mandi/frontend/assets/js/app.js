    // Optional hosted backend URL (set when deployed on GitHub Pages + PythonAnywhere)
    const API_BASE = window.XYZ_API_URL;

    const I18N = {
      en: {
        navDashboard: "Dashboard",
        navDetail: "Crop Detail",
        navCompare: "Compare",
        navAlerts: "Saved Alerts",
        pickCropTitle: "1. Pick Your Crop",
        pickCropSub: "Select a crop to rank nearby mandis by estimated net profit",
        calcTitle: "2. Adjust Quantity, Transport & District",
        liveFormula: "Net Profit = (Modal × Qty) − (Dist × Rate × Qty)",
        districtLabel: "District Filter",
        qtyLabel: "Quantity (Quintals)",
        rateLabel: "Transport Rate",
        distAdjLabel: "Distance Offset",
        rankedTableTitle: "3. Ranked Mandis by Net Profit",
        view30dBtn: "30-Day Trend",
        compareTitle: "Compare Up to 3 Mandis",
        compareSub: "Side-by-side net profit breakdown for your current quantity & transport rate"
      },
      bn: {
        navDashboard: "ড্যাশবোর্ড",
        navDetail: "ফসলের বিবরণ",
        navCompare: "তুলনা করুন",
        navAlerts: "সংরক্ষিত অ্যালার্ট",
        pickCropTitle: "১. আপনার ফসল বেছে নিন",
        pickCropSub: "আনুমানিক নিট লাভ অনুযায়ী কাছাকাছি মান্ডি দেখুন",
        calcTitle: "২. পরিমাণ, পরিবহন খরচ ও জেলা ঠিক করুন",
        liveFormula: "নিট লাভ = (মডাল দর × পরিমাণ) − (দূরত্ব × ভাড়া × পরিমাণ)",
        districtLabel: "জেলা বাছাই",
        qtyLabel: "পরিমাণ (কুইন্টাল)",
        rateLabel: "পরিবহন ভাড়া",
        distAdjLabel: "দূরত্ব পরিবর্তন",
        rankedTableTitle: "৩. নিট লাভ অনুযায়ী সেরা মান্ডি",
        view30dBtn: "৩০ দিনের চার্ট",
        compareTitle: "সর্বোচ্চ ৩টি মান্ডি তুলনা",
        compareSub: "আপনার পরিমাণ ও পরিবহন খরচ অনুযায়ী নিট লাভের হিসাব"
      },
      hi: {
        navDashboard: "डैशबोर्ड",
        navDetail: "फसल विवरण",
        navCompare: "तुलना करें",
        navAlerts: "सहेजे गए अलर्ट",
        pickCropTitle: "1. अपनी फसल चुनें",
        pickCropSub: "अनुमानित शुद्ध लाभ के अनुसार नजदीकी मंडियां देखें",
        calcTitle: "2. मात्रा, परिवहन और जिला चुनें",
        liveFormula: "शुद्ध लाभ = (मॉडल भाव × मात्रा) − (दूरी × दर × मात्रा)",
        districtLabel: "जिला फ़िल्टर",
        qtyLabel: "मात्रा (क्विंटल)",
        rateLabel: "परिवहन दर",
        distAdjLabel: "दूरी समायोजन",
        rankedTableTitle: "3. शुद्ध लाभ के अनुसार मंडी रैंकिंग",
        view30dBtn: "30-दिन का ट्रेंड",
        compareTitle: "अधिकतम 3 मंडियों की तुलना",
        compareSub: "आपकी मात्रा और परिवहन दर के आधार पर शुद्ध लाभ"
      }
    };

const CROP_META = {
      Rice: { icon: "🌾", bn: "ধান", hi: "धान" }, Wheat: { icon: "🌿", bn: "গম", hi: "गेहूं" },
      Potato: { icon: "🥔", bn: "আলু", hi: "आलू" }, Onion: { icon: "🧅", bn: "পেঁয়াজ", hi: "प्याज" },
      Tomato: { icon: "🍅", bn: "টমেটো", hi: "टमाटर" }, Maize: { icon: "🌽", bn: "ভুট্টা", hi: "मक्का" },
      Mustard: { icon: "🌼", bn: "সরষে", hi: "सरसों" }, Jute: { icon: "🌱", bn: "পাট", hi: "जूट" },
      Brinjal: { icon: "🍆", bn: "বেগুন", hi: "बैंगन" }, Cauliflower: { icon: "🥦", bn: "ফুলকপি", hi: "फूलगोभी" }
    };
    let CROPS = [];
    let MANDI_RECORDS = [];
    let SERIES = {};
    let DATA_INFO = {};

    async function api(path, { method = "GET", body } = {}) {
      const headers = { "Content-Type": "application/json" };
      if (state.token) headers.Authorization = "Bearer " + state.token;
      let res;
      try {
        res = await fetch(API_BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
      } catch (e) {
        throw new Error("Cannot reach the server. Check your connection and try again.");
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || res.statusText);
        err.status = res.status; err.data = data;
        throw err;
      }
      return data;
    }

    async function loadSnapshot() {
      const d = await api("/market/snapshot");
      CROPS = d.crops.map(c => {
        const m = CROP_META[c.name] || { icon: "🌾", bn: c.name, hi: c.name };
        const s = d.series[String(c.id)] || [];
        const avg = s.length ? Math.round(s.reduce((t, p) => t + p.modal, 0) / s.length) : 0;
        return { id: String(c.id), icon: m.icon, en: c.name, bn: m.bn, hi: m.hi, benchmarkLabel: "30-day avg", benchmark: avg };
      });
      MANDI_RECORDS = d.records.map(r => ({
        id: `${r.crop_id}:${r.mandi_id}`, cropId: String(r.crop_id), mandi: r.mandi, district: r.district, variety: "",
        min: r.min, modal: r.modal, max: r.max, changePct: r.change_pct, distanceKm: r.distance_km,
        history7: r.history7, priceDate: r.price_date, source: r.source, status: r.status
      }));
      SERIES = {};
      for (const id in d.series) {
        SERIES[id] = d.series[id].map(p => ({
          dateLabel: new Date(p.date + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
          modal: p.modal, min: p.min, max: p.max
        }));
      }
      DATA_INFO = { asOf: d.as_of, status: d.status };
      document.getElementById("dataSourceBadge").textContent =
        `${d.status === "DEMO" ? "DEMO DATA" : "Live data"} · West Bengal · price date ${d.as_of || "n/a"} · source: ${(d.records[0] && d.records[0].source) || "n/a"}`;
    }

    // ---- alerts: stored in PostgreSQL when signed in, in this browser when not ----
    function alertFromApi(a) {
      return { id: String(a.id), cropId: String(a.crop_id), mandiId: a.mandi_id ? `${a.crop_id}:${a.mandi_id}` : "", targetPrice: a.target_price, active: a.active };
    }
    function alertBody(a, active) {
      const m = a.mandiId.split(":")[1];
      return { crop_id: Number(a.cropId), mandi_id: m ? Number(m) : null, target_price: a.targetPrice, condition: "above", active };
    }
    async function loadAlerts() {
      if (!state.token) return;
      try { state.alerts = (await api("/alerts")).map(alertFromApi); } catch (e) { showToast(e.message, "warn"); }
      renderAlertsPage();
    }
    async function addAlert(cropId, recId, price) {
      if (!(price > 0)) { showToast("Enter a target price above zero.", "warn"); return; }
      try {
        if (state.token) {
          const m = recId.split(":")[1];
          const a = await api("/alerts", { method: "POST", body: { crop_id: Number(cropId), mandi_id: Number(m), target_price: price, condition: "above" } });
          state.alerts.unshift(alertFromApi(a));
        } else {
          state.alerts.unshift({ id: "a_" + Date.now(), cropId, mandiId: recId, targetPrice: price, active: true });
        }
        saveState(); renderAlertsPage();
        showToast("Price alert saved!", "success");
      } catch (e) { showToast(e.message, "warn"); }
    }
    async function toggleAlert(a) {
      try {
        if (state.token) await api(`/alerts/${a.id}`, { method: "PUT", body: alertBody(a, !a.active) });
        a.active = !a.active; saveState(); renderAlertsPage();
      } catch (e) { showToast(e.message, "warn"); }
    }
    async function removeAlert(id) {
      try {
        if (state.token) await api(`/alerts/${id}`, { method: "DELETE" });
        state.alerts = state.alerts.filter(x => x.id !== id); saveState(); renderAlertsPage();
      } catch (e) { showToast(e.message, "warn"); }
    }

    const state = {
      page: "dashboard",
      lang: "en",
      selectedCrop: null,
      selectedDistrict: "all",
      searchQuery: "",
      quantityQtl: 25,
      transportRate: 2.5,
      distanceOffset: 0,
      sortBy: "netProfit",
      sortDir: "desc",
      pageIndex: 0,
      pageSize: 5,
      compareIds: [],
      dataSaver: false,
      user: null,
      token: null,
      chartLoaded: false,
      alerts: []
    };

    // Safe localStorage load (token + user only when signed in; guest alerts stay in this browser)
    try {
      const u = localStorage.getItem("xyzmandi_user"), t = localStorage.getItem("xyzmandi_token");
      if (u && t) { state.user = JSON.parse(u); state.token = t; }
      else { const al = localStorage.getItem("xyzmandi_alerts"); if (al) state.alerts = JSON.parse(al); }
    } catch (e) {}

    function saveState() {
      try {
        if (state.user && state.token) {
          localStorage.setItem("xyzmandi_user", JSON.stringify(state.user));
          localStorage.setItem("xyzmandi_token", state.token);
          localStorage.removeItem("xyzmandi_alerts");
        } else {
          localStorage.removeItem("xyzmandi_user");
          localStorage.removeItem("xyzmandi_token");
          localStorage.setItem("xyzmandi_alerts", JSON.stringify(state.alerts));
        }
      } catch (e) {}
    }

    function fmtINR(n) {
      return "₹" + Math.round(n).toLocaleString("en-IN");
    }

    function showToast(msg, tone = "info") {
      const wrap = document.getElementById("toastContainer");
      const el = document.createElement("div");
      const colors = tone === "success"
        ? "bg-[#1B4332] text-white border-[#52B788]"
        : tone === "warn"
        ? "bg-[#7F4F24] text-white border-[#D97706]"
        : "bg-white text-gray-900 border-[#E3DCCB]";
      el.className = `pointer-events-auto px-4 py-3 rounded-xl border shadow-lg text-xs font-bold ${colors}`;
      el.textContent = msg;
      wrap.appendChild(el);
      setTimeout(() => { el.remove(); }, 3200);
    }

    function getCrop(cropId) {
      return CROPS.find(c => c.id === cropId) || CROPS[0];
    }

    function getCropLabel(crop) {
      if (state.lang === "bn") return crop.bn;
      if (state.lang === "hi") return crop.hi;
      return crop.en;
    }

    function computeRow(r) {
      const effDist = Math.max(2, r.distanceKm + state.distanceOffset);
      const gross = r.modal * state.quantityQtl;
      const transportCost = Math.round(effDist * state.transportRate * state.quantityQtl);
      const netProfit = gross - transportCost;
      return { ...r, effDist, gross, transportCost, netProfit };
    }

    function getFilteredRows() {
      const q = state.searchQuery.trim().toLowerCase();
      let rows = MANDI_RECORDS.filter(r => r.cropId === state.selectedCrop);
      if (state.selectedDistrict !== "all") {
        rows = rows.filter(r => r.district === state.selectedDistrict);
      }
      if (q) {
        rows = rows.filter(r =>
          r.mandi.toLowerCase().includes(q) ||
          r.district.toLowerCase().includes(q) ||
          r.variety.toLowerCase().includes(q)
        );
      }
      rows = rows.map(computeRow);
      rows.sort((a, b) => {
        const dir = state.sortDir === "asc" ? 1 : -1;
        if (state.sortBy === "mandi") return a.mandi.localeCompare(b.mandi) * dir;
        if (state.sortBy === "distance") return (a.effDist - b.effDist) * dir;
        return ((a[state.sortBy] || 0) - (b[state.sortBy] || 0)) * dir;
      });
      return rows;
    }

    function sparklineSvg(arr, changePct) {
      const min = Math.min(...arr);
      const max = Math.max(...arr);
      const span = max - min || 1;
      const pts = arr.map((v, i) => {
        const x = (i / (arr.length - 1)) * 72 + 4;
        const y = 24 - ((v - min) / span) * 18;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(" ");
      const stroke = changePct > 0 ? "#166534" : changePct < 0 ? "#991B1B" : "#4B5563";
      return `<svg width="80" height="28" viewBox="0 0 80 28" aria-hidden="true"><polyline fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/></svg>`;
    }

    function trendBadge(changePct) {
      if (changePct > 0) {
        return `<span class="badge-up inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold">▲ +${changePct}%</span>`;
      }
      if (changePct < 0) {
        return `<span class="badge-down inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold">▼ ${changePct}%</span>`;
      }
      return `<span class="badge-flat inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold">— 0.0%</span>`;
    }

    function applyI18n() {
      const dict = I18N[state.lang] || I18N.en;
      document.querySelectorAll("[data-i18n]").forEach(el => {
        const key = el.getAttribute("data-i18n");
        if (dict[key]) el.textContent = dict[key];
      });
      document.querySelectorAll(".lang-btn").forEach(btn => {
        const active = btn.getAttribute("data-lang") === state.lang;
        btn.className = active
          ? "lang-btn px-2.5 py-1 text-xs font-semibold rounded-md bg-[#D8F3DC] text-[#1B4332]"
          : "lang-btn px-2.5 py-1 text-xs font-semibold rounded-md text-[#D8F3DC] hover:bg-[#2D6A4F]";
      });
    }

    function renderCropPicker() {
      const wrap = document.getElementById("cropPicker");
      wrap.innerHTML = CROPS.map(c => {
        const active = c.id === state.selectedCrop;
        return `
          <button type="button" data-crop="${c.id}" class="crop-pill flex items-center gap-2.5 p-3 rounded-xl border text-left transition ${active ? "crop-pill-active" : "bg-[#FAF8F2] border-[#E3DCCB] hover:border-[#2D6A4F] text-[#1F2937]"}">
            <span class="text-2xl" aria-hidden="true">${c.icon}</span>
            <div class="min-w-0">
              <div class="text-sm font-extrabold truncate">${getCropLabel(c)}</div>
              <div class="text-[11px] ${active ? "text-[#D8F3DC]" : "text-gray-500"}">${c.benchmarkLabel}: ${fmtINR(c.benchmark)}</div>
            </div>
          </button>
        `;
      }).join("");
    }

    function populateDistricts() {
      const select = document.getElementById("districtSelect");
      const cropRows = MANDI_RECORDS.filter(r => r.cropId === state.selectedCrop);
      const districts = [...new Set(cropRows.map(r => r.district))].sort();
      const prev = state.selectedDistrict;
      select.innerHTML = `<option value="all">All Districts (${districts.length})</option>` +
        districts.map(d => `<option value="${d}">${d}</option>`).join("");
      if (districts.includes(prev)) select.value = prev;
      else {
        select.value = "all";
        state.selectedDistrict = "all";
      }
    }

    function renderBestHero(rows) {
      const hero = document.getElementById("bestMandiHero");
      if (!rows.length) {
        hero.innerHTML = `<div class="text-sm font-semibold">No mandis match the current district/search filter. Try clearing the filter.</div>`;
        return;
      }
      const best = [...rows].sort((a, b) => b.netProfit - a.netProfit)[0];
      const crop = getCrop(state.selectedCrop);
      const inCompare = state.compareIds.includes(best.id);
      hero.innerHTML = `
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div class="space-y-1">
            <div class="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-[#D8F3DC] text-[#1B4332] text-xs font-extrabold">
              <span>🏆 Best Net Profit Mandi</span>
              <span>·</span>
              <span>${crop.icon} ${getCropLabel(crop)}</span>
            </div>
            <h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">${best.mandi} <span class="text-base font-medium text-[#D8F3DC]">(${best.district})</span></h2>
            <p class="text-xs sm:text-sm text-[#D8F3DC]">
              Modal ${fmtINR(best.modal)}/qtl · ${best.effDist} km away · Gross ${fmtINR(best.gross)} − Transport ${fmtINR(best.transportCost)}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-4">
            <div class="bg-[#143326] border border-[#52B788]/40 rounded-xl px-4 py-3 text-right">
              <div class="text-[11px] uppercase tracking-wider text-[#D8F3DC] font-bold">Estimated Net Profit</div>
              <div class="text-2xl sm:text-3xl font-extrabold text-white">${fmtINR(best.netProfit)}</div>
            </div>
            <button type="button" data-toggle-compare="${best.id}" class="px-4 py-2.5 rounded-xl text-xs font-extrabold ${inCompare ? "bg-white text-[#1B4332]" : "bg-[#7F4F24] hover:bg-[#9C6644] text-white"}">
              ${inCompare ? "✓ In Compare" : "+ Add to Compare"}
            </button>
          </div>
        </div>
      `;
    }

    function renderMandiTable() {
      const rows = getFilteredRows();
      renderBestHero(rows);
      document.getElementById("rowCountBadge").textContent = `${rows.length} mandis`;

      const start = state.pageIndex * state.pageSize;
      const paged = rows.slice(start, start + state.pageSize);
      const tbody = document.getElementById("mandiTableBody");
      const mobile = document.getElementById("mandiMobileCards");

      if (!paged.length) {
        tbody.innerHTML = `<tr><td colspan="10" class="py-8 text-center text-gray-500 font-medium">No mandis match your filter.</td></tr>`;
        mobile.innerHTML = `<div class="p-6 text-center text-gray-500 text-sm">No mandis match your filter.</div>`;
      } else {
        tbody.innerHTML = paged.map(r => {
          const checked = state.compareIds.includes(r.id);
          return `
            <tr class="table-row-hover">
              <td class="py-3 px-4">
                <input type="checkbox" data-toggle-compare="${r.id}" ${checked ? "checked" : ""} class="w-4 h-4 accent-[#1B4332] cursor-pointer" aria-label="Compare ${r.mandi}" />
              </td>
              <td class="py-3 px-3">
                <div class="font-bold text-[#1B4332]">${r.mandi}</div>
                <div class="text-xs text-gray-500">${r.district}</div>
              </td>
              <td class="py-3 px-3 text-right font-medium text-gray-700">${fmtINR(r.min)}</td>
              <td class="py-3 px-3 text-right font-extrabold text-[#1B4332]">${fmtINR(r.modal)}</td>
              <td class="py-3 px-3 text-right font-medium text-gray-700">${fmtINR(r.max)}</td>
              <td class="py-3 px-3 text-center">${trendBadge(r.changePct)}</td>
              <td class="py-3 px-3 sparkline-cell text-center">${sparklineSvg(r.history7, r.changePct)}</td>
              <td class="py-3 px-3 text-right text-gray-700">${r.effDist} km</td>
              <td class="py-3 px-4 text-right">
                <div class="font-extrabold text-[#1B4332] text-base">${fmtINR(r.netProfit)}</div>
                <div class="text-[11px] text-gray-500">-${fmtINR(r.transportCost)} trans.</div>
              </td>
              <td class="py-3 px-3 text-center">
                <button type="button" data-quick-alert="${r.id}" class="px-2.5 py-1 rounded-lg text-xs font-bold border border-[#E3DCCB] hover:bg-[#D8F3DC] text-[#1B4332]" title="Set price alert">🔔</button>
              </td>
            </tr>
          `;
        }).join("");

        mobile.innerHTML = paged.map(r => {
          const checked = state.compareIds.includes(r.id);
          return `
            <div class="bg-white rounded-xl border border-[#E3DCCB] p-3.5 shadow-sm space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="font-extrabold text-[#1B4332] text-base">${r.mandi}</div>
                  <div class="text-xs text-gray-500">${r.district} · ${r.effDist} km</div>
                </div>
                ${trendBadge(r.changePct)}
              </div>
              <div class="grid grid-cols-3 gap-2 bg-[#FAF8F2] rounded-lg p-2 text-center">
                <div><div class="text-[10px] text-gray-500 uppercase">Min</div><div class="text-xs font-bold">${fmtINR(r.min)}</div></div>
                <div><div class="text-[10px] text-gray-500 uppercase">Modal</div><div class="text-sm font-extrabold text-[#1B4332]">${fmtINR(r.modal)}</div></div>
                <div><div class="text-[10px] text-gray-500 uppercase">Max</div><div class="text-xs font-bold">${fmtINR(r.max)}</div></div>
              </div>
              <div class="flex items-center justify-between pt-1">
                <div>
                  <div class="text-[11px] text-gray-500">Est. Net Profit (${state.quantityQtl} qtl)</div>
                  <div class="text-lg font-extrabold text-[#1B4332]">${fmtINR(r.netProfit)}</div>
                </div>
                <div class="flex items-center gap-2">
                  <button type="button" data-quick-alert="${r.id}" class="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-[#E3DCCB]">🔔</button>
                  <button type="button" data-toggle-compare="${r.id}" class="px-3 py-1.5 rounded-lg text-xs font-bold ${checked ? "bg-[#1B4332] text-white" : "bg-[#D8F3DC] text-[#1B4332]"}">${checked ? "✓ Compared" : "+ Compare"}</button>
                </div>
              </div>
            </div>
          `;
        }).join("");
      }

      const end = Math.min(start + state.pageSize, rows.length);
      document.getElementById("windowInfo").textContent = rows.length ? `Showing ${start + 1}–${end} of ${rows.length}` : "0 results";
      document.getElementById("prevPageBtn").disabled = state.pageIndex === 0;
      document.getElementById("nextPageBtn").disabled = end >= rows.length;
      renderCompareTray();
    }

    function renderCompareTray() {
      const tray = document.getElementById("compareTray");
      const chips = document.getElementById("trayChips");
      document.getElementById("navCompareCount").textContent = `${state.compareIds.length}/3`;

      if (!state.compareIds.length) {
        tray.classList.add("hidden");
        return;
      }
      tray.classList.remove("hidden");
      chips.innerHTML = state.compareIds.map(id => {
        const rec = MANDI_RECORDS.find(m => m.id === id);
        if (!rec) return "";
        return `
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#2D6A4F] text-white text-xs font-bold">
            ${rec.mandi}
            <button type="button" data-toggle-compare="${id}" class="hover:text-[#D8F3DC] font-extrabold" aria-label="Remove ${rec.mandi}">×</button>
          </span>
        `;
      }).join("");
    }

    function toggleCompare(id) {
      const idx = state.compareIds.indexOf(id);
      if (idx >= 0) {
        state.compareIds.splice(idx, 1);
      } else {
        if (state.compareIds.length >= 3) {
          showToast("You can compare up to 3 mandis at once.", "warn");
          return;
        }
        state.compareIds.push(id);
      }
      renderMandiTable();
      if (state.page === "compare") renderComparePage();
    }

    // Generate deterministic 30-day series around current modal price
    function get30DaySeries(cropId) {
      return SERIES[cropId] || [];
    }

    function renderCropDetailPage() {
      const crop = getCrop(state.selectedCrop);
      document.getElementById("detailTitle").textContent = `${crop.icon} ${getCropLabel(crop)} — 30-Day Price Trend`;
      document.getElementById("detailMspPill").textContent = `${crop.benchmarkLabel}: ${fmtINR(crop.benchmark)}/qtl`;

      const cropRows = MANDI_RECORDS.filter(r => r.cropId === state.selectedCrop).map(computeRow);
      const topMandi = [...cropRows].sort((a, b) => b.modal - a.modal)[0];
      const lowMandi = [...cropRows].sort((a, b) => a.modal - b.modal)[0];
      const avgModal = Math.round(cropRows.reduce((s, r) => s + r.modal, 0) / cropRows.length);

      document.getElementById("detailStatsGrid").innerHTML = `
        <div class="bg-white rounded-2xl border border-[#E3DCCB] p-4 shadow-sm">
          <div class="text-xs font-bold uppercase text-[#7F4F24]">Highest Modal Mandi</div>
          <div class="text-xl font-extrabold text-[#1B4332] mt-1">${fmtINR(topMandi.modal)}/qtl</div>
          <div class="text-xs text-gray-600">${topMandi.mandi} (${topMandi.district})</div>
        </div>
        <div class="bg-white rounded-2xl border border-[#E3DCCB] p-4 shadow-sm">
          <div class="text-xs font-bold uppercase text-[#7F4F24]">Lowest Modal Mandi</div>
          <div class="text-xl font-extrabold text-[#1B4332] mt-1">${fmtINR(lowMandi.modal)}/qtl</div>
          <div class="text-xs text-gray-600">${lowMandi.mandi} (${lowMandi.district})</div>
        </div>
        <div class="bg-white rounded-2xl border border-[#E3DCCB] p-4 shadow-sm">
          <div class="text-xs font-bold uppercase text-[#7F4F24]">Market Spread</div>
          <div class="text-xl font-extrabold text-[#1B4332] mt-1">${fmtINR(topMandi.modal - lowMandi.modal)}/qtl</div>
          <div class="text-xs text-gray-600">Avg across ${cropRows.length} mandis: ${fmtINR(avgModal)}</div>
        </div>
      `;

      // Lazy load chart
      setTimeout(() => {
        document.getElementById("chartSkeleton").classList.add("hidden");
        document.getElementById("chartContainer").classList.remove("hidden");
        drawTrendChart(crop);
      }, state.dataSaver ? 20 : 120);
    }

    function drawTrendChart(crop) {
      const svg = document.getElementById("trendSvg");
      const data = get30DaySeries(crop.id);
      const W = 760, H = 260, padL = 56, padR = 20, padT = 20, padB = 34;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const allVals = data.flatMap(d => [d.min, d.max, crop.benchmark]);
      const minV = Math.floor(Math.min(...allVals) * 0.96);
      const maxV = Math.ceil(Math.max(...allVals) * 1.03);
      const span = maxV - minV || 1;

      const xOf = i => padL + (i / (data.length - 1)) * plotW;
      const yOf = v => padT + plotH - ((v - minV) / span) * plotH;

      const linePts = data.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.modal).toFixed(1)}`).join(" ");
      const areaPts = `${padL},${padT + plotH} ${linePts} ${padL + plotW},${padT + plotH}`;
      const mspY = yOf(crop.benchmark).toFixed(1);

      let grid = "";
      for (let g = 0; g <= 4; g++) {
        const val = Math.round(minV + (span * g) / 4);
        const y = yOf(val).toFixed(1);
        grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#E3DCCB" stroke-width="1"/>`;
        grid += `<text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" font-size="11" fill="#6B7280">₹${val}</text>`;
      }

      const xLabels = [0, 7, 14, 21, 29].map(i =>
        `<text x="${xOf(i).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#6B7280">${data[i].dateLabel}</text>`
      ).join("");

      svg.innerHTML = `
        ${grid}
        ${xLabels}
        <polygon points="${areaPts}" fill="#D8F3DC" opacity="0.55" />
        <line x1="${padL}" y1="${mspY}" x2="${W - padR}" y2="${mspY}" stroke="#7F4F24" stroke-width="2" stroke-dasharray="6,4" />
        <polyline fill="none" stroke="#1B4332" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${linePts}" />
        <line id="scrubLine" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="#2D6A4F" stroke-width="1.5" stroke-dasharray="3,3" visibility="hidden" />
        <circle id="scrubDot" cx="0" cy="0" r="5.5" fill="#1B4332" stroke="#FFFFFF" stroke-width="2" visibility="hidden" />
      `;

      const scrubLine = svg.querySelector("#scrubLine");
      const scrubDot = svg.querySelector("#scrubDot");
      const readout = document.getElementById("scrubReadout");

      function handleScrub(clientX) {
        const rect = svg.getBoundingClientRect();
        const relX = ((clientX - rect.left) / rect.width) * W;
        const clamped = Math.max(padL, Math.min(W - padR, relX));
        const idx = Math.round(((clamped - padL) / plotW) * (data.length - 1));
        const pt = data[idx];
        const cx = xOf(idx).toFixed(1);
        const cy = yOf(pt.modal).toFixed(1);
        scrubLine.setAttribute("x1", cx);
        scrubLine.setAttribute("x2", cx);
        scrubLine.setAttribute("visibility", "visible");
        scrubDot.setAttribute("cx", cx);
        scrubDot.setAttribute("cy", cy);
        scrubDot.setAttribute("visibility", "visible");
        readout.textContent = `${pt.dateLabel}: Modal ${fmtINR(pt.modal)}/qtl (Min ${fmtINR(pt.min)} · Max ${fmtINR(pt.max)})`;
      }

      svg.onmousemove = e => handleScrub(e.clientX);
      svg.ontouchmove = e => {
        if (e.touches && e.touches[0]) handleScrub(e.touches[0].clientX);
      };
    }

    function renderComparePage() {
      const container = document.getElementById("compareContent");
      const items = state.compareIds
        .map(id => MANDI_RECORDS.find(r => r.id === id))
        .filter(Boolean)
        .map(computeRow);

      if (!items.length) {
        container.innerHTML = `
          <div class="text-center py-10 space-y-3">
            <div class="text-4xl">⚖️</div>
            <p class="text-gray-600 font-medium">No mandis selected for comparison yet.</p>
            <button type="button" id="goDashFromCmp" class="px-4 py-2 rounded-xl bg-[#1B4332] text-white text-sm font-bold">Pick Mandis from Dashboard</button>
          </div>
        `;
        const btn = document.getElementById("goDashFromCmp");
        if (btn) btn.onclick = () => switchPage("dashboard");
        return;
      }

      const sorted = [...items].sort((a, b) => b.netProfit - a.netProfit);
      const winner = sorted[0];
      const runnerUp = sorted[1];
      const advantage = runnerUp ? winner.netProfit - runnerUp.netProfit : 0;

      const decisionBanner = `
        <div class="mb-5 rounded-xl bg-[#D8F3DC] border border-[#52B788] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="text-xs font-extrabold uppercase text-[#1B4332]">Recommended Decision</div>
            <div class="text-lg font-extrabold text-[#1B4332]">Sell at ${winner.mandi} (${winner.district})</div>
            <div class="text-xs text-[#1B4332]/90">
              ${runnerUp ? `Earns ${fmtINR(advantage)} more net profit than ${runnerUp.mandi} for ${state.quantityQtl} quintals.` : `Estimated net profit: ${fmtINR(winner.netProfit)} for ${state.quantityQtl} quintals.`}
            </div>
          </div>
          <div class="text-2xl font-extrabold text-[#1B4332]">${fmtINR(winner.netProfit)}</div>
        </div>
      `;

      const cards = items.map(item => {
        const isWin = item.id === winner.id;
        return `
          <div class="rounded-2xl border ${isWin ? "border-[#1B4332] ring-2 ring-[#2D6A4F]/25 bg-[#F2F7F4]" : "border-[#E3DCCB] bg-[#FAF8F2]"} p-4 space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div>
                ${isWin ? `<span class="inline-block px-2 py-0.5 rounded-full bg-[#1B4332] text-white text-[10px] font-extrabold uppercase mb-1">Best Choice</span>` : ""}
                <h3 class="text-lg font-extrabold text-[#1B4332]">${item.mandi}</h3>
                <p class="text-xs text-gray-600">${item.district} · ${getCropLabel(getCrop(item.cropId))}</p>
              </div>
              <button type="button" data-toggle-compare="${item.id}" class="text-xs font-bold text-red-700 hover:underline">Remove</button>
            </div>
            <dl class="space-y-1.5 text-sm border-t border-[#E3DCCB] pt-3">
              <div class="flex justify-between"><dt class="text-gray-600">Modal Rate</dt><dd class="font-bold">${fmtINR(item.modal)}/qtl</dd></div>
              <div class="flex justify-between"><dt class="text-gray-600">Min – Max</dt><dd class="font-medium">${fmtINR(item.min)} – ${fmtINR(item.max)}</dd></div>
              <div class="flex justify-between"><dt class="text-gray-600">Distance</dt><dd class="font-medium">${item.effDist} km</dd></div>
              <div class="flex justify-between"><dt class="text-gray-600">Gross Revenue</dt><dd class="font-bold">${fmtINR(item.gross)}</dd></div>
              <div class="flex justify-between"><dt class="text-gray-600">Transport Cost</dt><dd class="font-bold text-red-700">-${fmtINR(item.transportCost)}</dd></div>
              <div class="flex justify-between border-t border-[#E3DCCB] pt-2 text-base"><dt class="font-extrabold text-[#1B4332]">Net Profit</dt><dd class="font-extrabold text-[#1B4332]">${fmtINR(item.netProfit)}</dd></div>
            </dl>
          </div>
        `;
      }).join("");

      container.innerHTML = decisionBanner + `<div class="grid grid-cols-1 md:grid-cols-3 gap-4">${cards}</div>`;
    }

    function populateAlertSelectors() {
      const cropSel = document.getElementById("alertCropSelect");
      const mandiSel = document.getElementById("alertMandiSelect");
      cropSel.innerHTML = CROPS.map(c => `<option value="${c.id}">${c.icon} ${getCropLabel(c)}</option>`).join("");
      const updateMandis = () => {
        const list = MANDI_RECORDS.filter(r => r.cropId === cropSel.value);
        mandiSel.innerHTML = list.map(m => `<option value="${m.id}">${m.mandi} (${m.district}) — ${fmtINR(m.modal)}/qtl</option>`).join("");
      };
      cropSel.onchange = updateMandis;
      updateMandis();
    }

    function renderAlertsPage() {
      document.getElementById("navAlertCount").textContent = state.alerts.filter(a => a.active).length;
      const list = document.getElementById("alertsList");
      if (!state.alerts.length) {
        list.innerHTML = `<div class="p-6 text-center text-gray-500 text-sm border border-dashed border-[#D5CCB8] rounded-xl">No saved alerts yet. Create one on the left!</div>`;
        return;
      }
      list.innerHTML = state.alerts.map(a => {
        const rec = MANDI_RECORDS.find(r => r.id === a.mandiId);
        const crop = getCrop(a.cropId);
        const currentModal = rec ? rec.modal : 0;
        const hit = currentModal >= a.targetPrice;
        return `
          <div class="p-3.5 rounded-xl border ${hit ? "border-emerald-400 bg-emerald-50/70" : "border-[#E3DCCB] bg-[#FAF8F2]"} flex flex-wrap items-center justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <span class="font-extrabold text-[#1B4332] text-sm">${crop.icon} ${getCropLabel(crop)} · ${rec ? rec.mandi : a.mandiId}</span>
                ${hit ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white">TARGET HIT</span>` : ""}
              </div>
              <div class="text-xs text-gray-600 mt-0.5">
                Target: <strong>${fmtINR(a.targetPrice)}/qtl</strong> · Current Modal: <strong>${fmtINR(currentModal)}/qtl</strong>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" data-toggle-alert="${a.id}" class="px-2.5 py-1 rounded-lg text-xs font-bold ${a.active ? "bg-[#D8F3DC] text-[#1B4332]" : "bg-gray-200 text-gray-700"}">
                ${a.active ? "Active" : "Paused"}
              </button>
              <button type="button" data-del-alert="${a.id}" class="px-2.5 py-1 rounded-lg text-xs font-bold bg-red-50 text-red-700 border border-red-200">Delete</button>
            </div>
          </div>
        `;
      }).join("");
    }

    function switchPage(pageName) {
      state.page = pageName;
      ["dashboard", "detail", "compare", "alerts"].forEach(p => {
        document.getElementById(`page-${p}`).classList.toggle("hidden", p !== pageName);
      });
      document.querySelectorAll(".nav-tab").forEach(tab => {
        const active = tab.getAttribute("data-page") === pageName;
        tab.classList.toggle("tab-active", active);
        tab.classList.toggle("hover:bg-[#E3DCCB]/60", !active);
      });
      if (pageName === "detail") renderCropDetailPage();
      if (pageName === "compare") renderComparePage();
      if (pageName === "alerts") renderAlertsPage();
    }

    function updateAuthUI() {
      const btnLabel = document.getElementById("authBtnLabel");
      const loggedBox = document.getElementById("loggedInBox");
      const forms = document.getElementById("authForms");
      if (state.user) {
        const role = state.user.role.charAt(0).toUpperCase() + state.user.role.slice(1);
        btnLabel.textContent = `${state.user.name} (${role})`;
        loggedBox.classList.remove("hidden");
        forms.classList.add("hidden");
        document.getElementById("loggedInInfo").textContent = `Signed in as ${state.user.email}`;
      } else {
        btnLabel.textContent = "Sign In";
        loggedBox.classList.add("hidden");
        forms.classList.remove("hidden");
      }
    }

    // Event Wiring
    document.addEventListener("click", e => {
      const cropBtn = e.target.closest("[data-crop]");
      if (cropBtn) {
        state.selectedCrop = cropBtn.getAttribute("data-crop");
        state.pageIndex = 0;
        renderCropPicker();
        populateDistricts();
        renderMandiTable();
        if (state.page === "detail") renderCropDetailPage();
        return;
      }

      const navBtn = e.target.closest("[data-page]");
      if (navBtn) {
        switchPage(navBtn.getAttribute("data-page"));
        return;
      }

      const langBtn = e.target.closest("[data-lang]");
      if (langBtn) {
        state.lang = langBtn.getAttribute("data-lang");
        applyI18n();
        renderCropPicker();
        renderMandiTable();
        populateAlertSelectors();
        if (state.page === "detail") renderCropDetailPage();
        return;
      }

      const cmpBtn = e.target.closest("[data-toggle-compare]");
      if (cmpBtn) {
        toggleCompare(cmpBtn.getAttribute("data-toggle-compare"));
        return;
      }

      const quickAlert = e.target.closest("[data-quick-alert]");
      if (quickAlert) {
        const id = quickAlert.getAttribute("data-quick-alert");
        const rec = MANDI_RECORDS.find(r => r.id === id);
        if (rec) {
          addAlert(rec.cropId, rec.id, Math.round(rec.modal + 50));
        }
        return;
      }

      const togAlert = e.target.closest("[data-toggle-alert]");
      if (togAlert) {
        const a = state.alerts.find(x => x.id === togAlert.getAttribute("data-toggle-alert"));
        if (a) toggleAlert(a);
        return;
      }

      const delAlert = e.target.closest("[data-del-alert]");
      if (delAlert) {
        removeAlert(delAlert.getAttribute("data-del-alert"));
        return;
      }

      const sortTh = e.target.closest("[data-sort]");
      if (sortTh) {
        const col = sortTh.getAttribute("data-sort");
        if (state.sortBy === col) state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
        else { state.sortBy = col; state.sortDir = "desc"; }
        document.querySelectorAll(".sort-ind").forEach(s => {
          s.textContent = s.getAttribute("data-col") === state.sortBy ? (state.sortDir === "asc" ? "▲" : "▼") : "";
        });
        renderMandiTable();
      }
    });

    document.getElementById("districtSelect").onchange = e => {
      state.selectedDistrict = e.target.value;
      state.pageIndex = 0;
      renderMandiTable();
    };
    document.getElementById("searchInput").oninput = e => {
      state.searchQuery = e.target.value;
      state.pageIndex = 0;
      renderMandiTable();
    };
    document.getElementById("qtySlider").oninput = e => {
      state.quantityQtl = Number(e.target.value);
      document.getElementById("qtyReadout").textContent = `${state.quantityQtl} qtl`;
      renderMandiTable();
      if (state.page === "compare") renderComparePage();
    };
    document.getElementById("rateSlider").oninput = e => {
      state.transportRate = Number(e.target.value);
      document.getElementById("rateReadout").textContent = `₹${state.transportRate.toFixed(1)} /km/qtl`;
      renderMandiTable();
      if (state.page === "compare") renderComparePage();
    };
    document.getElementById("distSlider").oninput = e => {
      state.distanceOffset = Number(e.target.value);
      const sign = state.distanceOffset >= 0 ? "+" : "";
      document.getElementById("distReadout").textContent = `${sign}${state.distanceOffset} km`;
      renderMandiTable();
      if (state.page === "compare") renderComparePage();
    };

    document.getElementById("prevPageBtn").onclick = () => {
      if (state.pageIndex > 0) { state.pageIndex--; renderMandiTable(); }
    };
    document.getElementById("nextPageBtn").onclick = () => {
      state.pageIndex++; renderMandiTable();
    };
    document.getElementById("openDetailQuickBtn").onclick = () => switchPage("detail");
    document.getElementById("trayCompareBtn").onclick = () => switchPage("compare");
    document.getElementById("trayClearBtn").onclick = () => { state.compareIds = []; renderMandiTable(); };
    document.getElementById("clearCompareBtn").onclick = () => { state.compareIds = []; renderComparePage(); renderMandiTable(); };

    document.getElementById("dataSaverBtn").onclick = () => {
      state.dataSaver = !state.dataSaver;
      document.body.classList.toggle("data-saver", state.dataSaver);
      document.getElementById("dataSaverBtn").setAttribute("aria-pressed", String(state.dataSaver));
      document.getElementById("dataSaverLabel").textContent = state.dataSaver ? "2G Saver: ON" : "2G Saver: OFF";
      showToast(state.dataSaver ? "2G Data-Saver enabled (sparklines & animations off)" : "2G Data-Saver disabled");
    };

    document.getElementById("voiceSearchBtn").onclick = () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        showToast("Voice search not supported in this browser. Type in search box instead.", "warn");
        return;
      }
      const rec = new SR();
      rec.lang = state.lang === "bn" ? "bn-IN" : state.lang === "hi" ? "hi-IN" : "en-IN";
      showToast("Listening for crop or mandi name...");
      rec.onresult = ev => {
        const text = ev.results[0][0].transcript;
        document.getElementById("searchInput").value = text;
        state.searchQuery = text;
        renderMandiTable();
        showToast(`Searched: "${text}"`, "success");
      };
      rec.onerror = () => showToast("Could not capture voice. Try typing.", "warn");
      rec.start();
    };

    document.getElementById("alertForm").onsubmit = e => {
      e.preventDefault();
      const cropId = document.getElementById("alertCropSelect").value;
      const mandiId = document.getElementById("alertMandiSelect").value;
      const targetPrice = Number(document.getElementById("alertTargetInput").value);
      addAlert(cropId, mandiId, targetPrice);
    };

    document.getElementById("checkTriggersBtn").onclick = () => {
      const hits = state.alerts.filter(a => {
        const rec = MANDI_RECORDS.find(r => r.id === a.mandiId);
        return a.active && rec && rec.modal >= a.targetPrice;
      });
      if (hits.length) showToast(`${hits.length} price alerts triggered! Check highlighted cards.`, "success");
      else showToast("No active alerts crossed target price yet.");
    };

// Auth (credentials and OTP are verified by the Flask backend only)
    const authModal = document.getElementById("authModal");
    let pendingEmail = "";
    function setAuthMsg(t, ok) {
      const el = document.getElementById("authMsg");
      el.textContent = t || "";
      el.className = "text-xs font-semibold min-h-[1rem] " + (ok ? "text-emerald-700" : "text-red-700");
    }
    function showAuthView(v) {
      ["login", "register", "otp"].forEach(x => document.getElementById("auth-" + x).classList.toggle("hidden", x !== v));
      document.getElementById("authTabs").classList.toggle("hidden", v === "otp");
      document.getElementById("tabLogin").className = "py-1.5 rounded-md text-sm font-bold " + (v === "login" ? "bg-white shadow text-[#1B4332]" : "text-gray-600");
      document.getElementById("tabRegister").className = "py-1.5 rounded-md text-sm font-bold " + (v === "register" ? "bg-white shadow text-[#1B4332]" : "text-gray-600");
      setAuthMsg("");
    }
    function showOtp(msg) {
      document.getElementById("otpEmailLabel").textContent = pendingEmail;
      showAuthView("otp");
      setAuthMsg(msg, true);
      document.getElementById("otpInput").focus();
    }
    function setSession(d) {
      state.token = d.token; state.user = d.user;
      saveState(); updateAuthUI();
      authModal.classList.add("hidden");
      loadAlerts();
      showToast(`Welcome, ${d.user.name}!`, "success");
    }
    async function guarded(e, fn) {
      e.preventDefault();
      const btn = e.target.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try { await fn(); } catch (err) { setAuthMsg(err.message); }
      if (btn) btn.disabled = false;
    }
    document.getElementById("authBtn").onclick = () => { authModal.classList.remove("hidden"); showAuthView("login"); };
    document.getElementById("closeAuthModal").onclick = () => authModal.classList.add("hidden");
    document.getElementById("tabLogin").onclick = () => showAuthView("login");
    document.getElementById("tabRegister").onclick = () => showAuthView("register");
    document.getElementById("togglePw").onclick = e => {
      const i = document.getElementById("loginPassword");
      i.type = i.type === "password" ? "text" : "password";
      e.target.textContent = i.type === "password" ? "Show" : "Hide";
    };
    const fillDemo = (email, who) => () => {
      showAuthView("login");
      document.getElementById("loginEmail").value = email;
      document.getElementById("loginPassword").value = "Demo@123";
      setAuthMsg(`${who} demo credentials filled. Press Sign in.`, true);
    };
    document.getElementById("demoFarmerBtn").onclick = fillDemo("farmer@xyzmandi.demo", "Farmer");
    document.getElementById("demoTraderBtn").onclick = fillDemo("trader@xyzmandi.demo", "Trader");
    document.getElementById("demoAdminBtn").onclick = fillDemo("admin@xyzmandi.demo", "Admin");

    document.getElementById("auth-login").onsubmit = e => guarded(e, async () => {
      const email = document.getElementById("loginEmail").value.trim();
      try {
        setSession(await api("/auth/login", { method: "POST", body: { email, password: document.getElementById("loginPassword").value } }));
      } catch (err) {
        if (err.data && err.data.needs_otp) { pendingEmail = email.toLowerCase(); showOtp(err.message); } else throw err;
      }
    });
    document.getElementById("auth-register").onsubmit = e => guarded(e, async () => {
      const email = document.getElementById("regEmail").value.trim();
      await api("/auth/register", { method: "POST", body: {
        name: document.getElementById("regName").value.trim(), email,
        password: document.getElementById("regPassword").value, role: document.getElementById("regRole").value } });
      pendingEmail = email.toLowerCase();
      showOtp("Verification code sent. Check your inbox (and spam).");
    });
    document.getElementById("auth-otp").onsubmit = e => guarded(e, async () => {
      setSession(await api("/auth/verify-otp", { method: "POST", body: { email: pendingEmail, otp: document.getElementById("otpInput").value.trim() } }));
    });
    document.getElementById("resendOtp").onclick = async () => {
      try { await api("/auth/resend-otp", { method: "POST", body: { email: pendingEmail } }); setAuthMsg("A new code was sent.", true); }
      catch (err) { setAuthMsg(err.message); }
    };
    document.getElementById("otpBack").onclick = () => showAuthView("login");
    document.getElementById("logoutBtn").onclick = async () => {
      try { await api("/auth/logout", { method: "POST" }); } catch (e) {}
      state.user = null; state.token = null; state.alerts = [];
      saveState(); updateAuthUI(); renderAlertsPage();
      authModal.classList.add("hidden");
      showToast("Signed out.");
    };

// Init: load everything from the backend in one request
    async function initApp() {
      applyI18n();
      updateAuthUI();
      document.getElementById("dataError").classList.add("hidden");
      try {
        await loadSnapshot();
      } catch (e) {
        document.getElementById("dataErrorMsg").textContent = e.message;
        document.getElementById("dataError").classList.remove("hidden");
        document.getElementById("dataSourceBadge").textContent = "Market data unavailable";
        return;
      }
      state.selectedCrop = CROPS[0].id;
      renderCropPicker();
      populateDistricts();
      renderMandiTable();
      populateAlertSelectors();
      if (state.token) {
        try { state.user = (await api("/auth/me")).user; saveState(); await loadAlerts(); }
        catch (e) { state.user = null; state.token = null; saveState(); }
      }
      renderAlertsPage();
      updateAuthUI();
    }
    document.getElementById("retryDataBtn").onclick = initApp;
    initApp();
  
