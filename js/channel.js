(function () {
    "use strict";

    var SHOW_WHOLESALE_TAB = true;
    var LOCAL_KEYS = ["bx-cart", "bx-wish", "bx-wish-rows", "bx-offer-picks"];
    var SESSION_KEYS = ["bx-buy-now", "bx-cart-off"];
    var SCOPED_KEYS = LOCAL_KEYS.concat(SESSION_KEYS);

    var active = /^\/wholesale(\/|$)/.test(location.pathname);
    var readRaw = Storage.prototype.getItem;
    var removeRaw = Storage.prototype.removeItem;

    function readJson(key, fallback) {
        try {
            return JSON.parse(readRaw.call(localStorage, key)) || fallback;
        } catch (e) {
            return fallback;
        }
    }

    if (active) {
        ["getItem", "setItem", "removeItem"].forEach(function (name) {
            var original = Storage.prototype[name];
            Storage.prototype[name] = function (key) {
                var args = Array.prototype.slice.call(arguments);
                if (SCOPED_KEYS.indexOf(key) !== -1) args[0] = "wholesale_" + key;
                return original.apply(this, args);
            };
        });

        var send = window.fetch;
        window.fetch = function (input, init) {
            var api = String(window.API_BASE || "").replace(/\/+$/, "");
            if (typeof input === "string" && api && input.indexOf(api + "/") === 0) {
                var target = new URL(input, location.href);
                target.searchParams.set("channel", "wholesale");
                input = target.toString();
            }
            return send.call(window, input, init);
        };
    }

    function url(target) {
        if (!active || !target) return target;
        var u = new URL(target, location.origin + "/");
        if (u.origin !== location.origin || /^\/wholesale(\/|$)/.test(u.pathname)) return target;
        var path = null;
        var page = u.pathname.match(/^\/(all_product|cart|checkout|wishlist)(\.html)?$/);
        var product = u.pathname.match(/^\/(?:product|p)\/([^/]+)\/?$/);
        if (page) {
            path = "/wholesale/" + page[1];
        } else if (product) {
            path = "/wholesale/product/" + product[1];
        } else if (/^\/product-details(\.html)?$/.test(u.pathname) && u.searchParams.get("slug")) {
            path = "/wholesale/product/" + encodeURIComponent(u.searchParams.get("slug"));
            u.searchParams.delete("slug");
        }
        return path ? path + u.search + u.hash : target;
    }

    function rewriteLink(event) {
        var link = event.target.closest && event.target.closest("a[href]");
        if (!link || link.classList.contains("bx-ws-link") || link.getAttribute("href").charAt(0) === "#") return;
        var next = url(link.href);
        if (next !== link.href) link.setAttribute("href", next);
    }
    window.addEventListener("click", rewriteLink, true);
    window.addEventListener("auxclick", rewriteLink, true);

    var root = document.documentElement;
    root.classList.toggle("bx-wholesale", active);
    root.classList.toggle("bx-ws-hidden", !SHOW_WHOLESALE_TAB);

    function escapeText(value) {
        return String(value).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; });
    }

    function floor(product) {
        var data = active && product && product.wholesale;
        if (!data || data.extra_charge > 0 || product.hasVariants) return 1;
        return data.min_quantity;
    }

    function defaultQty(product) {
        var data = active && product && product.wholesale;
        return data ? data.min_quantity : 1;
    }

    function unitPrice(data, quantity) {
        if (quantity < data.min_quantity) {
            var extra = Number(data.extra_charge || 0);
            return extra ? Number(data.slabs[0].price) + extra : null;
        }
        return data.slabs.reduce(function (price, slab) {
            return slab.from <= quantity ? Number(slab.price) : price;
        }, Number(data.slabs[0].price));
    }

    function productInfo(data, quantity) {
        var extra = Number(data.extra_charge || 0);
        return '<div class="bx-ws-box g"><table>' + data.slabs.map(function (slab) {
            var range = slab.to ? slab.from + "–" + slab.to : slab.from + "+";
            return "<tr><td>" + range + " pcs</td><td>৳" + Number(slab.price) + " per piece</td></tr>";
        }).join("") + "</table>" +
            "<div>Minimum order: <b>" + data.min_quantity + " pcs</b> · Lowest price: <b>৳" + Number(data.lowest_price) + "</b></div>" +
            (extra ? "<div>Below minimum: +৳" + extra + " per piece</div>" : "") +
            (unitPrice(data, quantity) === null ? '<div class="bx-ws-note">Minimum order is ' + data.min_quantity + " pieces.</div>" : "") +
            "</div>";
    }

    function cardPrice(product) {
        return '<small class="bx-ws-unit">/pc · Min ' + product.wholesale.min_quantity + "</small>";
    }

    function quantityInput(value, attribute) {
        return '<input type="number" class="bx-ws-qty" min="1" value="' + Number(value) + '" aria-label="Quantity" ' + attribute + ">";
    }

    function lineQuantity(line) {
        if (!active) return "<span>" + line.q + "</span>";
        return quantityInput(line.q, 'data-bx-line="' + escapeText(Live.lineKey(line)) + '"');
    }

    document.addEventListener("change", function (event) {
        var input = event.target.closest && event.target.closest("[data-bx-line]");
        if (!input) return;
        var key = input.getAttribute("data-bx-line");
        var line = Live.cart.lines().find(function (l) { return Live.lineKey(l) === key; });
        if (line) Live.cart.setQty(key, Math.max(line.min || 1, Math.floor(input.value) || 1));
    });

    function guestMerge() {
        var rows = readJson("wholesale_bx-wish-rows", {});
        return {
            cart: readJson("wholesale_bx-cart", []),
            wishlist: Object.keys(rows).map(function (key) { return rows[key]; })
        };
    }

    function clearWholesaleStorage() {
        LOCAL_KEYS.forEach(function (key) { removeRaw.call(localStorage, "wholesale_" + key); });
        SESSION_KEYS.forEach(function (key) { removeRaw.call(sessionStorage, "wholesale_" + key); });
    }

    function clearOtherStorage() {
        if (active) {
            LOCAL_KEYS.forEach(function (key) { removeRaw.call(localStorage, key); });
            SESSION_KEYS.forEach(function (key) { removeRaw.call(sessionStorage, key); });
        } else {
            clearWholesaleStorage();
        }
    }

    function addedMessage() {
        var other = readJson(active ? "bx-cart" : "wholesale_bx-cart", []).length;
        if (!other) return "Added to cart";
        return active
            ? "Added to wholesale cart. Retail items are in a separate cart."
            : "Added to cart. Wholesale items are in a separate cart.";
    }

    if (active) {
        document.addEventListener("DOMContentLoaded", function () {
            var nav = document.getElementById("topnavbar-container");
            if (nav) nav.insertAdjacentHTML("afterend", '<div class="bx-ws-bar">Wholesale · separate cart and checkout</div>');
        });
    }

    window.BXChannel = {
        isWholesale: active,
        maxQty: active ? 100000 : 99,
        url: url,
        floor: floor,
        defaultQty: defaultQty,
        unitPrice: unitPrice,
        productInfo: productInfo,
        cardPrice: cardPrice,
        quantityInput: quantityInput,
        lineQuantity: lineQuantity,
        guestMerge: guestMerge,
        clearWholesaleStorage: clearWholesaleStorage,
        clearOtherStorage: clearOtherStorage,
        addedMessage: addedMessage
    };
})();
