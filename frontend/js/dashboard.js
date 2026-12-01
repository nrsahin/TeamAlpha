const user = XYZ_API.getUser();
if (!user) {
  window.location.href = "login.html";
}

document.getElementById("user-display-name").textContent = user.full_name;
document.getElementById("user-display-role").textContent = user.role.toUpperCase();

if (user.is_demo) {
  document.getElementById("demo-mode-banner").classList.remove("hidden");
}
if (XYZ_API.isOfflineDemo()) {
  document.getElementById("offline-note").classList.remove("hidden");
  document.getElementById("connection-badge").textContent = "Demo Fallback Mode";
  document.getElementById("connection-badge").className = "badge badge-gold";
}
if (user.role === "admin") {
  document.getElementById("nav-admin-btn").classList.remove("hidden");
}

// Sidebar Navigation
document.querySelectorAll(".sidebar-link").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".sidebar-link").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.add("hidden"));
    document.getElementById(btn.dataset.tab).classList.remove("hidden");

    if (btn.dataset.tab === "tab-map") {
      initMandiMap();
    }
    if (btn.dataset.tab === "tab-analytics") {
      loadTrendChart();
    }
    if (btn.dataset.tab === "tab-admin") {
      loadAdminPanel();
    }
  });
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await XYZ_API.request("/auth/logout", { method: "POST" });
  } catch {}
  XYZ_API.clearSession();
  window.location.href = "login.html";
});

let lastComparisonRows = [];

async function runComparison() {
  const crop = document.getElementById("cmp-crop").value;
  const state = document.getElementById("cmp-state").value;
  const transport = parseFloat(document.getElementById("cmp-transport").value || "0");
  const tbody = document.getElementById("compare-table-body");

  let data;
  try {
    data = await XYZ_API.request(
      `/prices/compare?crop=${encodeURIComponent(crop)}&state=${encodeURIComponent(state)}&transport_cost_per_quintal=${transport}`
    );
  } catch {
    const filtered = XYZ_DEMO_FALLBACK.prices
      .filter((p) => p.crop_name.toLowerCase().includes(crop.toLowerCase()) && (!state || p.state_name === state))
      .sort((a, b) => b.modal_price - a.modal_price)
      .map((p) => ({ ...p, net_modal_after_transport: p.modal_price - transport }));
    data = {
      crop,
      mandis: filtered,
      summary: filtered.length
        ? {
            best_mandi: filtered[0].mandi_name,
            best_district: filtered[0].district_name,
            highest_modal_price: filtered[0].modal_price,
            lowest_mandi: filtered[filtered.length - 1].mandi_name,
            lowest_modal_price: filtered[filtered.length - 1].modal_price,
            absolute_spread: filtered[0].modal_price - filtered[filtered.length - 1].modal_price,
            percentage_gain: Math.round(((filtered[0].modal_price - filtered[filtered.length - 1].modal_price) / filtered[filtered.length - 1].modal_price) * 1000) / 10,
          }
        : null,
    };
  }

  lastComparisonRows = data.mandis || [];
  if (!data.summary || !lastComparisonRows.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:20px;">No quotations found for this filter.</td></tr>`;
    return;
  }

  const s = data.summary;
  document.getElementById("kpi-best-price").textContent = `${XYZ_API.formatINR(s.highest_modal_price)}/qtl`;
  document.getElementById("kpi-best-mandi").textContent = `${s.best_mandi} (${s.best_district})`;
  document.getElementById("kpi-low-price").textContent = `${XYZ_API.formatINR(s.lowest_modal_price)}/qtl`;
  document.getElementById("kpi-low-mandi").textContent = s.lowest_mandi;
  document.getElementById("kpi-spread").textContent = `+${XYZ_API.formatINR(s.absolute_spread)}`;
  document.getElementById("kpi-gain").textContent = `${s.percentage_gain}% higher than lowest mandi`;

  const bestNet = lastComparisonRows[0].net_modal_after_transport;
  document.getElementById("kpi-net-price").textContent = `${XYZ_API.formatINR(bestNet)}/qtl`;
  document.getElementById("kpi-net-sub").textContent = `After ₹${transport}/qtl transport deduction`;

  tbody.innerHTML = lastComparisonRows
    .map(
      (r, idx) => `
      <tr class="${idx === 0 ? "row-highlight" : ""}">
        <td><strong>${r.mandi_name}</strong> ${idx === 0 ? '<span class="badge badge-best">Best Opportunity</span>' : ""}<br><span style="font-size:0.78rem; color:var(--text-muted);">${r.district_name}, ${r.state_name}</span></td>
        <td>${r.variety}</td>
        <td>${XYZ_API.formatINR(r.min_price)}</td>
        <td><strong style="color:var(--green-800);">${XYZ_API.formatINR(r.modal_price)}</strong></td>
        <td>${XYZ_API.formatINR(r.max_price)}</td>
        <td><strong>${XYZ_API.formatINR(r.net_modal_after_transport)}</strong></td>
        <td>${r.arrival_date}</td>
        <td><button class="btn btn-outline btn-sm" onclick="saveFavorite(${r.crop_id}, ${r.mandi_id})">★ Save</button></td>
      </tr>
    `
    )
    .join("");
}

async function saveFavorite(cropId, mandiId) {
  try {
    const res = await XYZ_API.request("/favorites", {
      method: "POST",
      body: JSON.stringify({ crop_id: cropId, mandi_id: mandiId }),
    });
    alert(res.message || "Saved to favourites!");
  } catch {
    alert("Saved to session favourites (Demo Mode).");
  }
}

document.getElementById("export-csv-btn").addEventListener("click", () => {
  if (!lastComparisonRows.length) return;
  const headers = ["Crop", "Variety", "Mandi", "District", "State", "Min_INR", "Modal_INR", "Max_INR", "Net_After_Transport_INR", "Date"];
  const lines = [headers.join(",")];
  lastComparisonRows.forEach((r) => {
    lines.push([r.crop_name, r.variety, `"${r.mandi_name}"`, r.district_name, r.state_name, r.min_price, r.modal_price, r.max_price, r.net_modal_after_transport, r.arrival_date].join(","));
  });
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "xyz_mandi_comparison.csv";
  a.click();
});

async function loadExplorer() {
  const crop = document.getElementById("exp-crop").value;
  const district = document.getElementById("exp-district").value;
  const sort = document.getElementById("exp-sort").value;
  const tbody = document.getElementById("explorer-table-body");

  let items = [];
  try {
    const res = await XYZ_API.request(`/prices?crop=${encodeURIComponent(crop)}&district=${encodeURIComponent(district)}&sort_by=${sort}`);
    items = res.items || [];
  } catch {
    items = XYZ_DEMO_FALLBACK.prices.filter(
      (p) => (!crop || p.crop_name.toLowerCase().includes(crop.toLowerCase())) &&
             (!district || p.district_name.toLowerCase().includes(district.toLowerCase()))
    );
  }

  tbody.innerHTML = items
    .map(
      (r) => `
      <tr>
        <td><strong>${r.crop_name}</strong> (${r.variety})</td>
        <td>${r.mandi_name}</td>
        <td>${r.district_name}, ${r.state_name}</td>
        <td>${XYZ_API.formatINR(r.min_price)}</td>
        <td><strong style="color:var(--green-800);">${XYZ_API.formatINR(r.modal_price)}</strong></td>
        <td>${XYZ_API.formatINR(r.max_price)}</td>
        <td>${r.arrival_date}</td>
        <td><span class="badge badge-gold">${r.source_name}</span></td>
      </tr>
    `
    )
    .join("");
}

let trendChartInstance = null;
async function loadTrendChart() {
  const crop = document.getElementById("chart-crop").value;
  let series = [];
  try {
    const res = await XYZ_API.request(`/prices/trends?crop=${encodeURIComponent(crop)}`);
    series = res.series || [];
  } catch {
    series = [
      { date: "2026-11-25", avg_modal: 2345, min_price: 2180, max_price: 2510 },
      { date: "2026-11-26", avg_modal: 2360, min_price: 2195, max_price: 2525 },
      { date: "2026-11-27", avg_modal: 2370, min_price: 2205, max_price: 2535 },
      { date: "2026-11-28", avg_modal: 2380, min_price: 2215, max_price: 2545 },
      { date: "2026-11-29", avg_modal: 2405, min_price: 2240, max_price: 2570 },
      { date: "2026-11-30", avg_modal: 2385, min_price: 2220, max_price: 2550 },
      { date: "2026-12-01", avg_modal: 2390, min_price: 2225, max_price: 2555 },
    ];
  }

  const ctx = document.getElementById("trendChart").getContext("2d");
  if (trendChartInstance) trendChartInstance.destroy();
  trendChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: series.map((s) => s.date),
      datasets: [
        {
          label: `${crop} Average Modal Price (₹/qtl)`,
          data: series.map((s) => s.avg_modal),
          borderColor: "#174c36",
          backgroundColor: "rgba(23, 76, 54, 0.12)",
          fill: true,
          tension: 0.3,
        },
        {
          label: "Max Price (₹/qtl)",
          data: series.map((s) => s.max_price),
          borderColor: "#ddaa43",
          borderDash: [5, 5],
          tension: 0.3,
        },
      ],
    },
    options: { responsive: true },
  });
}

let leafletMap = null;
async function initMandiMap() {
  if (leafletMap) {
    setTimeout(() => leafletMap.invalidateSize(), 150);
    return;
  }
  leafletMap = L.map("mandi-leaflet-map").setView([23.48, 87.65], 8);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(leafletMap);

  let mandis = [];
  try {
    mandis = await XYZ_API.request("/mandis");
  } catch {
    mandis = [
      { name: "Asansol Regulated Market", district: "Paschim Bardhaman", state: "West Bengal", latitude: 23.6889, longitude: 86.9661 },
      { name: "Durgapur Sub-Market Yard", district: "Paschim Bardhaman", state: "West Bengal", latitude: 23.5504, longitude: 87.2915 },
      { name: "Bardhaman Sadar Mandi", district: "Purba Bardhaman", state: "West Bengal", latitude: 23.2324, longitude: 87.8615 },
      { name: "Katwa Krishi Mandi", district: "Purba Bardhaman", state: "West Bengal", latitude: 23.6437, longitude: 88.1278 },
      { name: "Tarakeswar Agri Market", district: "Hooghly", state: "West Bengal", latitude: 22.8883, longitude: 88.0156 },
      { name: "Bolpur Krishi Bazaar", district: "Birbhum", state: "West Bengal", latitude: 23.6687, longitude: 87.6828 },
    ];
  }

  mandis.forEach((m) => {
    if (m.latitude && m.longitude) {
      L.marker([m.latitude, m.longitude])
        .addTo(leafletMap)
        .bindPopup(`<strong>${m.name}</strong><br>${m.district}, ${m.state}`);
    }
  });
}

async function loadAdminPanel() {
  if (user.role !== "admin") return;
  document.getElementById("adm-date").value = new Date().toISOString().split("T")[0];
  try {
    const [mandis, crops, overview] = await Promise.all([
      XYZ_API.request("/mandis"),
      XYZ_API.request("/crops"),
      XYZ_API.request("/admin/overview"),
    ]);
    document.getElementById("adm-mandi").innerHTML = mandis.map((m) => `<option value="${m.id}">${m.name} (${m.district})</option>`).join("");
    document.getElementById("adm-crop").innerHTML = crops.map((c) => `<option value="${c.id}">${c.name}</option>`).join("");
    document.getElementById("admin-logs-body").innerHTML = (overview.recent_logs || [])
      .map((l) => `<tr><td>${l.created_at}</td><td>${l.actor_email}</td><td><span class="badge badge-green">${l.action}</span></td><td>${l.details || ""}</td></tr>`)
      .join("");
  } catch {}
}

document.getElementById("admin-price-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const alertBox = document.getElementById("admin-alert");
  try {
    const res = await XYZ_API.request("/admin/prices", {
      method: "POST",
      body: JSON.stringify({
        mandi_id: parseInt(document.getElementById("adm-mandi").value, 10),
        crop_id: parseInt(document.getElementById("adm-crop").value, 10),
        variety: document.getElementById("adm-variety").value,
        arrival_date: document.getElementById("adm-date").value,
        min_price: parseFloat(document.getElementById("adm-min").value),
        modal_price: parseFloat(document.getElementById("adm-modal").value),
        max_price: parseFloat(document.getElementById("adm-max").value),
      }),
    });
    alertBox.textContent = res.message;
    alertBox.className = "alert alert-success";
    alertBox.classList.remove("hidden");
    loadAdminPanel();
    runComparison();
  } catch (err) {
    alertBox.textContent = err.message;
    alertBox.className = "alert alert-error";
    alertBox.classList.remove("hidden");
  }
});

document.getElementById("run-compare-btn").addEventListener("click", runComparison);
document.getElementById("exp-search-btn").addEventListener("click", loadExplorer);
document.getElementById("load-chart-btn").addEventListener("click", loadTrendChart);

runComparison();
loadExplorer();
