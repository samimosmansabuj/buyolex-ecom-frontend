/* Site popup (campaign poster). Contract: GET /site/api/popup/ -> { status, server_now, data|null } */
(function () {
    "use strict";
    if (window.BXPopup) return;

    var SHOW_DELAY_MS = 1000, KEY_PREFIX = "bx-popup-", DAY_MS = 86400000;

    function cleanPath() {
        var p = location.pathname.replace(/\/+$/, "").replace(/\.html$/i, "");
        return p === "" || p === "/index" ? "/" : p;
    }
    function isBlockedPage(path) { return /^\/(cart|checkout|login|order-success)(\/|$)/i.test(path); }
    function pageAllowed(pages, path) {
        if (isBlockedPage(path)) return false;
        return String(pages || "ALL_PAGES").toUpperCase() === "HOME_ONLY" ? path === "/" : true;
    }

    function normalize(json) {
        if (!json || json.status !== true || !json.data || typeof json.data !== "object") return null;
        var d = json.data;
        if (!d.image_desktop && !d.image_mobile) return null;
        return {
            id: d.id, version: d.updated_at || "", title: d.title || "",
            imageDesktop: d.image_desktop || "", imageMobile: d.image_mobile || d.image_desktop || "",
            target: d.target_url || "", buttonText: d.button_text || "",
            frequency: String(d.frequency || "ONCE_PER_SESSION").toUpperCase(),
            pages: String(d.pages || "ALL_PAGES").toUpperCase()
        };
    }

    function key(p) { return KEY_PREFIX + p.id + "-" + p.version; }
    function seen(p) {
        try {
            if (p.frequency === "EVERY_VISIT") return false;
            if (p.frequency === "ONCE_PER_DAY") { var t = Number(localStorage.getItem(key(p)) || 0); return t > 0 && Date.now() - t < DAY_MS; }
            return sessionStorage.getItem(key(p)) === "1";
        } catch (e) { return false; }
    }
    function mark(p) {
        try {
            if (p.frequency === "EVERY_VISIT") return;
            if (p.frequency === "ONCE_PER_DAY") localStorage.setItem(key(p), String(Date.now()));
            else sessionStorage.setItem(key(p), "1");
        } catch (e) { }
    }

    var E = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
    function media(path) {
        if (!path) return "";
        if (/^(https?:)?\/\//i.test(path) || /^data:image\//i.test(path)) return path;
        return String(window.API_BASE || "").replace(/\/+$/, "") + (path.charAt(0) === "/" ? "" : "/") + path;
    }
    function safeTarget(url) {
        var u = String(url || "").trim();
        return /^(https?:)?\/\//i.test(u) || u.charAt(0) === "/" ? u : "";
    }
    function ensureCss() {
        if (document.querySelector('link[href*="campaign.css"]')) return;
        var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "css/campaign.css?v=1"; document.head.appendChild(l);
    }

    var FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

    function open(p) {
        if (document.getElementById("bxPopup")) return;
        ensureCss();
        var target = safeTarget(p.target);
        var external = /^(https?:)?\/\//i.test(target) && target.indexOf(location.origin) !== 0;
        var d = media(p.imageDesktop), m = media(p.imageMobile);
        var pic = "<picture>" + (m ? '<source media="(max-width: 600px)" srcset="' + E(m) + '">' : "") +
            '<img src="' + E(d || m) + '" alt="' + E(p.title || "Special offer") + '"></picture>';
        var attrs = target ? ' href="' + E(target) + '"' + (external ? ' target="_blank" rel="noopener noreferrer"' : "") : "";
        var poster = target ? '<a class="bxp-poster"' + attrs + ">" + pic + "</a>" : '<div class="bxp-poster">' + pic + "</div>";
        var cta = target && p.buttonText ? '<a class="bxp-cta"' + attrs + ">" + E(p.buttonText) + "</a>" : "";

        var ov = document.createElement("div");
        ov.id = "bxPopup"; ov.className = "bxp-overlay";
        ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", p.title || "Special offer");
        ov.innerHTML = '<div class="bxp-card"><button type="button" class="bxp-close" aria-label="Close">&times;</button>' + poster + cta + "</div>";
        var prev = document.activeElement;
        document.body.appendChild(ov);
        document.body.classList.add("bxp-open");
        requestAnimationFrame(function () { ov.classList.add("bxp-show"); });
        var closeBtn = ov.querySelector(".bxp-close");
        closeBtn.focus();

        function close() {
            document.removeEventListener("keydown", onKey, true);
            ov.classList.remove("bxp-show"); document.body.classList.remove("bxp-open");
            setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); }, 200);
            if (prev && prev.focus) { try { prev.focus(); } catch (e) { } }
        }
        function onKey(e) {
            if (e.key === "Escape" || e.key === "Esc") { e.preventDefault(); close(); return; }
            if (e.key !== "Tab") return;
            var nodes = ov.querySelectorAll(FOCUSABLE);
            if (!nodes.length) { e.preventDefault(); return; }
            var first = nodes[0], last = nodes[nodes.length - 1];
            if (e.shiftKey && (document.activeElement === first || !ov.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
        document.addEventListener("keydown", onKey, true);
        closeBtn.addEventListener("click", close);
        ov.addEventListener("click", function (e) { if (e.target === ov) close(); if (e.target.closest("a[href]")) mark(p); });
        mark(p);
    }

    async function init() {
        var path = cleanPath();
        if (isBlockedPage(path) || !window.API_BASE) return;
        var json = null;
        try {
            var res = await fetch(String(window.API_BASE).replace(/\/+$/, "") + "/site/api/popup/", { cache: "no-store" });
            if (!res.ok) return;
            json = await res.json();
        } catch (e) { return; }
        var p = normalize(json);
        if (!p || !pageAllowed(p.pages, path) || seen(p)) return;
        setTimeout(function () { if (pageAllowed(p.pages, cleanPath())) open(p); }, SHOW_DELAY_MS);
    }

    window.BXPopup = { init: init, normalize: normalize };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
