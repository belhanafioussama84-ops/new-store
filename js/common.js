/* ==========================================================
   Shared helpers — used by the shop (app.js) and the
   product landing pages (landing.js).
   ========================================================== */
const Shop = (() => {
  "use strict";

  const REGIONS = [
    "Arusha", "Dar es Salaam", "Dodoma", "Geita", "Iringa", "Kagera", "Katavi",
    "Kigoma", "Kilimanjaro", "Lindi", "Manyara", "Mara", "Mbeya", "Morogoro",
    "Mtwara", "Mwanza", "Njombe", "Pemba North", "Pemba South", "Pwani", "Rukwa",
    "Ruvuma", "Shinyanga", "Simiyu", "Singida", "Songwe", "Tabora", "Tanga",
    "Zanzibar North", "Zanzibar South & Central", "Zanzibar Urban/West",
  ];

  const ORDERS_KEY = "dukabora_orders";
  const MAX_QTY = 10;

  const $ = (sel) => document.querySelector(sel);
  // "TSh 1,000" and "KW 1,000", but "$39": a symbol sticks to the number
  // Prices with cents ($36.99) always show 2 decimals; round prices stay as they are
  const fmt = (n) => {
    const v = Math.round(Number(n) * 100) / 100;
    const s = Number.isInteger(v) ? v.toLocaleString("en-US") : v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${COUNTRY.currency}${COUNTRY.currency.length > 1 ? " " : ""}${s}`;
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const findProduct = (id) => PRODUCTS.find((p) => p.id === id);

  const storage = {
    get(key, fallback) {
      try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
    },
  };

  function productMedia(p, cls = "card__media", src = p.image) {
    return `
      <div class="${cls}" data-icon="${esc(p.icon)}">
        <img src="${esc(src)}" alt="${esc(p.name)}" loading="lazy"
             onerror="this.remove()" />
      </div>`;
  }

  function fillRegions(select) {
    select.innerHTML = `<option value="">${T("Select your region")}</option>` +
      (COUNTRY.regions || REGIONS).map((r) => `<option value="${esc(r)}">${esc(COUNTRY.shown?.[r] || r)}</option>`).join("");
  }

  function normalizePhone(raw) {
    // The country code / leading 0 are removed ONLY when the number is not already a valid local one:
    // a Guatemalan number can itself start with 502 (5021 2345), and was refused before (14 Dec 2026).
    let d = raw.replace(/\D/g, "");
    const ok = () => COUNTRY.phone.test(d);
    if (!ok() && d.startsWith("00" + COUNTRY.dial)) d = d.slice(2);
    if (!ok() && d.startsWith(COUNTRY.dial)) d = d.slice(COUNTRY.dial.length);
    if (!ok() && d.startsWith("0")) d = d.slice(1);
    return d;
  }

  function setError(input, msg) {
    const field = input.closest(".field");
    field.classList.toggle("has-error", !!msg);
    field.querySelector(".error").textContent = msg || "";
  }

  // Checks the fields this form has (the product page asks for a city and an address, no region).
  function validate(form) {
    let ok = true;
    const check = (el, cond, msg) => { if (!el) return; setError(el, cond ? "" : msg); if (!cond) ok = false; };

    check(form.fullName, form.fullName.value.trim().length >= 3, T("Please enter your full name."));
    check(form.phone, COUNTRY.phone.test(normalizePhone(form.phone.value)), T(COUNTRY.phoneError || "Enter a valid phone number for your country."));
    check(form.region, form.region?.value.trim().length >= 2, T("Please choose your region."));
    check(form.city, form.city?.value.trim().length >= 2, T("Please enter your city."));
    if (form.landmark?.required) check(form.landmark, form.landmark.value.trim().length >= 3, T("Please enter a landmark near your home."));
    check(form.zone, form.zone?.value.trim().length >= 2, T(form.zone?.tagName === "SELECT" ? "Please choose your zone or village." : "Please enter your zone or village."));
    check(form.address, form.address?.value.trim().length >= (form.city ? 3 : 5),
      T(form.city ? "Please enter your delivery address." : "Please enter your city and delivery address."));

    if (!ok) form.querySelector(".has-error input, .has-error select")?.focus();
    return ok;
  }

  const cookie = (name) => (document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`)) || [])[1] || "";
  // Facebook ad click id: in the link of the ad (?fbclid=…); kept for this visit in case the
  // _fbc cookie is missing (the visitor may have moved to another page since).
  const fbclid = (() => {
    const fromUrl = new URLSearchParams(location.search).get("fbclid");
    try {
      if (fromUrl) sessionStorage.setItem("dukabora_fbclid", fromUrl);
      return fromUrl || sessionStorage.getItem("dukabora_fbclid") || "";
    } catch { return fromUrl || ""; }
  })();

  // Builds the order from a validated form and keeps a local copy.
  // total defaults to price × qty; pass it for bundle offers (e.g. buy 2 for a lower price).
  function createOrder(form, p, qty, total = p.price * qty) {
    const o = {
      // + 2 random digits (14 Dec 2026): the time alone repeats every ~2.8 h, and the sheet drops an
      // order whose number is already there (as a duplicate), so two customers could lose one order
      number: "DB" + Date.now().toString().slice(-7) + String(Math.floor(Math.random() * 100)).padStart(2, "0"),
      date: new Date().toISOString(),
      country: COUNTRY.name,
      currency: COUNTRY.currency,
      // The name goes in the REF column of the sheet, with the product's SKU when it has one
      // (sheetName: the supplier's name for it in that country, the page keeps its own name)
      product: { id: p.id, name: p.sku ? `${p.sheetName || p.name} (${p.sku})` : p.sheetName || p.name, sku: p.sku || "", price: p.price, qty },
      total,
      shipping: 0,
      payment: "Cash on Delivery",
      customer: {
        fullName: form.fullName.value.trim(),
        phone: `+${COUNTRY.dial} ` + normalizePhone(form.phone.value),
        region: form.region?.value.trim() || "",
        // city = "City, address" all in one (the sheet's ADRESSE column for Simon Express);
        // town and street are the two fields on their own (VILLE / ADRESSE in the Lebanon tab).
        city: [form.city?.value.trim(), form.region?.value.trim(), form.zone?.value.trim(), form.address?.value.trim(), form.landmark?.value.trim()].filter(Boolean).join(", "),
        town: form.city?.value.trim() || "",
        street: form.address?.value.trim() || "",
        landmark: form.landmark?.value.trim() || "", // El Salvador only
        zone: form.zone?.value.trim() || "", // Guatemala only
      },
      // For the Meta Conversions API (google-sheet/orders.gs sends the Purchase from the sheet too):
      // the Facebook cookies of this visitor, so Meta can match the order to the ad click.
      currencyCode: COUNTRY.currencyCode,
      meta: {
        fbp: cookie("_fbp"),
        fbc: cookie("_fbc") || (fbclid ? `fb.1.${Date.now()}.${fbclid}` : ""),
        ua: navigator.userAgent,
        url: location.href.split("#")[0],
      },
    };

    // Local copy in the customer's browser (the shop owner receives it via sendOrder).
    const orders = storage.get(ORDERS_KEY, []);
    orders.push(o);
    storage.set(ORDERS_KEY, orders);
    return o;
  }

  // Sends the order through our Cloudflare Worker (worker.js), which answers at once and passes it
  // on to the Google Sheet with the visitor's IP. If the Worker can't take it, the order goes
  // straight to Google (STORE.ordersUrl, see google-sheet/orders.gs).
  // Throws if the customer is offline or the request fails quickly, so they can try again.
  // After 1.5 s we stop waiting: "keepalive" lets the request finish even after the browser
  // moves on to the thank-you page.
  async function sendOrder(o) {
    if (!STORE.ordersUrl) {
      console.warn("STORE.ordersUrl is empty — this order was NOT sent to your Google Sheet.");
      return;
    }
    if (navigator.onLine === false) throw new Error("offline");
    const options = {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(o),
    };
    // "no-cors" + text/plain: the simplest request Google Apps Script accepts from any website.
    const direct = () => fetch(STORE.ordersUrl, { ...options, mode: "no-cors" });
    const request = fetch("/api/order", options)
      .then((res) => { if (!res.ok) throw new Error(`worker ${res.status}`); })
      .catch(direct);
    await Promise.race([request, new Promise((resolve) => setTimeout(resolve, 1500))]);
  }

  // The order saved in this browser by createOrder, or undefined.
  const findOrder = (number) => storage.get(ORDERS_KEY, []).find((o) => o.number === number);
  // Saves a changed order (e.g. after an upsell on the thank-you page) over its saved copy.
  const saveOrder = (o) => storage.set(ORDERS_KEY, storage.get(ORDERS_KEY, []).map((x) => (x.number === o.number ? o : x)));

  // Fade ".reveal" elements in as they scroll into view.
  function initReveal() {
    if (!("IntersectionObserver" in window)) return;
    document.documentElement.classList.add("js-reveal");
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
  }

  return { MAX_QTY, $, fmt, esc, findProduct, productMedia, fillRegions, setError, validate, createOrder, sendOrder, findOrder, saveOrder, initReveal };
})();

/* Country buttons at the top of every page (<div class="lang" data-country-switch></div>) */
(() => {
  const flags = {
    tz: `<svg class="tz-flag" viewBox="0 0 72 48" aria-hidden="true"><path fill="#1eb53a" d="M0 0h72L0 48z"/><path fill="#00a3dd" d="M72 0v48H0z"/><path stroke="#fcd116" stroke-width="19" d="M0 48L72 0"/><path stroke="#000" stroke-width="12" d="M0 48L72 0"/></svg>`,
    zm: `<svg class="tz-flag" viewBox="0 0 72 48" aria-hidden="true"><path fill="#198a00" d="M0 0h72v48H0z"/><path fill="#de2010" d="M45 20h9v28h-9z"/><path d="M54 20h9v28h-9z"/><path fill="#ef7d00" d="M63 20h9v28h-9zM50 9c3-3 7-3 9 0 2-3 6-3 9 0-3 0-5 1-6 3l-3 4-3-4c-1-2-3-3-6-3z"/></svg>`,
    lb: `<svg class="tz-flag" viewBox="0 0 72 48" aria-hidden="true"><path fill="#fff" d="M0 0h72v48H0z"/><path fill="#ed1c24" d="M0 0h72v12H0zM0 36h72v12H0z"/><path fill="#00a651" d="M36 13l-5 6h3l-6 6h3l-7 6h10v3h4v-3h10l-7-6h3l-6-6h3z"/></svg>`,
    gt: `<svg class="tz-flag" viewBox="0 0 72 48" aria-hidden="true"><path fill="#4997d0" d="M0 0h24v48H0zM48 0h24v48H48z"/><path fill="#fff" d="M24 0h24v48H24z"/><circle cx="36" cy="24" r="6" fill="none" stroke="#3a7d44" stroke-width="2"/></svg>`,
    sv: `<svg class="tz-flag" viewBox="0 0 72 48" aria-hidden="true"><path fill="#0047ab" d="M0 0h72v48H0z"/><path fill="#fff" d="M0 16h72v16H0z"/><circle cx="36" cy="24" r="5.5" fill="none" stroke="#c9a227" stroke-width="1.8"/><path fill="#2e7d32" d="M33 27l3-6 3 6z"/></svg>`,
  };
  document.querySelectorAll("[data-country-switch]").forEach((box) => {
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", T("Country"));
    box.innerHTML = Object.values(COUNTRIES).map((c) =>
      `<button type="button" data-set-country="${c.id}" aria-pressed="${c === COUNTRY}"${c === COUNTRY ? ' class="is-active"' : ""}>${flags[c.id] || ""} ${T(c.name)}</button>`).join("");
  });
  // Home page welcome screen: shown until the visitor picks a country.
  const gate = document.querySelector("[data-country-gate]");
  if (gate && !COUNTRY_CHOSEN) {
    gate.hidden = false;
    document.documentElement.classList.add("has-gate");
  }

  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-set-country]")?.dataset.setCountry;
    if (!c) return;
    if (c === COUNTRY.id) {
      // Already showing that country: just remember the choice and close the welcome screen.
      try { localStorage.setItem("dukabora_country", c); } catch { /* storage unavailable */ }
      if (gate) gate.hidden = true;
      document.documentElement.classList.remove("has-gate");
      return;
    }
    const url = new URL(location.href);
    url.hash = "";
    url.searchParams.delete("country");
    try { localStorage.setItem("dukabora_country", c); } catch { url.searchParams.set("country", c); }
    if (url.href === location.href) location.reload(); else location.assign(url.href);
  });
})();

/* Meta (Facebook) Pixel — ID in STORE.metaPixel, plus STORE.morePixels (every country) and STORE.countryPixels for the visitor's country.
   Every event goes to all of them. Pixel.track() does nothing without an ID. */
const Pixel = (() => {
  const ids = [STORE.metaPixel, ...(STORE.morePixels || []), ...((STORE.countryPixels || {})[COUNTRY.id] || [])]
    .map((x) => String(x || "").replace(/\D/g, "")).filter(Boolean);
  const id = ids[0];
  if (id) {
    /* Official Meta Pixel loader */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    [...new Set(ids)].forEach((x) => fbq("init", x));
    fbq("track", "PageView");
  }
  const track = (event, data, options) => { if (id && window.fbq) fbq("track", event, data || {}, options); };
  // Product data in the format Meta expects
  const product = (p, qty = 1, value = p.price * qty) => ({
    content_ids: [p.id], content_name: p.name, content_type: "product",
    contents: [{ id: p.id, quantity: qty }], num_items: qty, value, currency: COUNTRY.currencyCode,
  });
  // Custom events (not used by the campaigns, only to read in Events Manager)
  const custom = (event, data) => { if (id && window.fbq) fbq("trackCustom", event, data || {}); };
  return { track, custom, product };
})();

/* Floating WhatsApp button on every page (number in STORE.whatsapp) */
(() => {
  const number = String(STORE.whatsapp || "").replace(/\D/g, "");
  if (!number) return;
  const product = Shop.findProduct(new URLSearchParams(location.search).get("id") || "");
  const text = `${T(STORE.whatsappText || "")}${product ? ` ${product.name}` : ""}`.trim();
  const a = document.createElement("a");
  a.className = "wa-float";
  a.href = `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
  a.target = "_blank";
  a.rel = "noopener";
  a.setAttribute("aria-label", T("Chat with us on WhatsApp"));
  a.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.8S23.2 3 16 3zm0 23.4c-2.1 0-4.1-.6-5.9-1.7l-.4-.3-3.8 1.2 1.2-3.7-.3-.4a10.4 10.4 0 0 1-1.7-5.7C5.1 9.9 10 5.2 16 5.2s10.9 4.7 10.9 10.6S22 26.4 16 26.4zm6-7.9c-.3-.2-1.9-1-2.2-1.1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.7l.5-.6c.2-.2.2-.3.3-.6.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.7s1.2 3.2 1.4 3.4c.2.2 2.4 3.6 5.8 5 .8.4 1.4.6 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z"/></svg>`;
  document.body.appendChild(a);
})();

/* Instagram / Facebook icons in every footer (links in STORE.instagram / STORE.facebook) */
(() => {
  const icons = {
    instagram: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.2c3.2 0 3.6 0 4.8.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-3.3-.1-4.8-1.7-4.9-4.9C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8C2.4 3.9 4 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2zM12 0C8.7 0 8.3 0 7.1.1 2.7.3.3 2.7.1 7.1 0 8.3 0 8.7 0 12s0 3.7.1 4.9c.2 4.4 2.6 6.8 7 7 1.2.1 1.6.1 4.9.1s3.7 0 4.9-.1c4.4-.2 6.8-2.6 7-7 .1-1.2.1-1.6.1-4.9s0-3.7-.1-4.9c-.2-4.4-2.6-6.8-7-7C15.7 0 15.3 0 12 0zm0 5.8a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.4-11.8a1.4 1.4 0 1 0 0 2.9 1.4 1.4 0 0 0 0-2.9z"/></svg>`,
    facebook: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z"/></svg>`,
  };
  const links = Object.keys(icons).filter((k) => /^https?:\/\//.test(STORE[k] || ""));
  if (!links.length) return;
  document.querySelectorAll("[data-social]").forEach((box) => {
    box.innerHTML = links.map((k) =>
      `<a href="${Shop.esc(STORE[k])}" target="_blank" rel="noopener" aria-label="Duka Bora on ${k[0].toUpperCase() + k.slice(1)}">${icons[k]}</a>`).join("");
    box.hidden = false;
  });
})();
