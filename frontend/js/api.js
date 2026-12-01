const XYZ_API = {
  getToken() {
    return sessionStorage.getItem("xyz_token");
  },

  getUser() {
    try {
      return JSON.parse(sessionStorage.getItem("xyz_user") || "null");
    } catch {
      return null;
    }
  },

  setSession(token, user, isOfflineDemo = false) {
    sessionStorage.setItem("xyz_token", token);
    sessionStorage.setItem("xyz_user", JSON.stringify(user));
    sessionStorage.setItem("xyz_offline_demo", isOfflineDemo ? "1" : "0");
  },

  clearSession() {
    sessionStorage.removeItem("xyz_token");
    sessionStorage.removeItem("xyz_user");
    sessionStorage.removeItem("xyz_offline_demo");
  },

  isOfflineDemo() {
    return sessionStorage.getItem("xyz_offline_demo") === "1";
  },

  async request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = this.getToken();
    if (token && token !== "offline-demo-token") {
      headers["Authorization"] = `Bearer ${token}`;
    }
    if (options.body && !(options.body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(`${XYZ_CONFIG.API_BASE_URL}${path}`, {
      ...options,
      headers,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.detail || `API Error (${res.status})`);
    }
    return data;
  },

  formatINR(val) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(Number(val || 0));
  },
};
