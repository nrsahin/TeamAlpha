/**
 * Local-language ready dictionary for XYZ Mandi (English default, Hindi & Bengali ready).
 */
window.XYZI18n = (function () {
  const strings = {
    en: {
      dashboard: "Dashboard",
      compare: "Compare Mandis",
      alerts: "Price Alerts",
      admin: "Admin Console",
      best_mandi: "Best Available Mandi",
      net_revenue: "Estimated Net Revenue",
      modal_price: "Modal Price",
      transport_cost: "Transport Cost",
      demo_badge: "DEMO DATA MODE",
    },
    hi: {
      dashboard: "डैशबोर्ड",
      compare: "मंडी तुलना",
      alerts: "मूल्य अलर्ट",
      admin: "एडमिन पैनल",
      best_mandi: "सर्वश्रेष्ठ मंडी",
      net_revenue: "अनुमानित शुद्ध आय",
      modal_price: "मॉडल भाव",
      transport_cost: "परिवहन खर्च",
      demo_badge: "डेमो डेटा मोड",
    },
    bn: {
      dashboard: "ড্যাশবোর্ড",
      compare: "মান্ডি তুলনা",
      alerts: "দাম অ্যালার্ট",
      admin: "অ্যাডমিন প্যানেল",
      best_mandi: "সেরা মান্ডি",
      net_revenue: "আনুমানিক নিট আয়",
      modal_price: "মডাল দাম",
      transport_cost: "পরিবহন খরচ",
      demo_badge: "ডেমো ডেটা মোড",
    },
  };

  function getLang() {
    return localStorage.getItem("xyz_lang") || "en";
  }

  function setLang(lang) {
    if (strings[lang]) {
      localStorage.setItem("xyz_lang", lang);
    }
  }

  function t(key) {
    const lang = getLang();
    return (strings[lang] && strings[lang][key]) || strings.en[key] || key;
  }

  return { getLang, setLang, t };
})();
