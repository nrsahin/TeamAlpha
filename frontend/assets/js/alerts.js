(async function initAlerts() {
  const user = window.XYZAuth.requireAuth();
  if (!user) return;
  window.XYZAuth.initShell("alerts");

  const U = window.XYZUtils;
  const API = window.XYZApi;
  const msgBox = document.getElementById("alerts-msg");

  const [crops, districts, mandis] = await Promise.all([
    API.get("/crops"),
    API.get("/districts"),
    API.get("/mandis"),
  ]);

  document.getElementById("al-crop").innerHTML = crops
    .map((c) => `<option value="${c.id}">${U.getCropEmoji(c.icon_key)} ${U.escapeHTML(c.name)}</option>`)
    .join("");

  document.getElementById("al-district").innerHTML =
    `<option value="">Any District</option>` +
    districts.map((d) => `<option value="${d.id}">${U.escapeHTML(d.name)}</option>`).join("");

  document.getElementById("al-mandi").innerHTML =
    `<option value="">Any Mandi</option>` +
    mandis.map((m) => `<option value="${m.id}">${U.escapeHTML(m.name)}</option>`).join("");

  async function loadAlertsAndHistory() {
    const [alerts, history] = await Promise.all([API.get("/alerts"), API.get("/alerts/history")]);

    const activeList = document.getElementById("active-alerts-list");
    if (!alerts.length) {
      activeList.innerHTML = `<p style="color:var(--color-text-muted);font-size:0.9rem;">No saved price alerts yet. Create one above.</p>`;
    } else {
      activeList.innerHTML = alerts
        .map(
          (a) => `
          <div style="padding:0.85rem;border:1px solid var(--color-border);border-radius:10px;background:var(--color-bg);display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;">
            <div>
              <strong>${U.getCropEmoji(a.crop_icon)} ${U.escapeHTML(a.crop_name)}</strong>
              <span class="badge ${a.is_active ? "badge-green" : "badge-demo"}" style="margin-left:0.4rem;">${a.is_active ? "ACTIVE" : "PAUSED"}</span>
              <div style="font-size:0.85rem;margin-top:0.25rem;">
                Notify when modal price is <strong>${a.condition_type === "ABOVE" ? "≥" : "≤"} ${U.formatINR(a.target_price)}/qtl</strong>
                (${U.escapeHTML(a.mandi_name || a.district_name || "Any Market")})
              </div>
            </div>
            <div style="display:flex;gap:0.4rem;">
              <button type="button" class="btn btn-outline btn-sm" data-toggle-id="${a.id}" data-active="${a.is_active}">
                ${a.is_active ? "Pause" : "Resume"}
              </button>
              <button type="button" class="btn btn-danger btn-sm" data-delete-id="${a.id}">Delete</button>
            </div>
          </div>`
        )
        .join("");

      activeList.querySelectorAll("[data-toggle-id]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.toggleId;
          const nextState = btn.dataset.active !== "true";
          await API.put(`/alerts/${id}`, { is_active: nextState });
          await loadAlertsAndHistory();
        });
      });

      activeList.querySelectorAll("[data-delete-id]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Delete this price alert permanently?")) return;
          await API.del(`/alerts/${btn.dataset.deleteId}`);
          await loadAlertsAndHistory();
        });
      });
    }

    const histList = document.getElementById("alert-history-list");
    if (!history.length) {
      histList.innerHTML = `<p style="color:var(--color-text-muted);font-size:0.9rem;">No triggered alert notifications yet.</p>`;
    } else {
      histList.innerHTML = history
        .map(
          (h) => `
          <div style="padding:0.8rem;border-left:4px solid var(--color-primary);background:var(--color-bg);border-radius:6px;">
            <div style="font-size:0.88rem;font-weight:600;">${U.escapeHTML(h.message)}</div>
            <div style="font-size:0.76rem;color:var(--color-text-muted);margin-top:0.25rem;">Triggered ${U.formatRelativeTime(h.triggered_at)}</div>
          </div>`
        )
        .join("");
    }
  }

  document.getElementById("create-alert-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      crop_id: Number(document.getElementById("al-crop").value),
      district_id: Number(document.getElementById("al-district").value) || null,
      mandi_id: Number(document.getElementById("al-mandi").value) || null,
      condition_type: document.getElementById("al-condition").value,
      target_price: Number(document.getElementById("al-target").value),
    };

    try {
      await API.post("/alerts", payload);
      msgBox.innerHTML = `<div class="alert-banner success">Price alert saved in PostgreSQL and evaluated against live market prices!</div>`;
      document.getElementById("al-target").value = "";
      await loadAlertsAndHistory();
    } catch (err) {
      msgBox.innerHTML = `<div class="alert-banner error">${U.escapeHTML(err.message)}</div>`;
    }
  });

  await loadAlertsAndHistory();
})();
