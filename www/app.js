/* US Elections dashboard: draws the maps and charts in the browser from the JSON in
   <script id="site-data">. No libraries. Views: #overview, #trends[/ST[/YEAR]], #counties[/YEAR[/MODE[/MODEL]]], #predictions[/YEAR[/MODEL]]. The county data (counties.json) loads when its tab opens. */
(function () {
  "use strict";
  var D = JSON.parse(document.getElementById("site-data").textContent);
  var NS = "http://www.w3.org/2000/svg";
  var YEARS = D.years, MY = D.model_years;
  var byAbb = {};
  D.states.forEach(function (s) { byAbb[s.a] = s; });
  var NAMES = D.states.map(function (s) { return s.a; })
    .sort(function (a, b) { return byAbb[a].n < byAbb[b].n ? -1 : 1; });

  var state = { view: "overview", year: YEARS[YEARS.length - 1], st: "US", my: MY[MY.length - 1], mm: "ses", sort: "error", cy: 2024, cmode: "result", cmm: "ses" };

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
    el("rect", { x: X(opts.hi) - 9, y: m.t, width: 18, height: H - m.t - m.b, fill: "#f2c230", opacity: 0.35 }, svg);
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

  // ---------- VOTING TRENDS ----------
  // The panel next to the map shows the whole country ("US") or the selected state.
  var NAT = D.national.map(function (n) { return [n.D, n.R, n.O]; });
  function place(a) { return a === "US" ? "United States" : byAbb[a].n; }
  function series(a) { return a === "US" ? NAT : D.results[a]; }
  function pick(a) { stopPlay(); state.st = a; drawTrends(); syncHash(); }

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
    return "<b>" + byAbb[a].n + " \u00b7 " + state.year + "</b><br>Democrat " + pct(r[0]) + "<br>Republican " + pct(r[1]) +
      (r[2] > 0.005 ? "<br>Other " + pct(r[2]) : "") + "<br>Margin: " + lead(r[0] - r[1]) +
      "<br><span style='opacity:.75'>" + (a === state.st ? "Click to go back to the US" : "Click to see its history") + "</span>";
  }, function (a) {
    pick(a === state.st ? "US" : a);
    // on a phone the panel is below the map: bring its title into view
    var p = $("st-panel"), top = p.getBoundingClientRect().top;
    if (window.innerWidth < 900 && top > window.innerHeight - 160)
      window.scrollBy({ top: top - window.innerHeight + 300, behavior: "smooth" });
  });

  var slider = $("year");
  slider.min = 0; slider.max = YEARS.length - 1; slider.step = 1;
  $("ticks").innerHTML = YEARS.filter(function (y, i) { return i % 2 === 0; }).map(function (y) { return "<span>" + y + "</span>"; }).join("");
  slider.addEventListener("input", function () { stopPlay(); state.year = YEARS[+slider.value]; drawTrends(); syncHash(); });

  var sel = $("state-select");
  [["US", "United States"]].concat(NAMES.map(function (a) { return [a, byAbb[a].n]; })).forEach(function (o) {
    var opt = document.createElement("option"); opt.value = o[0]; opt.textContent = o[1]; sel.appendChild(opt);
  });
  sel.addEventListener("change", function () { pick(sel.value); });
  $("st-back").addEventListener("click", function () { pick("US"); });

  var timer = null;
  function stopPlay() { if (timer) { clearInterval(timer); timer = null; } $("play").innerHTML = ICON_PLAY; $("play").setAttribute("aria-label", "Play the elections in order"); }
  var ICON_PLAY = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.5v13l11-6.5z" fill="currentColor"/></svg>';
  var ICON_PAUSE = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.5h3.5v13H3zM9.5 1.5H13v13H9.5z" fill="currentColor"/></svg>';
  $("play").innerHTML = ICON_PLAY;
  $("play").addEventListener("click", function () {
    if (timer) { stopPlay(); return; }
    if (state.year === YEARS[YEARS.length - 1]) { state.year = YEARS[0]; drawTrends(); }
    $("play").innerHTML = ICON_PAUSE; $("play").setAttribute("aria-label", "Pause");
    timer = setInterval(function () {
      var i = YEARS.indexOf(state.year);
      if (i >= YEARS.length - 1) { stopPlay(); syncHash(); return; }
      state.year = YEARS[i + 1]; drawTrends();
      if (state.year === YEARS[YEARS.length - 1]) { stopPlay(); syncHash(); }
    }, 1100);
  });

  $("legend").innerHTML = '<span class="legend-title">Democratic share of the two-party vote</span>' +
    '<span class="ramp">' + RAMP.map(function (c) { return '<span style="background:' + c + '"></span>'; }).join("") + '</span>' +
    '<span class="ramp-lab"><span>&lt;35% \u00b7 Rep</span><span>50%</span><span>Dem \u00b7 65%+</span></span>';

  function drawTrends() {
    var y = state.year, i = YEARS.indexOf(y);
    slider.value = i;
    $("year-big").textContent = y;
    var dWon = 0, rWon = 0;
    D.states.forEach(function (s) {
      var r = res(s.a, y);
      if (!r) return;
      tmap.paths[s.a].setAttribute("fill", color2(r[0] / (r[0] + r[1])));
      if (r[0] > r[1]) dWon++; else rWon++;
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
         onYear: function (yr) { stopPlay(); state.year = yr; drawTrends(); syncHash(); } });
    var flips = 0; for (var k = 1; k < all.length; k++) if ((all[k][0] > all[k][1]) !== (all[k - 1][0] > all[k - 1][1])) flips++;
    var dw = all.filter(function (v) { return v[0] > v[1]; }).length;
    $("st-note").textContent = isUS
      ? "Democrats won the national popular vote in " + dw + " of " + all.length + " elections since 1976. Tap a state on the map to see its history."
      : place(S) + " voted Democratic in " + dw + " of " + all.length + " elections and changed party " +
        (flips === 0 ? "never" : flips === 1 ? "once" : flips + " times") + " since 1976.";
  }

  // ---------- PREDICTIONS ----------
  function mrow(year) { return D.model[String(year)] || []; }
  // Three models: ses = education, cities, age, income (no race); race = race and ethnicity only; both
  var MODELS = [
    { k: "ses",  name: "Education, cities, age & income", short: "No race variables" },
    { k: "race", name: "Race & ethnicity only", short: "The original model" },
    { k: "both", name: "Both together", short: "Black, Hispanic, Asian shares + the four above" }
  ];
  function modelOf(k) { return MODELS.filter(function (m) { return m.k === k; })[0]; }
  function pm(r, k) { var s = (k || state.mm) === "race" ? "" : "_" + (k || state.mm); return r["dp" + s] - r["rp" + s]; }
  function money(v) { return "$" + Math.round(v / 1000) + "k"; }
  function modelTip(kind) {
    return function (a) {
      var row = mrow(state.my).filter(function (r) { return r.abb === a; })[0];
      if (!row) return "<b>" + byAbb[a].n + "</b><br>Not in the model (no state demographics)";
      var act = row.da - row.ra, pr = pm(row), miss = (act > 0) !== (pr > 0);
      return "<b>" + byAbb[a].n + " \u00b7 " + row.ev + " electoral votes</b><br>Actual margin: " + lead(act) +
        "<br>Predicted margin: " + lead(pr) + (miss ? "<br><b>The model called it wrong</b>" : "") +
        (state.mm !== "race" ? "<br><span style='opacity:.8'>College degree " + pct(row.college, 0) + " \u00b7 Urban " + pct(row.urban, 0) +
          "<br>Median age " + row.age + " \u00b7 Median income " + money(row.income) + "</span>" : "") +
        (state.mm !== "ses" ? "<br><span style='opacity:.8'>White " + pct(row.white, 0) + " \u00b7 Black " + pct(row.black, 0) + " \u00b7 Hispanic " + pct(row.hispanic, 0) + " \u00b7 Asian " + pct(row.asian, 0) + "</span>" : "");
    };
  }
  var amap = makeMap($("map-actual"), modelTip("a"));
  var pmap = makeMap($("map-pred"), modelTip("p"));

  var seg = $("pred-years");
  MY.forEach(function (y) {
    var b = document.createElement("button"); b.type = "button"; b.textContent = y; b.value = y;
    b.addEventListener("click", function () { state.my = y; drawPred(); syncHash(); });
    seg.appendChild(b);
  });
  var modelSeg = $("pred-models");
  MODELS.forEach(function (m) {
    var b = document.createElement("button"); b.type = "button"; b.value = m.k;
    b.innerHTML = '<span class="mname">' + m.name + '</span><span class="mscore"></span>';
    b.addEventListener("click", function () { state.mm = m.k; drawPred(); syncHash(); });
    modelSeg.appendChild(b);
  });
  var sortSeg = $("err-sort");
  [["error", "By error"], ["name", "A\u2013Z"]].forEach(function (o) {
    var b = document.createElement("button"); b.type = "button"; b.textContent = o[1]; b.value = o[0];
    b.addEventListener("click", function () { state.sort = o[0]; drawPred(); });
    sortSeg.appendChild(b);
  });

  function evBar(box, d, r, label) {
    var tot = d + r;
    box.innerHTML = '<div class="evbar" role="img" aria-label="' + label + ': Democrat ' + d + ', Republican ' + r + ' electoral votes">' +
      '<span class="d" style="width:' + d / tot * 100 + '%">' + d + '</span><span class="r" style="width:' + r / tot * 100 + '%">' + r + '</span><span class="need"></span></div>' +
      '<div class="evnote">Electoral votes \u00b7 270 to win (line)</div>';
  }

  function drawPred() {
    var y = state.my, rows = mrow(y);
    Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute("aria-pressed", String(+b.value === y)); });
    Array.prototype.forEach.call(sortSeg.children, function (b) { b.setAttribute("aria-pressed", String(b.value === state.sort)); });
    $("pred-year").textContent = y;
    Array.prototype.forEach.call(modelSeg.children, function (b) {
      b.setAttribute("aria-pressed", String(b.value === state.mm));
      var right = rows.filter(function (r) { return (r.da > r.ra) === (pm(r, b.value) > 0); }).length;
      b.querySelector(".mscore").textContent = right + " of " + rows.length + " states right";
    });
    $("pred-title").textContent = "Predicted from: " + modelOf(state.mm).name.toLowerCase();
    $("pred-note").textContent = modelOf(state.mm).short + ".";
    var dc = D.dc_ev.filter(function (r) { return r.year === y; })[0];
    var dcev = dc ? dc.ev : 3;
    var aD = dcev, aR = 0, pD = dcev, pR = 0, misses = [], se = 0, st = 0, n = 0, meanAct = 0;
    rows.forEach(function (r) { meanAct += (r.da - r.ra) / rows.length; });
    var seen = {};
    rows.forEach(function (r) {
      seen[r.abb] = 1;
      var act = r.da - r.ra, pr = pm(r);
      if (act > 0) aD += r.ev; else aR += r.ev;
      if (pr > 0) pD += r.ev; else pR += r.ev;
      amap.paths[r.abb].setAttribute("fill", act > 0 ? "#1e4c9a" : "#d9382b");
      pmap.paths[r.abb].setAttribute("fill", pr > 0 ? "#1e4c9a" : "#d9382b");
      pmap.paths[r.abb].removeAttribute("class");
      if ((act > 0) !== (pr > 0)) { misses.push(r.abb); pmap.paths[r.abb].setAttribute("class", "miss"); }
      se += Math.pow(pr - act, 2); st += Math.pow(act - meanAct, 2); n++;
    });
    // DC is not in the model: shown in its actual color (always Democratic) on both maps
    for (var a in amap.paths) if (!seen[a]) {
      var rr = res(a, y);
      var c = rr ? (rr[0] > rr[1] ? "#1e4c9a" : "#d9382b") : "#ccc";
      amap.paths[a].setAttribute("fill", c); pmap.paths[a].setAttribute("fill", c);
    }
    evBar($("ev-actual"), aD, aR, "Actual " + y);
    evBar($("ev-pred"), pD, pR, "Predicted " + y);
    var r2 = 1 - se / st, mae = 0;
    rows.forEach(function (r) { mae += Math.abs(pm(r) - (r.da - r.ra)) / rows.length; });
    $("stats").innerHTML =
      "<div><b>" + (n - misses.length) + " of " + n + "</b><span>states called correctly</span></div>" +
      "<div><b>" + Math.round(r2 * 100) + "%</b><span>of the variation in state margins explained (R\u00b2)</span></div>" +
      "<div><b>" + (mae * 100).toFixed(1) + " pts</b><span>average miss on a state's margin</span></div>";
    $("miss-list").textContent = misses.length ? "Called wrong: " + misses.map(function (a) { return byAbb[a].n; }).sort().join(", ") + "." : "";
    errChart($("err"), rows);
  }

  function errChart(box, rows) {
    var data = rows.map(function (r) { var p = pm(r); return { a: r.abb, e: p - (r.da - r.ra), miss: ((r.da > r.ra) !== (p > 0)) }; });
    if (state.sort === "error") data.sort(function (p, q) { return q.e - p.e; });
    else data.sort(function (p, q) { return byAbb[p.a].n < byAbb[q.a].n ? -1 : 1; });
    var W = Math.max(300, box.clientWidth), rowH = 17, m = { t: 26, r: 12, b: 8, l: W < 520 ? 34 : 120 };
    var H = m.t + m.b + data.length * rowH;
    var ext = Math.max(0.3, Math.ceil(Math.max.apply(null, data.map(function (d) { return Math.abs(d.e); })) * 10) / 10);
    function X(v) { return m.l + (v + ext) / (2 * ext) * (W - m.l - m.r); }
    box.innerHTML = "";
    var svg = el("svg", { width: W, height: H, role: "img", "aria-label": "Prediction error by state, " + state.my }, box);
    var g = el("g", { "class": "grid" }, svg);
    for (var v = -ext; v <= ext + 1e-9; v += 0.1) {
      var vv = Math.round(v * 10) / 10;
      el("line", { x1: X(vv), x2: X(vv), y1: m.t - 4, y2: H - m.b }, g);
      if (W >= 520 || Math.round(vv * 10) % 2 === 0)
        el("text", { x: X(vv), y: m.t - 10, "text-anchor": "middle" }, g).textContent = (vv > 0 ? "+" : vv < 0 ? "\u2212" : "") + Math.abs(Math.round(vv * 100));
    }
    el("line", { x1: X(0), x2: X(0), y1: m.t - 4, y2: H - m.b, stroke: "#151515", "stroke-width": 1.5 }, svg);
    data.forEach(function (d, i) {
      var y = m.t + i * rowH;
      var x0 = X(Math.min(0, d.e)), w = Math.abs(X(d.e) - X(0));
      var rect = el("rect", { x: x0, y: y + 2, width: Math.max(1, w), height: rowH - 5, fill: d.e > 0 ? "#1e4c9a" : "#d9382b" }, svg);
      if (d.miss) { rect.setAttribute("stroke", "#151515"); rect.setAttribute("stroke-width", 2); }
      var t = el("text", { x: m.l - 6, y: y + rowH - 5, "text-anchor": "end" }, svg);
      t.textContent = W < 520 ? d.a : byAbb[d.a].n;
      if (d.miss) t.setAttribute("style", "font-weight:700;fill:#151515");
      var hit = el("rect", { x: 0, y: y, width: W, height: rowH, fill: "transparent" }, svg);
      hit.addEventListener("mousemove", function (ev) {
        showTip("<b>" + byAbb[d.a].n + "</b><br>Predicted minus actual margin: " + pts(d.e) + " pts<br>" +
          (d.e > 0 ? "The model was too Democratic" : "The model was too Republican") + (d.miss ? "<br><b>Winner called wrong</b>" : ""), ev);
      });
      hit.addEventListener("mouseleave", hideTip);
    });
  }

  // ---------- COUNTIES (data loaded when the tab first opens) ----------
  var C = null, cLoading = false, cPaths = [];
  var CMODES = [["result", "Result"], ["shift", "Shift since previous"], ["error", "Model error"]];
  // diverging scale for shifts and errors, in margin points: red = toward Republicans, blue = toward Democrats
  var SEDGES = [-0.15, -0.10, -0.05, -0.02, 0.02, 0.05, 0.10, 0.15];
  var SRAMP = ["#8f1f16", "#d9382b", "#e98a80", "#f5cdc8", "#ececE8", "#cbd6ec", "#86a0d0", "#1e4c9a", "#122f61"];
  function colorS(v) { var i = 0; while (i < SEDGES.length && v >= SEDGES[i]) i++; return SRAMP[i]; }
  function cYearIdx(y) { return C.years.indexOf(y); }
  function cv(arr, i) { var v = arr[i]; return v === null || v === undefined ? null : v / 1000; }

  function loadCounties() {
    if (C || cLoading) return;
    cLoading = true;
    fetch("counties.json").then(function (r) { return r.json(); }).then(function (data) {
      C = data; buildCounties(); $("co-loading").hidden = true; drawCounties();
    }).catch(function () { $("co-loading").textContent = "The county map could not be loaded. Please reload the page."; });
  }

  function buildCounties() {
    var svg = $("co-map");
    svg.setAttribute("viewBox", "0 0 960 " + C.view_h);
    var g = el("g", {}, svg);
    C.d.forEach(function (d, i) { cPaths.push(el("path", { d: d, "data-i": i }, g)); });
    var b = el("g", { "class": "borders" }, svg);
    C.borders.forEach(function (d) { el("path", { d: d }, b); });
    function info(i) {
      var y = state.cy, k = C.years.indexOf(y), dem = cv(C.dem[y], i), rep = cv(C.rep[y], i);
      var name = C.name[i] + ", " + C.abb[i];
      if (dem === null) return "<b>" + name + "</b><br>No result for " + y;
      var h = "<b>" + name + " \u00b7 " + y + "</b><br>Democrat " + pct(dem) + " \u00b7 Republican " + pct(rep) + "<br>Margin: " + lead(dem - rep);
      if (k > 0) {
        var py = C.years[k - 1], pd = cv(C.dem[py], i), pr = cv(C.rep[py], i);
        if (pd !== null) h += "<br>Shift since " + py + ": " + (dem - rep - (pd - pr) > 0 ? "toward Democrats " : "toward Republicans ") + pts(Math.abs(dem - rep - (pd - pr))).replace("+", "") + " pts";
      }
      if (state.cmode === "error") {
        var p = cv(C.pred[state.cmm][y], i);
        if (p !== null) h += "<br>Predicted margin (" + modelOf(state.cmm).name.toLowerCase() + "): " + lead(p);
      }
      return h;
    }
    svg.addEventListener("mousemove", function (ev) {
      var i = ev.target.getAttribute && ev.target.getAttribute("data-i");
      if (i === null || i === undefined) { hideTip(); return; }
      showTip(info(+i), ev);
    });
    svg.addEventListener("mouseleave", hideTip);
    svg.addEventListener("click", function (ev) {
      var i = ev.target.getAttribute && ev.target.getAttribute("data-i");
      if (i !== null && i !== undefined) { $("co-info").innerHTML = info(+i); $("co-info").dataset.touched = "1"; }
    });

    var ys = $("co-years");
    C.years.forEach(function (y) {
      var bt = document.createElement("button"); bt.type = "button"; bt.textContent = y; bt.value = y;
      bt.addEventListener("click", function () { state.cy = y; drawCounties(); syncHash(); });
      ys.appendChild(bt);
    });
    var ms = $("co-modes");
    CMODES.forEach(function (m) {
      var bt = document.createElement("button"); bt.type = "button"; bt.textContent = m[1]; bt.value = m[0];
      bt.addEventListener("click", function () { state.cmode = m[0]; drawCounties(); syncHash(); });
      ms.appendChild(bt);
    });
    var mm = $("co-models");
    MODELS.forEach(function (m) {
      var bt = document.createElement("button"); bt.type = "button"; bt.value = m.k;
      bt.innerHTML = '<span class="mname">' + m.name + '</span><span class="mscore"></span>';
      bt.addEventListener("click", function () { state.cmm = m.k; drawCounties(); syncHash(); });
      mm.appendChild(bt);
    });
  }

  function legendHTML(items) {
    return items.map(function (it) { return '<span><i style="background:' + it[0] + '"></i>' + it[1] + "</span>"; }).join("");
  }

  function drawCounties() {
    if (!C) { loadCounties(); return; }
    var y = state.cy, k = cYearIdx(y);
    if (k < 0) { y = state.cy = C.years[C.years.length - 1]; k = C.years.length - 1; }
    if (state.cmode === "shift" && k === 0) state.cmode = "result";
    $("co-year").textContent = y;
    Array.prototype.forEach.call($("co-years").children, function (b) { b.setAttribute("aria-pressed", String(+b.value === y)); });
    Array.prototype.forEach.call($("co-modes").children, function (b) {
      b.setAttribute("aria-pressed", String(b.value === state.cmode));
      b.disabled = b.value === "shift" && k === 0;
      if (b.value === "shift") b.textContent = k > 0 ? "Shift since " + C.years[k - 1] : "Shift since previous";
    });
    var showModels = state.cmode === "error";
    $("co-models").hidden = !showModels; $("co-stats").hidden = !showModels;
    var dem = C.dem[y], rep = C.rep[y], py = k > 0 ? C.years[k - 1] : null;
    var nD = 0, nR = 0, vD = 0, vR = 0, toD = 0, toR = 0;
    cPaths.forEach(function (p, i) {
      var d = cv(dem, i), r = cv(rep, i), fill = "#ddd";
      if (d !== null) {
        if (d > r) nD++; else nR++;
        if (state.cmode === "result") fill = color2(d / (d + r));
        else if (state.cmode === "shift") {
          var pd = cv(C.dem[py], i), pr = cv(C.rep[py], i);
          if (pd !== null) { var sh = (d - r) - (pd - pr); fill = colorS(sh); if (sh > 0) toD++; else toR++; }
        } else {
          var pm2 = cv(C.pred[state.cmm][y], i);
          if (pm2 !== null) fill = colorS(pm2 - (d - r));
        }
      }
      p.setAttribute("fill", fill);
    });
    var lg = $("co-legend");
    if (state.cmode === "result") {
      lg.innerHTML = '<div class="lg-title">Democratic share of the two-party vote</div>' +
        legendHTML([[RAMP[0], "&lt;35%"], [RAMP[2], ""], [RAMP[3], "50%"], [RAMP[4], ""], [RAMP[5], ""], [RAMP[7], "65%+"]]);
      $("co-note").textContent = "In " + y + ", Republicans won " + nR.toLocaleString("en-US") + " counties and Democrats " + nD.toLocaleString("en-US") +
        ". Most Democratic votes come from a few hundred large, urban counties; most counties are small and rural.";
    } else {
      var lab = state.cmode === "shift" ? ["Moved toward Republicans", "Toward Democrats"] : ["Model too Republican", "Too Democratic"];
      lg.innerHTML = '<div class="lg-title">' + (state.cmode === "shift" ? "Change in margin since " + py : "Predicted minus actual margin") + ", points</div>" +
        legendHTML([[SRAMP[0], "\u221215+"], [SRAMP[2], ""], [SRAMP[3], ""], [SRAMP[4], "\u00b12"], [SRAMP[5], ""], [SRAMP[6], ""], [SRAMP[8], "+15"]]) +
        '<div class="lg-ends"><span>' + lab[0] + "</span><span>" + lab[1] + "</span></div>";
      if (state.cmode === "shift")
        $("co-note").textContent = "From " + py + " to " + y + ", " + toR.toLocaleString("en-US") + " counties moved toward Republicans and " +
          toD.toLocaleString("en-US") + " toward Democrats (change in the Democratic minus Republican margin).";
    }
    if (showModels) {
      var fits = C.fit.filter(function (f) { return f.year === y; });
      Array.prototype.forEach.call($("co-models").children, function (b) {
        b.setAttribute("aria-pressed", String(b.value === state.cmm));
        var f = fits.filter(function (x) { return x.model === b.value; })[0];
        b.querySelector(".mscore").textContent = f ? Math.round(f.r2 * 100) + "% of the differences explained" : "";
      });
      var f = fits.filter(function (x) { return x.model === state.cmm; })[0];
      if (f) {
        $("co-stats").innerHTML =
          "<div><b>" + Math.round(f.r2 * 100) + "%</b><span>of the differences between county margins explained</span></div>" +
          "<div><b>" + Math.round(f.r2_loo * 100) + "%</b><span>when each county is predicted from all the others</span></div>" +
          "<div><b>" + Math.round(f.votes_right * 100) + "%</b><span>of votes cast in counties whose winner it gets right</span></div>";
        $("co-note").textContent = "Blue counties voted more Republican than the model expected; red ones more Democratic. " +
          "Where whole regions share a colour, something the model does not see is at work: history, religion, local parties or campaigns.";
      }
    }
    if (!$("co-info").dataset.touched) $("co-info").textContent = finePointer ? "Hover over a county to see its numbers." : "Tap a county to see its numbers.";
  }

  // ---------- views and address ----------
  var VIEWS = ["overview", "trends", "counties", "predictions"];
  function show(view) {
    state.view = view;
    VIEWS.forEach(function (v) {
      $(v).hidden = v !== view;
      $("tab-" + v).setAttribute("aria-selected", String(v === view));
    });
    if (view !== "trends") stopPlay();
    if (view === "trends") drawTrends();
    if (view === "predictions") drawPred();
    if (view === "counties") drawCounties();
  }
  function hashFor(v) {
    return v === "trends" ? "#trends/" + state.st + "/" + state.year
      : v === "predictions" ? "#predictions/" + state.my + "/" + state.mm
      : v === "counties" ? "#counties/" + state.cy + "/" + state.cmode + (state.cmode === "error" ? "/" + state.cmm : "")
      : "#overview";
  }
  function syncHash() {
    var h = hashFor(state.view);
    if (location.hash !== h) history.replaceState(null, "", h);
  }
  function readHash() {
    var p = location.hash.replace(/^#/, "").split("/");
    var v = VIEWS.indexOf(p[0]) >= 0 ? p[0] : "overview";
    if (v === "trends") {
      if (p[1] && (byAbb[p[1].toUpperCase()] || p[1].toUpperCase() === "US")) state.st = p[1].toUpperCase();
      if (p[2] && YEARS.indexOf(+p[2]) >= 0) state.year = +p[2];
    }
    if (v === "predictions" && p[1] && MY.indexOf(+p[1]) >= 0) state.my = +p[1];
    if (v === "predictions" && p[2] && modelOf(p[2])) state.mm = p[2];
    if (v === "counties") {
      if (p[1] && MY.indexOf(+p[1]) >= 0) state.cy = +p[1];
      if (p[2] && CMODES.some(function (m) { return m[0] === p[2]; })) state.cmode = p[2];
      if (p[3] && modelOf(p[3])) state.cmm = p[3];
    }
    show(v);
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
