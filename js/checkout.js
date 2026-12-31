let appliedCoupon = null;
let checkoutSummary = { items: [], subtotal: 0, delivery_charge: 0 };

function checkoutLines() {
    if (new URLSearchParams(location.search).get("buy") === "1") {
        try {
            const one = JSON.parse(sessionStorage.getItem("bx-buy-now") || "null");
            if (one && one.id && one.q > 0) return [{ ...one, __buyNow: true }];
        } catch (e) {  }
    }
    return selectedLines();
}

const qtyKey = i => String(i.product_id) + ":" + (i.variant_id || 0) + ":" + (i.is_customized ? 1 : 0) + ":" + (i.campaign || "");

const ckCustomState = {};
const ckLineId = i => (i.cart_id != null ? "c" + i.cart_id : "g" + i.line_index);
const ckNoteKey = i => String(i.cart_id != null ? i.cart_id : i.line_index);
const ckCustomItems = () => checkoutSummary.items.filter(i => i.is_customized && !i.is_gift);

function ckCustomBlock(i) {
    if (!i.is_customized || i.is_gift) return "";
    const id = ckLineId(i), st = ckCustomState[id] || { f: {}, note: "" };
    const fields = Array.isArray(i.customization_fields) ? i.customization_fields : [];
    const extra = Number(i.customization_price || 0);
    const body = fields.length
        ? fields.map((f, n) => {
            const val = st.f[n] != null ? st.f[n] : "";
            const attrs = `data-ck-line="${id}" data-ck-field="${n}"`;
            const ph = esc(f.placeholder || "");
            const input = f.type === "textarea" ? `<textarea ${attrs} maxlength="500" placeholder="${ph}">${esc(val)}</textarea>`
                : f.type === "select" ? `<select ${attrs}><option value="">Select...</option>${(f.options || []).map(o => `<option value="${esc(o)}"${o === val ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`
                : f.type === "number" ? `<input type="number" ${attrs} value="${esc(val)}" placeholder="${ph}">`
                : `<input type="text" ${attrs} maxlength="200" value="${esc(val)}" placeholder="${ph}">`;
            return `<label class="ck-cf" data-ck-wrap="${id}-${n}"><span class="ck-cf-l">${esc(f.label)}${f.required ? ` <span class="cf-req">*</span>` : ""}</span>${input}</label>`;
        }).join("")
        : `<label class="ck-cf" data-ck-wrap="${id}-note"><textarea data-ck-line="${id}" maxlength="1000" placeholder="${esc(i.customization_placeholder || "Write what you want customized...")}">${esc(st.note || i.customization_note || "")}</textarea></label>`;
    return `<div class="ck-custom" data-ck-box="${id}"><div class="ck-custom-head">✏️ ${i.customization_mode === "mandatory" ? "Customization details" : "Customized"} — ${esc(i.product)}` +
        `${extra > 0 ? ` <span class="ck-custom-chip">+${fmt(extra)} each</span>` : ""}</div>${body}</div>`;
}

document.addEventListener("input", e => {
    const el = e.target;
    if (!el || !el.dataset || el.dataset.ckLine === undefined) return;
    const st = (ckCustomState[el.dataset.ckLine] = ckCustomState[el.dataset.ckLine] || { f: {}, note: "" });
    if (el.dataset.ckField !== undefined) st.f[el.dataset.ckField] = el.value; else st.note = el.value;
    if (String(el.value || "").trim()) el.closest(".ck-cf").classList.remove("bad");
});
document.addEventListener("change", e => { if (e.target && e.target.dataset && e.target.dataset.ckLine !== undefined) e.target.dispatchEvent(new Event("input", { bubbles: true })); });

function ckComposeNote(i) {
    const st = ckCustomState[ckLineId(i)] || { f: {}, note: "" };
    const fields = Array.isArray(i.customization_fields) ? i.customization_fields : [];
    if (!fields.length) return String(st.note || i.customization_note || "").trim().slice(0, 1000);
    return fields.map((f, n) => { const v = String(st.f[n] || "").trim(); return v ? `${f.label}: ${v}` : ""; }).filter(Boolean).join("\n").slice(0, 1000);
}

function ckCollectNotes() {
    const out = {};
    ckCustomItems().forEach(i => { out[ckNoteKey(i)] = ckComposeNote(i); });
    return out;
}

function ckValidateCustom() {
    for (const i of ckCustomItems()) {
        const id = ckLineId(i), st = ckCustomState[id] || { f: {}, note: "" };
        const fields = Array.isArray(i.customization_fields) ? i.customization_fields : [];
        let bad = null;
        if (fields.length) {
            fields.forEach((f, n) => {
                if (f.required && !String(st.f[n] || "").trim()) {
                    const w = document.querySelector(`[data-ck-wrap="${id}-${n}"]`);
                    if (w) { w.classList.add("bad"); bad = bad || w; }
                }
            });
            if (!bad && !ckComposeNote(i)) { bad = document.querySelector(`[data-ck-wrap="${id}-0"]`); if (bad) bad.classList.add("bad"); }
        } else if (!ckComposeNote(i)) {
            bad = document.querySelector(`[data-ck-wrap="${id}-note"]`);
            if (bad) bad.classList.add("bad");
        }
        if (bad || !ckComposeNote(i)) {
            toast(`Please write the customization for ${i.product}`);
            const target = bad || document.querySelector(`[data-ck-box="${id}"]`);
            if (target) { target.scrollIntoView({ behavior: "smooth", block: "center" }); const f = target.querySelector("input,textarea,select"); if (f) f.focus(); }
            return false;
        }
    }
    return true;
}

function emptyCheckoutHtml() {
    return `<div class="done"><h1 style="font-size:24px">Your cart is empty</h1><p class="mute" style="margin:12px 0 24px">Add something you love and it will show up here.</p><a class="cta" href="all_product.html">Start shopping</a></div>`;
}

async function renderCheckout() {
    ensureCampaignCss();
    const root = $("#checkout-root");
    if (!root) return;

    if (!checkoutLines().length) { root.innerHTML = emptyCheckoutHtml(); return; }
    await loadDistricts();

    root.innerHTML =
        `<div id="ckPriceChange" role="alert" aria-live="polite"></div><div id="ckOffers"></div>` +
        `<section class="panel g ck-prods" id="checkoutProducts"><h2>Your items</h2><div id="ckItems"><p class="mute">Loading checkout...</p></div></section>` +
        `<div class="cartw"><form class="panel g" id="co" novalidate><h2>Delivery Information</h2><div class="form">` +
        `<label class="full">Full name<input id="ckName" name="name" autocomplete="name" placeholder="Your full name"></label>` +
        `<label>Phone<input id="ckPhone" name="phone" type="tel" autocomplete="tel" placeholder="01XXXXXXXXX"></label>` +
        `<label class="full" id="savedWrap" hidden>Saved address<select id="ckSaved"><option value="">Choose a saved address</option></select></label>` +
        `<label class="full">Delivery address<input id="ckAddress" name="address" autocomplete="street-address" placeholder="House, road, area"></label>` +
        `<label class="full">District<select id="ckDistrict" name="district">${districtOptions()}</select></label>` +
        `<label class="full">Order note (optional)<textarea id="ckNote" name="note" maxlength="1000" rows="3" placeholder="Any special request, e.g. delivery time"></textarea></label>` +
        `</div>` +
        `<div class="delivery-box"><span id="deliveryChargeLabel">Delivery Charge:</span> <b id="deliveryChargeText">৳ 0</b></div>` +
        `<div class="lab" style="margin-top:22px">Payment</div>` +
        `<div class="pay" id="py"><button type="button" data-pay="cod" aria-pressed="true">Cash on delivery</button></div>` +
        `<p class="mute small" style="margin-top:12px;line-height:1.5">Pay in cash when your order arrives. We will call to confirm your order.</p>` +
        `</form>` +
        `<aside class="panel g sum"><h2>Order summary</h2>` +
        `<div class="coupon"><input id="ckCoupon" placeholder="Coupon code" autocomplete="off" aria-label="Coupon code"><button type="button" class="ghost g" id="couponBtn">Apply</button></div>` +
        `<div class="coupon-msg" id="couponMsg" role="status"></div>` +
        `<div class="r"><span>Subtotal</span><span id="ckSub"></span></div>` +
        `<div class="r" id="ckDiscRow" hidden><span>Coupon <b id="ckCode"></b></span><span id="ckDisc"></span></div>` +
        `<div class="r" id="ckAfterRow" hidden><span>Subtotal after discount</span><span id="ckAfter"></span></div>` +
        `<div class="r"><span id="ckShipLabel">Delivery Charge</span><span id="ckShip"></span></div>` +
        `<div class="delivery-breakdown-wrap" id="deliveryBreakdownWrap"><button type="button" class="delivery-breakdown-toggle" id="deliveryToggle" aria-expanded="false"><span>Delivery Charge Details</span><span id="deliveryArrow" aria-hidden="true">▼</span></button>` +
        `<div class="delivery-breakdown-list" id="deliveryBreakdown" hidden></div></div>` +
        `<div class="r tot"><span>Total</span><span id="ckTotal"></span></div>` +
        `<button type="submit" form="co" class="cta" id="placeBtn" style="width:100%;margin-top:18px">Place order</button>` +
        `<p class="mute small" style="margin:12px 0 0">Cash on Delivery available across Bangladesh</p></aside></div>`;

    bindCheckout();
    loadCheckoutSummary();
    prefillFromAccount();
}

async function loadCheckoutSummary() {
    const district = $("#ckDistrict") ? $("#ckDistrict").value : "";
    const r = await apiCheckoutSummary({ items: checkoutLines(), district });
    if (!r.status) { summaryFailed(r.message || "Checkout failed"); return; }
    checkoutSummary = r.data;

    $("#ckItems").innerHTML = checkoutSummary.items.map(i => {
        const variant = i.variant && typeof i.variant === "object" ? Object.values(i.variant).join(" / ") : "";
        return `<div class="ck-line"><div class="t" style="${gradStyle(i)};overflow:hidden">${thumbInner(i)}</div>` +
            `<span>${esc(i.product)}${variant ? ` <small class="mute">(${esc(variant)})</small>` : ""}${i.customization_note ? `<small class="line-note">✏️ ${esc(i.customization_note)}</small>` : ""}${i.is_gift ? ` <small class="gift-tag">🎁 Free gift</small>` : ""} × ${i.quantity}${i.is_gift ? "" : campaignLineTag({ cmp: i.campaign, ct: i.campaign_title, cb: i.badge_text, cv: i.campaign_valid, cr: i.campaign_reason, cm: i.campaign_message, crem: i.campaign_stock_left, nu: i.normal_unit_price })}</span><b>${i.is_gift ? "FREE" : fmt(i.total)}</b></div>` +
            (i.is_customized && Number(i.customization_price) > 0 && Number(i.quantity) > 0 ? `<div class="ck-base">Base ${fmt(Math.round(i.total / i.quantity - i.customization_price))} + Customization ${fmt(i.customization_price)}</div>` : "") +
            (i.is_gift ? "" : `<div class="ck-qty"><button type="button" class="ck-qty-btn" data-ck-qty="-1" data-key="${esc(qtyKey(i))}" ${Number(i.quantity) <= 1 ? "disabled" : ""} aria-label="Decrease quantity">−</button>${BXChannel.isWholesale ? BXChannel.quantityInput(i.quantity, `data-ck-input="${esc(qtyKey(i))}"`) : `<span class="ck-qty-n">${i.quantity}</span>`}<button type="button" class="ck-qty-btn" data-ck-qty="1" data-key="${esc(qtyKey(i))}" aria-label="Increase quantity">+</button></div>`) + ckCustomBlock(i);
    }).join("");

    renderDeliveryChargeText();
    const rows = checkoutSummary.items.filter(i => Number(i.delivery_charge) > 0);
    $("#deliveryBreakdown").innerHTML = deliveryGroupsHtml() || (rows.length
        ? rows.map(i => `<div class="delivery-item"><span>${esc(i.product)}</span><span>${fmt(i.delivery_charge)}</span></div>`).join("")
        : `<div class="delivery-item">No delivery charge</div>`);
    renderOffers(checkoutSummary.offers || []);

    await revalidateCoupon();
    updateTotals();

    if (!loadCheckoutSummary.tracked && checkoutSummary.items.length) {
        loadCheckoutSummary.tracked = true;
        if (typeof window.bxTrackCheckout === "function") window.bxTrackCheckout(checkoutSummary.items, checkoutSummary.subtotal);
    }
}

/* campaign delivery: the server groups the products (regular items / campaign items) */
function summaryFailed(message) {
    toast(message);
    checkoutSummary = { items: [], subtotal: 0, delivery_charge: 0 };
    $("#ckItems").innerHTML = `<div class="ck-fail"><b>${esc(message)}</b><div class="btn-row"><a class="ghost g" href="cart.html">Back to cart</a><button type="button" class="ghost g" id="ckRetry">Try again</button></div></div>`;
    $("#ckRetry").onclick = () => loadCheckoutSummary();
}

function deliveryPreview() {
    const info = checkoutSummary.delivery_info;
    return !!(info && !info.district_selected && Array.isArray(info.groups) && info.groups.length && info.varies);
}

function renderDeliveryChargeText() {
    const info = checkoutSummary.delivery_info;
    const preview = deliveryPreview();
    let label = "Delivery Charge";
    if (preview) {
        const cheapest = info.groups[0].districts || [];
        if (cheapest.length > 0 && cheapest.length <= 2) label = `Inside ${cheapest.join(" & ")} Delivery Charge`;
    }
    $("#deliveryChargeLabel").textContent = label + ":";
    $("#ckShipLabel").textContent = label;
    $("#deliveryBreakdownWrap").hidden = preview;
}

function deliveryGroupsHtml() {
    const db = checkoutSummary.delivery_breakdown;
    if (!(checkoutSummary.has_campaign && db && Array.isArray(db.groups) && db.groups.length)) return "";
    const onlyOrderLine = db.groups.length === 1 && db.groups[0].type === "normal" && db.groups[0].count_mode === "ORDER_WISE";
    return db.groups.map(g => {
        if (onlyOrderLine) return `<div class="delivery-item"><span>Delivery charge</span><span>${fmt(g.amount)}</span></div>`;
        const names = (g.products || []).map(p => esc(p.name)).join(", ");
        return `<div class="delivery-item"><span>${esc(g.label)}${names ? ` <small class="mute">${names}</small>` : ""}${g.waived ? ` <small class="mute">No extra charge, covered by the campaign delivery charge.</small>` : ""}</span>` +
            `<span>${g.waived ? "Free" : fmt(g.amount)}</span></div>`;
    }).join("");
}

/* ---- offers (buy X get Y free): free item chooser ---- */
function renderOffers(offers) {
    const box = $("#ckOffers");
    if (!box) return;
    ensureCampaignCss();
    const picks = Live.offerPicks.get();
    offers.forEach(o => { if (o.mode === "choose" && o.matched_tier) picks[o.id] = o.picks || []; else delete picks[o.id]; });
    Live.offerPicks.set(picks);

    let html = "";
    offers.forEach(o => {
        const what = o.count_mode === "variant" ? "same-variant " : (o.count_mode === "product" ? "same-product " : "");
        const href = o.link && o.link.slug ? "product-details.html?slug=" + encodeURIComponent(o.link.slug) : "";
        const title = href ? `<a class="of-title of-link" href="${esc(href)}">🎁 ${esc(o.name)}</a>` : `<div class="of-title">🎁 ${esc(o.name)}</div>`;
        const nudge = o.next_tier
            ? `<div class="of-nudge">Buy ${Number(o.next_tier.need_more)} more ${what}item${Number(o.next_tier.need_more) === 1 ? "" : "s"} to get ${o.mode === "choose" ? Number(o.next_tier.free_qty) + " free" : "more gifts"}!${o.next_tier.group ? ` <small>(${esc(o.next_tier.group)})</small>` : ""}</div>` : "";
        if (!o.matched_tier) { if (nudge) html += `<div class="of-card g">${title}${nudge}</div>`; return; }
        if (o.mode === "auto") {
            html += `<div class="of-card g">${title}<div class="of-sub">Free gift added: ${(o.auto_gifts || []).map(g => esc(g.name) + " × " + Number(g.quantity)).join(", ") || "—"}</div>${nudge}</div>`;
            return;
        }
        const pickMap = {};
        (o.picks || []).forEach(p => { pickMap[p.product_id + ":" + (p.variant_id || 0)] = p.quantity; });
        const left = Number(o.remaining) || 0;
        const tiles = [];
        (o.pool || []).forEach(p => {
            if (p.has_variants) (p.variants || []).forEach(v => tiles.push({ pid: p.product_id, vid: v.variant_id, img: v.image || p.image, name: `${p.name} (${v.label})`, ok: v.available, max: v.max_pick }));
            else tiles.push({ pid: p.product_id, vid: 0, img: p.image, name: p.name, ok: p.available, max: p.max_pick });
        });
        const tile = t => {
            const q = pickMap[t.pid + ":" + t.vid] || 0;
            return `<button type="button" class="of-tile${q ? " sel" : ""}${t.ok ? "" : " out"}" data-offer="${o.id}" data-pid="${t.pid}" data-vid="${t.vid}" data-max="${Number(t.max) || 1}" data-earned="${Number(o.earned_free) || 0}" data-left="${left}" title="${esc(t.name)}${t.ok ? "" : " (out of stock)"}" aria-label="${esc(t.name)}"${t.ok ? "" : " disabled"}>` +
                `<img src="${esc(Live.abs(t.img))}" alt="${esc(t.name)}" loading="lazy">${q > 1 ? `<b class="of-badge">${q}</b>` : ""}${q ? `<i class="of-tick">✓</i>` : ""}</button>`;
        };
        html += `<div class="of-card g">${title}<div class="of-sub">Choose ${Number(o.earned_free) || 0} free item${Number(o.earned_free) === 1 ? "" : "s"}: ` +
            `<b class="${left ? "of-left" : "of-done"}">${left ? left + " more to pick" : "all picked ✓"}</b></div>${nudge}<div class="of-tiles">${tiles.map(tile).join("")}</div></div>`;
    });
    box.innerHTML = html;
}

document.addEventListener("click", e => {
    const tile = e.target.closest(".of-tile");
    if (!tile) return;
    const oid = tile.dataset.offer, pid = Number(tile.dataset.pid), vid = Number(tile.dataset.vid) || null;
    const max = Number(tile.dataset.max), earned = Number(tile.dataset.earned), left = Number(tile.dataset.left);
    const picks = Live.offerPicks.get();
    let list = (picks[oid] || []).slice();
    const row = list.find(x => x.product_id === pid && (x.variant_id || null) === vid);
    if (row) {
        if (left > 0 && row.quantity < max) row.quantity += 1;
        else list = list.filter(x => x !== row);
    } else if (left > 0) list.push({ product_id: pid, variant_id: vid, quantity: 1 });
    else if (earned === 1) list = [{ product_id: pid, variant_id: vid, quantity: 1 }];
    else { toast("All free items are picked. Remove one first."); return; }
    picks[oid] = list.filter(x => x.quantity > 0);
    Live.offerPicks.set(picks);
    loadCheckoutSummary();
});

function currentTotals() {
    const subtotal = Number(checkoutSummary.subtotal) || 0;
    const discount = appliedCoupon ? Math.min(appliedCoupon.discount, subtotal) : 0;
    const shipping = Number(checkoutSummary.delivery_charge) || 0;
    return { subtotal, discount, after: subtotal - discount, shipping, total: subtotal - discount + shipping };
}

function updateTotals() {
    const t = currentTotals();
    $("#ckSub").textContent = fmt(t.subtotal);
    $("#ckDiscRow").hidden = !t.discount;
    $("#ckAfterRow").hidden = !t.discount;
    if (t.discount) { $("#ckCode").textContent = appliedCoupon.code; $("#ckDisc").textContent = "− " + fmt(t.discount); $("#ckAfter").textContent = fmt(t.after); }
    $("#ckShip").textContent = fmt(t.shipping);
    $("#deliveryChargeText").textContent = "৳ " + t.shipping;
    $("#ckTotal").textContent = fmt(t.total);
    $("#placeBtn").textContent = "Place order · " + fmt(t.total);
}

function toggleDeliveryBreakdown() {
    const box = $("#deliveryBreakdown");
    box.hidden = !box.hidden;
    $("#deliveryArrow").textContent = box.hidden ? "▼" : "▲";
    $("#deliveryToggle").setAttribute("aria-expanded", String(!box.hidden));
}

function setCouponMessage(text, ok) {
    const el = $("#couponMsg");
    el.textContent = text || "";
    el.className = "coupon-msg" + (text ? (ok ? " ok" : " bad") : "");
}

function couponContext() {
    return { phone: ($("#ckPhone") || {}).value || "", lines: checkoutLines() };
}

async function revalidateCoupon() {
    if (!appliedCoupon) return;
    if (!isValidPhone($("#ckPhone").value)) return;
    const r = await apiValidateCoupon(appliedCoupon.code, Number(checkoutSummary.subtotal) || 0, couponContext());
    if (r.status) appliedCoupon.discount = r.discount;
    else { appliedCoupon = null; $("#ckCoupon").readOnly = false; $("#couponBtn").textContent = "Apply"; setCouponMessage(r.message, false); }
}

async function toggleCoupon() {
    const btn = $("#couponBtn");

    if (appliedCoupon) {
        appliedCoupon = null;
        $("#ckCoupon").value = "";
        $("#ckCoupon").readOnly = false;
        btn.textContent = "Apply";
        setCouponMessage("");
        return updateTotals();
    }

    btn.disabled = true;
    try {
        const r = await apiValidateCoupon($("#ckCoupon").value, Number(checkoutSummary.subtotal) || 0, couponContext());
        if (!r.status) return setCouponMessage(r.message, false);
        appliedCoupon = { code: r.code, discount: r.discount };
        $("#ckCoupon").value = r.code;
        $("#ckCoupon").readOnly = true;
        btn.textContent = "Remove";
        setCouponMessage(`Coupon ${r.code} applied: you save ${fmt(r.discount)}`, true);
        updateTotals();
    } finally {
        btn.disabled = false;
    }
}

async function prefillFromAccount() {
    if (!isLoggedIn()) return;

    const p = await apiGetProfile();
    if (p.status) {
        $("#ckName").value = p.data.name || "";
        $("#ckPhone").value = p.data.phone || "";
        $("#ckPhone").readOnly = !!p.data.phone;
    }

    const a = await apiListAddresses();
    if (a.status && a.data.length) {
        $("#savedWrap").hidden = false;
        $("#ckSaved").innerHTML = '<option value="">Choose a saved address</option>' +
            a.data.map(x => `<option value="${esc(x.id)}">${esc(x.name)} — ${esc(x.address)}, ${esc(x.district)}</option>`).join("");
        $("#ckSaved").addEventListener("change", e => {
            const chosen = a.data.find(x => x.id === e.target.value);
            if (!chosen) return;
            $("#ckAddress").value = chosen.address;
            $("#ckDistrict").value = chosen.district;
            clearFieldErrors();
            loadCheckoutSummary();
        });
    }
}

function showFieldError(input, message) {
    const label = input.closest("label");
    input.classList.add("bad");
    let el = label.querySelector(".err");
    if (!el) { el = document.createElement("span"); el.className = "err"; label.appendChild(el); }
    el.textContent = message;
}

function clearFieldErrors() {
    $$("#co .bad").forEach(i => i.classList.remove("bad"));
    $$("#co .err").forEach(e => e.remove());
}

function validateCheckoutForm() {
    clearFieldErrors();
    let firstBad = null;
    const fail = (input, msg) => { showFieldError(input, msg); firstBad = firstBad || input; };

    if (!$("#ckName").value.trim()) fail($("#ckName"), "Enter your full name");
    if (!isValidPhone($("#ckPhone").value)) fail($("#ckPhone"), "Enter a valid phone number (01XXXXXXXXX)");
    if ($("#ckAddress").value.trim().length < 6) fail($("#ckAddress"), "Enter your full delivery address");
    if (!$("#ckDistrict").value) fail($("#ckDistrict"), "Select your district");

    if (firstBad) firstBad.focus();
    return !firstBad;
}

let attemptTimer = null;

function saveOrderAttempt() {
    clearTimeout(attemptTimer);
    attemptTimer = setTimeout(() => {
        const phone = ($("#ckPhone") || {}).value.trim();
        if (!isValidPhone(phone) || !checkoutSummary.items.length) return;
        const a = typeof window.getAttributionData === "function" ? window.getAttributionData() : {};
        Live.checkout.attempt({
            customer: { name: $("#ckName").value.trim(), phone, address: $("#ckAddress").value.trim(), district: $("#ckDistrict").value },
            products: checkoutSummary.items.filter(i => !i.is_gift).map(i => ({ id: i.product_id, quantity: i.quantity })),
            source: "checkout", utm_source: a.utm_source, utm_medium: a.utm_medium, utm_campaign: a.utm_campaign
        });
    }, 700);
}

function orderFormValues() {
    return {
        name: $("#ckName").value, phone: $("#ckPhone").value,
        address: $("#ckAddress").value, district: $("#ckDistrict").value,
        addressId: $("#ckSaved") ? $("#ckSaved").value : ""
    };
}

async function placeOrder(e) {
    e.preventDefault();
    if (!validateCheckoutForm()) return;
    if (!ckValidateCustom()) return;

    const btn = $("#placeBtn");
    btn.disabled = true;
    try {
        const payment = $("#py [aria-pressed=true]").dataset.pay;
        const lines = checkoutLines();
        const attribution = typeof window.getAttributionData === "function" ? window.getAttributionData() : {};
        const payload = { customer: orderFormValues(), payment, items: lines, coupon: appliedCoupon ? appliedCoupon.code : "", attribution, note: $("#ckNote").value.trim(), customNotes: ckCollectNotes() };

        const r = await apiPlaceOrder(payload);

        if (r.otpRequired) {
            btn.disabled = false;
            return showOtpVerifyModal({
                phone: payload.customer.phone, message: r.message,
                submit: code => apiPlaceOrder({ ...payload, otp: code }),
                onSuccess: done => finishOrder(done, payload)
            });
        }
        if (r.priceChanged) return showPriceChanged(r);
        if (!r.status) return toast(r.message);
        finishOrder(r, payload);
    } finally {
        btn.disabled = false;
    }
}

/* ---- change one checkout line (qty / drop campaign / remove); works for the cart and for "Buy now" ---- */
const isBuyNow = () => new URLSearchParams(location.search).get("buy") === "1";
const CMP_KEYS = ["cmp", "ct", "sf", "cb", "cv", "cr", "cm", "crem", "nu"];

function sourceLine(pid, vid, note, slug) {
    const same = l => l.id === Number(pid) && (l.vid || null) === (vid ? Number(vid) : null) && (slug == null || (l.cmp || "") === (slug || ""));
    const lines = checkoutLines();
    return lines.find(l => same(l) && (note == null || (isCustomLine(l) ? 1 : 0) === Number(note))) || lines.find(same);
}

async function changeLine(line, action, qty) {
    if (!line) return { status: true };
    if (isBuyNow()) {
        try {
            const one = JSON.parse(sessionStorage.getItem("bx-buy-now") || "null");
            if (!one) return { status: true };
            if (action === "qty") one.q = qty;
            else if (action === "drop") CMP_KEYS.forEach(k => delete one[k]);
            else if (action === "remove") { sessionStorage.removeItem("bx-buy-now"); return { status: true }; }
            sessionStorage.setItem("bx-buy-now", JSON.stringify(one));
        } catch (e) { }
        return { status: true };
    }
    if (action === "qty") return Live.cart.setQty(Live.lineKey(line), qty);
    if (action === "remove") return Live.cart.remove(Live.lineKey(line));
    return Live.cart.dropCampaign(line.id, line.vid, line.cmp);
}

/* quantity + / - on a bought line, so the customer can reach "buy X, get Y free" right here */
document.addEventListener("click", async e => {
    const b = e.target.closest(".ck-qty-btn");
    if (!b) return;
    const item = checkoutSummary.items.find(i => !i.is_gift && qtyKey(i) === b.dataset.key);
    if (!item) return;
    const q = Math.max(1, Number(item.quantity) + Number(b.dataset.ckQty));
    if (q === Number(item.quantity)) return;
    b.disabled = true;
    const line = sourceLine(item.product_id, item.variant_id, item.is_customized ? 1 : 0, item.campaign || "");
    const r = await changeLine(line, "qty", q);
    if (r && r.status === false) toast(r.message || "Could not update quantity");
    loadCheckoutSummary();
});

document.addEventListener("change", async e => {
    const input = e.target.closest("[data-ck-input]");
    if (!input) return;
    const item = checkoutSummary.items.find(i => !i.is_gift && qtyKey(i) === input.dataset.ckInput);
    if (!item) return;
    const line = sourceLine(item.product_id, item.variant_id, item.is_customized ? 1 : 0, item.campaign || "");
    const r = await changeLine(line, "qty", Math.max(1, Math.floor(Number(input.value)) || 1));
    if (r && r.status === false) toast(r.message || "Could not update quantity");
    loadCheckoutSummary();
});

/* HTTP 409 price_changed: a campaign ended / ran out / changed price between cart and order */
function showPriceChanged(r) {
    ensureCampaignCss();
    let box = $("#cmpChanged");
    if (!box) {
        box = document.createElement("div");
        box.id = "cmpChanged"; box.className = "cmp-changed"; box.setAttribute("role", "alert");
        $("#ckPriceChange").appendChild(box);
    }
    const lines = r.lines || [];
    const rows = lines.map((l, i) => {
        const unit = l.new_unit_price != null ? ` Regular price: ${fmt(l.new_unit_price)} each.` : "";
        const keep = Number(l.remaining) > 0 ? `<button type="button" class="ghost g" data-cmp-act="cap" data-i="${i}">Keep ${Number(l.remaining)} at campaign price</button>` : "";
        return `<li><b>${esc(l.product || "Item")}</b>: ${esc(l.message || "The campaign price no longer applies.")}${unit}` +
            `<div class="btn-row" style="margin:6px 0 0">${keep}<button type="button" class="ghost g" data-cmp-act="regular" data-i="${i}">Buy at regular price</button>` +
            `<button type="button" class="ghost g" data-cmp-act="remove" data-i="${i}">Remove</button></div></li>`;
    }).join("");
    box.innerHTML = `<h4>Some prices have changed</h4><ul>${rows}</ul>` +
        `<div class="btn-row" style="margin-top:0"><button type="button" class="cta" data-cmp-act="all">Continue at regular price</button>` +
        `<a class="ghost g" href="cart.html">Review cart</a></div>`;
    box.scrollIntoView({ behavior: "smooth", block: "center" });

    box.onclick = async ev => {
        const btn = ev.target.closest("[data-cmp-act]");
        if (!btn) return;
        btn.disabled = true;
        const act = btn.dataset.cmpAct;
        const targets = act === "all" ? lines : [lines[Number(btn.dataset.i)]];
        for (const l of targets) {
            const line = sourceLine(l.product_id, l.variant_id, null, l.campaign);
            if (act === "cap") await changeLine(line, "qty", Number(l.remaining));
            else if (act === "remove") await changeLine(line, "remove");
            else await changeLine(line, "drop");
        }
        box.remove();
        if (!checkoutLines().length) { renderCheckout(); return; }
        await loadCheckoutSummary();
        toast("Cart updated. You can place your order now.");
    };
}

function finishOrder(r, payload) {
    sessionStorage.removeItem("bx-buy-now");
    clearSelection();
    const total = currentTotals().total;
    if (typeof window.bxTrackPurchase === "function") {
        window.bxTrackPurchase(checkoutSummary.items, checkoutSummary.subtotal, r.order_id, { name: payload.customer.name, phone: payload.customer.phone, address: payload.customer.address, district: payload.customer.district });
    }
    const s = getSession();
    if (s && !s.name && payload.customer.name) apiSaveProfile({ name: payload.customer.name }).catch(() => null);
    appliedCoupon = null;
    OrderBill.showSuccess({ order_id: r.order_id, total, bill: r.bill || null });
}

function bindCheckout() {
    $("#co").addEventListener("submit", placeOrder);
    $("#ckDistrict").addEventListener("change", () => { clearFieldErrors(); loadCheckoutSummary(); });
    $("#couponBtn").addEventListener("click", toggleCoupon);
    $("#deliveryToggle").addEventListener("click", toggleDeliveryBreakdown);
    $("#ckCoupon").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); if (!appliedCoupon) toggleCoupon(); } });
    ["#ckName", "#ckPhone", "#ckAddress"].forEach(sel => $(sel).addEventListener("blur", saveOrderAttempt));
    $("#ckDistrict").addEventListener("change", saveOrderAttempt);
    $("#co").addEventListener("input", e => { if (e.target.classList.contains("bad")) { e.target.classList.remove("bad"); const err = e.target.closest("label").querySelector(".err"); if (err) err.remove(); } });

    $$("#py button").forEach(b => b.addEventListener("click", () => {
        $$("#py button").forEach(x => x.setAttribute("aria-pressed", x === b));
    }));
}

document.addEventListener("DOMContentLoaded", renderCheckout);


