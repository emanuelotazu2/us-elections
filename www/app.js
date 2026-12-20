/* US Elections dashboard: draws the maps and charts in the browser from the JSON in
   <script id="site-data">. No libraries.
   Views: #overview
          #trends/ST/YEAR[/counties][/shift]      one map: states or counties, result or shift
          #predictions/YEAR/MODEL[/counties]      fit chart and one error map
   County data (counties.json) loads the first time a county map is shown. */
(function () {
  "use strict";
  // "Back to portfolio" links: the portfolio links here with ?desde=es|pt|en (kept for the visit); no value means Spanish.
  // Coming straight from emanuelotazu.com, the click goes back in history to the exact place the visitor left.
  (function backLinks() {
    var HOME = { es: "https://emanuelotazu.com/", pt: "https://emanuelotazu.com/pt/", en: "https://emanuelotazu.com/en/" };
    var LABEL = { es: "Volver al portafolio", pt: "Voltar ao portf\u00f3lio", en: "Back to portfolio" };
    var SHORT = { es: "Portafolio", pt: "Portf\u00f3lio", en: "Portfolio" };
    var q = new URLSearchParams(location.search).get("desde"), lang = q && HOME[q] ? q : null;
    try { if (lang) sessionStorage.setItem("desde", lang); else lang = sessionStorage.getItem("desde"); } catch (e) { /* storage blocked */ }
    if (!HOME[lang]) lang = "es";
    var fromPortfolio = false;
    try { fromPortfolio = /^(www\.)?emanuelotazu\.com$/.test(new URL(document.referrer).hostname); } catch (e) { /* no referrer */ }
    Array.prototype.forEach.call(document.querySelectorAll("[data-back]"), function (a) {
      a.href = HOME[lang];
      a.setAttribute("hreflang", lang);
      var sp = a.querySelector("span"); if (sp) sp.textContent = SHORT[lang];
      a.setAttribute("aria-label", LABEL[lang]); a.title = LABEL[lang];
      a.addEventListener("click", function (e) { if (fromPortfolio && history.length > 1) { e.preventDefault(); history.back(); } });
    });
  })();

  var D = JSON.parse(document.getElementById("site-data").textContent);
  var NS = "http://www.w3.org/2000/svg";
  var YEARS = D.years, MY = D.model_years;
  var byAbb = {};
  D.states.forEach(function (s) { byAbb[s.a] = s; });
  var NAMES = D.states.map(function (s) { return s.a; })
    .sort(function (a, b) { return byAbb[a].n < byAbb[b].n ? -1 : 1; });

  var state = { view: "overview", year: YEARS[YEARS.length - 1], st: "US", lvl: "states", mode: "result",
                my: MY[MY.length - 1], mm: "ses", elvl: "states", ci: null, ei: null };

  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function pct(x, d) { return (x * 100).toFixed(d === undefined ? 1 : d) + "%"; }
  function pts(x) { var v = Math.round(x * 1000) / 10; return (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(1); }
  function lead(margin) {
    if (Math.abs(margin) < 0.0005) return "Tie";
    return (margin > 0 ? "D " : "R ") + "+" + (Math.abs(margin) * 100).toFixed(1);
  }
  function res(abb, year) { var r = D.results[abb]; return r ? r[YEARS.indexOf(year)] : null; }

  // Two-party Democratic share -> binned diverging color (red = Republican, blue = Democratic)
  var EDGES = [0.35, 0.40, 0.45, 0.50, 0.55, 0.60, 0.65];
  var RAMP = ["#a3241a", "#d9382b", "#e98a80", "#f5cdc8", "#cbd6ec", "#86a0d0", "#1e4c9a", "#122f61"];
  function color2(s) { var i = 0; while (i < EDGES.length && s >= EDGES[i]) i++; return RAMP[i]; }

  // ---------- tooltip ----------
  var tip = $("tip"), finePointer = window.matchMedia && window.matchMedia("(hover: hover)").matches;
  function showTip(html, ev) {
    if (!finePointer) return;
    tip.innerHTML = html; tip.className = "on";
    var x = ev.clientX + 14, y = ev.clientY + 14, w = tip.offsetWidth, h = tip.offsetHeight;
    if (x + w > window.innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > window.innerHeight - 8) y = ev.clientY - h - 14;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  function hideTip() { tip.className = ""; }

  // ---------- maps ----------
  function makeMap(svg, tipFn, onClick) {
    svg.setAttribute("viewBox", "0 0 960 " + D.view_h);
    var paths = {};
    D.states.forEach(function (s) {
      var p = el("path", { d: s.d, "data-a": s.a }, svg);
      p.addEventListener("mousemove", function (ev) { showTip(tipFn(s.a), ev); });
      p.addEventListener("mouseleave", hideTip);
      if (onClick) p.addEventListener("click", function () { hideTip(); onClick(s.a); });
      paths[s.a] = p;
    });
    var top = el("use", { "class": "sel-top" }, svg); // redraw of the selected state on top
    return { paths: paths, top: top, svg: svg };
  }
  function markSelected(m, abb) {
    for (var a in m.paths) m.paths[a].removeAttribute("class");
    if (!abb) { m.top.removeAttribute("href"); return; }
    var p = m.paths[abb];
    if (!p.id) p.id = m.svg.id + "-" + abb;
    m.top.setAttribute("href", "#" + p.id);
  }

  // ---------- line chart (trend of the selected place) ----------
  // Each election is a column: hovering shows its numbers, clicking it moves the map to that year.
  function lineChart(box, series, opts) {
    var W = Math.max(280, box.clientWidth), H = W < 420 ? 210 : 240;
    var m = { t: 12, r: W < 520 ? 40 : 84, b: 26, l: 38 };
    box.innerHTML = "";
    var svg = el("svg", { width: W, height: H, role: "img", "aria-label": opts.label }, box);
    var x0 = YEARS[0], x1 = YEARS[YEARS.length - 1];
    function X(v) { return m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r); }
    function Y(v) { return m.t + (1 - v / opts.ymax) * (H - m.t - m.b); }
    var g = el("g", { "class": "grid" }, svg);
    for (var v = 0; v <= opts.ymax + 1e-9; v += 0.2) {
      el("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, g);
      el("text", { x: m.l - 6, y: Y(v) + 4, "text-anchor": "end" }, g).textContent = Math.round(v * 100) + "%";
    }
    var step = W < 460 ? 12 : 8;
    YEARS.forEach(function (yr) {
      if ((yr - x0) % step === 0 || yr === x1)
        el("text", { x: X(yr), y: H - 7, "text-anchor": "middle" }, g).textContent = yr;
    });
    // selected year
    el("rect", { x: X(opts.hi) - 9, y: m.t, width: 18, height: H - m.t - m.b, fill: "#cfe3d8", opacity: 0.7 }, svg);
    var lastY = [];
    series.forEach(function (s) {
      var d = s.values.map(function (v, i) { return (i ? "L" : "M") + X(YEARS[i]).toFixed(1) + "," + Y(v).toFixed(1); }).join("");
      el("path", { d: d, fill: "none", stroke: s.color, "stroke-width": s.w || 2.6, "stroke-linejoin": "round" }, svg);
      s.values.forEach(function (v, i) {
        el("circle", { cx: X(YEARS[i]), cy: Y(v), r: YEARS[i] === opts.hi ? 5 : 2.8, fill: s.color, stroke: "#fff", "stroke-width": 1.2 }, svg);
      });
      var ly = Y(s.values[s.values.length - 1]);
      lastY.forEach(function (o) { if (Math.abs(o - ly) < 14) ly = o + (ly >= o ? 14 : -14); });
      lastY.push(ly);
      el("text", { x: W - m.r + 7, y: ly + 4, "class": "lbl", style: "fill:" + s.color }, svg)
        .textContent = W < 520 ? s.short : s.name;
    });
    var colW = (W - m.l - m.r) / (YEARS.length - 1);
    YEARS.forEach(function (yr, i) {
      var hit = el("rect", { x: X(yr) - colW / 2, y: 0, width: colW, height: H, fill: "transparent", "class": "hit" }, svg);
      hit.addEventListener("mousemove", function (ev) {
        showTip("<b>" + yr + "</b>" + series.map(function (s) { return "<br>" + s.name + ": " + pct(s.values[i]); }).join("") +
          (yr === opts.hi ? "" : "<br><span style='opacity:.75'>Click to show this year on the map</span>"), ev);
      });
      hit.addEventListener("mouseleave", hideTip);
      hit.addEventListener("click", function () { hideTip(); opts.onYear(yr); });
    });
  }

  // ---------- shared: scales, legends, buttons ----------
  // diverging scale for shifts and errors, in margin points: red = toward Republicans, blue = toward Democrats
  var SEDGES = [-0.15, -0.10, -0.05, -0.02, 0.02, 0.05, 0.10, 0.15];
  var SRAMP = ["#8f1f16", "#d9382b", "#e98a80", "#f5cdc8", "#ececE8", "#cbd6ec", "#86a0d0", "#1e4c9a", "#122f61"];
  function colorS(v) { var i = 0; while (i < SEDGES.length && v >= SEDGES[i]) i++; return SRAMP[i]; }
  function legendHTML(title, items, ends) {
    return '<div class="lg-title">' + title + "</div>" +
      '<div class="sw">' + items.map(function (it) { return '<span><i style="background:' + it[0] + '"></i>' + (it[1] || "&nbsp;") + "</span>"; }).join("") + "</div>" +
      (ends ? '<div class="lg-ends"><span>' + ends[0] + "</span><span>" + ends[1] + "</span></div>" : "");
  }
  var LEG_RESULT = legendHTML("Democratic share of the two-party vote",
    [[RAMP[0], "&lt;35%"], [RAMP[1], ""], [RAMP[2], ""], [RAMP[3], "50%"], [RAMP[4], ""], [RAMP[5], ""], [RAMP[6], ""], [RAMP[7], "65%+"]]);
  function legDiverging(title, ends) {
    return legendHTML(title, [[SRAMP[0], "\u221215+"], [SRAMP[1], ""], [SRAMP[2], ""], [SRAMP[3], ""], [SRAMP[4], "\u00b12"],
      [SRAMP[5], ""], [SRAMP[6], ""], [SRAMP[7], ""], [SRAMP[8], "+15"]], ends);
  }
  function buttons(box, items, onClick) {   // items: [[value, label]]
    items.forEach(function (it) {
      var b = document.createElement("button"); b.type = "button"; b.value = it[0]; b.innerHTML = it[1];
      b.addEventListener("click", function () { onClick(it[0]); });
      box.appendChild(b);
    });
  }
  function press(box, value) {
    Array.prototype.forEach.call(box.children, function (b) { b.setAttribute("aria-pressed", String(b.value === String(value))); });
  }
  function fmt(n) { return n.toLocaleString("en-US"); }
  function hide(e, on) { e.toggleAttribute("hidden", !!on); }   // works for SVG too (SVG has no .hidden property)

  // ---------- county data (loaded once, when a county map is first needed) ----------
  var C = null, cWaiting = [];
  function cv(arr, i) { var v = arr[i]; return v === null || v === undefined ? null : v / 1000; }
  function withCounties(fn, loadingEl) {
    if (C) { fn(); return; }
    cWaiting.push(fn); loadingEl.hidden = false;
    if (cWaiting.length > 1) return;
    fetch("counties.json").then(function (r) { return r.json(); }).then(function (data) {
      C = data;
      Array.prototype.forEach.call(document.querySelectorAll(".co-loading"), function (e) { e.hidden = true; });
      var w = cWaiting; cWaiting = []; w.forEach(function (f) { f(); });
    }).catch(function () { loadingEl.textContent = "The county map could not be loaded. Please reload the page."; });
  }
  // Draws every county into an svg once; tipFn(i) gives the tooltip, onTap(i) runs on click/tap
  function countyMap(svg, tipFn, onTap) {
    svg.setAttribute("viewBox", "0 0 960 " + C.view_h);
    var g = el("g", {}, svg), paths = [];
    C.d.forEach(function (d, i) { paths.push(el("path", { d: d, "data-i": i }, g)); });
    var b = el("g", { "class": "borders" }, svg);
    C.borders.forEach(function (d) { el("path", { d: d }, b); });
    function idx(ev) { var i = ev.target.getAttribute && ev.target.getAttribute("data-i"); return i === null || i === undefined ? -1 : +i; }
    svg.addEventListener("mousemove", function (ev) { var i = idx(ev); if (i < 0) hideTip(); else showTip(tipFn(i), ev); });
    svg.addEventListener("mouseleave", hideTip);
    svg.addEventListener("click", function (ev) { var i = idx(ev); if (i >= 0) { hideTip(); onTap(i); } });
    return paths;
  }
  function countyLine(i, y) {
    var dem = cv(C.dem[y], i), rep = cv(C.rep[y], i), name = C.name[i] + ", " + C.abb[i];
    if (dem === null) return "<b>" + name + "</b> \u00b7 no result for " + y;
    var h = "<b>" + name + " \u00b7 " + y + "</b><br>Democrat " + pct(dem) + " \u00b7 Republican " + pct(rep) + " \u00b7 Margin " + lead(dem - rep);
    var k = C.years.indexOf(y);
    if (k > 0) {
      var py = C.years[k - 1], pd = cv(C.dem[py], i), pr = cv(C.rep[py], i);
      if (pd !== null) { var sh = (dem - rep) - (pd - pr); h += "<br>Swing since " + py + ": " + (Math.abs(sh) * 100).toFixed(1) + " pts more " + (sh > 0 ? "Democratic" : "Republican"); }
    }
    return h;
  }

  // ---------- MAP TAB ----------
  // The panel next to the map shows the whole country ("US") or the selected state.
  var NAT = D.national.map(function (n) { return [n.D, n.R, n.O]; });
  function place(a) { return a === "US" ? "United States" : byAbb[a].n; }
  function series(a) { return a === "US" ? NAT : D.results[a]; }
  function pick(a) { stopPlay(); state.st = a; state.ci = null; drawTrends(); syncHash(); }
  function bringPanel() {   // on a phone the panel is below the map: bring its title into view
    var p = $("st-panel"), top = p.getBoundingClientRect().top;
    if (window.innerWidth < 900 && top > window.innerHeight - 160)
      window.scrollBy({ top: top - window.innerHeight + 300, behavior: "smooth" });
  }
  // One line explaining the swing view, with a state whose colour differs from its winner when there is one
  function swingNote(y, prev) {
    var best = null, bestAny = null;
    D.states.forEach(function (s) {
      var r = res(s.a, y), p = res(s.a, prev), sh = shiftOf(s.a, y);
      if (!r || !p || sh === null) return;
      var m = r[0] - r[1], pm0 = p[0] - p[1], o = { a: s.a, m: m, pm: pm0, sh: sh };
      if (!bestAny || Math.abs(sh) > Math.abs(bestAny.sh)) bestAny = o;
      if ((m > 0) === (pm0 > 0) && (sh > 0) !== (m > 0) && (!best || Math.abs(sh) > Math.abs(best.sh))) best = o;
    });
    var e = best || bestAny, toward = e.sh > 0 ? "Democratic" : "Republican";
    return "The colour shows how far each place moved since " + prev + ", not who won: red voted more Republican than in " + prev +
      ", blue more Democratic. " + (best
        ? "<b>" + byAbb[e.a].n + "</b>, for example, voted " + (e.m > 0 ? "Democratic" : "Republican") + " both times but went from " +
          lead(e.pm) + " to " + lead(e.m) + ", so it shows " + (e.sh > 0 ? "blue" : "red") + "."
        : "<b>" + byAbb[e.a].n + "</b> moved the most: from " + lead(e.pm) + " to " + lead(e.m) + ", " + (Math.abs(e.sh) * 100).toFixed(1) + " points more " + toward + ".");
  }
  function shiftOf(a, y) {
    var i = YEARS.indexOf(y); if (i < 1) return null;
    var r = res(a, y), p = res(a, YEARS[i - 1]); if (!r || !p) return null;
    return (r[0] - r[1]) - (p[0] - p[1]);
  }

  // Overview: a still 2024 map that opens the interactive one
  (function () {
    var last = YEARS[YEARS.length - 1];
    var hm = makeMap($("map-hero"), function (a) {
      var r = res(a, last); return r ? "<b>" + byAbb[a].n + " \u00b7 " + last + "</b><br>Margin: " + lead(r[0] - r[1]) : byAbb[a].n;
    });
    for (var a in hm.paths) { var r = res(a, last); if (r) hm.paths[a].setAttribute("fill", color2(r[0] / (r[0] + r[1]))); }
  })();

  var tmap = makeMap($("map"), function (a) {
    var r = res(a, state.year); if (!r) return byAbb[a].n;
    var sh = shiftOf(a, state.year);
    return "<b>" + byAbb[a].n + " \u00b7 " + state.year + "</b><br>Democrat " + pct(r[0]) + "<br>Republican " + pct(r[1]) +
      (r[2] > 0.005 ? "<br>Other " + pct(r[2]) : "") + "<br>Margin: " + lead(r[0] - r[1]) +
      (sh !== null ? "<br>Swing since " + YEARS[YEARS.indexOf(state.year) - 1] + ": " + (Math.abs(sh) * 100).toFixed(1) + " pts more " + (sh > 0 ? "Democratic" : "Republican") : "") +
      "<br><span style='opacity:.75'>" + (a === state.st ? "Click to go back to the US" : "Click to see its history") + "</span>";
  }, function (a) { pick(a === state.st ? "US" : a); bringPanel(); });

  var cmapPaths = null;
  function ensureCountyMap(then) {
    withCounties(function () {
      if (!cmapPaths) cmapPaths = countyMap($("co-map"), function (i) { return countyLine(i, state.year) + "<br><span style='opacity:.75'>Click to see " + C.abb[i] + "'s history</span>"; },
        function (i) { state.ci = i; state.st = C.abb[i]; drawTrends(); syncHash(); bringPanel(); });
      then();
    }, $("co-loading"));
  }

  var slider = $("year");
  slider.min = 0; slider.max = YEARS.length - 1; slider.step = 1;
  $("ticks").innerHTML = YEARS.filter(function (y, i) { return i % 2 === 0; }).map(function (y) { return "<span>" + y + "</span>"; }).join("");
  slider.addEventListener("input", function () { stopPlay(); setYear(YEARS[+slider.value]); });
  function firstYear() { return state.lvl === "counties" ? MY[0] : YEARS[0]; }
  function setYear(y) { state.year = Math.max(y, firstYear()); drawTrends(); syncHash(); }

  buttons($("lvl"), [["states", "States"], ["counties", "Counties"]], function (v) {
    stopPlay(); state.lvl = v; if (v === "counties" && state.year < MY[0]) state.year = MY[0]; drawTrends(); syncHash();
  });
  buttons($("mode"), [["result", "Who won"], ["shift", "Swing"]], function (v) { stopPlay(); state.mode = v; drawTrends(); syncHash(); });

  var sel = $("state-select");
  [["US", "United States"]].concat(NAMES.map(function (a) { return [a, byAbb[a].n]; })).forEach(function (o) {
    var opt = document.createElement("option"); opt.value = o[0]; opt.textContent = o[1]; sel.appendChild(opt);
  });
  sel.addEventListener("change", function () { pick(sel.value); });
  $("st-back").addEventListener("click", function () { pick("US"); });

  var timer = null;
  var ICON_PLAY = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.5v13l11-6.5z" fill="currentColor"/></svg>';
  var ICON_PAUSE = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.5h3.5v13H3zM9.5 1.5H13v13H9.5z" fill="currentColor"/></svg>';
  function stopPlay() { if (timer) { clearInterval(timer); timer = null; } $("play").innerHTML = ICON_PLAY; $("play").setAttribute("aria-label", "Play the elections in order"); }
  $("play").innerHTML = ICON_PLAY;
  $("play").addEventListener("click", function () {
    if (timer) { stopPlay(); return; }
    if (state.year === YEARS[YEARS.length - 1]) { state.year = firstYear(); drawTrends(); }
    $("play").innerHTML = ICON_PAUSE; $("play").setAttribute("aria-label", "Pause");
    timer = setInterval(function () {
      var i = YEARS.indexOf(state.year);
      if (i >= YEARS.length - 1) { stopPlay(); syncHash(); return; }
      state.year = YEARS[i + 1]; drawTrends();
      if (state.year === YEARS[YEARS.length - 1]) { stopPlay(); syncHash(); }
    }, 1100);
  });

  function drawTrends() {
    var y = state.year, i = YEARS.indexOf(y), counties = state.lvl === "counties";
    if (state.mode === "shift" && i === 0) state.mode = "result";
    slider.value = i;
    $("year-big").textContent = y;
    press($("lvl"), state.lvl); press($("mode"), state.mode);
    var prev = i > 0 ? YEARS[i - 1] : null;
    Array.prototype.forEach.call($("mode").children, function (b) {
      if (b.value === "shift") { b.disabled = i === 0; b.innerHTML = "Swing" + (prev ? '<span class="since"> since ' + prev + "</span>" : ""); }
    });
    hide($("map"), counties); hide($("co-map"), !counties); hide($("co-info"), !counties);
    var shift = state.mode === "shift";
    $("legend").innerHTML = shift ? legDiverging("Swing since " + prev + ", points", ["More Republican than " + prev, "More Democratic than " + prev]) : LEG_RESULT;
    hide($("swing-note"), !shift);
    if (shift) $("swing-note").innerHTML = swingNote(y, prev);

    var dWon = 0, rWon = 0;
    D.states.forEach(function (s) {
      var r = res(s.a, y);
      if (!r) return;
      if (r[0] > r[1]) dWon++; else rWon++;
      if (!counties) tmap.paths[s.a].setAttribute("fill", shift ? colorS(shiftOf(s.a, y)) : color2(r[0] / (r[0] + r[1])));
    });
    if (counties) ensureCountyMap(function () {
      if (state.lvl !== "counties") return;
      var k = C.years.indexOf(state.year); if (k < 0) return;
      var yy = state.year, py = k > 0 ? C.years[k - 1] : null, nD = 0, nR = 0, toD = 0, toR = 0;
      cmapPaths.forEach(function (p, j) {
        var d = cv(C.dem[yy], j), r = cv(C.rep[yy], j), fill = "#ddd";
        if (d !== null) {
          if (d > r) nD++; else nR++;
          if (!shift) fill = color2(d / (d + r));
          else if (py) { var pd = cv(C.dem[py], j), pr = cv(C.rep[py], j); if (pd !== null) { var sh = (d - r) - (pd - pr); fill = colorS(sh); if (sh > 0) toD++; else toR++; } }
        }
        p.setAttribute("fill", fill);
      });
      $("co-info").innerHTML = state.ci !== null && C.abb[state.ci] === state.st ? countyLine(state.ci, yy) :
        (shift ? "From " + py + " to " + yy + ", " + fmt(toR) + " counties voted more Republican and " + fmt(toD) + " more Democratic."
          : "In " + yy + ", Republicans won " + fmt(nR) + " counties and Democrats " + fmt(nD) + ".") +
          " <span class='muted'>" + (finePointer ? "Hover over" : "Tap") + " a county for its numbers.</span>";
    });

    var S = state.st, isUS = S === "US", all = series(S), r = all[i];
    markSelected(tmap, isUS ? null : S);
    sel.value = S;
    $("st-back").hidden = isUS;
    $("st-name").textContent = place(S);
    $("st-sub").innerHTML = (isUS ? "Popular vote" : "Result") + " in " + y + ": <strong>" +
      (r[0] > r[1] ? "Democrat" : "Republican") + " " + lead(r[0] - r[1]).replace(/^[DR] /, "") + " pts</strong>" +
      (isUS ? "<br>States won: <span style='color:var(--dem);font-weight:600'>" + dWon + " Democrat</span> \u00b7 <span style='color:var(--rep);font-weight:600'>" + rWon + " Republican</span> <span class='muted'>(incl. DC)</span>" : "");
    $("st-bar").innerHTML =
      '<div class="barlab"><span class="d">Dem ' + pct(r[0]) + '</span>' + (r[2] > 0.015 ? '<span class="o">Other ' + pct(r[2]) + '</span>' : '') + '<span class="r">Rep ' + pct(r[1]) + '</span></div>' +
      '<div class="bar" role="img" aria-label="' + place(S) + ' ' + y + ': Democrat ' + pct(r[0]) + ', Republican ' + pct(r[1]) + ', other ' + pct(r[2]) + '">' +
      '<span class="d" style="width:' + r[0] * 100 + '%"></span><span class="o" style="width:' + r[2] * 100 + '%"></span><span class="r" style="width:' + r[1] * 100 + '%"></span><span class="mid"></span></div>';
    var ymax = Math.max(0.8, Math.ceil(Math.max.apply(null, all.map(function (v) { return Math.max(v[0], v[1]); })) * 5) / 5);
    lineChart($("trend"), [
      { name: "Democrat", short: "D", color: "#1e4c9a", values: all.map(function (v) { return v[0]; }) },
      { name: "Republican", short: "R", color: "#d9382b", values: all.map(function (v) { return v[1]; }) },
      { name: "Other", short: "Oth", color: "#8a8a84", w: 2, values: all.map(function (v) { return v[2]; }) }
    ], { ymax: ymax, hi: y, label: "Vote share by party in " + place(S) + ", 1976 to 2024",
         onYear: function (yr) { stopPlay(); setYear(yr); } });
    var flips = 0; for (var k = 1; k < all.length; k++) if ((all[k][0] > all[k][1]) !== (all[k - 1][0] > all[k - 1][1])) flips++;
    var dw = all.filter(function (v) { return v[0] > v[1]; }).length;
    $("st-note").textContent = isUS
      ? "Democrats won the national popular vote in " + dw + " of " + all.length + " elections since 1976. Tap a state on the map to see its history."
      : place(S) + " voted Democratic in " + dw + " of " + all.length + " elections and changed party " +
        (flips === 0 ? "never" : flips === 1 ? "once" : flips + " times") + " since 1976.";
  }

  // ---------- WHAT EXPLAINS IT ----------
  // Three models: ses = education, cities, age, income (no race); race = race and ethnicity only; both
  var MODELS = [
    { k: "ses",  name: "Education, cities, age & income", color: "#151515" },
    { k: "race", name: "Race & ethnicity only", color: "#8a8a84", dash: "5 4" },
    { k: "both", name: "Both together", color: "#1f6b4f" }
  ];
  function modelOf(k) { return MODELS.filter(function (m) { return m.k === k; })[0]; }
  function mrow(year) { return D.model[String(year)] || []; }
  function pm(r, k) { var s = (k || state.mm) === "race" ? "" : "_" + (k || state.mm); return r["dp" + s] - r["rp" + s]; }
  function fitOf(lvl, y, k) {
    return (lvl === "counties" ? D.cfit : D.fit).filter(function (f) { return f.year === y && f.model === k; })[0];
  }

  // Line chart of how much each model explains (R squared of the margin), 2000-2024; clicking a year selects it
  function fitChart(box) {
    var W = Math.max(300, box.clientWidth), H = W < 520 ? 220 : 250, narrow = W < 620;
    var m = { t: 14, r: narrow ? 14 : 200, b: 28, l: 40 };
    box.innerHTML = "";
    var svg = el("svg", { width: W, height: H, role: "img", "aria-label": "Share of the differences between " + state.elvl + " explained by each model, 2000 to 2024" }, box);
    var x0 = MY[0], x1 = MY[MY.length - 1];
    function X(v) { return m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r); }
    function Y(v) { return m.t + (1 - v) * (H - m.t - m.b); }
    var g = el("g", { "class": "grid" }, svg);
    for (var v = 0; v <= 1.0001; v += 0.25) {
      el("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, g);
      el("text", { x: m.l - 6, y: Y(v) + 4, "text-anchor": "end" }, g).textContent = Math.round(v * 100) + "%";
    }
    MY.forEach(function (yr) { el("text", { x: X(yr), y: H - 8, "text-anchor": "middle" }, g).textContent = narrow ? "'" + String(yr).slice(2) : yr; });
    el("rect", { x: X(state.my) - 10, y: m.t, width: 20, height: H - m.t - m.b, fill: "#cfe3d8", opacity: 0.7 }, svg);
    var lastY = [];
    MODELS.forEach(function (mo) {
      var vals = MY.map(function (y) { var f = fitOf(state.elvl, y, mo.k); return f ? f.r2 : null; });
      var d = vals.map(function (v, i) { return (i ? "L" : "M") + X(MY[i]).toFixed(1) + "," + Y(v).toFixed(1); }).join("");
      var sel = mo.k === state.mm;
      el("path", { d: d, fill: "none", stroke: mo.color, "stroke-width": sel ? 3.4 : 2, "stroke-dasharray": mo.dash || "", opacity: sel ? 1 : 0.75 }, svg);
      vals.forEach(function (v, i) { el("circle", { cx: X(MY[i]), cy: Y(v), r: MY[i] === state.my ? 5 : 3, fill: mo.color, stroke: "#fff", "stroke-width": 1.2 }, svg); });
      if (!narrow) {
        var ly = Y(vals[vals.length - 1]);
        lastY.forEach(function (o) { if (Math.abs(o - ly) < 16) ly = o + (ly >= o ? 16 : -16); });
        lastY.push(ly);
        el("text", { x: W - m.r + 10, y: ly + 4, "class": "lbl", style: "fill:" + mo.color + (sel ? ";font-weight:700" : "") }, svg).textContent = mo.name;
      }
    });
    var colW = (W - m.l - m.r) / (MY.length - 1);
    MY.forEach(function (yr) {
      var hit = el("rect", { x: X(yr) - colW / 2, y: 0, width: colW, height: H, fill: "transparent", "class": "hit" }, svg);
      hit.addEventListener("mousemove", function (ev) {
        showTip("<b>" + yr + " \u00b7 " + state.elvl + "</b>" + MODELS.map(function (mo) {
          var f = fitOf(state.elvl, yr, mo.k); return "<br>" + mo.name + ": " + Math.round(f.r2 * 100) + "%";
        }).join("") + (yr === state.my ? "" : "<br><span style='opacity:.75'>Click to show this year on the map</span>"), ev);
      });
      hit.addEventListener("mouseleave", hideTip);
      hit.addEventListener("click", function () { hideTip(); state.my = yr; drawPred(); syncHash(); });
    });
    if (narrow) box.insertAdjacentHTML("beforeend", '<div class="key">' + MODELS.map(function (mo) {
      return '<span><i style="background:' + mo.color + '"></i>' + mo.name + "</span>"; }).join("") + "</div>");
  }

  var emap = makeMap($("map-err"), function (a) {
    var row = mrow(state.my).filter(function (r) { return r.abb === a; })[0];
    if (!row) return "<b>" + byAbb[a].n + "</b><br>Not in the state models";
    var act = row.da - row.ra, pr = pm(row), miss = (act > 0) !== (pr > 0);
    return "<b>" + byAbb[a].n + " \u00b7 " + state.my + "</b><br>Actual margin: " + lead(act) + "<br>Predicted: " + lead(pr) +
      (miss ? "<br><b>Winner called wrong</b>" : "") +
      "<br><span style='opacity:.8'>College degree " + pct(row.college, 0) + " \u00b7 Urban " + pct(row.urban, 0) + " \u00b7 Median age " + row.age +
      "<br>White " + pct(row.white, 0) + " \u00b7 Black " + pct(row.black, 0) + " \u00b7 Hispanic " + pct(row.hispanic, 0) + " \u00b7 Asian " + pct(row.asian, 0) + "</span>";
  });
  var cerrPaths = null;
  function ensureCountyErr(then) {
    withCounties(function () {
      if (!cerrPaths) cerrPaths = countyMap($("co-err"), function (i) {
        var p = cv(C.pred[state.mm][state.my], i);
        return countyLine(i, state.my) + (p !== null ? "<br>Predicted margin: " + lead(p) : "");
      }, function (i) { state.ei = i; drawPred(); });
      then();
    }, $("co-err-loading"));
  }

  buttons($("ex-lvl"), [["states", "States"], ["counties", "Counties"]], function (v) { state.elvl = v; drawPred(); syncHash(); });
  buttons($("pred-years"), MY.map(function (y) { return [String(y), String(y)]; }), function (v) { state.my = +v; drawPred(); syncHash(); });
  buttons($("pred-models"), MODELS.map(function (mo) { return [mo.k, '<span class="mname">' + mo.name + '</span><span class="mscore"></span>']; }),
    function (v) { state.mm = v; drawPred(); syncHash(); });

  function drawPred() {
    var y = state.my, lvl = state.elvl, counties = lvl === "counties";
    press($("ex-lvl"), lvl); press($("pred-years"), y); press($("pred-models"), state.mm);
    $("pred-year").textContent = y;
    fitChart($("fitchart"));
    $("fit-note").textContent = "Share of the differences between " + lvl + " each model explains" +
      (counties ? ", counties weighted by votes cast" : "") + ". Click a year to map it.";
    Array.prototype.forEach.call($("pred-models").children, function (b) {
      var f = fitOf(lvl, y, b.value);
      b.querySelector(".mscore").textContent = f ? Math.round(f.r2 * 100) + "% explained" : "";
    });
    $("err-legend").innerHTML = legDiverging("Predicted minus actual margin, points", ["Model too Republican", "Model too Democratic"]);
    hide($("map-err"), counties); hide($("co-err"), !counties);
    var f = fitOf(lvl, y, state.mm);

    if (!counties) {
      var rows = mrow(y), dc = D.dc_ev.filter(function (r) { return r.year === y; })[0], dcev = dc ? dc.ev : 3;
      var aD = dcev, aR = 0, pD = dcev, pR = 0, misses = [], seen = {};
      rows.forEach(function (r) {
        seen[r.abb] = 1;
        var act = r.da - r.ra, p = pm(r);
        if (act > 0) aD += r.ev; else aR += r.ev;
        if (p > 0) pD += r.ev; else pR += r.ev;
        emap.paths[r.abb].setAttribute("fill", colorS(p - act));
        emap.paths[r.abb].removeAttribute("class");
        if ((act > 0) !== (p > 0)) { misses.push({ a: r.abb, act: act, p: p }); emap.paths[r.abb].setAttribute("class", "miss"); }
      });
      for (var a in emap.paths) if (!seen[a]) { emap.paths[a].setAttribute("fill", "#ddd"); emap.paths[a].removeAttribute("class"); }
      $("err-info").innerHTML = "Outlined: winner called wrong. <span class='muted'>DC is not in the models.</span>";
      $("stats").innerHTML =
        "<div><b>" + (rows.length - misses.length) + " of " + rows.length + "</b><span>states called correctly</span></div>" +
        "<div><b>" + Math.round(f.r2 * 100) + "%</b><span>of the differences explained</span></div>" +
        "<div><b>D " + pD + " \u00b7 R " + pR + "</b><span>predicted electoral votes (actual " + aD + "\u2013" + aR + ")</span></div>";
      misses.sort(function (p, q) { return byAbb[p.a].n < byAbb[q.a].n ? -1 : 1; });
      $("miss-box").hidden = !misses.length;
      $("miss-sum").textContent = "The " + misses.length + (misses.length === 1 ? " state" : " states") + " it called wrong";
      $("miss-table").innerHTML = misses.length ? '<table class="miss"><thead><tr><th>State</th><th>Actual</th><th>Predicted</th></tr></thead><tbody>' +
        misses.map(function (x) { return "<tr><td>" + byAbb[x.a].n + "</td><td>" + lead(x.act) + "</td><td>" + lead(x.p) + "</td></tr>"; }).join("") + "</tbody></table>"
        : "<p>The model calls every state right in " + y + ".</p>";
    } else {
      $("miss-box").hidden = true;
      $("stats").innerHTML =
        "<div><b>" + Math.round(f.r2 * 100) + "%</b><span>of the differences between county margins explained</span></div>" +
        "<div><b>" + Math.round(f.r2_loo * 100) + "%</b><span>out of sample (each county predicted from the others)</span></div>" +
        "<div><b>" + Math.round(f.votes_right * 100) + "%</b><span>of votes cast in counties whose winner it gets right</span></div>";
      ensureCountyErr(function () {
        if (state.elvl !== "counties") return;
        var yy = state.my, pr = C.pred[state.mm][yy];
        cerrPaths.forEach(function (p, j) {
          var d = cv(C.dem[yy], j), r = cv(C.rep[yy], j), q = cv(pr, j);
          p.setAttribute("fill", d === null || q === null ? "#ddd" : colorS(q - (d - r)));
        });
        var q = state.ei !== null ? cv(pr, state.ei) : null;
        $("err-info").innerHTML = state.ei !== null ? countyLine(state.ei, yy) + (q !== null ? "<br>Predicted margin: " + lead(q) : "") :
          "<span class='muted'>" + (finePointer ? "Hover over" : "Tap") + " a county for its numbers.</span>";
      });
    }
  }

  // ---------- views and address ----------
  var VIEWS = ["overview", "trends", "predictions"];
  function show(view) {
    state.view = view;
    VIEWS.forEach(function (v) {
      $(v).hidden = v !== view;
      $("tab-" + v).setAttribute("aria-selected", String(v === view));
    });
    if (view !== "trends") stopPlay();
    if (view === "trends") drawTrends();
    if (view === "predictions") drawPred();
  }
  function hashFor(v) {
    return v === "trends" ? "#trends/" + state.st + "/" + state.year + (state.lvl === "counties" ? "/counties" : "") + (state.mode === "shift" ? "/shift" : "")
      : v === "predictions" ? "#predictions/" + state.my + "/" + state.mm + (state.elvl === "counties" ? "/counties" : "")
      : "#overview";
  }
  function syncHash() {
    var h = hashFor(state.view);
    if (location.hash !== h) history.replaceState(null, "", h);
  }
  function readHash() {
    var p = location.hash.replace(/^#/, "").split("/");
    var v = p[0];
    // links from the earlier layout: #counties/YEAR/result|shift|error[/MODEL]
    if (v === "counties") {
      var y0 = +p[1];
      if (p[2] === "error") { v = "predictions"; p = ["predictions", p[1], p[3] || "ses", "counties"]; }
      else { v = "trends"; p = ["trends", "US", p[1], "counties"].concat(p[2] === "shift" ? ["shift"] : []); }
      if (MY.indexOf(y0) < 0) p[2] = "";
    }
    if (VIEWS.indexOf(v) < 0) v = "overview";
    if (v === "trends") {
      if (p[1] && (byAbb[p[1].toUpperCase()] || p[1].toUpperCase() === "US")) state.st = p[1].toUpperCase();
      if (p[2] && YEARS.indexOf(+p[2]) >= 0) state.year = +p[2];
      state.lvl = p.indexOf("counties") > 2 ? "counties" : "states";
      state.mode = p.indexOf("shift") > 2 ? "shift" : "result";
      if (state.lvl === "counties" && state.year < MY[0]) state.year = MY[0];
    }
    if (v === "predictions") {
      if (p[1] && MY.indexOf(+p[1]) >= 0) state.my = +p[1];
      if (p[2] && modelOf(p[2])) state.mm = p[2];
      state.elvl = p[3] === "counties" ? "counties" : "states";
    }
    show(v);
    if (v !== "overview") syncHash();   // rewrites old-style links to the current form
  }
  VIEWS.forEach(function (v) {
    $("tab-" + v).addEventListener("click", function () {
      show(v);
      history.pushState(null, "", hashFor(v));
      window.scrollTo(0, 0);
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-go]"), function (a) {
    a.addEventListener("click", function (ev) { ev.preventDefault(); $("tab-" + a.getAttribute("data-go")).click(); });
  });
  window.addEventListener("popstate", readHash);
  var rt = null, lastW = window.innerWidth;
  window.addEventListener("resize", function () {
    if (window.innerWidth === lastW) return; // mobile address bar showing/hiding
    lastW = window.innerWidth;
    clearTimeout(rt); rt = setTimeout(function () { if (state.view !== "overview") show(state.view); }, 150);
  });
  readHash();
})();
