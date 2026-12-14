/* Product page — product?id=<product id>, filled from PRODUCTS (js/products.js) */
(() => {
  "use strict";

  const { $, fmt, esc, findProduct, setError, validate, createOrder, sendOrder } = Shop;

  const id = new URLSearchParams(location.search).get("id") || "";
  const p = findProduct(id);
  if (!p) {
    $("main").innerHTML = `
      <section class="wrap faq">
        <h2>Product not found</h2>
        <p class="muted" style="text-align:center">No product in js/products.js has the id "${esc(id)}".</p>
        <p style="text-align:center"><a href="./" class="btn">${T("Back to shop")}</a></p>
      </section>`;
    $("#sticky").remove();
    return;
  }

  // The real photos (taken in stock) also go in the top gallery, after the product photos
  const images = [...(p.images?.length ? p.images : [p.image]), ...(p.realPhotos || [])];
  // squarePhotos: true shows the top photos whole (square box, nothing cut off)
  if (p.squarePhotos) document.body.classList.add("gallery-square");
  // El Salvador (user, 26 Nov 2026): on every product, the Clearzal reference's green pill button
  // "¡PIDE AHORA Y PAGA AL RECIBIR! 🚛" with a black border, that shakes and always stays at the
  // bottom of the screen (css/clear.css, body.cod-green). A product's own buyText / buyNote win.
  const codGreen = COUNTRY.id === "sv";
  const buyText = p.buyText || (codGreen ? "¡PIDE AHORA Y PAGA AL RECIBIR! 🚛" : "");
  const buyNote = p.buyNote || (codGreen ? "🔒 Pago Seguro · 🚚 Envío Gratis" : "");
  if (codGreen) document.body.classList.add("cod-green");
  if (buyNote) $("#submitBtn").insertAdjacentHTML("afterend", `<p class="ck-note">${esc(T(buyNote))}</p>`);
  // ticker: dark moving announcement bar on top of the page, any layout (css/clear.css)
  if (p.ticker?.length) { const row = p.ticker.map((w) => `<span>${esc(T(w))}<i aria-hidden="true">✦</i></span>`).join(""); document.body.insertAdjacentHTML("afterbegin", `
      <div class="ck-ticker" role="region" aria-label="Anuncios"><div class="ck-ticker__track"><div>${row}</div><div aria-hidden="true">${row}</div></div></div>`); }
  // photoBadge: small pill on the top photo, any layout (e.g. "💵 Pagas al recibir · Envío gratis")
  if (p.photoBadge) $(".gallery__stage")?.insertAdjacentHTML("beforeend", `<span class="ur-badge">${esc(T(p.photoBadge))}</span>`);
  // blackFriday: { eyebrow, text } — any layout: black and gold banner above the name, "BLACK FRIDAY"
  // ribbon on the photo, black bar on top (css/glam.css, body.gl-bf). Delete it in products.js to remove.
  if (p.blackFriday) {
    document.body.classList.add("gl-bf");
    $("#pName").insertAdjacentHTML("beforebegin", `<div class="gl-bf__banner"><small>${esc(T(p.blackFriday.eyebrow || ""))}</small><strong>BLACK <em>FRIDAY</em></strong><span>${esc(T(p.blackFriday.text))}</span></div>`);
  }
  const unitFull = p.oldPrice || p.price; // price per item before any discount
  // Bundle offers: [{ qty, price, tag? }]. Without them there is a single "1 piece" offer.
  const offers = p.offers?.length ? p.offers : [{ qty: 1, price: p.price }];
  let offerIndex = 0;
  const offer = () => offers[offerIndex];
  const join = (parts) => (Array.isArray(parts) ? parts.join(" ") : parts || "");

  /* ---------- Product info ---------- */
  document.title = `${p.name} · ${STORE.name}`;
  const canon = document.querySelector('link[rel="canonical"]');
  if (canon) canon.href = `https://dukaabora.store/${COUNTRY.id}/${p.id}`;

  // Product data for Google (JSON-LD). Stars ONLY from real reviews (customerReviews),
  // never from the placeholder "rating" field (reviews: 0): Google penalises made-up ratings.
  const realReviews = (p.customerReviews || []).filter((r) => r.stars);
  const stars = realReviews.length
    ? { aggregateRating: { "@type": "AggregateRating",
        ratingValue: (realReviews.reduce((s, r) => s + r.stars, 0) / realReviews.length).toFixed(1),
        reviewCount: realReviews.length, bestRating: 5 } }
    : {};
  const ld = document.createElement("script");
  ld.type = "application/ld+json";
  ld.textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description || "",
    image: p.image ? `https://dukaabora.store/${p.image}` : undefined,
    sku: p.sku || p.id,
    brand: { "@type": "Brand", name: STORE.name },
    offers: {
      "@type": "Offer",
      priceCurrency: COUNTRY.currencyCode,
      price: String(p.price),
      availability: "https://schema.org/InStock",
      url: `https://dukaabora.store/${COUNTRY.id}/${p.id}`,
    },
    ...stars,
  });
  document.head.appendChild(ld);

  // Load the first photo early (faster first screen)
  if (images[0] && !/\.mp4$/i.test(images[0])) {
    const pre = document.createElement("link");
    pre.rel = "preload"; pre.as = "image"; pre.href = images[0];
    document.head.appendChild(pre);
  }

  // Description shown by Google under the link
  let metaDesc = document.querySelector('meta[name="description"]');
  if (!metaDesc) { metaDesc = document.createElement("meta"); metaDesc.name = "description"; document.head.appendChild(metaDesc); }
  metaDesc.content = `${p.name} · ${fmt(p.price)} · ${T("Free delivery")} · ${T("Pay on delivery")} · ${STORE.name}`;

  $("#crumbName").textContent = p.name;
  $("#pName").textContent = p.name;
  $("#pCat").textContent = `${p.category ? `${T(p.category)} · ` : ""}${STORE.name}`;
  // Short text under the title, from the product's "description"
  if (p.description) {
    $("#pDesc").textContent = T(p.description);
    $("#pDesc").hidden = false;
  }
  // Extra badges for this product only, e.g. "🎁 Gift box included"
  (p.perks || []).forEach((text) => {
    $(".buy__perks").insertAdjacentHTML("beforeend", `<li data-own>${esc(T(text))}</li>`);
  });

  // Delivery timeline with real dates, for products with "timeline": [ship days, delivery from, delivery to]
  // e.g. [1, 1, 3]: ordered today → on its way tomorrow → delivered between day +1 and +3
  if (p.timeline) {
    const [ship, from, to] = p.timeline;
    const loc = { sw: "sw-TZ", es: "es-SV" }[LANG] || "en-GB";
    const d = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString(loc, { day: "numeric", month: "short" });
    $(".buy__perks").insertAdjacentHTML("afterend", `
      <ol class="eta">
        <li><span>🛒</span><strong>${T("Ordered")}</strong><small>${d(0)}</small></li>
        <li><span>🚚</span><strong>${T("On its way")}</strong><small>${d(ship)}</small></li>
        <li><span>📦</span><strong>${T("Delivered")}</strong><small>${d(from)} – ${d(to)}</small></li>
      </ol>`);
  }

  /* ---------- Gallery ---------- */
  let current = 0;
  function showImage(i) {
    current = (i + images.length) % images.length; // the arrows loop from the last photo to the first
    i = current;
    $("#galleryMain").classList.remove("is-empty");
    // An .mp4 in "images" plays as a silent looping video (its .jpg is shown while it loads)
    $("#galleryMain").innerHTML = /\.mp4$/i.test(images[i])
      ? `<video src="${esc(images[i])}" poster="${esc(images[i].replace(/\.mp4$/i, ".jpg"))}" autoplay muted loop playsinline preload="metadata"></video>`
      : `<img src="${esc(images[i])}" alt="${esc(p.name)}" fetchpriority="high"
      onerror="this.parentElement.classList.add('is-empty'); this.parentElement.textContent = '${esc(p.icon || "")}';" />`;
    document.querySelectorAll(".thumb").forEach((t) => t.classList.toggle("is-active", Number(t.dataset.img) === i));
    $("#galleryCount").textContent = `${i + 1} / ${images.length}`;
  }
  if (images.length > 1) {
    // A thumbnail whose photo is missing is removed; a single remaining thumbnail is hidden too.
    $("#galleryThumbs").innerHTML = images.map((src, i) => `
      <button type="button" class="thumb" data-img="${i}" aria-label="${T("Photo {n}", { n: i + 1 })}">
        <img src="${esc(src)}" alt="" onerror="const box = this.closest('.gallery__thumbs'); this.parentElement.remove(); if (box.children.length < 2) box.innerHTML = '';" />
      </button>`).join("");
    // ‹ › arrows on the big photo, and swipe left / right on phones
    $("#galleryPrev").hidden = $("#galleryNext").hidden = $("#galleryCount").hidden = false;
    $("#galleryPrev").addEventListener("click", () => showImage(current - 1));
    $("#galleryNext").addEventListener("click", () => showImage(current + 1));
    let startX = null;
    $("#galleryMain").addEventListener("touchstart", (e) => { startX = e.touches[0].clientX; }, { passive: true });
    $("#galleryMain").addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - startX;
      if (startX !== null && Math.abs(dx) > 40) showImage(current + (dx < 0 ? 1 : -1));
      startX = null;
    });
  }
  showImage(0);

  /* ---------- Photos with their explanation ---------- */
  // From the product's "sections"; without them, one section with the second photo and the description.
  const L = p.landing || {};
  const sections = p.sections?.length ? p.sections : [{
    image: images[1] || p.image,
    title: join(L.showcaseTitle) || p.name,
    text: L.showcaseText || p.description,
    list: L.showcaseList,
  }];
  // A section without "image" is shown as text only. Swahili texts: js/i18n.js
  // An .mp4 "image" plays as a silent looping video (much lighter than a GIF);
  // the .jpg with the same name is shown while it loads.
  const media = (s) => /\.mp4$/i.test(s.image)
    ? `<video src="${esc(s.image)}" poster="${esc(s.image.replace(/\.mp4$/i, ".jpg"))}" muted loop playsinline preload="none" data-lazy aria-label="${esc(T(s.title))}"></video>`
    : `<img src="${esc(s.image)}" alt="${esc(T(s.title))}" loading="lazy" onerror="this.remove()" />`;
  if (p.layout === "simple") {
    // layout: "simple" — like the big COD shops: 3 trust icons under the title, the order form
    // straight after, then big photos one under the other, each with a short "Title: text" line.
    document.body.classList.add("layout-simple");
    $("#pDesc").insertAdjacentHTML("afterend", `
      <ul class="trust3">
        <li><span>⭐</span>${T("Quality checked")}</li>
        <li><span>🔄</span>${T("30-day replacement")}</li>
        <li><span>🚚</span>${T("Free delivery")}</li>
      </ul>`);
    $("#story").innerHTML = `
      <section class="wrap simple-story">
        <p class="simple-story__intro">${T("100% free delivery")}<br>${T("Pay on delivery and quality guarantee")}</p>
        ${sections.map((s) => `
          <figure>
            ${s.image ? media(s) : ""}
            <figcaption>${s.title ? `<strong>${esc(T(s.title))}:</strong> ` : ""}${esc(T(s.text || ""))}</figcaption>
          </figure>`).join("")}
        <a href="#order" class="btn btn--big">${T("Order now · Pay on delivery")}</a>
      </section>`;
  } else {
    $("#story").innerHTML = sections.map((s) => `
      <section class="wrap about${s.image ? "" : " about--text"}">
        ${s.image ? `<div class="about__media">${media(s)}</div>` : ""}
        <div class="about__text">
          <h2>${esc(T(s.title))}</h2>
          <p>${esc(T(s.text))}</p>
          ${s.list?.length ? `<ul class="checks">${s.list.map((li) => `<li>${esc(T(li))}</li>`).join("")}</ul>` : ""}
          <a href="#order" class="btn">${T("Order now · Pay on delivery")}</a>
        </div>
      </section>`).join("");
  }

  /* ---------- Real photos of the product (taken in stock) ---------- */
  if (p.realPhotos?.length) {
    $("#realGrid").innerHTML = p.realPhotos.map((src) =>
      `<img src="${esc(src)}" alt="${esc(p.name)}" loading="lazy" onerror="this.remove()" />`).join("");
    // realText: another sentence under the title (the default one says "taken in our stock")
    if (p.realText) $("#real .muted").textContent = T(p.realText);
    $("#real").hidden = false;
  }

  /* ---------- Extra landing blocks (optional, from products.js) ----------
     problem / solution: { title, text }   → two cards before the photos
     benefits: [{ icon, title, text }]     → icon grid before the photos
     steps: [{ title, text }]              → "How to use it" after the photos
     specs: { "Label": "value" }           → table after the photos
     faq: [{ q, a }]                       → added on top of the questions
     headline: "Big title"                  → banner before everything else
     inBox: ["…"]                           → "What's in the box" after the photos
     warning: "…"                           → ⚠️ "Important" box after the photos */
  if (p.layout === "ritual") {
    // layout: "ritual" — feature cards before the offers, timeline in a card, open "about" panel and
    // accordions, lavender band with big graphics, comparison table, FAQ, numbered cards.
    document.body.classList.add("layout-ritual");
    const E = (s) => esc(T(s));
    if (p.eyebrow) $("#pCat").textContent = T(p.eyebrow);
    $("#pDesc").hidden = true;
    $("#order").insertAdjacentHTML("beforebegin", `
      <ul class="rt-features">${(p.features || []).map((f) => `
        <li><span>${E(f.mark)}</span><strong>${E(f.title)}</strong><small>${E(f.text)}</small></li>`).join("")}
      </ul>`);
    const below = document.createElement("div");
    below.className = "buy__after";
    [".buy__check", ".buy__perks", ".eta"].forEach((s) => { const el = $(s); if (el) below.appendChild(el); });
    $("#order").after(below);
    const panel = (title, body, open) => `<details class="rt-acc"${open ? " open" : ""}><summary>${E(title)}</summary>${body}</details>`;
    const a = p.about || {}, b = p.band, c = p.compare;
    $("#story").innerHTML = `
      <section class="wrap rt-info">
        ${panel(a.title, `
          <p><strong>${E(a.lead)}</strong></p><p>${E(a.text)}</p>
          <h3>${E("Por qué te va a gustar")}</h3>
          <ul>${(p.why || []).map((w) => `<li><strong>${E(w.title)}:</strong> ${E(w.text)}</li>`).join("")}</ul>
          <h3>${E("Información importante")}</h3><p>${E(p.warning)}</p>`, true)}
        ${(p.accordions || []).map((x) => panel(x.title, `<p>${E(x.text)}</p>`)).join("")}
      </section>
      ${b ? `<section class="rt-band"><div class="wrap">
        <p class="rt-eye">${E(b.eyebrow)}</p><h2>${E(b.title)}</h2><p class="rt-sub">${E(b.text)}</p>
        ${b.images.map((src) => `<img src="${esc(src)}" alt="${esc(p.name)}" loading="lazy" onerror="this.remove()" />`).join("")}
      </div></section>` : ""}
      ${p.video ? `<section class="wrap rt-video"><h2>${E(p.video.title)}</h2>
        <video src="${esc(p.video.src)}" poster="${esc(p.video.src.replace(/\.mp4$/i, ".jpg"))}" muted loop playsinline preload="none" data-lazy aria-label="${E(p.video.title)}"></video>
      </section>` : ""}
      ${c ? `<section class="wrap rt-compare">
        <p class="rt-eye">${E(c.eyebrow)}</p><h2>${E(c.title)}</h2>
        <table><thead><tr>${c.head.map((h) => `<th>${E(h)}</th>`).join("")}</tr></thead>
        <tbody>${c.rows.map(([k, v]) => `<tr><td>${E(k)}</td><td class="rt-yes">✓</td><td>${E(v)}</td></tr>`).join("")}</tbody></table>
      </section>` : ""}`;
    if (p.cards) $("#faq").insertAdjacentHTML("afterend", `
      <section class="rt-band rt-cards"><div class="wrap">
        <p class="rt-eye">${E(p.cards.eyebrow)}</p><h2>${E(p.cards.title)}</h2><p class="rt-sub">${E(p.cards.text)}</p>
        ${p.cards.items.map((x, i) => `<article><small>0${i + 1}</small><h3>${E(x.title)}</h3><p>${E(x.text)}</p></article>`).join("")}
      </div></section>`);
  } else if (p.layout === "glam") {
    // layout: "glam" — pink and dark blocks like the user's creatine reference page: customer videos,
    // big stat, "tap a card" watch, how it works, myths to flip, nutrition table, 60-day route with a
    // 1 / 2 jar switch, feature cards around a round video, "is it for me?" cards, safe purchase.
    document.body.classList.add("layout-glam");
    const E = (s) => esc(T(s));
    const two = (t) => `${E(t[0])} <em>${E(t[1])}</em>`; // title with its pink part
    const eye = (s, dark) => `<p class="gl-eye${dark ? " gl-eye--dark" : ""}">${E(s)}</p>`;
    const vid = (src, cls = "") => `<video class="${cls}" src="${esc(src)}" poster="${esc(src.replace(/\.mp4$/i, ".jpg"))}" muted loop playsinline preload="none"></video>`;
    if (p.promo) $("#pName").insertAdjacentHTML("beforebegin", `<p class="gl-promo">🎉 ${E(p.promo)}</p>`);
    const below = document.createElement("div");
    below.className = "buy__after";
    ["#pDesc", ".buy__hot", ".buy__check", ".buy__perks", ".eta"].forEach((s) => { const el = $(s); if (el) below.appendChild(el); });
    $("#order").after(below);
    $("#pDesc").hidden = true;
    $("#pName").insertAdjacentHTML("afterend", `<p class="gl-sub">${E(p.description)}</p>`);

    const s = p.stat, pa = p.pains, h = p.how, m = p.myths, n = p.nutrition, r = p.route, sp = p.special, ide = p.ideal, sf = p.safe;
    const parts = [];
    if (p.videos?.length) parts.push(`
      <section class="gl-videos">
        ${p.videosTitle ? `<div class="wrap">${eye(p.videosTitle[0])}<h2 class="gl-title gl-title--plain">${E(p.videosTitle[1])} <em class="gl-script">${E(p.videosTitle[2])}</em></h2><p class="gl-text">${E(p.videosTitle[3])}</p></div>` : ""}
        <div class="gl-videos__row">${p.videos.map((v) => `
        <figure>${vid(v)}<button type="button" class="gl-sound" aria-label="${E("Sonido")}">🔇</button></figure>`).join("")}
      </div></section>`);
    // Real customer reviews only (customerReviews in products.js): name, place, text, optional
    // screenshot of their message. No reviews = no block.
    if (p.customerReviews?.length) parts.push(`
      <section class="gl-light"><div class="wrap gl-reviews">
        ${eye("Opiniones de clientas")}<h2 class="gl-title gl-title--plain">${E("Lo que dicen")} <em class="gl-script">${E("nuestras clientas")}</em></h2>
        <div class="gl-reviews__grid">${p.customerReviews.map((x) => `
          <article>
            ${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy" onerror="this.remove()" />` : ""}
            <span class="gl-stars" aria-label="${x.stars || 5}/5">${"★".repeat(x.stars || 5)}${"☆".repeat(5 - (x.stars || 5))}</span>
            ${x.text ? `<p>“${E(x.text)}”</p>` : ""}
            <strong>${E(x.name)}${x.place ? ` · <small>${E(x.place)}</small>` : ""}</strong>
            <small class="gl-verified">✓ ${E("Compra verificada")}</small>
          </article>`).join("")}
        </div>
      </div></section>`);
    if (s) parts.push(`
      <section class="gl-dark"><div class="wrap gl-stat">
        ${eye(s.eyebrow, true)}
        <p class="gl-stat__big"><small>${E(s.before)}</small><b>${E(s.value)}<sup>${E(s.unit)}</sup></b><small class="is-strong">${E(s.after)}</small></p>
        <h2>${E(s.text).replace(E(s.highlight), `<u>${E(s.highlight)}</u>`)}</h2>
        <div class="gl-vs">
          ${[s.him, s.her].map((x) => `<figure${x.badge ? ' class="is-her"' : ""}><div><img src="${esc(x.image)}" alt="" loading="lazy" />${x.badge ? `<span>${E(x.badge)}<small>${E("de reservas")}</small></span>` : ""}</div>
            <figcaption><strong>${E(x.label)}</strong><small>${E(x.note)}</small></figcaption></figure>`).join("")}
        </div>
        ${s.lines.map((l, i) => `<p class="gl-line${i ? " is-pink" : ""}">${E(l)}</p>`).join("")}
        <p class="gl-source">${E(s.source)}</p>
      </div></section>`);
    if (pa) parts.push(`
      <section class="gl-light"><div class="wrap gl-pains">
        ${eye(pa.eyebrow)}<h2 class="gl-title">${two(pa.title)}</h2><p class="gl-text">${E(pa.text)}</p>
        <div class="gl-watch" aria-live="polite"><div class="gl-watch__screen">
          <span class="gl-watch__label" id="glWLabel"></span><span class="gl-watch__time">6:45</span>
          <div class="gl-watch__ring"><b id="glWValue"></b><small id="glWSmall"></small></div>
          <p id="glWCaption"></p>
        </div></div>
        <div class="gl-cards">${pa.items.map((x, i) => `
          <button type="button" class="gl-card${i === 1 ? " is-on" : ""}" data-pain="${i}"><small>0${i + 1}</small><span>${esc(x.icon)}</span><strong>${E(x.title)}</strong></button>`).join("")}
        </div>
        <p class="gl-strike">✕ <s>${E(pa.strike)}</s></p>
        <h2 class="gl-title gl-title--dark">${two(pa.answer)}</h2>
        <div class="gl-battery" aria-hidden="true"><i></i></div>
        <a href="#glHow" class="btn gl-btn">${E(pa.button)} ↓</a>
      </div></section>`);
    if (h) parts.push(`
      <section class="gl-dark" id="glHow"><div class="wrap gl-how">
        ${eye(h.eyebrow, true)}<h2 class="gl-title gl-title--white">${two(h.title)}</h2><p class="gl-text">${E(h.text)}</p>
        <ol>${h.steps.map((x) => `<li><span class="gl-how__icon">${esc(x.icon)}</span><div><strong>${E(x.title)}</strong><p>${E(x.text)}</p><small>${E(x.tag)}</small></div></li>`).join("")}</ol>
        <p class="gl-formula">${h.formula.map((x, i) => `<span${i === h.formula.length - 1 ? ' class="is-pink"' : ""}>${E(x)}</span>`).join(`<b>+</b>`).replace(/<b>\+<\/b>(?=<span class="is-pink")/, "<b>=</b>")}</p>
        <p class="gl-note">${E(h.note)}</p>
      </div></section>`);
    if (m) parts.push(`
      <section class="gl-light"><div class="wrap gl-myths">
        ${eye(m.eyebrow)}<h2 class="gl-title gl-title--plain">${E(m.title[0])} <em class="gl-script">${E(m.title[1])}</em></h2><p class="gl-text">${E(m.text)}</p>
        <p class="gl-count"><span id="glHearts">${"♡".repeat(m.items.length)}</span> <b id="glDone">0</b>/${m.items.length} ${E("mitos desmentidos")}</p>
        ${m.items.map((x, i) => `
          <button type="button" class="gl-myth" data-myth="${i}">
            <span class="gl-myth__x">✕</span>
            <span class="gl-myth__body"><small>${E("Mito")} 0${i + 1}</small><strong>${E(x.myth)}</strong>
              <span class="gl-myth__truth"><b>${E("Realidad")}:</b> ${E(x.truth)}</span></span>
          </button>`).join("")}
        <button type="button" class="gl-ghost" id="glAllMyths">${E(m.button)}</button>
      </div></section>`);
    if (n) parts.push(`
      <section class="wrap gl-nutri">
        ${eye(n.eyebrow)}<h2 class="gl-title gl-title--plain">${E(n.title)}</h2>
        <div class="gl-label"><h3>${E(n.head)}</h3><p>${E(n.serving)}</p>
          <div class="gl-label__head"><span>${E("Contenido")}</span><span>${E("Por porción")}</span></div>
          ${n.rows.map(([a, b]) => `<div class="gl-label__row"><i></i><strong>${E(a)}</strong><small>${E(b)}</small></div>`).join("")}
          <div class="gl-label__foot"><span>${E(n.sugar[0])}</span><strong>${E(n.sugar[1])}</strong></div>
        </div>
        <div class="gl-chips">${n.chips.map(([i, t]) => `<span><b>${esc(i)}</b>${E(t)}</span>`).join("")}</div>
        ${n.gift ? `<p class="gl-gift">🎁 ${E(n.gift)}</p>` : ""}
      </section>`);
    if (r) parts.push(`
      <section class="gl-dark"><div class="wrap gl-route">
        ${eye(r.eyebrow, true)}<h2 class="gl-title gl-title--white">${two(r.title)}</h2><p class="gl-text">${E(r.text)}</p>
        <div class="gl-switch" role="group"><button type="button" data-jars="1">${E("Con 1 tarro")}</button><button type="button" data-jars="2" class="is-on">${E("Con 2 tarros")}</button></div>
        <div class="gl-weeks" id="glWeeks">
          <div class="gl-weeks__days"><span>${E("Día 1")}</span><span>${E("Día 30")}</span><span>${E("Día 60")}</span></div>
          <div class="gl-weeks__row">${Array.from({ length: 8 }, (_, i) => `<span class="${i < 4 ? "is-1" : "is-2"}">S${i + 1}</span>`).join("")}</div>
          <div class="gl-weeks__jars"><span class="is-1">🫙 ${E("Tarro 1")}</span><span class="is-2" data-on="🫙 ${E("Tarro 2")}" data-off="🔒 ${E("Sin tarro 2")}">🫙 ${E("Tarro 2")}</span></div>
        </div>
        <ol class="gl-phases">${r.phases.map((x, i) => `<li data-phase="${i}"><span>${esc(x.icon)}</span><div><small>📅 ${E(x.weeks)}</small><strong>${E(x.text)}</strong>${i ? `<i class="gl-cut">${i === 1 ? `⚠️ ${E("Se corta")}` : `🔒 ${E("No llegas")}`}</i>` : ""}</div></li>`).join("")}</ol>
        <blockquote class="gl-quote">🫙🫙 <span>${E(r.quote)}<small>${E(r.quoteSmall)}</small></span></blockquote>
        <p class="gl-note">${E(r.note)}</p>
      </div></section>`);
    if (sp) parts.push(`
      <section class="wrap gl-special">
        ${eye(sp.eyebrow)}<h2 class="gl-title gl-title--plain">${E(sp.title[0])} <em class="gl-script">${E(sp.title[1])}</em></h2>
        <div class="gl-orbit">${vid(sp.video)}${sp.badge ? `<span class="gl-orbit__badge"><small>${E(sp.badge[0])}</small>${E(sp.badge[1])}</span>` : ""}<span class="gl-orbit__tag">${E(sp.tag)}</span></div>
        <div class="gl-feats">${sp.items.map(([i, t, x]) => `<article><span>${esc(i)}</span><strong>${E(t)}</strong><p>${E(x)}</p></article>`).join("")}</div>
        <p class="gl-note gl-note--dark">${E(sp.note)}</p>
      </section>`);
    if (ide) parts.push(`
      <section class="wrap gl-ideal">
        ${eye(ide.eyebrow)}<h2 class="gl-title gl-title--plain">${E(ide.title[0])} <em class="gl-script">${E(ide.title[1])}</em></h2><p class="gl-text">${E(ide.text)}</p>
        <div class="gl-ideal__grid">${ide.items.map(([i, t, x]) => `
          <button type="button" class="gl-ideal__card"><span class="gl-ideal__icon">${esc(i)}</span><em>${E(ide.chosen)}</em><strong>${E(t)}</strong><small>${E(x)}</small></button>`).join("")}
        </div>
        <p class="gl-note gl-note--dark">${E(ide.note)}</p>
      </section>`);
    if (sf) parts.push(`
      <section class="wrap gl-safe">
        ${eye(sf.eyebrow)}<h2 class="gl-title gl-title--plain">${E(sf.title[0])} <em>${E(sf.title[1])}</em></h2>
        <div class="gl-safe__grid">${sf.items.map(([i, t, x]) => `<div><span>${esc(i)}</span><strong>${E(t)}</strong><small>${E(x)}</small></div>`).join("")}</div>
        <h3>${E(sf.stepsTitle)}</h3>
        <ol>${sf.steps.map((x) => `<li>${E(x)}</li>`).join("")}</ol>
      </section>`);
    if (p.warning) parts.push(`<section class="wrap warn gl-warn"><strong>⚠️ ${T("Important")}</strong><p>${E(p.warning)}</p></section>`);
    $("#story").innerHTML = parts.join("");
    if (p.finalCta) $("#faq").insertAdjacentHTML("afterend", `
      <section class="wrap gl-final"><a href="#order" class="gl-final__box">
        <span>${E(p.finalCta[0])}</span><strong>${E(p.finalCta[1])}</strong><small>${E(p.finalCta[2])}</small>
        <b class="btn btn--big">${T("Order now · {price}", { price: fmt(offers[offers.length - 1].price) })}</b>
      </a></section>`);

    // Videos: load and play only when on screen (they are heavy); 🔇 button = sound on / off
    const vids = document.querySelectorAll("#story video");
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((ens) => ens.forEach((en) => {
        if (en.isIntersecting) en.target.play().catch(() => {}); else en.target.pause();
      }), { threshold: .35 });
      vids.forEach((v) => io.observe(v));
    } else vids.forEach((v) => { v.preload = "metadata"; v.autoplay = true; });
    document.querySelectorAll(".gl-sound").forEach((b) => b.addEventListener("click", () => {
      const v = b.previousElementSibling;
      const on = v.muted;
      vids.forEach((x) => { x.muted = true; });
      document.querySelectorAll(".gl-sound").forEach((x) => { x.textContent = "🔇"; });
      v.muted = !on;
      b.textContent = on ? "🔊" : "🔇";
      if (on) v.play().catch(() => {});
    }));
    // Watch: the card tapped shows its number
    const showPain = (i) => {
      const x = pa.items[i];
      $("#glWLabel").textContent = T(x.label);
      $("#glWValue").textContent = T(x.value);
      $("#glWSmall").textContent = x.small ? T(x.small) : "";
      $("#glWCaption").textContent = T(x.caption);
      document.querySelectorAll(".gl-card").forEach((c) => c.classList.toggle("is-on", Number(c.dataset.pain) === i));
    };
    if (pa) {
      showPain(1);
      document.querySelectorAll(".gl-card").forEach((c) => c.addEventListener("click", () => showPain(Number(c.dataset.pain))));
    }
    // Myths: tap = the truth, the hearts fill up
    const flip = (b) => {
      b.classList.add("is-open");
      const done = document.querySelectorAll(".gl-myth.is-open").length;
      $("#glDone").textContent = done;
      $("#glHearts").textContent = "♥".repeat(done) + "♡".repeat(m.items.length - done);
    };
    document.querySelectorAll(".gl-myth").forEach((b) => b.addEventListener("click", () => flip(b)));
    $("#glAllMyths")?.addEventListener("click", () => document.querySelectorAll(".gl-myth").forEach(flip));
    // Route: 1 jar = weeks 5-8 cut off
    document.querySelectorAll("[data-jars]").forEach((b) => b.addEventListener("click", () => {
      const one = b.dataset.jars === "1";
      document.querySelectorAll("[data-jars]").forEach((x) => x.classList.toggle("is-on", x === b));
      $("#glWeeks").classList.toggle("is-one", one);
      document.querySelector(".gl-route").classList.toggle("is-one", one);
      const jar2 = document.querySelector(".gl-weeks__jars .is-2");
      jar2.textContent = one ? jar2.dataset.off : jar2.dataset.on;
    }));
    // "Is it for me?": tap to choose
    document.querySelectorAll(".gl-ideal__card").forEach((c) => c.addEventListener("click", () => c.classList.toggle("is-on")));
  } else if (["pro", "violet", "clear", "zen", "urban"].includes(p.layout)) {
    // layout: "pro" — navy and green blocks like the user's drain-claw reference page (css/pro.css):
    // dark name bar + green strip on top, then the page is a list of blocks ("blocks" in products.js),
    // each one typed by its key: img, h, p, anchor, ba, feats, cta, table, tiles, steps, dark, box,
    // gallery, lead, band, checks, pills, safe.
    // layout: "violet" — same blocks, purple and white like the user's black-seed-oil reference
    // page (css/violet.css): moving purple bands, centred titles, ✓ grid under the price.
    // layout: "clear" — like the user's Clearzal reference page (css/clear.css): dark moving
    // announcement bar on top (ticker), green pill button with a black border, then the ad images
    // one under the other with no gap and no text.
    // layout: "zen" — navy and gold like the user's pillow reference page (zensleeparg.com, css/zen.css):
    // ✓ list + feature cards under the price, trust row under the button, then the blocks below
    // (slider, cards, positions, spots, compare, arrive, promise, band).
    // layout: "urban" — white, black and blue (user, 14 Dec 2026; orange at first) like the user's sling-bag reference page (zolasphere.com,
    // css/urban.css): video, photo cards with a caption, ✓ lists, uses, specs, a dark "no risk" band.
    document.body.classList.add("layout-story", "layout-pro", `layout-${p.layout}`);
    const E = (s) => esc(T(s));
    const B = (s) => E(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"); // **bold** inside a text
    const below = document.createElement("div");
    below.className = "buy__after";
    ["#pDesc", ".buy__hot", ".buy__check", ".buy__perks", ".eta"].forEach((s) => { const el = $(s); if (el) below.appendChild(el); });
    $("#order").after(below);
    if (p.claim) $("main").insertAdjacentHTML("afterbegin", `
      <div class="pr-top"><strong>${E(p.shortName || p.name)}</strong><small>${E(p.claim)}</small></div>
      ${p.strip ? `<p class="pr-strip">${E(p.strip)}</p>` : ""}`);
    // ✓ points in 2 columns under the price (topChecks: [[icon, text]])
    if (p.topChecks) $("#pPrice").insertAdjacentHTML("afterend", `
      <ul class="pr-topchecks">${p.topChecks.map(([i, t]) => `<li><span>${esc(i)}</span>${E(t)}</li>`).join("")}</ul>`);
    // Small feature cards after the ✓ points (topChips: [[icon, text]]), a line under them (topNote)
    if (p.topChips) (document.querySelector(".pr-topchecks") || $("#pPrice")).insertAdjacentHTML("afterend", `
      <ul class="zn-chips">${p.topChips.map(([i, t]) => `<li><span>${esc(i)}</span>${E(t)}</li>`).join("")}</ul>
      ${p.topNote ? `<p class="zn-topnote">${E(p.topNote)}</p>` : ""}`);
    // Row of small trust icons under the order button (trustRow: [[icon, title, text]])
    if (p.trustRow) $("#orderForm").insertAdjacentHTML("afterend", `
      <ul class="zn-trust">${p.trustRow.map(([i, t, x]) => `<li><span>${esc(i)}</span><strong>${E(t)}</strong><small>${E(x)}</small></li>`).join("")}</ul>`);
    const pic = (src, alt = "") => /\.mp4$/i.test(src)
      ? `<video src="${esc(src)}" poster="${esc(src.replace(/\.mp4$/i, ".jpg"))}" muted loop playsinline preload="none" data-lazy></video>`
      : `<img src="${esc(src)}" alt="${E(alt)}" loading="lazy" onerror="this.remove()" />`;
    const cta = () => `<div class="pr-cta"><a href="#order" class="pr-btn">🛒 ${E(p.ctaText || "Lo quiero · Pago al recibir")}</a>${p.ctaNote ? `<small>${E(p.ctaNote)}</small>` : ""}</div>`;
    const block = (b) => {
      if (b.img) return `<figure class="pr-img">${pic(b.img, b.alt)}</figure>`;
      if (b.h) return `<h2 class="pr-h${b.big ? " pr-h--big" : ""}">${E(b.h)}</h2>`;
      if (b.p) return `<p class="pr-p">${B(b.p)}</p>`;
      if (b.cta) return cta();
      if (b.anchor) { const a = b.anchor; return `
        <div class="pr-anchor">
          <small>${E(a.them)}</small><s>${E(a.themPrice)}</s>
          <small>${E(a.us)}</small><b>${fmt(p.price)}</b>
          <p>${B(a.note)}</p>
        </div>`; }
      if (b.ba) { const x = b.ba; return `
        <div class="pr-ba">
          <p class="pr-ba__title">${E(x.title)}</p>
          ${x.video ? `<figure class="pr-img">${pic(x.video)}</figure>` : ""}
          <div class="pr-ba__row">
            ${[["before", x.before], ["after", x.after]].map(([k, v]) => `
              <figure class="pr-ba__${k}"><div>${pic(v.img, v.label)}</div><figcaption><strong>${E(v.label)}</strong><small>${E(v.text)}</small></figcaption></figure>`).join("")}
          </div>
        </div>`; }
      if (b.feats) return `<ul class="pr-feats">${b.feats.map(([i, t, x]) => `<li><span>${esc(i)}</span><div><strong>${E(t)}</strong><p>${B(x)}</p></div></li>`).join("")}</ul>`;
      if (b.table) { const t = b.table; return `
        <div class="pr-table">
          <div class="pr-table__head"><span>${E(t.head[0])}</span><span>${E(t.head[1])}</span></div>
          ${t.rows.map(([n, y]) => `<div><span>${B(n)}</span><span>${B(y)}</span></div>`).join("")}
        </div>`; }
      if (b.tiles) return `<div class="pr-tiles">${b.tiles.map(([t, x]) => `<div><strong>${E(t)}</strong><small>${E(x)}</small></div>`).join("")}</div>`;
      if (b.steps) return `<ol class="pr-steps">${b.steps.map((x, i) => `<li>${x.img ? `<figure>${pic(x.img)}</figure>` : ""}<p><b>0${i + 1}</b> ${E(x.text)}</p></li>`).join("")}</ol>`;
      if (b.dark) return `<div class="pr-dark"><h3>${E(b.dark.title)}</h3><ul>${b.dark.items.map(([k, v]) => `<li><b>${E(k)}:</b> ${B(v)}</li>`).join("")}</ul></div>`;
      if (b.box) return `<div class="pr-box"><strong>${E(b.box.title)}</strong><p>${E(b.box.text)}</p></div>`;
      if (b.gallery) return `<div class="pr-gallery">${b.gallery.map((src) => `<figure>${pic(src)}</figure>`).join("")}</div>`;
      // Centred title + text
      if (b.lead) return `<div class="pr-lead">${b.lead.eyebrow ? `<small>${E(b.lead.eyebrow)}</small>` : ""}<h2>${B(b.lead.h)}</h2>${b.lead.p ? `<p>${B(b.lead.p)}</p>` : ""}</div>`;
      // Full-width moving band of words (repeated so the loop has no gap)
      if (b.band) { const row = b.band.map((w) => `<span>${E(w)}</span>`).join(""); return `
        <div class="pr-band" aria-hidden="true"><div class="pr-band__track">${row.repeat(4)}</div></div>`; }
      if (b.checks) return `<ul class="pr-checks">${b.checks.map((x) => `<li>${B(x)}</li>`).join("")}</ul>`;
      if (b.pills) return `<ul class="pr-pills">${b.pills.map((x) => `<li>${E(x)}</li>`).join("")}</ul>`;
      if (b.safe) return `
        <div class="pr-safe">
          ${b.safe.eyebrow ? `<small>${E(b.safe.eyebrow)}</small>` : ""}<h2>${E(b.safe.title)}</h2>
          <div class="pr-safe__grid">${b.safe.items.map(([i, t, x]) => `<div><span>${esc(i)}</span><strong>${E(t)}</strong><p>${E(x)}</p></div>`).join("")}</div>
        </div>`;
      // ----- "urban" blocks (css/urban.css) -----
      // Video in a rounded card under a small eyebrow and a title, a button under it
      if (b.watch) { const x = b.watch; return `
        <div class="ur-watch">${x.eyebrow ? `<small>${E(x.eyebrow)}</small>` : ""}<h2>${B(x.h)}</h2>
          <figure class="ur-vid">${pic(x.src)}</figure>${x.cta ? `<a href="#order" class="ur-btn">${E(x.cta)}</a>` : ""}</div>`; }
      // Photo card with a dark caption pill on it
      if (b.card) return `<figure class="ur-card">${pic(b.card.img, b.card.tag)}${b.card.tag ? `<figcaption>${E(b.card.tag)}</figcaption>` : ""}</figure>`;
      // Uses: [[icon, title, text]] cards
      if (b.uses) return `<ul class="ur-uses">${b.uses.map(([i, t, x]) => `<li><span>${esc(i)}</span><strong>${E(t)}</strong><small>${E(x)}</small></li>`).join("")}</ul>`;
      // Specifications: [[name, value]]
      if (b.specs) return `<dl class="ur-specs">${b.specs.map(([k, v]) => `<div><dt>${E(k)}</dt><dd>${E(v)}</dd></div>`).join("")}</dl>`;
      // Small grey note
      if (b.note) return `<p class="ur-note">${E(b.note)}</p>`;
      // ----- "zen" blocks (css/zen.css) -----
      // Centred head used by the zen sections: gold pill, big title, grey text
      const head = (x, dark) => `<div class="zn-head${dark ? " is-dark" : ""}">${x.eyebrow ? `<small>${E(x.eyebrow)}</small>` : ""}<h2>${E(x.h)}</h2>${x.p ? `<p>${B(x.p)}</p>` : ""}</div>`;
      const btn = (t) => t ? `<a href="#order" class="zn-btn">${E(t)}</a>` : "";
      // Before / after photo with a bar to slide, then a table "before | after"
      if (b.slider) { const x = b.slider; return `
        <section class="zn-full zn-navy">${head(x, true)}
          <div class="zn-ba" style="--pos:50%">
            ${pic(x.after.img, x.after.label)}
            <div class="zn-ba__before">${pic(x.before.img, x.before.label)}</div>
            <span class="zn-ba__tag is-before">${E(x.before.label)}</span><span class="zn-ba__tag is-after">${E(x.after.label)}</span>
            <span class="zn-ba__bar" aria-hidden="true"><i>↔</i></span>
            <input type="range" min="0" max="100" value="50" aria-label="${E("Deslizá ↔")}" />
          </div>
          <div class="zn-ba__rows">${x.rows.map(([k, bad, good]) => `<div><b>${E(k)}</b><span class="is-bad">${E(bad)}</span><span class="is-good">${E(good)}</span></div>`).join("")}</div>
          ${btn(x.cta)}
        </section>`; }
      // Photo cards with a title and a line, 2 per row on phones, 3 on computers
      if (b.cards) { const x = b.cards; return `
        <section class="zn-sec">${head(x)}
          <div class="zn-cards">${x.items.map(([src, t, s]) => `<figure>${pic(src, t)}<figcaption><strong>${E(t)}</strong><small>${E(s)}</small></figcaption></figure>`).join("")}</div>
          ${x.pills ? `<ul class="zn-pills">${x.pills.map((t) => `<li>${E(t)}</li>`).join("")}</ul>` : ""}
        </section>`; }
      // Tabs: one photo + text per sleeping position
      if (b.positions) { const x = b.positions; return `
        <section class="zn-sec">${head(x)}
          <div class="zn-tabs" role="tablist">${x.items.map((it, i) => `<button type="button" role="tab" class="${i ? "" : "is-on"}" data-tab="${i}">${E(it.tab)}</button>`).join("")}</div>
          <div class="zn-pos">${x.items.map((it, i) => `
            <article class="${i ? "" : "is-on"}" data-pane="${i}">
              <figure>${pic(it.img, it.title)}</figure>
              <div><small>0${i + 1} · ${E("Posición")} ${i + 1}</small><h3>${E(it.title)}</h3><p>${E(it.text)}</p>
                <ul>${it.checks.map((c) => `<li>${E(c)}</li>`).join("")}</ul></div>
            </article>`).join("")}
          </div>
        </section>`; }
      // Product photo + buttons; each button shows its own photo and text in the panel
      if (b.spots) { const x = b.spots; return `
        <section class="zn-full zn-navy">${head(x, true)}
          <figure class="zn-spots__img">${pic(x.img)}</figure>
          <div class="zn-spots__btns">${x.items.map((it, i) => `<button type="button" class="${i ? "" : "is-on"}" data-spot="${i}">${E(it.label)}</button>`).join("")}</div>
          <div class="zn-spots__panel">${x.items.map((it, i) => `
            <article class="${i ? "" : "is-on"}" data-spotpane="${i}">${pic(it.img, it.title)}<div><small>${E(it.tag)}</small><h3>${E(it.title)}</h3><p>${E(it.text)}</p></div></article>`).join("")}
          </div>
        </section>`; }
      // Ours vs an ordinary one: ✓ / ✗ / ~ table
      if (b.compare) { const x = b.compare; const mark = (v) => v === true ? `<i class="is-yes">✓</i>` : v === "~" ? `<i class="is-mid">~</i>` : `<i class="is-no">✕</i>`; return `
        <section class="zn-sec">${head(x)}
          <div class="zn-cmp">
            <div class="zn-cmp__top"><span></span><figure class="is-ours">${pic(x.ours[0], x.ours[1])}<b>${E(x.ours[1])}</b></figure><figure>${pic(x.theirs[0], x.theirs[1])}<b>${E(x.theirs[1])}</b></figure></div>
            ${x.rows.map(([t, a, c]) => `<div><span>${E(t)}</span>${mark(a)}${mark(c)}</div>`).join("")}
          </div>
          ${x.note ? `<p class="zn-cmp__note">${B(x.note)}</p>` : ""}
        </section>`; }
      // Numbered delivery steps
      if (b.arrive) { const x = b.arrive; return `
        <section class="zn-sec">${head(x)}
          ${x.img ? `<figure class="zn-arrive__img">${pic(x.img)}</figure>` : ""}
          <ol class="zn-arrive">${x.steps.map(([t, s]) => `<li><strong>${E(t)}</strong><p>${E(s)}</p></li>`).join("")}</ol>
        </section>`; }
      // Last big banner: photo, round badge, title, text, button
      if (b.promise) { const x = b.promise; return `
        <section class="zn-full zn-promise">
          <figure>${pic(x.img)}</figure>
          <div><span class="zn-promise__badge"><b>${E(x.big)}</b><small>${E(x.small)}</small></span>
            <h2>${E(x.h)}</h2><p>${E(x.p)}</p>${btn(x.cta)}</div>
        </section>`; }
      return "";
    };
    // Real customer reviews only (customerReviews in products.js: name, place, text, stars, image).
    // None yet = no block.
    const reviews = p.customerReviews?.length ? `
      <h2 class="pr-h">${E("Opiniones de nuestros clientes")}</h2>
      <div class="pr-reviews">${p.customerReviews.map((x) => `
        <article>
          ${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy" onerror="this.remove()" />` : ""}
          <span class="pr-stars" aria-label="${x.stars || 5}/5">${"★".repeat(x.stars || 5)}${"☆".repeat(5 - (x.stars || 5))}</span>
          ${x.text ? `<p>“${E(x.text)}”</p>` : ""}
          <strong>${E(x.name)}${x.place ? ` · <small>${E(x.place)}</small>` : ""}</strong>
        </article>`).join("")}
      </div>` : "";
    $("#story").innerHTML = `<section class="wrap pr-story">${(p.blocks || []).map(block).join("")}${reviews}</section>`;
    // zen blocks: before/after bar, position tabs, feature buttons
    document.querySelectorAll(".zn-ba").forEach((ba) => ba.querySelector("input").addEventListener("input", (e) => ba.style.setProperty("--pos", `${e.target.value}%`)));
    const pick = (btns, panes, key, paneKey) => btns.forEach((x) => x.addEventListener("click", () => {
      btns.forEach((y) => y.classList.toggle("is-on", y === x));
      panes.forEach((y) => y.classList.toggle("is-on", y.dataset[paneKey] === x.dataset[key]));
    }));
    document.querySelectorAll(".zn-sec").forEach((s) => pick(s.querySelectorAll("[data-tab]"), s.querySelectorAll("[data-pane]"), "tab", "pane"));
    document.querySelectorAll(".zn-navy").forEach((s) => pick(s.querySelectorAll("[data-spot]"), s.querySelectorAll("[data-spotpane]"), "spot", "spotpane"));
    if (p.warning) $("#story .pr-story").insertAdjacentHTML("beforeend", `<div class="pr-warn"><strong>⚠️ ${T("Important")}</strong><p>${E(p.warning)}</p></div>`);
    if (p.box) $("#faq").insertAdjacentHTML("afterend", `
      <section class="wrap pr-end">${block({ box: p.box })}
        <a href="#order" class="pr-final">${E(p.finalText || "Lo quiero ahora")}</a>
        ${p.ctaNote ? `<small>${E(p.ctaNote)}</small>` : ""}
      </section>`);
  } else if (p.layout === "story") {
    // layout: "story" — one long centred column like the big COD landing pages: big uppercase
    // titles, text, full-width photos, ✓ lists, ⚠️ box, what's in the box. Same product fields.
    document.body.classList.add("layout-story");
    // The order form comes right after the price: description, "selling fast", perks and the
    // delivery timeline move under the form.
    const below = document.createElement("div");
    below.className = "buy__after";
    ["#pDesc", ".buy__hot", ".buy__check", ".buy__perks", ".eta"].forEach((s) => { const el = $(s); if (el) below.appendChild(el); });
    $("#order").after(below);
    const H = (s, cls = "") => `<h2 class="st-h${cls}">${esc(T(s))}</h2>`;
    const P = (s) => `<p>${esc(T(s))}</p>`;
    const list = (items) => `<ul class="st-list">${items.join("")}</ul>`;
    const parts = [];
    if (p.headline) parts.push(H(p.headline, " st-h--big"), p.subheadline ? `<p class="st-lead">${esc(T(p.subheadline))}</p>` : "");
    if (p.problem) parts.push(H(p.problem.title), P(p.problem.text));
    if (p.solution) parts.push(`<p><strong>${esc(T(p.solution.title))}.</strong> ${esc(T(p.solution.text))}</p>`);
    // Extra blocks slotted in after the 1st, 2nd, 3rd and 4th photo
    const extras = [
      p.benefits?.length ? H("Benefits") + list(p.benefits.map((x) => `<li><strong>${esc(T(x.title))}:</strong> ${esc(T(x.text))}</li>`)) : "",
      p.steps?.length ? H("How does it work?") + `<ol class="st-steps">${p.steps.map((x) => `<li><strong>${esc(T(x.title))}</strong> ${esc(T(x.text))}</li>`).join("")}</ol>` : "",
      p.warning ? `<div class="st-warn">${H("⚠️ Important ⚠️")}${P(p.warning)}</div>` : "",
      Object.keys(p.specs || {}).length ? H("Specifications") + `<dl class="st-specs">${Object.entries(p.specs).map(([k, v]) => `<div><dt>${esc(T(k))}</dt><dd>${esc(T(v))}</dd></div>`).join("")}</dl>` : "",
    ];
    sections.forEach((s, i) => {
      parts.push(s.image ? `<figure class="st-img">${media(s)}</figure>` : "", H(s.title), P(s.text || ""));
      if (s.list?.length) parts.push(list(s.list.map((x) => `<li>${esc(T(x))}</li>`)));
      if (extras[i]) { parts.push(extras[i]); extras[i] = ""; }
    });
    parts.push(...extras);
    if (p.inBox?.length) parts.push(H("What's in the box"), list(p.inBox.map((x) => `<li>${esc(T(x))}</li>`)));
    // Customer reviews (customerReviews in products.js: name, place, text, stars), above the last button
    if (p.customerReviews?.length) parts.push(H("Opiniones de nuestros clientes"), `<div class="st-reviews">${p.customerReviews.map((x) => `
      <article><span class="st-stars" aria-label="${x.stars || 5}/5">${"★".repeat(x.stars || 5)}${"☆".repeat(5 - (x.stars || 5))}</span>
        <p>“${esc(T(x.text))}”</p><strong>${esc(x.name)}${x.place ? ` · <small>${esc(T(x.place))}</small>` : ""}</strong></article>`).join("")}</div>`);
    $("#story").innerHTML = `
      <section class="wrap story">
        ${parts.join("")}
        <a href="#order" class="btn btn--big">${T("Order now · Pay on delivery")}</a>
      </section>`;
  } else {
    const before = [], after = [];
    if (p.headline) before.push(`
      <section class="wrap headline"><h2>${esc(T(p.headline))}</h2>${p.subheadline ? `<p>${esc(T(p.subheadline))}</p>` : ""}</section>`);
    if (p.problem && p.solution) before.push(`
      <section class="wrap ps">
        <div class="ps__card ps__card--problem"><p class="label">${T("The problem")}</p><h2>${esc(T(p.problem.title))}</h2><p>${esc(T(p.problem.text))}</p></div>
        <div class="ps__card ps__card--solution"><p class="label">${T("The solution")}</p><h2>${esc(T(p.solution.title))}</h2><p>${esc(T(p.solution.text))}</p>
          <a href="#order" class="btn btn--line">${T("Order now · Pay on delivery")}</a></div>
      </section>`);
    if (p.benefits?.length) before.push(`
      <section class="wrap benefits">
        <p class="label label--center">${T("Why you'll love it")}</p>
        <div class="benefits__grid">${p.benefits.map((b) => `
          <article><span class="benefits__icon" aria-hidden="true">${esc(b.icon || "✓")}</span><h3>${esc(T(b.title))}</h3><p>${esc(T(b.text))}</p></article>`).join("")}
        </div>
      </section>`);
    if (p.steps?.length) after.push(`
      <section class="wrap steps3">
        <p class="label label--center">${T("How it works")}</p>
        <h2>${T("Easy to use, in 3 steps")}</h2>
        <ol>${p.steps.map((s, i) => `<li><span>${i + 1}</span><h3>${esc(T(s.title))}</h3><p>${esc(T(s.text))}</p></li>`).join("")}</ol>
      </section>`);
    if (p.inBox?.length) after.push(`
      <section class="wrap inbox">
        <p class="label label--center">${T("What's in the box")}</p>
        <ul>${p.inBox.map((x) => `<li>✅ ${esc(T(x))}</li>`).join("")}</ul>
      </section>`);
    if (p.warning) after.push(`
      <section class="wrap warn"><strong>⚠️ ${T("Important")}</strong><p>${esc(T(p.warning))}</p></section>`);
    const specs = Object.entries(p.specs || {});
    if (specs.length) after.push(`
      <section class="wrap specs">
        <p class="label label--center">${T("Specifications")}</p>
        <dl>${specs.map(([k, v]) => `<div><dt>${esc(T(k))}</dt><dd>${esc(T(v))}</dd></div>`).join("")}</dl>
      </section>`);
    $("#story").insertAdjacentHTML("beforebegin", before.join(""));
    $("#real").insertAdjacentHTML("afterend", after.join(""));
  }
  if (p.faq?.length) {
    $("#faq h2").insertAdjacentHTML("afterend", p.faq.map((f) =>
      `<details><summary>${esc(T(f.q))}</summary><p>${esc(T(f.a))}</p></details>`).join(""));
  }

  /* ---------- Form first (user, 3 Dec 2026), every country and layout ---------- */
  // Small photo, name and price, then the order form straight away: everything else that sat
  // between the price and the form (text, ✓ points, cards, perks, timeline) moves under the form.
  {
    let below = $(".buy__after");
    if (!below) { below = document.createElement("div"); below.className = "buy__after"; $("#order").after(below); }
    const before = [...below.children];
    ["#pDesc", ".gl-sub", ".trust3", ".rt-features", ".pr-topchecks", ".zn-chips", ".zn-topnote", ".buy__hot", ".buy__check", ".buy__perks", ".eta"]
      .forEach((s) => { const el = $(s); if (el && !below.contains(el)) below.insertBefore(el, before[0] || null); });
  }

  /* ---------- Offers ---------- */
  // Small product photos, one per piece (max 3), shown in each offer
  const thumbs = (qty) => `<span class="offer__pics">${
    Array.from({ length: Math.min(qty, 3) }, () => `<img src="${esc(p.image)}" alt="" />`).join("")}</span>`;

  function renderOffers() {
    $("#offers").innerHTML = offers.map((o, i) => {
      const save = unitFull * o.qty - o.price;
      const note = o.qty > 1
        ? `${save > 0 ? `<span>${T("Save {amount}", { amount: fmt(save) })}</span><br>` : ""}<span>${T("{price} each", { price: fmt(Number.isInteger(o.price) ? Math.round(o.price / o.qty) : o.price / o.qty) })}</span>`
        : T("Perfect for you");
      return `
      <label class="offer ${i === offerIndex ? "is-active" : ""}">
        <input type="radio" name="offer" value="${i}" ${i === offerIndex ? "checked" : ""} />
        <span class="offer__dot"></span>
        ${thumbs(o.qty)}
        <span class="offer__main">
          <strong>${esc(o.label ? T(o.label) : T(o.qty > 1 ? "{n} pieces" : "{n} piece", { n: o.qty }))}</strong>
          <small${save > 0 ? ' class="is-save"' : ""}>${note}</small>
        </span>
        <span class="offer__price">${fmt(o.price)}${save > 0 ? `<s>${fmt(unitFull * o.qty)}</s>` : ""}</span>
        ${o.tag ? `<span class="offer__tag">${esc(T(o.tag))}</span>` : ""}
      </label>`;
    }).join("");
  }

  // Big price under the title follows the chosen offer, with the saving
  const renderPrice = () => {
    const o = offer();
    const full = unitFull * o.qty;
    const save = full - o.price;
    $("#pPrice").innerHTML = `<strong>${fmt(o.price)}</strong>${save > 0
      ? `<s>${fmt(full)}</s><span class="buy__save">${T("Save {amount}", { amount: fmt(save) })}</span>` : ""}`;
  };

  // Order summary inside the form
  const renderRecap = () => {
    const o = offer();
    const save = unitFull * o.qty - o.price;
    $("#recap").innerHTML = `
      <div><span>${esc(p.name)} × ${o.qty}</span><span>${fmt(unitFull * o.qty)}</span></div>
      ${save > 0 ? `<div class="recap__save"><span>${T("You save")}</span><span>− ${fmt(save)}</span></div>` : ""}
      <div><span>${T("Delivery")}</span><span class="recap__free">${T("FREE")}</span></div>
      <div class="recap__total"><span>${T("Total to pay on delivery")}</span><strong>${fmt(o.price)}</strong></div>`;
  };

  const renderButton = () => {
    renderPrice();
    renderRecap();
    // buyText: the reference page's own button words (e.g. "¡PIDE AHORA Y PAGA AL RECIBIR! 🚛")
    const label = buyText ? T(buyText) : T("Order now · {price}", { price: fmt(offer().price) });
    ["#submitBtn", "#sticky", "#closingOrder"].forEach((s) => { $(s).textContent = label; });
    if (COUNTRY.codForm) $("#sticky").innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M3 4h2l2.6 11h11L21 8H6.2"/></svg>Completar pedido · ${esc(fmt(offer().price))}`;
    if (COUNTRY.codForm) $("#submitBtn").innerHTML = `<span class="cf-row"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M3 4h2l2.6 11h11L21 8H6.2"/></svg>Completar pedido</span><i>Total ${esc(fmt(offer().price))} · pagas al recibir</i>`;
    else if (p.darkForm && !buyText) $("#submitBtn").innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 11h10.2L20 8H6.2"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/></svg> ${esc(T("Complete order"))}`;
  };

  $("#offers").addEventListener("change", (e) => {
    offerIndex = Number(e.target.value);
    document.querySelectorAll(".offer").forEach((el, i) => el.classList.toggle("is-active", i === offerIndex));
    renderButton();
    renderSizes();
  });

  /* ---------- Sizes (products with "sizes"): one choice per piece ---------- */
  // sizeWord: what is chosen, "size" by default (e.g. "color" for ["Gold", "Silver"])
  const sizeWord = p.sizeWord || "size";
  const chosenSizes = [];
  function renderSizes() {
    if (!p.sizes?.length) return;
    const qty = offer().qty;
    // sizeDefault: that choice is already ticked for every piece (e.g. the first colour), one tap less
    if (p.sizeDefault) for (let n = 0; n < qty; n++) chosenSizes[n] ??= p.sizeDefault;
    $("#sizeRows").innerHTML = Array.from({ length: qty }, (_, n) => `
      <div class="sizes__row" role="radiogroup" aria-label="${esc(`${T(`Choose your ${sizeWord}`)} · ${T("Piece {n}", { n: n + 1 })}`)}">
        ${qty > 1 ? `<span class="sizes__label">${T("Piece {n}", { n: n + 1 })}</span>` : ""}
        ${p.sizes.map((s) => `
          <label class="sizes__chip${chosenSizes[n] === s ? " is-active" : ""}">
            <input type="radio" name="size${n}" value="${esc(s)}"${chosenSizes[n] === s ? " checked" : ""} />${esc(s)}
          </label>`).join("")}
      </div>`).join("");
  }
  if (p.sizes?.length) {
    $("#sizePick").hidden = false;
    $("#sizePick h2").textContent = T(`Choose your ${sizeWord}`);
    $("#sizeRows").addEventListener("change", (e) => {
      const n = Number(e.target.name.slice(4));
      chosenSizes[n] = e.target.value;
      // sizeImages: { colour: photo number } — the top photo shows the colour just picked
      if (p.sizeImages?.[e.target.value] != null) showImage(p.sizeImages[e.target.value]);
      e.target.closest(".sizes__row").querySelectorAll(".sizes__chip").forEach((c) => c.classList.toggle("is-active", c.contains(e.target)));
      if (chosenSizes.slice(0, offer().qty).every(Boolean)) $("#sizeError").textContent = "";
    });
    const chart = p.sizeChart;
    if (chart) {
      $("#sizeGuide .size-guide__body").innerHTML = `
        ${chart.rows ? `<table>
          <thead><tr>${chart.columns.map((c) => `<th>${esc(T(c))}</th>`).join("")}</tr></thead>
          <tbody>${chart.rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody>
        </table>
        <p>${T("In cm, measured flat. Between two sizes? Choose the bigger one.")}</p>` : ""}
        ${chart.image ? `<img src="${esc(chart.image)}" alt="${esc(T("Size guide"))}" loading="lazy" onerror="this.remove()" />` : ""}`;
      $("#sizeGuide").hidden = false;
    }
  }
  // True when every piece of the chosen offer has a size; otherwise shows the error.
  function sizesOk() {
    if (!p.sizes?.length) return true;
    const ok = chosenSizes.slice(0, offer().qty).filter(Boolean).length === offer().qty;
    $("#sizeError").textContent = ok ? "" : T(`Please choose a ${sizeWord} for each piece.`);
    if (!ok) $("#sizePick").scrollIntoView({ behavior: "smooth", block: "center" });
    return ok;
  }

  // Region and landmark fields: only in the countries that have them (El Salvador).
  // Every page (user, 18 Nov 2026): the departamento from a list of the 14, then the city/municipio
  // from that departamento's list (COUNTRY.municipios in js/products.js).
  if (COUNTRY.regions && COUNTRY.municipios) {
    Shop.fillRegions($("#region"));
    if (p.darkForm && !COUNTRY.codForm) $("#region").options[0].textContent = T("Region");
    const sel = document.createElement("select");
    sel.id = "city"; sel.name = "city"; sel.required = true;
    $("#city").replaceWith(sel);
    // No departamento chosen yet: the list has every municipio, grouped by departamento, and picking
    // one fills the departamento too (the customer often taps Ciudad first: an empty list looked broken).
    const opt = (m, d) => `<option value="${esc(m)}" data-dept="${esc(d)}">${esc(COUNTRY.shown?.[m] || m)}</option>`;
    const fill = () => {
      const dept = $("#region").value;
      const list = COUNTRY.municipios[dept];
      sel.innerHTML = `<option value="">${esc(T("City / municipality"))}</option>` + (list
        ? list.map((m) => opt(m, dept)).join("")
        : Object.entries(COUNTRY.municipios).map(([d, ms]) => `<optgroup label="${esc(COUNTRY.shown?.[d] || d)}">${ms.map((m) => opt(m, d)).join("")}</optgroup>`).join(""));
    };
    $("#region").addEventListener("change", () => { fill(); if (sel.closest(".has-error")) setError(sel, ""); });
    sel.addEventListener("change", () => {
      const dept = sel.selectedOptions[0]?.dataset.dept;
      if (!dept || $("#region").value === dept) return;
      const town = sel.value;
      $("#region").value = dept;
      // "change" (not only fill()): Guatemala's search-list button for the departamento shows it too;
      // before, it stayed empty and customers picked it again, which wiped the municipio (14 Dec 2026)
      $("#region").dispatchEvent(new Event("change"));
      sel.value = town;
      if ($("#region").closest(".has-error")) setError($("#region"), "");
    });
    fill();
  } else if (COUNTRY.regions) {
    const inp = document.createElement("input");
    inp.id = "region"; inp.name = "region"; inp.type = "text"; inp.required = true;
    inp.autocomplete = "address-level1";
    inp.placeholder = T("e.g. San Salvador");
    $("#region").replaceWith(inp);
  } else $("#regionField").remove();
  if (!COUNTRY.landmark) $("#landmarkField").remove();
  if (COUNTRY.noAddress) $("#address").closest(".field").remove(); // Guatemala: departamento, municipio and zona only
  if (!COUNTRY.zone) $("#zoneField").remove(); // Guatemala: Zona / aldea (LatinDrop "Zone / village")
  // COUNTRY.zones: the zones of each municipio (LatinDrop names), a list filled once the municipio is
  // chosen. If the file can't be loaded, the customer types the zone instead.
  else if (COUNTRY.zones) {
    const zsel = document.createElement("select");
    zsel.id = "zone"; zsel.name = "zone"; zsel.required = true;
    $("#zone").replaceWith(zsel);
    let zones = null;
    const fillZones = () => {
      if (!zsel.isConnected) return;
      let list = zones?.[$("#region").value]?.[$("#city").value] || [];
      // A municipio with no zones in the LatinDrop template (Petatán, San Miguel Sigüilá): the municipio
      // itself, already chosen, so the order is never blocked
      const lone = zones && $("#city").value && !list.length;
      if (lone) list = [$("#city").value];
      const keep = zsel.value;
      zsel.innerHTML = `<option value="">${esc(T(list.length ? "Zone / village" : "Choose your municipality first"))}</option>`
        + list.map((z) => `<option value="${esc(z)}">${esc(z)}</option>`).join("");
      if (list.includes(keep)) zsel.value = keep;
      if (lone) zsel.value = list[0];
    };
    $("#region").addEventListener("change", fillZones);
    $("#city").addEventListener("change", fillZones);
    zsel.addEventListener("focus", fillZones);
    fillZones();
    fetch(COUNTRY.zones).then((r) => r.json()).then((z) => { zones = z; fillZones(); }).catch(() => {
      zsel.closest(".input").classList.remove("pick");
      zsel.closest(".field").querySelectorAll(".pick__btn, .pick__pop").forEach((el) => el.remove());
      const inp = document.createElement("input");
      inp.id = "zone"; inp.name = "zone"; inp.type = "text"; inp.required = true;
      inp.placeholder = T("e.g. Zone 10, or village name");
      zsel.replaceWith(inp);
    });
  }
  // Landmark asked but optional (Guatemala, like LatinDrop's own form)
  if (COUNTRY.landmark === "optional") {
    $("#landmark").required = false;
    $("#landmark").placeholder = T("House colour, a shop nearby…");
    $("#landmarkField label b").outerHTML = `<small class="opt">${esc(T("(optional)"))}</small>`;
  }
  // COUNTRY.searchLists (Guatemala, like LatinDrop's own form): departamento, municipio and zone
  // open a list with a search box instead of the phone's long select.
  if (COUNTRY.searchLists) ["region", "city", "zone"].forEach((id) => { const s = $("#" + id); if (s?.tagName === "SELECT") searchList(s); });
  function searchList(sel) {
    const box = sel.closest(".input");
    const field = sel.closest(".field");
    box.classList.add("pick");
    field.classList.add("has-pick");
    sel.hidden = true; // keeps the value; the button and list below show it
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "pick__btn";
    btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
    sel.after(btn);
    const pop = document.createElement("div");
    pop.className = "pick__pop"; pop.hidden = true;
    pop.innerHTML = `<div class="pick__q"><span aria-hidden="true">🔎</span><input type="search" autocomplete="off" placeholder="${esc(T("Search"))}" /></div><ul role="listbox"></ul><p class="pick__note"></p>`;
    box.after(pop);
    const q = pop.querySelector("input");
    const ul = pop.querySelector("ul");
    const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    const opts = () => [...sel.options].filter((o) => o.value);
    const show = () => {
      const o = sel.selectedOptions[0];
      btn.textContent = o && o.value ? o.text : (sel.options[0]?.text || "");
      btn.classList.toggle("pick__btn--empty", !sel.value);
      btn.disabled = !opts().length;
    };
    const close = () => { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); box.classList.remove("is-open"); };
    let hits = [];
    const draw = () => {
      const t = fold(q.value);
      const all = opts();
      hits = all.filter((o) => fold(o.text).includes(t));
      const shown = hits.slice(0, 80);
      ul.innerHTML = shown.map((o, k) => `<li role="option" data-k="${k}" aria-selected="${o.selected}">${esc(o.text)}${o.dataset.dept && !$("#region").value ? ` <small>· ${esc(COUNTRY.shown?.[o.dataset.dept] || o.dataset.dept)}</small>` : ""}</li>`).join("");
      pop.querySelector(".pick__note").textContent = hits.length > shown.length
        ? T("{n} of {all} · type to search", { n: shown.length, all: hits.length }) : T("{n} of {all}", { n: hits.length, all: all.length });
    };
    const choose = (o) => {
      o.selected = true;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
      close(); show(); btn.focus();
      if (field.classList.contains("has-error")) setError(sel, "");
    };
    btn.addEventListener("click", () => {
      if (!pop.hidden) return close();
      document.querySelectorAll(".pick__pop").forEach((p) => { p.hidden = true; });
      pop.hidden = false; btn.setAttribute("aria-expanded", "true"); box.classList.add("is-open");
      q.value = ""; draw(); q.focus();
    });
    q.addEventListener("input", draw);
    q.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); if (hits[0]) choose(hits[0]); }
      if (e.key === "Escape") { close(); btn.focus(); }
    });
    ul.addEventListener("mousedown", (e) => e.preventDefault());
    ul.addEventListener("click", (e) => { const li = e.target.closest("li"); if (li) choose(hits[+li.dataset.k]); });
    document.addEventListener("click", (e) => { if (!field.contains(e.target)) close(); });
    sel.addEventListener("change", show);
    new MutationObserver(show).observe(sel, { childList: true, subtree: true });
    show();
  }

  // One "City & delivery address" field, except in countries with splitAddress (Lebanon, El Salvador)
  if (!COUNTRY.splitAddress) {
    $("#cityField").remove();
    $("#addressLabel").textContent = T("City & delivery address");
    $("#address").placeholder = T("e.g. Dar es Salaam, Kinondoni, Mikocheni B");
  }

  // darkForm: the order form like the user's screenshot. Labels in capitals with a pink dot, each
  // placeholder repeats its label, line icons, WhatsApp logo for the phone (css/glam.css).
  // codForm (Guatemala): the form like the user's "formulario-cod-gt" file
  if (COUNTRY.codForm) {
    document.body.classList.add("form-cod");
    const svg = (d, w = 18) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const fields = {
      fullName: ["Nombre y apellidos", svg('<path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/>'), "Nombre y apellidos"],
      phone: ["Teléfono", `<b class="cf-cc">+${COUNTRY.dial}</b>`, "5555 1234"],
      region: ["Departamento", svg('<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14M15 6v14"/>')],
      city: ["Municipio", svg('<path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>')],
      zone: ["Zona / aldea", svg('<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M10 21v-6h4v6"/>'), "Zona 10, o nombre de la aldea"],
      address: ["Dirección completa", svg('<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z"/>'), "Calle, número, zona, colonia o aldea"],
      landmark: ["Punto de referencia", svg('<path d="M4 22V4M4 4h12l-2 4 2 4H4"/>'), "Color de la casa, tienda cercana…"],
    };
    for (const [id, [label, icon, holder]] of Object.entries(fields)) {
      const el = $("#" + id);
      if (!el) continue;
      el.closest(".field").querySelector("label").innerHTML = `${esc(label)} ${el.required ? "<b>*</b>" : '<small class="opt">(opcional)</small>'}`;
      el.closest(".input").querySelector("span").innerHTML = icon;
      if (holder) el.placeholder = holder;
    }
    $("#phone").autocomplete = "tel-national";
    $("#phone").closest(".field").querySelector(".hint")?.remove();
    // Picker lists: the search box gets the line magnifier (the arrow is drawn in css)
    document.querySelectorAll("#order .pick__q span").forEach((s) => { s.innerHTML = svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', 17); });
    // Top of the box: "Completa tu pedido"
    $("#order").insertAdjacentHTML("afterbegin", '<div class="cf-head"><h2>Completa tu pedido</h2><p>Pagas cuando recibes. Sin tarjeta de crédito.</p></div>');
    $("#order .order__step h2").textContent = "Elige tu oferta";
    // Under the button: 3 tiles instead of the note, the trust line and the "Secure checkout" box
    $("#orderForm .order__note")?.remove();
    const tiles = document.createElement("div");
    tiles.className = "cf-trust";
    tiles.innerHTML = [
      [svg('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>', 20), "Pagas al recibir"],
      [svg('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="m4 4 16 16"/>', 20), "Sin tarjeta"],
      [svg('<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>', 20), "Entrega a domicilio"],
    ].map(([i, t]) => `<div>${i}${t}</div>`).join("");
    $("#orderForm .order__trust")?.replaceWith(tiles);
    $("#order .secure")?.remove();
    renderButton();
  }

  if (p.darkForm && !COUNTRY.codForm) {
    document.body.classList.add("form-dark");
    const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const down = svg('<path d="m6 9 6 6 6-6"/>');
    const fields = {
      fullName: ["Name and surname", svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>'), "Name and surname"],
      phone: ["Phone", '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#25d366" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z"/><path fill="#fff" d="M16.9 14.4c-.3-.1-1.6-.8-1.8-.9-.3-.1-.4-.1-.6.1l-.8 1c-.2.2-.3.2-.6.1a7 7 0 0 1-3.4-3c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-2c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.6-.4z"/></svg>', "Phone"],
      region: ["Region", down],
      city: ["City / municipality", down],
      zone: ["Zone / village", svg('<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M10 21v-6h4v6"/>'), "e.g. Zone 10, or village name"],
      address: ["Delivery address", svg('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>')],
    };
    for (const [id, [label, icon, holder]] of Object.entries(fields)) {
      const el = $("#" + id);
      if (!el) continue;
      const field = el.closest(".field");
      field.querySelector("label").textContent = T(label);
      const box = el.closest(".input");
      box.querySelector("span").innerHTML = icon;
      box.classList.toggle("input--select", el.tagName === "SELECT");
      if (holder) el.placeholder = T(holder);
    }
    $("#phone").closest(".field").querySelector(".hint")?.remove();
  }

  /* ---------- Order ---------- */
  // FormStart: the visitor clicked into the order form for the first time (once per page view).
  // Compared with ViewContent and InitiateCheckout in Events Manager, it shows whether people
  // stop before the form (price, page) or inside it (form).
  $("#orderForm").addEventListener("focusin", () => {
    Pixel.custom("FormStart", { content_ids: [p.id], country: COUNTRY.id });
  }, { once: true });

  $("#orderForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = $("#submitBtn");
    if (btn.disabled) return;
    if (!sizesOk() || !validate(form)) {
      // FormError: which fields were refused (e.g. "phone,city"), to see where people get stuck
      const fields = [...form.querySelectorAll(".has-error input, .has-error select")].map((el) => el.name);
      if ($("#sizeError")?.textContent) fields.push("size");
      Pixel.custom("FormError", { fields: fields.join(",") || "unknown", content_ids: [p.id], country: COUNTRY.id });
      return;
    }

    Pixel.track("InitiateCheckout", Pixel.product(p, offer().qty, offer().price));
    // The sizes travel in the product name, so they show in the sheet (REF) and on Telegram
    const word = sizeWord[0].toUpperCase() + sizeWord.slice(1);
    const name = p.sizes?.length ? `${p.name} (${word}: ${chosenSizes.slice(0, offer().qty).join(", ")})` : p.name;
    const o = createOrder(form, { ...p, name }, offer().qty, offer().price);
    btn.disabled = true;
    btn.textContent = T("Sending your order…");
    $("#formError").hidden = true;
    try {
      await sendOrder(o);
    } catch {
      $("#formError").textContent = T("We couldn't send your order. Please check your internet connection and try again.");
      $("#formError").hidden = false;
      btn.disabled = false;
      renderButton();
      return;
    }
    // The product, quantity and total travel in the link too: the thank-you page can then send the
    // Purchase event even when this browser refuses to save the order (private mode, some in-app browsers)
    location.href = `thank-you?order=${encodeURIComponent(o.number)}&p=${encodeURIComponent(p.id)}&q=${o.product.qty}&v=${o.total}&country=${COUNTRY.id}`;
  });

  $("#orderForm").addEventListener("input", (e) => {
    if (e.target.closest(".has-error")) setError(e.target, "");
  });

  document.addEventListener("click", (e) => {
    const t = e.target.closest(".thumb");
    if (t) showImage(Number(t.dataset.img));
  });

  // codForm (Guatemala, user 4 Dec 2026): the button always stays at the bottom of the screen, on
  // phones and computers. Tapped while the form is on screen, it sends the order; otherwise it goes to the form.
  // While the customer types in the form (phone keyboard open), the floating button hides: it sat
  // right above the keyboard, over the field being filled (css/product.css, body.is-typing).
  const typing = () => setTimeout(() => {
    document.body.classList.toggle("is-typing", !!document.activeElement?.closest?.("#orderForm input, #orderForm select, #orderForm textarea"));
  }, 50);
  $("#orderForm").addEventListener("focusin", typing);
  $("#orderForm").addEventListener("focusout", typing);
  // 11 Dec 2026: the same for El Salvador's always-visible green button (cod-green). Before, a customer
  // who filled the form and tapped it was only taken back up to the form: no order was sent.
  if (COUNTRY.codForm || codGreen) {
    document.body.classList.add("has-sticky");
    $("#sticky").classList.add("is-visible");
    $("#sticky").addEventListener("click", (e) => {
      const r = $("#orderForm").getBoundingClientRect();
      if (r.top < innerHeight && r.bottom > 0) { e.preventDefault(); $("#submitBtn").click(); }
    });
  } else if ("IntersectionObserver" in window) {
    document.body.classList.add("has-sticky");
    new IntersectionObserver(([en]) => {
      $("#sticky").classList.toggle("is-visible", !en.isIntersecting);
    }).observe($("#order"));
  }

  /* ---------- Under the order button: one clean block ---------- */
  // Before, "pay on delivery / we call / free delivery" came 3 to 4 times around the button (note,
  // trust line, "Secure checkout" box, chips under the price). Now: the one-line note, then 3 tiles.
  // Guatemala's form (codForm) already has its own tiles. A product with trustRow keeps its own row.
  if (!COUNTRY.codForm) {
    $("#order .secure")?.remove();
    if ($(".ck-note")) $("#orderForm .order__note")?.remove();
    const perks = $(".buy__perks");
    if (perks) {
      perks.querySelectorAll("li:not([data-own])").forEach((li) => li.remove());
      if (!perks.children.length) perks.remove();
    }
    const trust = $("#orderForm .order__trust");
    if ($(".zn-trust")) trust?.remove();
    else if (trust) {
      const icon = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
      const tiles = document.createElement("div");
      tiles.className = "trust-tiles";
      tiles.innerHTML = [
        [icon('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>'), "Pay on delivery"],
        [icon('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>'), "We call to confirm"],
        [icon('<path d="M3 12a9 9 0 0 1 15.5-6.3L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.3L3 16"/><path d="M3 21v-5h5"/>'), "30-day replacement"],
      ].map(([i, t]) => `<div>${i}<span>${esc(T(t))}</span></div>`).join("");
      trust.replaceWith(tiles);
    }
  }

  /* ---------- Videos below the first screen ---------- */
  // A few MB each: they start loading only when the customer scrolls near them, play while on
  // screen and pause off it. Videos added later are caught too. The gallery video plays at once.
  const near = "IntersectionObserver" in window && new IntersectionObserver((ens) => ens.forEach((en) => {
    const v = en.target;
    if (en.isIntersecting) { v.preload = "auto"; v.play().catch(() => {}); } else if (!v.paused) v.pause();
  }), { rootMargin: "300px 0px" });
  const watchVideos = () => document.querySelectorAll("video[data-lazy]").forEach((v) => {
    v.removeAttribute("data-lazy");
    if (near) near.observe(v); else { v.preload = "metadata"; v.autoplay = true; v.play().catch(() => {}); }
  });
  watchVideos();
  new MutationObserver(watchVideos).observe(document.body, { childList: true, subtree: true });

  /* ---------- Init ---------- */
  // The order button is disabled in the HTML until this script runs (slow connections)
  $("#submitBtn").disabled = false;
  Pixel.track("ViewContent", Pixel.product(p));
  renderOffers();
  renderButton();
  renderSizes();
  const wa = String(STORE.whatsapp || "").replace(/\D/g, "");
  if (wa) {
    $("#closingWa").href = `https://wa.me/${wa}?text=${encodeURIComponent(`${T(STORE.whatsappText || "")} ${p.name}`.trim())}`;
    $("#closingWa").hidden = false;
  }
  if (STORE.phone) {
    $("#footerPhone").href = `tel:+${STORE.phone}`;
    $("#footerPhone").textContent = `📞 ${STORE.phoneDisplay}`;
  } else $("#footerPhone").remove();
  $("#year").textContent = new Date().getFullYear();
})();
