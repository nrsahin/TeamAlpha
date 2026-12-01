/**
 * XYZ Mandi Frontend Configuration
 * Automatically selects localhost FastAPI backend during local development
 * and your deployed Vercel API URL when hosted on GitHub Pages.
 */
window.XYZ_CONFIG = (function () {
  const isLocal =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.protocol === "file:";

  // Replace PROD_API_BASE_URL with your deployed Vercel backend URL before publishing to GitHub Pages
  const DEV_API_BASE_URL = "http://127.0.0.1:8000/api";
  const PROD_API_BASE_URL = "https://xyz-mandi-api.vercel.app/api";

  return {
    APP_NAME: "XYZ Mandi",
    API_BASE_URL: isLocal ? DEV_API_BASE_URL : PROD_API_BASE_URL,
    DEFAULT_QUANTITY_QUINTALS: 50,
    DEFAULT_COST_PER_KM: 18,
    MAX_COMPARE_MANDIS: 3,
  };
})();
