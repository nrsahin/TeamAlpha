(async function initCompare() {
  const user = window.XYZAuth.requireAuth();
  if (!user) return;
  window.XYZAuth.initShell("compare");

  const U = window.XYZUtils;
  const API = window.XYZApi;
  const params = new URLSearchParams(window.location.search);

  let selectedCropId = Number(params.get("crop_id")) || null;
  let quantity = Number(params.get("qty")) || 50;
  let ratePerKm = Number(params.get("rate")) || 18;
  let selectedMandiIds = U.getCompareIds();
  let customOverrides = {}; // { mandiId: { distance, transportCost } }

  document.getElementById("cmp-qty").value = quantity;
  document.getElementById("cmp-rate").value = ratePerKm;

  const [crops, mandis] = await Promise.all([API.get("/crops"), API.get("/mandis")]);
  if (!selectedCropId && crops.length) {
    const potato = crops.find((c) => c.name === "Potato") || crops[0];
    selectedCropId = potato.id;
  }

  if (selectedMandiIds.length === 0 && mandis.length >= 3) {
    selectedMandiIds = [mandis[0].id, mandis[1].id, mandis[2].id];
    localStorage.setItem("xyz_mandi_compare_ids", JSON.stringify(selectedMandiIds));
  }

  const cropSelect = document.getElementById("cmp-crop");
  cropSelect.innerHTML = crops
    .map((c) => `<option value="${c.id}">${U.getCropEmoji(c.icon_key)} ${U.escapeHTML(c.name)}</option>`)
    .join("");
  cropSelect.value = String(selectedCropId);

  const mandiSelect = document.getElementById("cmp-add-mandi");
  mandiSelect.innerHTML = mandis
    .map((m) => `<option value="${m.id}">${U.escapeHTML(m.name)} (${U.escapeHTML(m.district_name)})</option>`)
    .join("");

  async function renderComparison() {
    const grid = document.getElementById("cmp-cards-grid");
    const banner = document.getElementById("cmp-recommendation-banner");

    if (selectedMandiIds.length === 0) {
      banner.innerHTML = "";
      grid.innerHTML = `<div class="card"><p style="color:var(--color-text-muted);">Select up to 3 mandis above to compare transportation expenses and net profit side-by-side.</p></div>`;
      return;
    }

    const distances = selectedMandiIds.map((id) => (customOverrides[id]?.distance ?? "")).join(",");
    const costs = selectedMandiIds.map((id) => (customOverrides[id]?.transportCost ?? "")).join(",");

    const data = await API.get(
      `/prices/compare?crop_id=${selectedCropId}&mandi_ids=${selectedMandiIds.join(",")}&quantity=${quantity}&cost_per_km=${ratePerKm}&distances=${distances}&transport_costs=${costs}`
    );

    const list = data.comparisons || [];
    const best = data.best_mandi;

    if (best) {
      banner.innerHTML = `
        <div class="alert-banner success" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
          <span>🏆 <strong>Recommended Market: ${U.escapeHTML(best.mandi_name)} (${U.escapeHTML(best.district_name)})</strong> yields the highest net return of <strong>${U.formatINR(best.net_revenue)}</strong> (${U.formatINR(best.net_profit_per_quintal)}/quintal).</span>
        </div>`;
    }

    grid.innerHTML = list
      .map(
        (item) => `
        <div class="card" style="${item.is_recommended ? "border:2px solid var(--color-primary);" : ""}">
          <div class="card-header">
            <div>
              <span class="badge ${item.is_recommended ? "badge-rank-1" : "badge-green"}">#${item.rank} ${item.is_recommended ? "BEST NET PROFIT" : "OPTION"}</span>
              <h3 style="color:var(--color-primary);margin-top:0.4rem;">${U.escapeHTML(item.mandi_name)}</h3>
              <span style="font-size:0.82rem;color:var(--color-text-muted);">${U.escapeHTML(item.district_name)}, ${U.escapeHTML(item.state)}</span>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-remove-id="${item.mandi_id}">Remove</button>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.6rem;margin-bottom:1rem;background:var(--color-bg);padding:0.75rem;border-radius:8px;">
            <div>
              <span style="font-size:0.75rem;color:var(--color-text-muted);display:block;">Modal Price</span>
              <strong style="font-size:1.1rem;">${U.formatINR(item.modal_price)}/qtl</strong>
            </div>
            <div>
              <span style="font-size:0.75rem;color:var(--color-text-muted);display:block;">Min – Max</span>
              <strong>${U.formatINR(item.min_price)} – ${U.formatINR(item.max_price)}</strong>
            </div>
            <div>
              <span style="font-size:0.75rem;color:var(--color-text-muted);display:block;">Gross Revenue (${quantity} qtl)</span>
              <strong>${U.formatINR(item.gross_revenue)}</strong>
            </div>
            <div>
              <span style="font-size:0.75rem;color:var(--color-text-muted);display:block;">Transport Expense</span>
              <strong style="color:var(--color-down);">−${U.formatINR(item.transport_cost)}</strong>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.6rem;margin-bottom:1rem;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="font-size:0.78rem;">Distance (km)</label>
              <input type="number" class="form-control cmp-dist-input" data-mandi-id="${item.mandi_id}" value="${item.distance_km}" min="0" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="font-size:0.78rem;">Override Freight (₹)</label>
              <input type="number" class="form-control cmp-cost-input" data-mandi-id="${item.mandi_id}" placeholder="${item.transport_cost}" value="${customOverrides[item.mandi_id]?.transportCost ?? ""}" min="0" />
            </div>
          </div>

          <div style="padding-top:0.85rem;border-top:1px solid var(--color-border);display:flex;justify-content:space-between;align-items:center;">
            <div>
              <span style="font-size:0.78rem;color:var(--color-text-muted);display:block;">Estimated Net Revenue</span>
              <strong style="font-size:1.35rem;color:var(--color-up);">${U.formatINR(item.net_revenue)}</strong>
            </div>
            <div style="text-align:right;">
              <span style="font-size:0.78rem;color:var(--color-text-muted);display:block;">Net / Quintal</span>
              <strong>${U.formatINR(item.net_profit_per_quintal)}</strong>
            </div>
          </div>
        </div>`
      )
      .join("");

    grid.querySelectorAll("[data-remove-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.dataset.removeId);
        selectedMandiIds = selectedMandiIds.filter((x) => x !== id);
        localStorage.setItem("xyz_mandi_compare_ids", JSON.stringify(selectedMandiIds));
        renderComparison();
      });
    });

    grid.querySelectorAll(".cmp-dist-input").forEach((inp) => {
      inp.addEventListener(
        "change",
        () => {
          const id = Number(inp.dataset.mandiId);
          customOverrides[id] = Object.assign({}, customOverrides[id], { distance: inp.value });
          renderComparison();
        }
      );
    });

    grid.querySelectorAll(".cmp-cost-input").forEach((inp) => {
      inp.addEventListener(
        "change",
        () => {
          const id = Number(inp.dataset.mandiId);
          customOverrides[id] = Object.assign({}, customOverrides[id], { transportCost: inp.value });
          renderComparison();
        }
      );
    });
  }

  cropSelect.addEventListener("change", (e) => {
    selectedCropId = Number(e.target.value);
    renderComparison();
  });

  document.getElementById("cmp-qty").addEventListener("change", (e) => {
    quantity = Math.max(Number(e.target.value) || 1, 1);
    renderComparison();
  });

  document.getElementById("cmp-rate").addEventListener("change", (e) => {
    ratePerKm = Math.max(Number(e.target.value) || 0, 0);
    renderComparison();
  });

  document.getElementById("cmp-add-btn").addEventListener("click", () => {
    const id = Number(mandiSelect.value);
    if (selectedMandiIds.includes(id)) return;
    if (selectedMandiIds.length >= 3) {
      alert("Maximum 3 mandis can be compared simultaneously. Remove one first.");
      return;
    }
    selectedMandiIds.push(id);
    localStorage.setItem("xyz_mandi_compare_ids", JSON.stringify(selectedMandiIds));
    renderComparison();
  });

  await renderComparison();
})();
