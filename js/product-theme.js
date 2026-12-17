(function () {
    "use strict";
    if (window.BXTheme) return;

    var KEY = "bx-pt", MAX = 300, STYLE_ID = "bx-product-theme", FIELDS = ["primary", "secondary", "background", "highlight"];
    var HEX = /^#[0-9a-fA-F]{6}$/, TEAL = "#17B3A3";

    function rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
    function hex(c) { return "#" + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }).join(""); }
    function mix(a, b, t) { var x = rgb(a), y = rgb(b); return hex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]); }
    function rgba(h, a) { var c = rgb(h); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
    function toHsl(h) {
        var c = rgb(h).map(function (v) { return v / 255; }), mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), l = (mx + mn) / 2, s = 0, hh = 0;
        if (mx !== mn) {
            var d = mx - mn;
            s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
            hh = mx === c[0] ? (c[1] - c[2]) / d + (c[1] < c[2] ? 6 : 0) : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
            hh /= 6;
        }
        return [hh, s, l];
    }
    function fromHsl(a) {
        var h = a[0], s = a[1], l = a[2];
        if (s === 0) return hex([l * 255, l * 255, l * 255]);
        function f(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
        var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
        return hex([f(p, q, h + 1 / 3) * 255, f(p, q, h) * 255, f(p, q, h - 1 / 3) * 255]);
    }
    function clampL(h, lo, hi) { var a = toHsl(h); a[2] = Math.max(lo, Math.min(hi, a[2])); return fromHsl(a); }
    function shiftL(h, d) { var a = toHsl(h); a[2] = Math.max(0, Math.min(1, a[2] + d)); return fromHsl(a); }
    function lum(h) {
        var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }
    function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    function readable(c, bg, min) {
        var a = toHsl(c), step = lum(bg) < 0.4 ? 0.03 : -0.03, n = 0;
        while (contrast(fromHsl(a), bg) < min && n++ < 30) a[2] = Math.max(0, Math.min(1, a[2] + step));
        return fromHsl(a);
    }
    function forWhiteText(c) {
        var a = toHsl(c), n = 0;
        while (contrast("#ffffff", fromHsl(a)) < 3 && n++ < 30) a[2] = Math.max(0, a[2] - 0.03);
        return fromHsl(a);
    }
    function onColor(bg) { return contrast("#1a1205", bg) >= contrast("#ffffff", bg) ? "#1a1205" : "#ffffff"; }
    function clean(v) { v = String(v || "").trim(); if (v && v.charAt(0) !== "#") v = "#" + v; return HEX.test(v) ? v.toUpperCase() : ""; }

    function modeVars(P, S, HL, bg, ink, light, explicit) {
        var b = readable(HL || S, bg, 3);
        var o = { bg: bg, ink: ink, mute: rgba(ink, light ? 0.72 : 0.8), scheme: light ? "light" : "dark", ph: light ? rgba(ink, 0.72) : "rgba(255,255,255,.86)", a: readable(P, bg, 3.5), b: b, onB: onColor(b) };
        if (explicit) {
            o.glass = light ? "rgba(255,255,255,.6)" : "rgba(255,255,255,.09)";
            o.edge = light ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.2)";
        }
        return o;
    }

    function declare(o) {
        var s = "--bg:" + o.bg + ";--ink:" + o.ink + ";--mute:" + o.mute + ";--a:" + o.a + ";--b:" + o.b + ";--on-b:" + o.onB + ";color-scheme:" + o.scheme + ";--ph:" + o.ph;
        if (o.glass) s += ";--glass:" + o.glass + ";--edge:" + o.edge;
        return s;
    }

    function css(t) {
        var P = t.primary || TEAL, HL = t.highlight, BG = t.background;
        var h = toHsl(P);
        var S = t.secondary || fromHsl([(h[0] + 0.1) % 1, Math.max(h[1] * 0.85, 0.55), 0.6]);
        var base = forWhiteText(P);
        var common = "--c1:" + base + ";--c2:" + shiftL(base, -0.12) + ";--glow1:" + P + ";--glow2:" + S;
        if (BG) {
            var light = lum(BG) > 0.4;
            var ink = light ? clampL(mix("#000000", P, 0.08), 0, 0.12) : mix("#ffffff", P, 0.04);
            var f = declare(modeVars(P, S, HL, BG, ink, light, true));
            return "html:root{" + common + ";" + f + "}" +
                "@media (prefers-color-scheme:light){html:root:not([data-theme=\"dark\"]){" + f + "}}" +
                "html:root[data-theme=\"dark\"],html:root[data-theme=\"light\"]{" + f + "}";
        }
        var tint = h[1] < 0.15 ? h[1] : Math.max(0.5, Math.min(0.95, h[1]));
        var bgD = fromHsl([h[0], tint, 0.16]);
        var bgL = fromHsl([h[0], h[1] < 0.15 ? h[1] : 0.3, 0.92]);
        var inkD = mix("#ffffff", P, 0.04), inkL = clampL(mix("#000000", P, 0.1), 0, 0.14);
        var d = declare(modeVars(P, S, HL, bgD, inkD, false, false)), l = declare(modeVars(P, S, HL, bgL, inkL, true, false));
        return "html:root{" + common + ";" + d + "}" +
            "@media (prefers-color-scheme:light){html:root:not([data-theme=\"dark\"]){" + l + "}}" +
            "html:root[data-theme=\"dark\"]{" + d + "}html:root[data-theme=\"light\"]{" + l + "}";
    }

    function normalize(theme) {
        var out = {}, any = false;
        FIELDS.forEach(function (k) { out[k] = clean(theme && theme[k]); any = any || !!out[k]; });
        return any ? out : null;
    }

    function apply(theme) {
        var t = normalize(theme), el = document.getElementById(STYLE_ID);
        if (!t) { if (el) el.remove(); return false; }
        if (!el) { el = document.createElement("style"); el.id = STYLE_ID; (document.head || document.documentElement).appendChild(el); }
        el.textContent = css(t);
        return true;
    }

    function read() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
    function write(m) {
        try {
            var keys = Object.keys(m);
            if (keys.length > MAX) keys.sort(function (a, b) { return (m[a].t || 0) - (m[b].t || 0); }).slice(0, keys.length - MAX).forEach(function (k) { delete m[k]; });
            localStorage.setItem(KEY, JSON.stringify(m));
        } catch (e) { }
    }
    function remember(slug, theme) {
        if (!slug) return;
        var m = read(), t = normalize(theme);
        if (t) { t.t = Date.now(); m[slug] = t; } else delete m[slug];
        write(m);
    }
    function cached(slug) { return read()[slug] || null; }

    function slugFromLocation() {
        var m = location.pathname.match(/\/product\/([^/?#]+)/i);
        if (m) { try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } }
        return new URLSearchParams(location.search).get("slug") || "";
    }
    function onProductPage() { return /product-details(\.html)?$|\/product\/[^/]+/i.test(location.pathname); }

    function set(slug, theme) { remember(slug, theme); apply(theme); }

    window.BXTheme = { apply: apply, set: set, remember: remember, cached: cached, slugFromLocation: slugFromLocation };

    if (onProductPage()) { var s = slugFromLocation(); if (s) apply(cached(s)); }
})();