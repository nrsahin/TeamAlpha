(async function initDashboard() {
  const user = window.XYZAuth.requireAuth();
  if (!user) return;
  window.XYZAuth.initShell("dashboard");

  const U = window.XYZUtils;
  const API = window.XYZApi;

  document.getElementById("welcome-heading").textContent = `Welcome, ${user.full_name}`;

  let state = {
    crops: [],
    districts: [],
    selectedCropId: null,
    selectedDistrictId: user.preferred_district_id || "",
    quantity: window.XYZ_CONFIG.DEFAULT_QUANTITY_QUINTALS,
    costMode: "per_km",
    costPerKm: window.XYZ_CONFIG.DEFAULT_COST_PER_KM,
    totalCost: 2000,
    customDist: "",
    sortBy: "net_revenue",
    sortDir: "desc",
    search: "",
    trendDays: 30,
    chartInstance: null,
  };

  function showError(msg) {
    document.getElementById("dashboard-alert-box").innerHTML = `<div class="alert-banner error">${U.escapeHTML(msg)}</div>`;
  }

  function clearError() {
    document.getElementById("dashboard-alert-box").innerHTML = "";
  }

  function renderCompareTray() {
    const ids = U.getCompareIds();
    const tray = document.getElementById("compare-tray");
    const pills = document.getElementById("compare-tray-pills");
    const goBtn = document.getElementById("go-compare-btn");

    if (ids.length === 0) {
      tray.classList.remove("visible");
      return;
    }
    tray.classList.add("visible");
    goBtn.textContent = `Compare Selected (${ids.length}/3)`;
    goBtn.href = `compare.html?crop_id=${state.selectedCropId || ""}&qty=${state.quantity}&rate=${state.costPerKm}`;
    pills.innerHTML = ids
      .map(
        (id) =>
          `<span class="tray-pill">Mandi #${id} <button type="button" data-remove-compare="${id}" aria-label="Remove">×</button></span>`
      )
      .join("");

    pills.querySelectorAll("[data-remove-compare]").forEach((btn) => {
      btn.addEventListener("click", () => {
        U.toggleCompareId(btn.dataset.removeCompare);
        renderCompareTray();
        loadPricesAndOverview();
      });
    });
  }

  async function loadReferenceData() {
    const [crops, districts] = await Promise.all([API.get("/crops"), API.get("/districts")]);
    state.crops = crops;
    state.districts = districts;

    const potato = crops.find((c) => c.name === "Potato") || crops[0];
    state.selectedCropId = potato ? potato.id : null;

    const strip = document.getElementById("crop-selector-strip");
    strip.innerHTML = crops
      .map(
        (c) => `
        <button type="button" class="crop-chip ${c.id === state.selectedCropId ? "active" : ""}" data-crop-id="${c.id}">
          <span>${U.getCropEmoji(c.icon_key)}</span>
          <span>${U.escapeHTML(c.name)}</span>
        </button>`
      )
      .join("");

    strip.querySelectorAll(".crop-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedCropId = Number(btn.dataset.cropId);
        strip.querySelectorAll(".crop-chip").forEach((b) => b.classList.toggle("active", b === btn));
        loadPricesAndOverview();
        loadTrendChart();
      });
    });

    const distSelect = document.getElementById("district-filter");
    distSelect.innerHTML =
      `<option value="">All Districts</option>` +
      districts.map((d) => `<option value="${d.id}">${U.escapeHTML(d.name)} (${U.escapeHTML(d.state)})</option>`).join("");
    if (state.selectedDistrictId) {
      distSelect.value = String(state.selectedDistrictId);
    }
  }

  async function loadPricesAndOverview() {
    clearError();
    if (!state.selectedCropId) return;

    const params = new URLSearchParams({
      crop_id: String(state.selectedCropId),
      quantity: String(state.quantity),
      cost_per_km: String(state.costPerKm),
      sort_by: state.sortBy,
      sort_dir: state.sortDir,
      page: "1",
      page_size: "50",
    });

    if (state.selectedDistrictId) params.set("district_id", String(state.selectedDistrictId));
    if (state.search) params.set("search", state.search);
    if (state.customDist !== "") params.set("custom_distance_km", String(state.customDist));
    if (state.costMode === "total") params.set("custom_transport_cost", String(state.totalCost));

    try {
      const [priceData, overviewData] = await Promise.all([
        API.get(`/prices?${params.toString()}`),
        API.get(`/dashboard/overview?crop_id=${state.selectedCropId}&quantity=${state.quantity}&cost_per_km=${state.costPerKm}`),
      ]);

      const items = priceData.items || [];
      const best = items[0] || null;

      document.getElementById("kpi-best-mandi").textContent = best ? best.mandi_name : "No data";
      document.getElementById("kpi-best-mandi-sub").textContent = best
        ? `${best.district_name} • Modal: ${U.formatINR(best.modal_price)}/qtl`
        : "Adjust filters to view markets";

      document.getElementById("kpi-net-revenue").textContent = best ? U.formatINR(best.net_revenue) : "₹0";
      document.getElementById("kpi-net-per-qtl").textContent = best
        ? `${U.formatINR(best.net_profit_per_quintal)}/qtl net after ${U.formatINR(best.transport_cost)} transport`
        : "—";

      const avgModal = items.length ? items.reduce((acc, x) => acc + x.modal_price, 0) / items.length : 0;
      const minModal = items.length ? Math.min(...items.map((x) => x.min_price)) : 0;
      const maxModal = items.length ? Math.max(...items.map((x) => x.max_price)) : 0;

      document.getElementById("kpi-avg-modal").textContent = `${U.formatINR(avgModal)}/qtl`;
      document.getElementById("kpi-price-range").textContent = `Range: ${U.formatINR(minModal)} – ${U.formatINR(maxModal)}`;
      document.getElementById("kpi-alerts-count").textContent = String(overviewData.kpi.active_alerts_count || 0);

      if (best && best.ingested_at) {
        document.getElementById("data-freshness-label").textContent = `Last market sync: ${U.formatRelativeTime(best.ingested_at)} • Source: ${best.data_source}`;
      }

      renderMultiCropPanel(overviewData.multi_crop_summary || []);
      renderMandiTable(items);
    } catch (err) {
      showError(err.message || "Failed to load mandi price data.");
    }
  }

  function renderMultiCropPanel(list) {
    const container = document.getElementById("multi-crop-list");
    if (!list.length) {
      container.innerHTML = `<p style="color:var(--color-text-muted);font-size:0.875rem;">No multi-crop records available.</p>`;
      return;
    }
    container.innerHTML = list
      .map(
        (c) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:0.6rem 0.75rem;border:1px solid var(--color-border);border-radius:8px;background:var(--color-bg);">
          <div>
            <a href="crop-details.html?crop_id=${c.crop_id}" style="font-weight:700;color:var(--color-primary);">
              ${U.getCropEmoji(c.icon_key)} ${U.escapeHTML(c.crop_name)}
            </a>
            <div style="font-size:0.78rem;color:var(--color-text-muted);">Top: ${U.escapeHTML(c.highest_mandi)}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-weight:800;">${U.formatINR(c.highest_modal_price)}/qtl</div>
            <div style="font-size:0.75rem;color:var(--color-text-muted);">Avg: ${U.formatINR(c.avg_modal_price)}</div>
          </div>
        </div>`
      )
      .join("");
  }

  function renderMandiTable(items) {
    const tbody = document.getElementById("mandi-table-body");
    const compareIds = U.getCompareIds();

    if (!items.length) {
      tbody.innerHTML = `<tr><td colspan="11" style="text-align:center;padding:2rem;color:var(--color-text-muted);">No mandis matched your current filter criteria. Try clearing the district filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = items
      .map((row) => {
        const isCompared = compareIds.includes(row.mandi_id);
        const rankBadge =
          row.profit_rank === 1
            ? `<span class="badge badge-rank-1">#1 Best Net</span>`
            : `<span style="font-weight:700;color:var(--color-text-muted);">#${row.profit_rank}</span>`;

        return `
        <tr>
          <td data-label="Profit Rank">${rankBadge}</td>
          <td data-label="Mandi">
            <strong>${U.escapeHTML(row.mandi_name)}</strong>
            <div style="font-size:0.76rem;color:var(--color-text-muted);">${row.distance_km} km • ${U.formatRelativeTime(row.ingested_at)}</div>
          </td>
          <td data-label="District">${U.escapeHTML(row.district_name)}</td>
          <td data-label="Min Price">${U.formatINR(row.min_price)}</td>
          <td data-label="Max Price">${U.formatINR(row.max_price)}</td>
          <td data-label="Modal Price"><strong>${U.formatINR(row.modal_price)}/qtl</strong></td>
          <td data-label="Transport Cost" style="color:var(--color-down);">−${U.formatINR(row.transport_cost)}</td>
          <td data-label="Est. Net Revenue">
            <strong style="color:var(--color-up);font-size:0.98rem;">${U.formatINR(row.net_revenue)}</strong>
            <div style="font-size:0.75rem;color:var(--color-text-muted);">${U.formatINR(row.net_profit_per_quintal)}/qtl</div>
          </td>
          <td data-label="Movement">${U.renderTrendBadge(row.price_change, row.price_change_pct)}</td>
          <td data-label="10d Sparkline" class="sparkline-cell">${U.renderSparklineSVG(row.sparkline)}</td>
          <td data-label="Actions">
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;justify-content:flex-end;">
              <button type="button" class="btn btn-sm ${isCompared ? "btn-secondary" : "btn-outline"}" data-compare-mandi="${row.mandi_id}">
                ${isCompared ? "✓ Comparing" : "+ Compare"}
              </button>
              <a href="crop-details.html?crop_id=${row.crop_id}&mandi_id=${row.mandi_id}" class="btn btn-outline btn-sm">Details</a>
            </div>
          </td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-compare-mandi]").forEach((btn) => {
      btn.addEventListener("click", () => {
        U.toggleCompareId(btn.dataset.compareMandi);
        renderCompareTray();
        loadPricesAndOverview();
      });
    });
  }

  async function loadTrendChart() {
    if (!state.selectedCropId) return;
    const statusEl = document.getElementById("chart-status-msg");
    statusEl.textContent = "Loading historical trend...";

    try {
      const data = await API.get(`/prices/trends?crop_id=${state.selectedCropId}&days=${state.trendDays}`);
      const cropObj = state.crops.find((c) => c.id === state.selectedCropId);
      document.getElementById("trend-chart-title").textContent = `${cropObj ? cropObj.name : "Crop"} — ${state.trendDays}-Day Price Trend`;

      if (!data.points || data.points.length === 0) {
        statusEl.textContent = "No historical price points available for this selection.";
        return;
      }
      statusEl.textContent = "";

      const labels = data.points.map((p) => p.date);
      const modalSeries = data.points.map((p) => p.modal_price);
      const minSeries = data.points.map((p) => p.min_price);
      const maxSeries = data.points.map((p) => p.max_price);

      const ctx = document.getElementById("price-trend-canvas").getContext("2d");
      if (state.chartInstance) {
        state.chartInstance.destroy();
      }
      if (typeof Chart === "undefined") {
        statusEl.textContent = "Chart library loading...";
        return;
      }

      state.chartInstance = new Chart(ctx, {
        type: "line",
        data: {
          labels,
          datasets: [
            {
              label: "Modal Price (₹/qtl)",
              data: modalSeries,
              borderColor: "#1b4332",
              backgroundColor: "rgba(45, 106, 79, 0.14)",
              borderWidth: 2.5,
              fill: true,
              tension: 0.25,
            },
            {
              label: "Max Price (₹/qtl)",
              data: maxSeries,
              borderColor: "#d4a017",
              borderDash: [5, 4],
              borderWidth: 1.5,
              pointRadius: 0,
              tension: 0.25,
            },
            {
              label: "Min Price (₹/qtl)",
              data: minSeries,
              borderColor: "#6c757d",
              borderDash: [4, 4],
              borderWidth: 1.5,
              pointRadius: 0,
              tension: 0.25,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { position: "top" },
          },
          scales: {
            y: {
              ticks: {
                callback: (val) => `₹${val}`,
              },
            },
          },
        },
      });
    } catch (err) {
      statusEl.textContent = `Unable to load chart: ${err.message}`;
    }
  }

  // Event Listeners for Live Calculator & Filters
  document.getElementById("district-filter").addEventListener("change", (e) => {
    state.selectedDistrictId = e.target.value;
    loadPricesAndOverview();
  });

  const recalcDebounced = U.debounce(() => loadPricesAndOverview(), 220);

  document.getElementById("calc-quantity").addEventListener("input", (e) => {
    state.quantity = Math.max(Number(e.target.value) || 1, 1);
    recalcDebounced();
  });

  document.getElementById("calc-cost-mode").addEventListener("change", (e) => {
    state.costMode = e.target.value;
    document.getElementById("group-cost-per-km").style.display = state.costMode === "per_km" ? "flex" : "none";
    document.getElementById("group-total-cost").style.display = state.costMode === "total" ? "flex" : "none";
    loadPricesAndOverview();
  });

  document.getElementById("calc-cost-per-km").addEventListener("input", (e) => {
    state.costPerKm = Math.max(Number(e.target.value) || 0, 0);
    recalcDebounced();
  });

  document.getElementById("calc-total-cost").addEventListener("input", (e) => {
    state.totalCost = Math.max(Number(e.target.value) || 0, 0);
    recalcDebounced();
  });

  document.getElementById("calc-custom-dist").addEventListener("input", (e) => {
    state.customDist = e.target.value;
    recalcDebounced();
  });

  document.getElementById("mandi-search-input").addEventListener(
    "input",
    U.debounce((e) => {
      state.search = e.target.value.trim();
      loadPricesAndOverview();
    }, 280)
  );

  document.getElementById("table-sort-select").addEventListener("change", (e) => {
    const [sb, sd] = e.target.value.split(":");
    state.sortBy = sb;
    state.sortDir = sd;
    loadPricesAndOverview();
  });

  document.querySelectorAll("th[data-sort]").forEach((th) => {
    th.addEventListener("click", () => {
      const col = th.dataset.sort;
      if (state.sortBy === col) {
        state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
      } else {
        state.sortBy = col;
        state.sortDir = "desc";
      }
      loadPricesAndOverview();
    });
  });

  document.getElementById("trend-days-select").addEventListener("change", (e) => {
    state.trendDays = Number(e.target.value);
    loadTrendChart();
  });

  document.getElementById("clear-compare-btn").addEventListener("click", () => {
    U.clearCompareIds();
    renderCompareTray();
    loadPricesAndOverview();
  });

  // Initial Load
  await loadReferenceData();
  renderCompareTray();
  await Promise.all([loadPricesAndOverview(), loadTrendChart()]);
})();
