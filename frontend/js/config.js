// Configure API endpoint for GitHub Pages + Vercel deployment
const XYZ_CONFIG = (() => {
  const host = window.location.hostname;
  const isLocal = host === "localhost" || host === "127.0.0.1" || window.location.protocol === "file:";

  // Replace PROD_API_BASE_URL with your deployed Vercel backend URL when hosting frontend on GitHub Pages
  const PROD_API_BASE_URL = window.location.origin.includes("vercel.app")
    ? `${window.location.origin}/api`
    : "https://xyz-mandi.vercel.app/api";

  return {
    API_BASE_URL: isLocal ? "http://127.0.0.1:8000/api" : PROD_API_BASE_URL,
    APP_NAME: "XYZ Mandi",
    CURRENCY_UNIT: "₹/quintal",
  };
})();
