/**
 * Authentication guard, role-based navigation setup, and Data-Saver toggle.
 */
window.XYZAuth = (function () {
  function getCurrentUser() {
    try {
      return JSON.parse(localStorage.getItem("xyz_user") || "null");
    } catch {
      return null;
    }
  }

  function requireAuth(allowedRoles = null) {
    const user = getCurrentUser();
    const { access } = window.XYZApi.getTokens();
    if (!user || !access) {
      window.location.href = "login.html";
      return null;
    }
    if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
      const hasRole = (user.roles || []).some((r) => allowedRoles.includes(r));
      if (!hasRole) {
        window.location.href = "dashboard.html";
        return null;
      }
    }
    return user;
  }

  async function logout() {
    const { refresh } = window.XYZApi.getTokens();
    try {
      await window.XYZApi.post("/auth/logout", { refresh_token: refresh || "" });
    } catch {
      // Ignore network error during logout cleanup
    }
    window.XYZApi.clearSession();
    window.location.href = "login.html";
  }

  function initShell(activePage) {
    const user = getCurrentUser();
    if (!user) return;

    // Apply Data-Saver mode if saved
    if (localStorage.getItem("xyz_data_saver") === "1") {
      document.body.classList.add("data-saver");
    }

    const userNameEl = document.getElementById("shell-user-name");
    const userRoleEl = document.getElementById("shell-user-role");
    const demoBadgeEl = document.getElementById("shell-demo-badge");
    const adminNavEl = document.getElementById("nav-admin-link");

    if (userNameEl) userNameEl.textContent = user.full_name;
    if (userRoleEl) userRoleEl.textContent = (user.primary_role || "farmer").toUpperCase();
    if (demoBadgeEl) demoBadgeEl.style.display = user.is_demo ? "inline-flex" : "none";
    if (adminNavEl && !(user.roles || []).includes("admin")) {
      adminNavEl.style.display = "none";
    }

    document.querySelectorAll(".nav-item[data-page]").forEach((el) => {
      if (el.dataset.page === activePage) el.classList.add("active");
    });

    const menuBtn = document.getElementById("mobile-menu-toggle");
    const sidebar = document.getElementById("app-sidebar");
    if (menuBtn && sidebar) {
      menuBtn.addEventListener("click", () => sidebar.classList.toggle("open"));
    }

    const saverBtn = document.getElementById("data-saver-toggle");
    if (saverBtn) {
      const updateSaverLabel = () => {
        const on = document.body.classList.contains("data-saver");
        saverBtn.textContent = on ? "2G Saver: ON" : "2G Saver: OFF";
      };
      updateSaverLabel();
      saverBtn.addEventListener("click", () => {
        const next = !document.body.classList.contains("data-saver");
        document.body.classList.toggle("data-saver", next);
        localStorage.setItem("xyz_data_saver", next ? "1" : "0");
        updateSaverLabel();
      });
    }

    const langSelect = document.getElementById("lang-switcher");
    if (langSelect && window.XYZI18n) {
      langSelect.value = window.XYZI18n.getLang();
      langSelect.addEventListener("change", (e) => {
        window.XYZI18n.setLang(e.target.value);
        window.location.reload();
      });
    }

    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", logout);
    }
  }

  return {
    getCurrentUser,
    requireAuth,
    logout,
    initShell,
  };
})();
