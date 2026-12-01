/**
 * Shared utility functions for XYZ Mandi:
 * - Indian Rupee (INR) currency formatting
 * - Transportation-adjusted net revenue engine
 * - Crop SVG icons & sparkline generator
 * - Debounce & HTML escaping
 */
window.XYZUtils = (function () {
  const inrFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });

  function formatINR(value) {
    const num = Number(value || 0);
    return inrFormatter.format(num);
  }

  function escapeHTML(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function debounce(fn, delay = 250) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function formatRelativeTime(isoString) {
    if (!isoString) return "Recently";
    const dt = new Date(isoString);
    const diffMins = Math.floor((Date.now() - dt.getTime()) / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHrs = Math.floor(diffMins / 60);
    if (diffHrs < 24) return `${diffHrs}h ago`;
    return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }

  function getCropEmoji(iconKey) {
    const map = {
      potato: "🥔",
      rice: "🌾",
      wheat: "🌿",
      onion: "🧅",
      tomato: "🍅",
      maize: "🌽",
      mustard: "🌼",
      jute: "🪢",
      brinjal: "🍆",
      cauliflower: "🥦",
      sprout: "🌱",
    };
    return map[(iconKey || "").toLowerCase()] || "🌱";
  }

  function renderTrendBadge(change, changePct) {
    const diff = Number(change || 0);
    const pct = Number(changePct || 0);
    if (diff > 0) {
      return `<span class="trend-pill trend-up" aria-label="Price increased">▲ +${formatINR(diff)} (+${pct.toFixed(1)}%)</span>`;
    }
    if (diff < 0) {
      return `<span class="trend-pill trend-down" aria-label="Price decreased">▼ ${formatINR(diff)} (${pct.toFixed(1)}%)</span>`;
    }
    return `<span class="trend-pill trend-flat" aria-label="Price unchanged">■ ₹0 (0.0%)</span>`;
  }

  function renderSparklineSVG(points) {
    if (!Array.isArray(points) || points.length < 2) {
      return `<span style="color:var(--color-text-muted);font-size:0.75rem;">—</span>`;
    }
    const width = 76;
    const height = 24;
    const min = Math.min(...points);
    const max = Math.max(...points);
    const span = max - min || 1;
    const coords = points
      .map((val, idx) => {
        const x = (idx / (points.length - 1)) * width;
        const y = height - 3 - ((val - min) / span) * (height - 6);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
    const stroke = points[points.length - 1] >= points[0] ? "#15803d" : "#b91c1c";
    return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">
      <polyline fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" points="${coords}" />
    </svg>`;
  }

  /**
   * Client-side instant recalculation matching backend profit_engine.py
   */
  function calculateNetRevenue({ modalPrice, quantity, distanceKm, costPerKm, explicitTransportCost }) {
    const qty = Math.max(Number(quantity) || 1, 0.01);
    const dist = Math.max(Number(distanceKm) || 0, 0);
    const rate = Math.max(Number(costPerKm) || 0, 0);
    const transportCost =
      explicitTransportCost !== null && explicitTransportCost !== undefined && explicitTransportCost !== ""
        ? Math.max(Number(explicitTransportCost), 0)
        : dist * rate;
    const grossRevenue = Number(modalPrice) * qty;
    const netRevenue = grossRevenue - transportCost;
    const netPerQuintal = netRevenue / qty;
    return {
      grossRevenue,
      transportCost,
      netRevenue,
      netPerQuintal,
    };
  }

  // Comparison Tray State (localStorage persisted up to 3 mandis)
  const COMPARE_KEY = "xyz_mandi_compare_ids";
  function getCompareIds() {
    try {
      const raw = JSON.parse(localStorage.getItem(COMPARE_KEY) || "[]");
      return Array.isArray(raw) ? raw.slice(0, 3) : [];
    } catch {
      return [];
    }
  }

  function toggleCompareId(mandiId) {
    const id = Number(mandiId);
    let ids = getCompareIds();
    if (ids.includes(id)) {
      ids = ids.filter((x) => x !== id);
    } else {
      if (ids.length >= 3) {
        alert("You can compare up to 3 mandis at a time. Remove one mandi from the comparison tray first.");
        return ids;
      }
      ids.push(id);
    }
    localStorage.setItem(COMPARE_KEY, JSON.stringify(ids));
    return ids;
  }

  function clearCompareIds() {
    localStorage.removeItem(COMPARE_KEY);
  }

  return {
    formatINR,
    escapeHTML,
    debounce,
    formatRelativeTime,
    getCropEmoji,
    renderTrendBadge,
    renderSparklineSVG,
    calculateNetRevenue,
    getCompareIds,
    toggleCompareId,
    clearCompareIds,
  };
})();
