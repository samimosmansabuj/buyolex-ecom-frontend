/* Live search suggestions under the navbar search box. GET /api/ecom/search-suggest/?q=&limit= */
(function () {
    "use strict";
    const MIN = 2, DELAY = 250, LIMIT = 8;

    function init() {
        const input = document.getElementById("q");
        if (!input || input.dataset.suggest) return;
        input.dataset.suggest = "1";
        if (typeof ensureCampaignCss === "function") ensureCampaignCss();

        const host = input.parentElement;
        if (getComputedStyle(host).position === "static") host.style.position = "relative";
        const box = document.createElement("div");
        box.className = "ss-box g"; box.setAttribute("role", "listbox"); box.hidden = true;
        input.after(box);

        let timer = null, ctl = null, last = "", items = [], active = -1;
        const hide = () => { box.hidden = true; active = -1; };
        const show = () => { box.hidden = false; };
        const setActive = i => {
            active = i;
            box.querySelectorAll(".ss-item").forEach((r, k) => r.classList.toggle("active", k === i));
        };
        const hl = (name, q) => {
            const s = String(name || ""), i = s.toLowerCase().indexOf(q.toLowerCase());
            return i < 0 ? esc(s) : esc(s.slice(0, i)) + "<mark>" + esc(s.slice(i, i + q.length)) + "</mark>" + esc(s.slice(i + q.length));
        };
        const open = p => goTo("product-details.html?slug=" + encodeURIComponent(p.slug));

        function render(list, q) {
            items = list; active = -1;
            box.innerHTML = list.length
                ? list.map((p, i) => `<a class="ss-item" role="option" data-i="${i}" href="product-details.html?slug=${encodeURIComponent(p.slug)}">` +
                    `${p.image ? `<img class="ss-img" src="${esc(Live.abs(p.image))}" alt="" loading="lazy">` : `<span class="ss-img"></span>`}` +
                    `<span class="ss-name">${hl(p.name, q)}</span></a>`).join("")
                : `<div class="ss-empty">No products found for “${esc(q)}”</div>`;
            show();
        }

        async function fetchSuggest(q) {
            if (ctl) ctl.abort();
            ctl = new AbortController();
            try {
                const res = await fetch(`${String(window.API_BASE || "").replace(/\/+$/, "")}/api/ecom/search-suggest/?q=${encodeURIComponent(q)}&limit=${LIMIT}`, { signal: ctl.signal });
                if (!res.ok) throw new Error("HTTP " + res.status);
                const json = await res.json();
                if (input.value.trim() !== q) return;
                render((json && json.data) || [], q);
            } catch (e) { if (e.name !== "AbortError") hide(); }
        }

        input.addEventListener("input", () => {
            const q = input.value.trim();
            clearTimeout(timer);
            if (q.length < MIN) { if (ctl) ctl.abort(); box.innerHTML = ""; hide(); return; }
            if (q === last && !box.hidden) return;
            last = q;
            timer = setTimeout(() => fetchSuggest(q), DELAY);
        });
        input.addEventListener("focus", () => { if (box.innerHTML.trim() && input.value.trim()) show(); });
        input.addEventListener("keydown", e => {
            const rows = box.querySelectorAll(".ss-item");
            if (e.key === "ArrowDown" && rows.length) { e.preventDefault(); setActive((active + 1) % rows.length); }
            else if (e.key === "ArrowUp" && rows.length) { e.preventDefault(); setActive(active <= 0 ? rows.length - 1 : active - 1); }
            else if (e.key === "Escape") hide();
            else if (e.key === "Enter" && active >= 0 && items[active]) { e.preventDefault(); e.stopImmediatePropagation(); open(items[active]); }
        }, true);
        document.addEventListener("click", e => { if (e.target !== input && !box.contains(e.target)) hide(); });
    }

    document.addEventListener("components:loaded", init);
    if (window.__componentsLoaded) init();
})();
