(async function initAdmin() {
  const user = window.XYZAuth.requireAuth(["admin"]);
  if (!user) return;
  window.XYZAuth.initShell("admin");

  const U = window.XYZUtils;
  const API = window.XYZApi;
  const msgBox = document.getElementById("admin-msg");

  document.getElementById("ap-date").value = new Date().toISOString().split("T")[0];

  function notify(text, type = "success") {
    msgBox.innerHTML = `<div class="alert-banner ${type}">${U.escapeHTML(text)}</div>`;
  }

  async function refreshAdminData() {
    try {
      const [overview, users, mandis, crops] = await Promise.all([
        API.get("/admin/overview"),
        API.get("/admin/users"),
        API.get("/mandis"),
        API.get("/admin/crops"),
      ]);

      const m = overview.metrics;
      document.getElementById("adm-users").textContent = m.total_users;
      document.getElementById("adm-roles-breakdown").textContent = `Farmers: ${m.farmers_count} • Traders: ${m.traders_count} • Demo: ${m.demo_users_count}`;
      document.getElementById("adm-mandis").textContent = m.total_mandis;
      document.getElementById("adm-districts").textContent = `Across ${m.total_districts} districts`;
      document.getElementById("adm-crops").textContent = m.total_crops;
      document.getElementById("adm-active-prices").textContent = `${m.active_price_records} active price rows`;
      document.getElementById("adm-history").textContent = m.historical_records;
      document.getElementById("adm-freshness").textContent = `Synced ${U.formatRelativeTime(m.latest_ingestion_at)}`;

      document.getElementById("ap-mandi").innerHTML = mandis
        .map((x) => `<option value="${x.id}">${U.escapeHTML(x.name)} (${x.code})</option>`)
        .join("");

      document.getElementById("ap-crop").innerHTML = crops
        .map((x) => `<option value="${x.id}">${U.escapeHTML(x.name)}</option>`)
        .join("");

      const usersTbody = document.getElementById("admin-users-tbody");
      usersTbody.innerHTML = users
        .map(
          (u) => `
          <tr>
            <td data-label="Name"><strong>${U.escapeHTML(u.full_name)}</strong></td>
            <td data-label="Email">${U.escapeHTML(u.email)}</td>
            <td data-label="Roles">${u.roles.join(", ").toUpperCase()}</td>
            <td data-label="Type">${u.is_demo ? '<span class="badge badge-demo">DEMO</span>' : "Standard"}</td>
            <td data-label="Status">${u.is_active ? '<span class="badge badge-green">ACTIVE</span>' : '<span class="trend-pill trend-down">SUSPENDED</span>'}</td>
            <td data-label="Action">
              <button type="button" class="btn btn-outline btn-sm" data-toggle-user="${u.id}">
                ${u.is_active ? "Deactivate" : "Activate"}
              </button>
            </td>
          </tr>`
        )
        .join("");

      usersTbody.querySelectorAll("[data-toggle-user]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            await API.patch(`/admin/users/${btn.dataset.toggleUser}/toggle-active`);
            notify("User account status updated.");
            await refreshAdminData();
          } catch (err) {
            notify(err.message, "error");
          }
        });
      });
    } catch (err) {
      notify(err.message || "Failed to load administrator metrics.", "error");
    }
  }

  document.getElementById("admin-price-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      mandi_id: Number(document.getElementById("ap-mandi").value),
      crop_id: Number(document.getElementById("ap-crop").value),
      min_price: Number(document.getElementById("ap-min").value),
      max_price: Number(document.getElementById("ap-max").value),
      modal_price: Number(document.getElementById("ap-modal").value),
      price_date: document.getElementById("ap-date").value,
      data_source: "ADMIN_MANUAL_INGESTION",
      is_demo_data: true,
    };
    try {
      const res = await API.post("/admin/prices", payload);
      notify(res.message);
      await refreshAdminData();
    } catch (err) {
      notify(err.message, "error");
    }
  });

  document.getElementById("csv-import-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById("csv-file");
    if (!fileInput.files.length) return;
    const fd = new FormData();
    fd.append("file", fileInput.files[0]);
    try {
      const res = await API.post("/admin/prices/import", fd);
      notify(`CSV Import complete: ${res.imported_count} rows imported, ${res.error_count} errors.`);
      fileInput.value = "";
      await refreshAdminData();
    } catch (err) {
      notify(err.message, "error");
    }
  });

  document.getElementById("add-crop-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("new-crop-name").value.trim();
    const category = document.getElementById("new-crop-cat").value;
    try {
      await API.post("/admin/crops", { name, category, icon_key: name.toLowerCase() });
      notify(`Crop '${name}' added to database.`);
      document.getElementById("new-crop-name").value = "";
      await refreshAdminData();
    } catch (err) {
      notify(err.message, "error");
    }
  });

  document.getElementById("export-csv-btn").addEventListener("click", async () => {
    const { access } = API.getTokens();
    const res = await fetch(`${window.XYZ_CONFIG.API_BASE_URL}/admin/prices/export`, {
      headers: { Authorization: `Bearer ${access}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "xyz_mandi_prices_export.csv";
    a.click();
    URL.revokeObjectURL(url);
  });

  await refreshAdminData();
})();
