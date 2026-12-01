/**
 * Centralized Fetch API wrapper with automatic JWT Bearer injection,
 * refresh-token rotation on 401 responses, and structured error handling.
 */
window.XYZApi = (function () {
  const BASE = window.XYZ_CONFIG.API_BASE_URL;

  function getTokens() {
    return {
      access: localStorage.getItem("xyz_access_token") || sessionStorage.getItem("xyz_access_token"),
      refresh: localStorage.getItem("xyz_refresh_token") || sessionStorage.getItem("xyz_refresh_token"),
      persistent: Boolean(localStorage.getItem("xyz_access_token")),
    };
  }

  function saveSession(tokenPayload, rememberMe = true) {
    const store = rememberMe ? localStorage : sessionStorage;
    localStorage.removeItem("xyz_access_token");
    localStorage.removeItem("xyz_refresh_token");
    sessionStorage.removeItem("xyz_access_token");
    sessionStorage.removeItem("xyz_refresh_token");

    store.setItem("xyz_access_token", tokenPayload.access_token);
    store.setItem("xyz_refresh_token", tokenPayload.refresh_token);
    localStorage.setItem("xyz_user", JSON.stringify(tokenPayload.user));
  }

  function clearSession() {
    localStorage.removeItem("xyz_access_token");
    localStorage.removeItem("xyz_refresh_token");
    sessionStorage.removeItem("xyz_access_token");
    sessionStorage.removeItem("xyz_refresh_token");
    localStorage.removeItem("xyz_user");
  }

  async function tryRefreshToken() {
    const { refresh, persistent } = getTokens();
    if (!refresh) return false;
    try {
      const res = await fetch(`${BASE}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refresh }),
      });
      if (!res.ok) {
        clearSession();
        return false;
      }
      const data = await res.json();
      saveSession(data, persistent);
      return true;
    } catch {
      return false;
    }
  }

  async function request(path, options = {}, retry = true) {
    const { access } = getTokens();
    const headers = Object.assign({}, options.headers || {});
    if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    if (access) {
      headers["Authorization"] = `Bearer ${access}`;
    }

    const response = await fetch(`${BASE}${path}`, {
      ...options,
      headers,
    });

    if (response.status === 401 && retry && !path.startsWith("/auth/login")) {
      const refreshed = await tryRefreshToken();
      if (refreshed) {
        return request(path, options, false);
      }
    }

    if (response.status === 204) {
      return null;
    }

    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      const msg =
        (payload && payload.detail) ||
        (typeof payload === "string" ? payload : `Request failed (${response.status})`);
      const err = new Error(msg);
      err.status = response.status;
      throw err;
    }

    return payload;
  }

  return {
    get: (path) => request(path, { method: "GET" }),
    post: (path, body) =>
      request(path, {
        method: "POST",
        body: body instanceof FormData ? body : JSON.stringify(body),
      }),
    put: (path, body) => request(path, { method: "PUT", body: JSON.stringify(body) }),
    patch: (path, body) => request(path, { method: "PATCH", body: JSON.stringify(body || {}) }),
    del: (path) => request(path, { method: "DELETE" }),
    saveSession,
    clearSession,
    getTokens,
  };
})();
