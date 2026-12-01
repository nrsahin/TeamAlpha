(async function initCropDetails() {
  const user = window.XYZAuth.requireAuth();
  if (!user) return;
  window.XYZAuth.initShell("dashboard");

  const U = window.XYZUtils;
  const API = window.XYZApi;
  const params = new URLSearchParams(window.location.search);
  let cropId = Number(params.get("crop_id")) || 1;
  let mandiId = params.get("mandi_id") ? Number(params.get("mandi_id")) : null;
  let chartInstance = null;

  async function loadPage() {
    try {
      const [crop, pricesResp, mandis] = await Promise.all([
        API.get(`/crops/${cropId}`),
        API.get(`/prices?crop_id=${cropId}&sort_by=modal_price&sort_dir=desc&page_size=50`),
        API.get("/mandis"),
      ]);

      document.getElementById("crop-page-title").textContent = `${U.getCropEmoji(crop.icon_key)} ${crop.name} (${crop.category})`;

      const items = pricesResp.items || [];
      if (items.length > 0) {
        const top = items[0];
        const minAll = Math.min(...items.map((x) => x.min_price));
        const maxAll = Math.max(...items.map((x) => x.max_price));
        document.getElementById("cd-modal-price").textContent = `${U.formatINR(top.modal_price)}/qtl`;
        document.getElementById("cd-best-mandi").textContent = `Highest at ${top.mandi_name} (${top.district_name})`;
        document.getElementById("cd-min-price").textContent = U.formatINR(minAll);
        document.getElementById("cd-max-price").textContent = U.formatINR(maxAll);
        document.getElementById("cd-updated").textContent = U.formatRelativeTime(top.ingested_at);
        document.getElementById("cd-source").textContent = top.data_source;
      }

      const mandiSelect = document.getElementById("cd-mandi-select");
      mandiSelect.innerHTML =
        `<option value="">All Mandis (Regional Average)</option>` +
        mandis.map((m) => `<option value="${m.id}">${U.escapeHTML(m.name)} (${U.escapeHTML(m.district_name)})</option>`).join("");
      if (mandiId) mandiSelect.value = String(mandiId);

      const tbody = document.getElementById("cd-mandis-tbody");
      tbody.innerHTML = items
        .map(
          (r) => `
          <tr>
            <td data-label="Mandi"><strong>${U.escapeHTML(r.mandi_name)}</strong></td>
            <td data-label="District">${U.escapeHTML(r.district_name)}</td>
            <td data-label="Min Price">${U.formatINR(r.min_price)}</td>
            <td data-label="Max Price">${U.formatINR(r.max_price)}</td>
            <td data-label="Modal Price"><strong>${U.formatINR(r.modal_price)}/qtl</strong></td>
            <td data-label="Movement">${U.renderTrendBadge(r.price_change, r.price_change_pct)}</td>
            <td data-label="Updated">${U.formatRelativeTime(r.ingested_at)}</td>
          </tr>`
        )
        .join("");

      await loadChart();
    } catch (err) {
      document.getElementById("crop-detail-msg").innerHTML = `<div class="alert-banner error">${U.escapeHTML(err.message)}</div>`;
    }
  }

  async function loadChart() {
    const url = `/prices/trends?crop_id=${cropId}&days=30${mandiId ? `&mandi_id=${mandiId}` : ""}`;
    const trendData = await API.get(url);
    const ctx = document.getElementById("cd-trend-canvas").getContext("2d");
    if (chartInstance) chartInstance.destroy();

    chartInstance = new Chart(ctx, {
      type: "line",
      data: {
        labels: trendData.points.map((p) => p.date),
        datasets: [
          {
            label: "Modal Price (₹)",
            data: trendData.points.map((p) => p.modal_price),
            borderColor: "#1b4332",
            backgroundColor: "rgba(27, 67, 50, 0.12)",
            fill: true,
            tension: 0.25,
          },
          {
            label: "Max Price (₹)",
            data: trendData.points.map((p) => p.max_price),
            borderColor: "#d4a017",
            borderDash: [4, 4],
            pointRadius: 0,
          },
          {
            label: "Min Price (₹)",
            data: trendData.points.map((p) => p.min_price),
            borderColor: "#6c757d",
            borderDash: [4, 4],
            pointRadius: 0,
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    });
  }

  document.getElementById("cd-mandi-select").addEventListener("change", (e) => {
    mandiId = e.target.value ? Number(e.target.value) : null;
    loadChart();
  });

  document.getElementById("add-watchlist-btn").addEventListener("click", async () => {
    try {
      await API.post("/watchlist", { crop_id: cropId, mandi_id: mandiId });
      document.getElementById("crop-detail-msg").innerHTML = `<div class="alert-banner success">Added crop to your saved watchlist!</div>`;
    } catch (err) {
      document.getElementById("crop-detail-msg").innerHTML = `<div class="alert-banner info">${U.escapeHTML(err.message)}</div>`;
    }
  });

  await loadPage();
})();
