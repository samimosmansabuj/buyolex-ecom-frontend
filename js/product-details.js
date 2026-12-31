function productFeatures(p) {
    return Array.isArray(p.features) ? p.features : [];
}

function productFaqs(p) {
    return Array.isArray(p.faqs) ? p.faqs : [];
}

function specsTable(p) {
    const rows = productFeatures(p).map(f => `<tr><td>${esc(f.title || "")}</td><td>${esc(f.description || "")}</td></tr>`).join("");
    return rows ? `<table class="spec-tbl"><tbody>${rows}</tbody></table>` : "";
}

function starsText(n) {
    const r = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    return "★".repeat(r) + "☆".repeat(5 - r);
}

function reviewsHtml(p) {
    const list = Array.isArray(p.reviews) ? p.reviews : [];
    const avg = list.length ? list.reduce((s, r) => s + (Number(r.rating) || 0), 0) / list.length : Number(p.rating) || 0;
    const count = list.length || Number(p.reviewCount) || 0;

    const head = `<div class="rv-head"><div class="rv-num">${avg ? avg.toFixed(1) : "—"}</div>` +
        `<div><div class="stars">${starsText(avg)}</div><div class="mute small">${count ? `${count} review${count === 1 ? "" : "s"}` : "No reviews yet"}</div></div></div>`;

    if (!list.length) return head + (count ? "" : `<div class="rv-empty">No reviews yet. Be the first to review after your order.</div>`);

    const RV_FIRST = 3, RV_STEP = 10;
    const row = (r, i) =>
        `<div class="rv-item"${i >= RV_FIRST ? " hidden data-rv-more" : ""}><div class="rv-top"><b>${esc(r.name || "Customer")}</b>` +
        (r.verified ? `<span class="rv-ok">✔ Verified purchase</span>` : "") +
        (r.date ? `<span class="mute small">${esc(r.date)}</span>` : "") + `</div>` +
        `<div class="stars">${starsText(r.rating)}</div><p class="mute">${esc(r.comment || "")}</p></div>`;
    // first 3 reviews, then "show more" reveals 10 at a time
    return head + `<div id="rvList">${list.map(row).join("")}</div>` +
        (list.length > RV_FIRST ? `<div class="rv-toggle-wrap"><button type="button" class="ghost g" id="rvMore">Show more reviews (${list.length - RV_FIRST})</button> <button type="button" class="ghost g" id="rvLess" hidden>Show less</button></div>` : "");
}

document.addEventListener("click", e => {
    const more = e.target.closest("#rvMore"), less = e.target.closest("#rvLess");
    if (!more && !less) return;
    const hiddenRows = [...document.querySelectorAll("#rvList [data-rv-more][hidden]")];
    if (more) hiddenRows.slice(0, 10).forEach(r => { r.hidden = false; });
    if (less) document.querySelectorAll("#rvList [data-rv-more]").forEach(r => { r.hidden = true; });
    const left = document.querySelectorAll("#rvList [data-rv-more][hidden]").length;
    const mb = document.getElementById("rvMore"), lb = document.getElementById("rvLess");
    if (mb) { mb.hidden = left === 0; mb.textContent = `Show more reviews (${left})`; }
    if (lb) lb.hidden = left === document.querySelectorAll("#rvList [data-rv-more]").length;
});

function faqsHtml(p) {
    return productFaqs(p).map((f, i) =>
        `<details class="faq-item"${i === 0 ? " open" : ""}><summary>${esc(f.q)}</summary><p>${f.a}</p></details>`).join("");
}

function featuresHtml(p) {
    const cards = productFeatures(p).map(f =>
        `<div class="feat-card"><span class="feat-icon">${esc(f.icon || "✔")}</span><div><div class="feat-name">${esc(f.title)}</div><div class="feat-desc">${esc(f.description)}</div></div></div>`).join("");
    return `<div class="feat-grid">${cards}</div>${specsTable(p) ? `<h3 class="pane-h">Specifications</h3>${specsTable(p)}` : ""}`;
}

function initImageZoom() {
    const big = $("#big"), layer = $("#bigZoom");
    if (!big || !layer) return;

    const canHover = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const clamp = n => Math.min(100, Math.max(0, n));

    function point(x, y) {
        const r = big.getBoundingClientRect();
        layer.style.transformOrigin = `${clamp((x - r.left) / r.width * 100)}% ${clamp((y - r.top) / r.height * 100)}%`;
    }
    function reset() {
        big.classList.remove("zoomed");
        layer.style.transformOrigin = "center center";
    }

    big.addEventListener("mouseenter", e => { if (!canHover()) return; point(e.clientX, e.clientY); big.classList.add("zoomed"); });
    big.addEventListener("mousemove", e => { if (canHover()) point(e.clientX, e.clientY); });
    big.addEventListener("mouseleave", reset);

    big.addEventListener("touchstart", e => { const t = e.touches[0]; point(t.clientX, t.clientY); big.classList.add("zoomed"); }, { passive: true });
    big.addEventListener("touchmove", e => { const t = e.touches[0]; point(t.clientX, t.clientY); }, { passive: true });
    big.addEventListener("touchend", reset);
    big.addEventListener("touchcancel", reset);
}

function liveDefaults() {
    return {
        features: [
            { icon: "💵", title: "Cash on delivery", description: "Pay in cash when your order arrives." },
            { icon: "🚚", title: "Delivery all over Bangladesh", description: "The delivery charge is shown at checkout, based on your district." },
            { icon: "↩️", title: "Easy returns", description: "Tell us within 3 days if an item is damaged, defective or wrong." }
        ],
        faqs: [
            { q: "How long does delivery take?", a: "In-stock items ship within 24 hours. We deliver all over Bangladesh." },
            { q: "Is cash on delivery available?", a: "Yes. You pay in cash when the order arrives." },
            { q: "Can I return or exchange it?", a: "Yes, if it arrives damaged, defective or wrong. Contact us within 3 days of delivery with your order number. See the <a href=\"return-policy.html\">return policy</a> for details." },
            { q: "How can I contact you?", a: "Use the <a href=\"contact-us.html\">contact page</a>, WhatsApp or call +880 1306-403604." }
        ]
    };
}

function optionGroups(variants) {
    const groups = [];
    variants.forEach(v => Object.entries(v.attributes || {}).forEach(([name, value]) => {
        let g = groups.find(x => x.name === name);
        if (!g) groups.push(g = { name, values: [] });
        if (!g.values.includes(value)) g.values.push(value);
    }));
    return groups;
}

async function renderProduct() {
    const root = $("#pdp-root");
    if (!root) return;

    const slug = typeof getProductSlug === "function" ? getProductSlug() : new URLSearchParams(location.search).get("slug");
    root.innerHTML = `<div class="done" style="padding:80px 0"><p class="mute">Loading…</p></div>`;

    const campaignParam = (new URLSearchParams(location.search).get("campaign") || "").trim();
    const [d, catalog] = await Promise.all([slug ? Live.productDetail(slug, campaignParam) : null, apiCatalog().catch(() => [])]);

    if (d) window.__TRACKING_PRODUCT_ID__ = d.id;
    if (window.__runTracking) window.__runTracking();

    if (!d) {
        document.title = "Product not found — Buyolex";
        root.innerHTML = `<div class="done"><h1>Product not found</h1><p class="mute" style="margin:12px 0 24px">That product moved or never existed.</p><a class="cta" href="all_product.html">Back to shop</a></div>`;
        return;
    }

    /* campaign context: only a valid campaign_pricing from the API switches the page into campaign mode */
    const CTX = d.campaignPricing || null;
    const CMP_NOTICE = !CTX ? d.campaignNotice : "";
    if (d.serverNow && window.BXCampaign) BXCampaign.setServerNow(d.serverNow);
    let CMP_META = null;
    if (CTX && window.BXCampaign) {
        try { CMP_META = (await BXCampaign.getList()).find(c => c.slug === CTX.campaign_slug) || null; } catch (e) { CMP_META = null; }
    }
    const cmpFor = v => {
        if (!CTX) return null;
        const row = (v && Array.isArray(CTX.variants) && CTX.variants.find(x => Number(x.variant_id) === Number(v.id))) || CTX;
        return { ...row, stock_limit: CTX.stock_limit, stock_left: CTX.stock_left, campaign_slug: CTX.campaign_slug, gifts_included: CTX.gifts_included, offers_included: CTX.offers_included };
    };
    const cmpOpts = v => {
        const cp = cmpFor(v);
        if (!cp || !(Number(cp.campaign_price) > 0)) return null;
        return {
            slug: cp.campaign_slug, title: (CMP_META && CMP_META.title) || (window.BXCampaign ? BXCampaign.pretty(cp.campaign_slug) : cp.campaign_slug),
            surface: campaignParam ? "campaign_page" : (d.campaignSurface || "ecom"), price: Number(cp.campaign_price),
            strike: Number(cp.strike_price || 0), badge: cp.badge_text || "", left: cp.stock_left == null ? undefined : Number(cp.stock_left)
        };
    };
    if (CTX || CMP_NOTICE) ensureCampaignCss();

    const listed = Live.productById(d.id) || {};
    const defaults = liveDefaults();
    const p = {
        ...d, category: listed.category || "", categoryId: listed.categoryId || null,
        features: d.features.length ? d.features : defaults.features,
        faqs: d.faqs.length ? d.faqs.map(f => ({ q: f.question, a: esc(f.answer).replace(/\n/g, "<br>") })) : defaults.faqs,
        description: d.shortDescription
    };

    document.title = `${p.name} — Buyolex`;
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", d.shortDescription || p.name);

    const groups = optionGroups(p.variants);
    const S = { sel: {}, qty: p.wholesale ? p.wholesale.min_quantity : 1, img: 0, custom: false };
    const defaultVariant = () => p.variants.find(v => v.id === p.defaultVariantId) || p.variants.find(v => v.stock > 0) || p.variants[0];

    const current = () => p.variants.find(v => groups.every(g => v.attributes[g.name] === S.sel[g.name])) || null;
    const stockOf = v => (p.hasVariants ? (v ? v.stock : p.variants.reduce((s, x) => s + x.stock, 0)) : p.stock);
    const ownImages = v => (v ? (v.images.length ? v.images : (v.image ? [v.image] : [])) : []);
    const images = () => {
        const seen = new Set(), out = [];
        [...p.images, ...ownImages(current())].forEach(u => { if (u && !seen.has(u)) { seen.add(u); out.push(u); } });
        return out;
    };
    const jumpToVariantImage = () => {
        const own = ownImages(current());
        S.img = own.length ? Math.max(0, images().indexOf(own[0])) : 0;
    };

    const related = catalog.filter(x => x.id !== p.id && x.categoryId && x.categoryId === p.categoryId)
        .concat(catalog.filter(x => x.id !== p.id && !(x.categoryId && x.categoryId === p.categoryId))).slice(0, 4);

    const tabs = [
        ["desc", "Description", `<div class="desc-body rich" id="descBody"></div>`],
        ["feat", "Features", featuresHtml(p)],
        ["rev", "Reviews", reviewsHtml(p)],
        ["faq", "FAQ", faqsHtml(p)]
    ];

    root.innerHTML =
        `<div class="pdp"><div class="gal"><div class="big g" id="big" style="${gradStyle(p)}"><div class="pdp-badges" id="pdpBadges"></div><button type="button" class="share-btn g" id="shareBtn" aria-label="Share this product">🔗</button><div class="big-zoom" id="bigZoom"></div><div class="zoom-hint" aria-hidden="true">+</div></div><div class="thumbs" id="thumbs"></div></div>` +
        `<div class="panel g"><div class="crumb"><a href="/">Home</a> / <a href="all_product.html${p.categoryId ? "?category=" + p.categoryId : ""}">${esc(p.category || "Shop")}</a></div>` +
        `<h1 id="pdName" style="font-size:clamp(20px,2.4vw,24px);line-height:1.3">${esc(p.name)}</h1>` +
        (p.sku ? `<div class="mute small" id="pdSku">SKU: ${esc(p.sku)}</div>` : "") +
        `<div class="stars">${starsText(p.rating)} <span class="mute">${p.rating ? p.rating.toFixed(1) : ""}${p.reviewCount ? ` (${p.reviewCount})` : ""}${p.soldCount ? ` · ${p.soldCount} sold` : ""}${p.isBestseller ? " · 🔥 Bestseller" : ""}</span></div>` +
        `<p class="mute pd-highlights" id="pdHL" style="line-height:1.55;white-space:pre-line"${d.shortDescription ? "" : " hidden"}>${esc(d.shortDescription || "")}</p>` +
        `<div id="buyTop"></div><div id="customize"></div><div id="giftBox"></div><div id="variantAlert" aria-live="assertive"></div><div id="buyBottom"></div><div id="productOfferWrap" hidden></div></div></div>` +
        `<section class="ptabs panel g" id="ptabs"><div class="ptab-nav" role="tablist">` +
        tabs.map((t, i) => `<button type="button" role="tab" id="tab-${t[0]}" aria-selected="${i === 0}" aria-controls="pane-${t[0]}" data-tab="${t[0]}" class="${i === 0 ? "on" : ""}">${t[1]}</button>`).join("") +
        `</div>` +
        tabs.map((t, i) => `<div class="pane${i === 0 ? " on" : ""}" role="tabpanel" id="pane-${t[0]}" aria-labelledby="tab-${t[0]}">${t[2]}</div>`).join("") +
        `</section>` +
        (related.length ? `<h2 id="relatedTitle">You may also like</h2><div class="grid" id="relatedGrid" style="margin-bottom:40px">${related.map(x => productCard(x)).join("")}</div>` : "") +
        `<div class="sticky-buy g" id="stickyBuy" aria-hidden="true"><div class="sb-price"><b id="sbPrice"></b><s id="sbOld"></s></div>` +
        `<button type="button" class="ghost g" id="adS">+ Cart</button><button type="button" class="cta" id="buyNowS">Buy now</button></div>`;

    function paintGallery() {
        const list = images(), layer = $("#bigZoom");
        if (S.img >= list.length) S.img = 0;
        layer.innerHTML = list.length ? `<img src="${esc(list[S.img])}" alt="${esc(p.name)}">` : `<span>🛍</span>`;
        $("#big").style.setProperty("--src", list.length ? `url('${list[S.img].replace(/'/g, "%27")}')` : "none");
        $("#thumbs").innerHTML = list.length > 1
            ? list.map((src, i) => `<button type="button" class="th${i === S.img ? " on" : ""}" data-th="${i}" aria-label="Photo ${i + 1}" style="--src:url('${esc(src)}')"><img src="${esc(src)}" alt="" loading="lazy"></button>`).join("") : "";
    }

    function optionAvailable(g, value) {
        const others = Object.entries(S.sel).filter(([k]) => k !== g.name);
        const rows = p.variants.filter(v => v.attributes[g.name] === value && others.every(([k, val]) => v.attributes[k] === val));
        return { exists: rows.length > 0, inStock: rows.some(v => v.stock > 0) };
    }

    function paintBuy() {
        const v = current();
        paintVariantInfo();
        let stock = stockOf(v), price = v ? v.price : p.price, old = v ? v.oldPrice : p.oldPrice;
        const cp = cmpFor(v);
        const extra = S.custom ? customExtra(v) : 0;
        let campaignSoldOut = false, campaignLimited = false;
        if (cp) {
            const camp = Number(cp.campaign_price || 0), strike = Number(cp.strike_price || 0);
            if (camp > 0) { price = camp; old = strike > camp ? strike : old; }
            if (cp.stock_limit != null) {
                const left = Math.max(0, Number(cp.stock_left != null ? cp.stock_left : cp.stock_limit));
                if (left <= 0) { campaignSoldOut = true; stock = 0; }
                else if (stock <= 0 || left <= stock) { stock = Math.min(stock || left, left); campaignLimited = true; }
            }
        }
        const maxQ = Math.max(1, Math.min(BXChannel.maxQty, stock > 0 ? stock : 1));
        S.qty = Math.min(Math.max(BXChannel.floor(p), S.qty), maxQ);
        if (p.wholesale) {
            const unit = BXChannel.unitPrice(p.wholesale, S.qty);
            price = unit === null ? Number(p.wholesale.slabs[0].price) : unit;
            old = null;
        }
        if (extra > 0) { price += extra; if (old) old += extra; }
        const customBtn = document.querySelector('#customize [data-mode="custom"]');
        if (customBtn) customBtn.textContent = customExtra(v) > 0 ? `Customized (+${fmt(customExtra(v))})` : "Customized";
        const unpicked = p.hasVariants && !v;
        const note = unpicked ? `<span class="stock">Select an option</span>`
            : campaignSoldOut ? `<span class="stock out">✕ Campaign stock finished</span> <a href="${esc("product-details.html?slug=" + encodeURIComponent(p.slug))}">Buy at the regular price →</a>`
            : stock <= 0 ? `<span class="stock out">✕ Out of stock</span>`
            : campaignLimited ? `<span class="stock low">Only ${stock} left at the campaign price</span>`
            : stock <= 10 ? `<span class="stock low">Only ${stock} left</span>` : `<span class="stock ok">✓ In stock — ships within 24 hours</span>`;
        const cmpBox = cp && Number(cp.campaign_price) > 0
            ? `<div class="cmp-box-pdp g"><div class="cmp-box-row"><span>🏷 <b>${esc((CMP_META && CMP_META.title) || BXCampaign.pretty(cp.campaign_slug))}</b>${cp.badge_text ? ` <span class="cmp-chip cmp-chip-soon">${esc(cp.badge_text)}</span>` : ""}</span>` +
              (CMP_META ? `<span class="cmp-row-count" ${BXCampaign.countAttrs(CMP_META.end_at, "full-end", "end", cp.campaign_slug)}></span>` : "") + `</div>` +
              (old && old > price ? `<div class="cmp-box-row"><span class="cmp-save">You save ${fmt(old - price)}</span></div>` : "") + `</div>` : "";
        const cmpNotice = CMP_NOTICE ? `<div class="cmp-notice">${CMP_NOTICE === "ended" ? "This campaign has ended. The regular price applies." : CMP_NOTICE === "not_started" ? "This campaign has not started yet. The regular price applies." : "This product is not part of that campaign. The regular price applies."}</div>` : "";
        const opts = groups.map(g =>
            `<div class="optgrp"><div class="lab">${esc(g.name)}: <b style="color:var(--ink)">${esc(S.sel[g.name] || "—")}</b></div><div class="opts">` +
            g.values.map(val => {
                const a = optionAvailable(g, val);
                return `<button type="button" class="opt${a.inStock ? "" : " oos"}" data-g="${esc(g.name)}" data-v="${esc(val)}" aria-pressed="${S.sel[g.name] === val}"${a.exists ? "" : " disabled"}>${esc(val)}</button>`;
            }).join("") + `</div></div>`).join("");

        $("#buyTop").innerHTML = cmpNotice + cmpBox +
            `<div class="price">${fmt(price)}${old ? `<s>${fmt(old)}</s>` : ""}${old ? `<em class="off">-${Math.round((1 - price / old) * 100)}%</em>` : ""}${p.wholesale ? `<small class="bx-ws-unit">per piece</small>` : ""}</div>` +
            (p.wholesale ? BXChannel.productInfo(p.wholesale, S.qty) : "") + opts;
        $("#buyBottom").innerHTML =
            `<div class="buy"><div class="qty g"><button id="mn" aria-label="Decrease">−</button>${p.wholesale ? BXChannel.quantityInput(S.qty, 'id="qn"') : `<span id="qn">${S.qty}</span>`}<button id="pl" aria-label="Increase">+</button></div>` +
            `<button class="cta" id="ad"${stock <= 0 ? " disabled" : ""}>Add to cart</button>` +
            `<button class="ghost g" id="buyNow"${stock <= 0 ? " disabled" : ""}>Buy now</button>` +
            `<button class="heart2 g" id="wishBtn" aria-label="Save to wishlist">${Live.wish.has(p.id, v ? v.id : null) ? "♥" : "♡"}</button></div>` +
            `<div class="perks">${note}<span>✓ Cash on delivery available</span></div>` +
            `<div class="perks"><span>🚚 Dhaka: 1-2 Days Delivery · Outside Dhaka: 2-4 Days</span></div>`;

        $("#pdpBadges").innerHTML = (p.isBestseller ? `<span class="bd bd-best">🔥 Bestseller</span>` : "") +
            (old && old > price ? `<span class="bd bd-off">${Math.round((1 - price / old) * 100)}% OFF</span>` : "");
        $("#sbPrice").textContent = fmt(price);
        $("#sbOld").textContent = old ? fmt(old) : "";
        ["#adS", "#buyNowS"].forEach(sel => { $(sel).disabled = stock <= 0; });
    }

    paintGallery();
    paintBuy();
    /* extra charge for a customized item (the variant's own price wins over the product's) */
    function customExtra(v) {
        if (!p.hasCustomization) return 0;
        return Number(v && v.customizationPrice != null ? v.customizationPrice : p.customizationPrice) || 0;
    }


    /* a variant can have its own name, highlights, description and customization fields */
    var infoKey, themeSeeded;

    function effectiveTheme(v) {
        const vt = v && v.theme;
        if (vt && vt.mode === "normal") return null;
        if (vt && vt.mode === "custom") return vt;
        return d.theme;
    }
    function paintVariantInfo() {
        const v = current();
        const name = (v && v.title) || p.name;
        const hl = (v && v.shortDescription) || d.shortDescription || "";
        const key = JSON.stringify([name, hl, v ? v.description : "", v ? v.id : 0]);
        if (key !== infoKey) {
            infoKey = key;
            const h1 = $("#pdName"); if (h1) h1.textContent = name;
            const hlEl = $("#pdHL"); if (hlEl) { hlEl.textContent = hl; hlEl.hidden = !hl; }
            const html = v && v.description ? esc(v.description).replace(/\n/g, "<br>") : (d.descriptionHtml || `<div style="white-space:pre-line">${esc(d.shortDescription)}</div>`);
            setRichDescription($("#descBody"), html || "<p style='color:var(--mute)'>No description yet.</p>");
            if (window.BXTheme) {
                if (themeSeeded) BXTheme.apply(effectiveTheme(v)); else { BXTheme.set(d.slug || slug, effectiveTheme(v)); themeSeeded = true; }
            }
            document.title = `${name} — Buyolex`;
            const meta = document.querySelector('meta[name="description"]');
            if (meta) meta.setAttribute("content", hl || name);
        }
    }

    function paintCustomize() {
        const box = $("#customize");
        const mode = p.customizationMode || (p.hasCustomization ? "optional" : "off");
        S.custom = mode === "mandatory";
        if (!p.hasCustomization || mode !== "optional") { box.hidden = true; box.innerHTML = ""; return; }
        box.hidden = false;
        box.innerHTML = `<div class="lab">Type</div><div class="seg" role="group" aria-label="Standard or customized">` +
            `<button type="button" class="opt" data-mode="standard" aria-pressed="true">Standard</button>` +
            `<button type="button" class="opt" data-mode="custom" aria-pressed="false">Customized</button></div>` +
            `<div class="cf-hint" id="cfHint" hidden>You will write the customization details at checkout.</div>`;
    }

    function readCustom() {
        return { ok: true, custom: !!(p.hasCustomization && S.custom) };
    }

    function paintGifts() {
        const box = $("#giftBox");
        const gifts = (p.gifts || []).filter(g => g.gift_product);
        if (!gifts.length || (CTX && CTX.gifts_included === false)) { box.hidden = true; return; }
        box.innerHTML = `<div class="lab">🎁 Comes with</div>` + gifts.map(g => {
            const tag = g.gift_type === "FREE" ? "FREE" : g.gift_type === "FLAT" ? `−৳${esc(g.value)} OFF` : g.gift_type === "DISCOUNT" ? `${esc(g.value)}% OFF` : "";
            const img = Live.abs(g.gift_product.image);
            return `<div class="gift-item">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="gift-ph">🎁</span>`}` +
                `<div><b>${esc(g.gift_product.name || "")}</b>${tag ? `<span class="gift-tag">${tag}</span>` : ""}</div></div>`;
        }).join("");
    }

    let alertTimer = null;
    function clearVariantAlert() {
        clearTimeout(alertTimer);
        const box = $("#variantAlert");
        if (box) box.innerHTML = "";
    }

    function needOption() {
        const dv = defaultVariant();
        const missing = groups.filter(g => !S.sel[g.name]).map(g => g.name);
        const label = dv ? Object.values(dv.attributes).join(" / ") : "";
        $("#variantAlert").innerHTML = `<div class="pd-alert" role="alert"><span class="pd-alert-ic" aria-hidden="true">!</span>` +
            `<div><b>Please choose ${esc(missing.length ? missing.join(" & ") : "an option")} first</b>` +
            `<p>${label ? `We selected <b>${esc(label)}</b> for you. Check it and press the button again.` : "Select an option to continue."}</p></div></div>`;
        if (dv) {
            S.sel = { ...dv.attributes };
            jumpToVariantImage();
            if (typeof window.bxTrackVariantView === "function") window.bxTrackVariantView(p, current());
            paintGallery(); paintBuy();
        }
        $$(".optgrp").forEach(g => g.classList.add("glow"));
        setTimeout(() => $$(".optgrp").forEach(g => g.classList.remove("glow")), 2500);
        const first = $(".optgrp");
        if (first) first.scrollIntoView({ behavior: "smooth", block: "center" });
        clearTimeout(alertTimer);
        alertTimer = setTimeout(clearVariantAlert, 9000);
    }

    function watchSticky() {
        const bar = $("#stickyBuy"), anchor = $("#buyBottom");
        if (!("IntersectionObserver" in window)) { bar.classList.add("show"); return; }
        new IntersectionObserver(([en]) => {
            const on = !en.isIntersecting && en.boundingClientRect.top < 0;
            bar.classList.toggle("show", on);
            bar.setAttribute("aria-hidden", String(!on));
        }).observe(anchor);
    }

    async function paintOffers() {
        const wrap = $("#productOfferWrap");
        if (!wrap) return;
        try {
            ensureCampaignCss();
            const q = CTX ? `?campaign=${encodeURIComponent(CTX.campaign_slug)}` : (campaignParam ? `?campaign=${encodeURIComponent(campaignParam)}` : "");
            const r = await Live.http(`/api/offers/product/${p.id}/${q}`, { auth: false });
            const data = (r.ok && r.data.data) || {};
            const offersOff = !!(CTX && CTX.offers_included === false);
            const offers = offersOff ? [] : (data.offers || []);
            const combos = data.combos || [];
            let html = "";
            offers.forEach(o => {
                const what = o.count_mode === "variant" ? "of the same variant " : (o.count_mode === "product" ? "of this product (any variant) " : "");
                const chips = (o.tiers || []).map(t => o.mode === "choose"
                    ? `<span class="po-chip">Buy ${Number(t.buy_qty)} ${what}get ${Number(t.free_qty)} free</span>`
                    : `<span class="po-chip">Buy ${Number(t.buy_qty)} ${what}get a free gift</span>`).join("");
                const gifts = (o.gifts || []).slice(0, 8).map(g => `<img src="${esc(Live.abs(g.image))}" title="${esc(g.name)}" alt="${esc(g.name)}" loading="lazy">`).join("");
                const anyVariantGift = (o.gifts || []).some(g => g.variant_count > 0);
                html += `<div class="po-card g"><div class="po-title">🎁 ${esc(o.name)}</div>` +
                    (o.description ? `<div class="po-desc">${esc(o.description)}</div>` : "") +
                    `<div class="po-chips">${chips}</div>${gifts ? `<div class="po-gifts">${gifts}</div>` : ""}` +
                    `<div class="po-note">${o.mode === "choose" ? (anyVariantGift ? "You can choose the free item and its variant at checkout." : "You can choose the free item at checkout.") : "The free gift is added to your order automatically."}</div></div>`;
            });
            if (combos.length) {
                html += `<div class="po-card g"><div class="po-title">💞 Goes well with</div><div class="po-combos">` +
                    combos.map(c => `<a href="product-details.html?slug=${encodeURIComponent(c.slug)}" class="po-combo"><img src="${esc(Live.abs(c.image))}" alt="${esc(c.name)}" loading="lazy"><span>${esc(c.name)}</span></a>`).join("") + `</div></div>`;
            }
            wrap.innerHTML = html;
            wrap.hidden = !html;
        } catch (e) { wrap.hidden = true; }
    }

    /* related products from the server (same category / tags); the client-side guess above is the fallback */
    (async function paintRelated() {
        try {
            const r = await Live.http(`/api/ecom/products/${encodeURIComponent(p.slug)}/related/?limit=6`, { auth: false });
            const rows = r.ok && Array.isArray(r.data.data) ? r.data.data : [];
            if (!rows.length) return;
            const cards = rows.filter(x => x.id !== p.id).map(x => productCard(Live.normList(x))).join("");
            if (!cards) return;
            let grid = $("#relatedGrid");
            if (!grid) {
                const host = $("#relatedTitle") || null;
                if (host) return;
                const wrap = document.createElement("div");
                wrap.innerHTML = `<h2 id="relatedTitle">You may also like</h2><div class="grid" id="relatedGrid" style="margin-bottom:40px"></div>`;
                $("#productPage") ? $("#productPage").appendChild(wrap) : document.querySelector("main").appendChild(wrap);
                grid = $("#relatedGrid");
            }
            grid.innerHTML = cards;
        } catch (e) { }
    })();

    paintCustomize();
    paintBuy();
    if (p.hasVariants && sessionStorage.getItem("prompt_variant_on_load")) {
        sessionStorage.removeItem("prompt_variant_on_load");
        setTimeout(needOption, 300);
    }
    paintGifts();
    paintOffers();
    watchSticky();
    initImageZoom();
    // wait for the pixel to be ready, otherwise ViewContent is skipped
    const viewCmp = cmpOpts(current());
    Promise.resolve(window.__TRACKING_READY__).then(() => {
        if (typeof window.bxTrackViewItem === "function") window.bxTrackViewItem(p, viewCmp);
    });

    root.addEventListener("click", async e => {
        const opt = e.target.closest(".opt[data-g]");
        if (opt && !opt.disabled) {
            clearVariantAlert();
            const g = opt.dataset.g, val = opt.dataset.v;
            if (S.sel[g] === val) {
                delete S.sel[g];
                S.img = 0;
                paintGallery(); paintBuy();
                return;
            }
            S.sel[g] = val;
            if (!current()) {
                const pick = p.variants.filter(v => v.attributes[g] === val).sort((a, b) => (b.stock > 0) - (a.stock > 0))[0];
                if (pick) S.sel = { ...pick.attributes };
            }
            jumpToVariantImage();
            if (current() && typeof window.bxTrackVariantView === "function") window.bxTrackVariantView(p, current());
            paintGallery(); paintBuy();
            return;
        }
        const th = e.target.closest("[data-th]");
        if (th) { S.img = Number(th.dataset.th); paintGallery(); return; }

        if (e.target.closest("#mn")) { S.qty = Math.max(BXChannel.floor(p), S.qty - 1); return paintBuy(); }
        if (e.target.closest("#pl")) {
            const stock = stockOf(current());
            if (stock > 0 && S.qty >= stock) return toast(`Only ${stock} in stock`);
            S.qty = Math.min(BXChannel.maxQty, S.qty + 1); return paintBuy();
        }

        if (e.target.closest("#shareBtn")) return shareProduct(p.name);
        const mode = e.target.closest("[data-mode]");
        if (mode) {
            S.custom = mode.dataset.mode === "custom";
            $$("[data-mode]").forEach(b => b.setAttribute("aria-pressed", String(b === mode)));
            $("#cfHint").hidden = !S.custom;
            paintBuy();
            return;
        }

        if (e.target.closest("#ad,#adS")) {
            const v = current();
            if (p.hasVariants && !v) return needOption();
            const custom = readCustom();
            if (!custom.ok) return;
            const r = await Live.cart.add(p, v, S.qty, custom.custom, cmpOpts(v));
            toast(r.status ? BXChannel.addedMessage() : r.message);
            if (r.status && typeof window.bxTrackAddToCart === "function") window.bxTrackAddToCart(p, v, S.qty, cmpOpts(v));
            return;
        }
        if (e.target.closest("#buyNow,#buyNowS")) {
            const v = current();
            if (p.hasVariants && !v) return needOption();
            const custom = readCustom();
            if (!custom.ok) return;
            sessionStorage.setItem("bx-buy-now", JSON.stringify(Live.cart.line(p, v, S.qty, custom.custom, cmpOpts(v))));
            return goTo("checkout.html?buy=1");
        }
        if (e.target.closest("#wishBtn")) {
            const v = current();
            if (p.hasVariants && !v) return needOption();
            const on = toggleWish(p.id, p, v);
            $("#wishBtn").textContent = on ? "♥" : "♡";
            return toast(on ? "Saved to wishlist" : "Removed from wishlist");
        }
    });


    root.addEventListener("change", e => {
        if (e.target.id !== "qn") return;
        S.qty = Math.floor(Number(e.target.value)) || 1;
        paintBuy();
    });

    $$(".ptab-nav button").forEach(b => b.addEventListener("click", () => {
        $$(".ptab-nav button").forEach(x => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-selected", String(on)); });
        $$("#ptabs .pane").forEach(pane => pane.classList.toggle("on", pane.id === "pane-" + b.dataset.tab));
    }));
}

document.addEventListener("DOMContentLoaded", renderProduct);

function shareProduct(name) {
    const url = location.href;
    if (navigator.share) {
        navigator.share({ title: name, url }).catch(() => null);
        return;
    }
    const el = openPopup("sharePopup",
        `<h3>Share this product</h3><div class="share-row">` +
        `<a class="ghost g" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(name + " " + url)}">WhatsApp</a>` +
        `<a class="ghost g" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}">Facebook</a>` +
        `<button type="button" class="ghost g" data-copy>Copy link</button></div>` +
        `<button type="button" class="ghost g" data-close style="margin-top:12px">Close</button>`);
    el.addEventListener("click", async e => {
        if (e.target.closest("[data-close]")) return el.remove();
        if (!e.target.closest("[data-copy]")) return;
        try { await navigator.clipboard.writeText(url); toast("Link copied"); } catch (err) { toast("Could not copy the link"); }
        el.remove();
    });
}