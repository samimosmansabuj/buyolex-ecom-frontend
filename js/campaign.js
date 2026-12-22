/* Campaign module: server clock + countdowns, home section, /campaigns, /campaign/<slug>.
   API: GET /api/ecom/campaigns/ and /api/ecom/campaigns/<slug>/ */
   (function () {
    "use strict";
    if (window.BXCampaign) return;

    const LIST_PATH = "/api/ecom/campaigns/";
    const num = (v, d) => { const n = Number(v); return isFinite(n) ? n : (d == null ? 0 : d); };
    const pretty = s => String(s || "").split(/[-_]+/).filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
    const img = p => (typeof resolveAssetUrl === "function" ? resolveAssetUrl(p) : p) || "";
    const campaignUrl = slug => "campaign.html?slug=" + encodeURIComponent(slug);
    const productHref = (pslug, cslug) => "product-details.html?slug=" + encodeURIComponent(pslug) + (cslug ? "&campaign=" + encodeURIComponent(cslug) : "");

    function ensureCss() { if (typeof ensureCampaignCss === "function") ensureCampaignCss(); }

    async function fetchJson(path) {
        const res = await fetch(String(window.API_BASE || "").replace(/\/+$/, "") + path, { cache: "no-store" });
        let json = null;
        try { json = await res.json(); } catch (e) { json = null; }
        if (json) {
            const sn = json.server_now || (json.data && json.data.campaign && json.data.campaign.server_now);
            if (sn) setServerNow(sn);
        }
        return { ok: res.ok, status: res.status, json };
    }

    /* ---- server clock (fixes a wrong device clock) ---- */
    let offset = 0;
    function setServerNow(iso) { const t = Date.parse(iso); if (isFinite(t)) offset = t - Date.now(); }
    const now = () => Date.now() + offset;

    /* ---- countdown ticker: elements with data-cmp-count="<epoch ms>" ---- */
    const pad = n => String(n).padStart(2, "0");
    function split(ms) {
        let s = Math.max(0, Math.floor(ms / 1000));
        const d = Math.floor(s / 86400); s -= d * 86400;
        const h = Math.floor(s / 3600); s -= h * 3600;
        const m = Math.floor(s / 60); s -= m * 60;
        return { d, h, m, s };
    }
    function paint(el, fmtName, ms) {
        const p = split(ms);
        if (fmtName === "boxes") {
            ["d", "h", "m", "s"].forEach(u => { const b = el.querySelector(`[data-u="${u}"]`); if (b) b.textContent = pad(p[u]); });
            return;
        }
        const txt = (p.d > 0 ? p.d + "d " : "") + pad(p.h) + "h " + pad(p.m) + "m " + pad(p.s) + "s";
        el.textContent = fmtName === "full-start" ? (ms > 0 ? "Starts in " + txt : "Starting…") : (ms > 0 ? "Ends in " + txt : "Ended");
    }
    function tick() {
        const t = now();
        document.querySelectorAll("[data-cmp-count]").forEach(el => {
            const target = Number(el.getAttribute("data-cmp-count"));
            if (!isFinite(target)) return;
            const ms = target - t;
            paint(el, el.getAttribute("data-cmp-fmt") || "full-end", Math.max(0, ms));
            if (ms <= 0 && !el.__done) {
                el.__done = true;
                document.dispatchEvent(new CustomEvent("bxcampaign:expired", { detail: { el, kind: el.getAttribute("data-cmp-kind") || "", slug: el.getAttribute("data-cmp-slug") || "" } }));
            }
        });
    }
    let started = false;
    function startTicker() {
        if (started) return;
        started = true;
        setInterval(tick, 1000);
        document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
    }
    function countAttrs(iso, f, kind, slug) {
        const t = Date.parse(iso);
        return isFinite(t) ? `data-cmp-count="${t}" data-cmp-fmt="${f}" data-cmp-kind="${kind}" data-cmp-slug="${esc(slug || "")}"` : "";
    }
    const boxesHtml = (iso, kind, slug) => `<div class="cmp-boxes" ${countAttrs(iso, "boxes", kind, slug)}>` +
        [["d", "Days"], ["h", "Hours"], ["m", "Mins"], ["s", "Secs"]].map(x => `<div class="cmp-box"><b data-u="${x[0]}">00</b><span>${x[1]}</span></div>`).join("") + `</div>`;

    /* ---- campaign list ---- */
    let cache = null, cacheAt = 0;
    async function getList(force) {
        if (!force && cache && Date.now() - cacheAt < 20000) return cache;
        const r = await fetchJson(LIST_PATH);
        if (!r.ok || !r.json || r.json.status === false) throw new Error("campaign list failed");
        const list = (Array.isArray(r.json.data) ? r.json.data : []).filter(c => c && (c.status === "live" || c.status === "upcoming"));
        list.sort((a, b) => {
            if (a.status !== b.status) return a.status === "live" ? -1 : 1;
            const ka = Date.parse(a.status === "live" ? a.end_at : a.start_at), kb = Date.parse(b.status === "live" ? b.end_at : b.start_at);
            return (ka || 0) - (kb || 0);
        });
        cache = list; cacheAt = Date.now();
        return list;
    }

    function rowHtml(c) {
        const pic = img(c.banner_desktop || c.thumbnail || c.banner_mobile);
        const live = c.status === "live";
        const chip = live ? `<span class="cmp-chip cmp-chip-live"><i></i>Live</span>` : `<span class="cmp-chip cmp-chip-soon">Coming soon</span>`;
        const count = `<span class="cmp-row-count" ${live ? countAttrs(c.end_at, "full-end", "end", c.slug) : countAttrs(c.start_at, "full-start", "start", c.slug)}></span>`;
        return `<a class="cmp-row" href="${campaignUrl(c.slug)}" aria-label="${esc(c.title)}">` +
            `<div class="cmp-row-media">${pic ? `<img src="${esc(pic)}" alt="" loading="lazy">` : ""}</div>` +
            `<div class="cmp-row-over"><div><div class="cmp-row-title">${esc(c.hero_title || c.title)}</div>` +
            (c.short_description ? `<div class="cmp-row-desc">${esc(c.short_description)}</div>` : "") + `</div>` +
            `<div class="cmp-row-side">${chip}${count}<span class="cmp-row-go">Shop now →</span></div></div></a>`;
    }

    function message(icon, title, text, action) {
        return `<div class="cmp-msg"><div class="cmp-msg-ic">${icon}</div><h2>${esc(title)}</h2><p>${esc(text)}</p>${action || ""}</div>`;
    }

    async function initHome() {
        const sec = document.getElementById("campaignsSection"), grid = document.getElementById("campaignsGrid");
        if (!sec || !grid) return;
        async function render(force) {
            let list = [];
            try { list = await getList(force); } catch (e) { list = []; }
            const flags = typeof SECTION_FLAGS !== "undefined" ? SECTION_FLAGS : {};
            sec.hidden = !list.length || flags.campaigns === false;
            grid.innerHTML = list.slice(0, 6).map(rowHtml).join("");
            const more = document.getElementById("campaignsViewAll");
            if (more) more.hidden = list.length <= 2;
            tick();
        }
        await render(false);
        let t = null;
        document.addEventListener("bxcampaign:expired", e => {
            if (!sec.contains(e.detail.el)) return;
            clearTimeout(t); t = setTimeout(() => render(true), 1500);
        });
    }

    async function initListPage() {
        const box = document.getElementById("cmpListPage");
        if (!box) return;
        box.innerHTML = `<div class="cmp-loading"><div class="cmp-spin"></div></div>`;
        async function render(force) {
            let list;
            try { list = await getList(force); }
            catch (e) {
                box.innerHTML = message("😕", "Could not load campaigns", "Please check your connection and try again.", `<button type="button" class="cmp-btn" id="cmpRetry">Try again</button>`);
                document.getElementById("cmpRetry").onclick = () => render(true);
                return;
            }
            box.innerHTML = list.length
                ? `<div class="cmp-rows">${list.map(rowHtml).join("")}</div>`
                : message("🛍️", "No campaigns right now", "New offers are coming. Check back soon.", `<a class="cmp-btn" href="all_product.html">Browse all products</a>`);
            tick();
        }
        await render(false);
        let t = null;
        document.addEventListener("bxcampaign:expired", e => {
            if (!box.contains(e.detail.el)) return;
            clearTimeout(t); t = setTimeout(() => render(true), 1500);
        });
    }

    /* ---- one campaign page ---- */
    const PAGE = { slug: "", products: new Map(), campaign: null, retry: 0, expectLive: false };

    function slugFromLocation() {
        const m = location.pathname.match(/\/campaign\/([^/?#]+)/i);
        if (m && m[1]) { try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } }
        return new URLSearchParams(location.search).get("slug") || "";
    }

    function heroHtml(c, withButton) {
        const desk = img(c.banner_desktop), mob = img(c.banner_mobile);
        const title = c.hero_title || c.title, sub = c.hero_subtitle || c.short_description || "";
        const btn = withButton && c.hero_button_text ? `<button type="button" class="cmp-hero-btn" data-cmp-scroll="cmpProducts">${esc(c.hero_button_text)}</button>` : "";
        const pic = desk || mob
            ? `<picture>${mob ? `<source media="(max-width: 768px)" srcset="${esc(mob)}">` : ""}<img src="${esc(desk || mob)}" alt="${esc(c.title)}"></picture>` : "";
        const showText = !pic || c.hero_title || c.hero_subtitle || btn;
        return `<section class="cmp-hero${pic ? "" : " cmp-hero-plain"}">${pic}` +
            (showText ? `<div class="cmp-hero-text${pic ? " cmp-hero-over" : ""}"><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ""}${btn}</div>` : "") + `</section>`;
    }

    function productCardHtml(p, cslug) {
        const cp = p.campaign_pricing || {};
        const href = productHref(p.slug, cslug);
        const price = cp.campaign_price != null ? num(cp.campaign_price) : num(p.discount_price || p.price);
        const strike = num(cp.strike_price);
        const showStrike = strike > price;
        const limited = cp.stock_limit != null;
        const left = limited ? Math.max(0, num(cp.stock_left != null ? cp.stock_left : cp.stock_limit)) : null;
        const out = limited && left <= 0;
        const stock = out ? `<div class="cmp-stock cmp-stock-out">Campaign stock finished</div>`
            : limited ? `<div class="cmp-stock cmp-stock-low">Only ${left} left</div>` : `<div class="cmp-stock">Limited-time price</div>`;
        const image = img(p.image);
        const emoji = "🛍";
        return `<a class="card g cmp-card${out ? " cmp-card-out" : ""}" href="${esc(href)}" data-pid="${esc(p.id)}">` +
            (showStrike && cp.badge_text ? `<span class="cmp-ribbon">${esc(cp.badge_text)}</span>` : "") +
            (cp.gifts_included === true && p.has_gift === true ? `<span class="cmp-gift">🎁 Free gift</span>` : "") +
            `<div class="img" style="${gradStyle({ image })}">${image ? `<img src="${esc(image)}" alt="${esc(p.name)}" loading="lazy">` : emoji}</div>` +
            `<h3>${esc(p.name)}</h3><div class="meta">${esc((p.category && p.category.name) || "")}</div>${stock}` +
            `<div class="pr"><span><b>${fmt(price)}</b>${showStrike ? `<s>${fmt(strike)}</s>` : ""}</span>` +
            (out ? "" : `<button type="button" data-cmp-add="${esc(p.id)}" aria-label="Add ${esc(p.name)} to cart">+</button>`) + `</div></a>`;
    }

    function cols(n) { n = Math.max(1, Number(n) || 1); return `--c-d:${Math.min(n, 5)};--c-t:${Math.min(n, 4)};--c-m:${Math.min(n, 2)};`; }

    function liveView(c, products) {
        PAGE.products = new Map(products.map(p => [Number(p.id), p]));
        const grid = products.length
            ? `<div class="cmp-grid" id="cmpProducts" style="${cols(products.length)}">${products.map(p => productCardHtml(p, c.slug)).join("")}</div>`
            : `<div id="cmpProducts">${message("🛒", "Products are being added", "Please check back in a moment.", "")}</div>`;
        return heroHtml(c, true) +
            `<div class="cmp-countbar g"><div class="cmp-countbar-l"><span class="cmp-chip cmp-chip-live"><i></i>Live</span><span>Offer ends in</span></div>${boxesHtml(c.end_at, "end", c.slug)}</div>` +
            `<div class="lp-section"><div class="lp-head" style="display:flex;justify-content:space-between;align-items:baseline;gap:10px"><h2 class="lp-title">${esc(c.title)}</h2>` +
            `<span class="cmp-count-note">${products.length} product${products.length === 1 ? "" : "s"}</span></div>${grid}</div>`;
    }

    function upcomingView(c) {
        return heroHtml(c, false) +
            `<div class="cmp-soon g"><span class="cmp-chip cmp-chip-soon">Coming soon</span><h2>${esc(c.title)} starts in</h2>${boxesHtml(c.start_at, "start", c.slug)}` +
            `<p class="cmp-soon-note">The products and prices will appear here the moment the campaign starts.</p>` +
            `<a class="cmp-btn cmp-btn-ghost" href="all_product.html">Browse the store meanwhile</a></div>`;
    }

    const endedView = text => message("🎉", "This campaign has ended", text || "Thank you for being with us. Please check our other offers.",
        `<div class="cmp-msg-actions"><a class="cmp-btn" href="all_product.html">Back to the store</a><a class="cmp-btn cmp-btn-ghost" href="campaigns.html">Other campaigns</a></div>`);
    const notFoundView = () => message("🔍", "Campaign not found", "This campaign does not exist or is not available.", `<a class="cmp-btn" href="all_product.html">Back to the store</a>`);

    let retryTimer = null;
    function scheduleRetry() {
        clearTimeout(retryTimer);
        if (PAGE.retry >= 8) {
            PAGE.retry = 0; PAGE.expectLive = false;
            const note = document.querySelector("#cmpPage .cmp-soon-note");
            if (note) note.textContent = "Taking longer than expected. Please refresh the page.";
            return;
        }
        PAGE.retry++;
        retryTimer = setTimeout(() => loadPage(true), 2000);
    }

    async function loadPage(isRefetch) {
        const root = document.getElementById("cmpPage");
        if (!root) return;
        if (!PAGE.slug) { root.innerHTML = notFoundView(); return; }
        if (!isRefetch) root.innerHTML = `<div class="cmp-loading"><div class="cmp-spin"></div></div>`;

        let r;
        try { r = await fetchJson(LIST_PATH + encodeURIComponent(PAGE.slug) + "/"); }
        catch (e) {
            if (isRefetch) return scheduleRetry();
            root.innerHTML = message("😕", "Could not load this campaign", "Please check your connection and try again.", `<button type="button" class="cmp-btn" id="cmpRetry">Try again</button>`);
            document.getElementById("cmpRetry").onclick = () => loadPage(false);
            return;
        }
        if (r.status === 410) { root.innerHTML = endedView(r.json && r.json.message); document.title = "Campaign ended — Buyolex"; return; }
        if (r.status === 404) { root.innerHTML = notFoundView(); return; }
        if (!r.ok || !r.json || r.json.status === false || !r.json.data || !r.json.data.campaign) {
            if (isRefetch) return scheduleRetry();
            root.innerHTML = message("😕", "Could not load this campaign", "Please try again in a moment.", `<button type="button" class="cmp-btn" id="cmpRetry">Try again</button>`);
            document.getElementById("cmpRetry").onclick = () => loadPage(false);
            return;
        }
        const c = r.json.data.campaign, products = Array.isArray(r.json.data.products) ? r.json.data.products : [];
        PAGE.campaign = c;
        document.title = c.title + " — Buyolex";
        if (c.status === "live") { PAGE.retry = 0; PAGE.expectLive = false; root.innerHTML = liveView(c, products); }
        else if (c.status === "upcoming") {
            if (PAGE.expectLive) return scheduleRetry();
            root.innerHTML = upcomingView(c);
        } else root.innerHTML = notFoundView();
        tick();
    }

    async function addFromCard(id) {
        const p = PAGE.products.get(Number(id));
        if (!p) return;
        const cp = p.campaign_pricing || {};
        const slug = PAGE.slug;
        if (p.has_variants) { goTo(productHref(p.slug, slug)); return; }   // the customer picks an option on the product page
        const prod = { id: p.id, slug: p.slug, name: p.name, image: img(p.image), price: num(cp.campaign_price || p.discount_price || p.price), oldPrice: null, stock: null, hasVariants: false };
        const cmp = {
            slug, title: (PAGE.campaign && PAGE.campaign.title) || pretty(slug), surface: "campaign_page", price: num(cp.campaign_price),
            strike: num(cp.strike_price), badge: cp.badge_text || "", left: cp.stock_left == null ? undefined : num(cp.stock_left)
        };
        const r = await Live.cart.add(prod, null, 1, "", cmp);
        toast(r.status ? "Added to cart" : r.message);
        if (r.status && typeof window.bxTrackAddToCart === "function") window.bxTrackAddToCart(prod, null, 1, cmp);
    }

    function initPage() {
        const root = document.getElementById("cmpPage");
        if (!root) return;
        PAGE.slug = slugFromLocation();
        root.addEventListener("click", e => {
            const add = e.target.closest("[data-cmp-add]");
            if (add) { e.preventDefault(); e.stopPropagation(); addFromCard(add.getAttribute("data-cmp-add")); return; }
            const sc = e.target.closest("[data-cmp-scroll]");
            if (sc) { const t = document.getElementById(sc.getAttribute("data-cmp-scroll")); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }
        });
        document.addEventListener("bxcampaign:expired", e => {
            if (!root.contains(e.detail.el)) return;
            const note = root.querySelector(".cmp-soon-note");
            if (e.detail.kind === "start") { if (note) note.textContent = "Starting now…"; PAGE.retry = 0; PAGE.expectLive = true; loadPage(true); }
            else if (e.detail.kind === "end") { PAGE.retry = 0; PAGE.expectLive = false; loadPage(true); }
        });
        loadPage(false);
    }

    function boot() {
        ensureCss();
        startTicker();
        initHome(); initListPage(); initPage();
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

    window.BXCampaign = { getList, campaignUrl, productHref, setServerNow, now, countAttrs, tick, startTicker, pretty, fetchJson };
})();