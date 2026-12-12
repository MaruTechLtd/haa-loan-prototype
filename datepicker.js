/* HAA Telescope Loans: date-range calendar picker (mockup component, spec F27 to F36, with BA fixes K1 to K5).
   One component, three uses: Reserve form (pick), main page (readonly), admin book-on-behalf (admin: override markers).
   All dates are SAMPLE data. Mock "today" = Tue 2026-12-08. The component only ever receives dates and states, never names (F34).
   Counting: the pickup day is day 1, so the last return day is pickup + max - 1 (S50 30 days, others 45). A one-day loan is allowed. */
(function () {
  var DAY = 86400000;
  var WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var pd = function (s) { var p = s.split("-").map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); };
  var fmt = function (d) { return d.toISOString().slice(0, 10); };
  var add = function (d, n) { return new Date(d.getTime() + n * DAY); };
  var diff = function (a, b) { return Math.round((b - a) / DAY); };
  var spoken = function (d) { return WD[d.getUTCDay()] + " " + d.getUTCDate() + " " + MN[d.getUTCMonth()] + " " + d.getUTCFullYear(); };
  var short = function (d) { return WD[d.getUTCDay()].slice(0, 3) + ", " + MN[d.getUTCMonth()].slice(0, 3) + " " + d.getUTCDate() + ", " + d.getUTCFullYear(); };
  var mshort = function (d) { return MN[d.getUTCMonth()].slice(0, 3) + " " + d.getUTCDate(); };

  /* Sample fleet and bookings (same story as the main page and the admin list) */
  var TELS = {
    seestar: { name: "Seestar S50", max: 30, loans: [["2026-12-01", "2026-12-20"]], reqs: [["2026-12-24", "2026-12-31"]] },
    dob1: { name: "8\" Dobsonian 1", max: 45, loans: [["2026-12-01", "2026-12-05"], ["2026-12-12", "2027-01-25"]], reqs: [] },
    dob2: { name: "8\" Dobsonian 2", max: 45, loans: [], reqs: [["2026-12-15", "2027-01-28"]] },
    dob3: { name: "8\" Dobsonian 3", max: 45, loans: [["2026-12-01", "2026-12-08"]], reqs: [] },
    se8: { name: "Celestron 8SE GoTo", max: 45, loans: [["2026-12-10", "2027-01-23"]], reqs: [] },
    refr: { name: "Nat. Geo. 102mm Refractor", max: 45, loans: [["2026-12-04", "2026-12-18"]], reqs: [] }
  };

  var TODAY = pd("2026-12-08"), NOTICE = 2, WINDOW = 90, BUFFER = 2;
  var inAny = function (list, d) { return list.some(function (r) { return d >= pd(r[0]) && d <= pd(r[1]); }); };

  function DP(cfg) {
    this.cfg = cfg;
    this.el = document.getElementById(cfg.el);
    this.pickup = cfg.pickup ? pd(cfg.pickup) : null;
    this.ret = cfg.ret ? pd(cfg.ret) : null;
    this.sugg = !!cfg.suggested;
    this.admin = !!cfg.admin;
    this.phoneMq = window.matchMedia("(max-width:719px)");
    this.start = pd((cfg.start || "2026-12") + "-01");
    this.pstart = cfg.phoneStart ? pd(cfg.phoneStart + "-01") : null;
    this.msg = "";
    this.setTel(cfg.tel, true);
    this.bind();
    this.render();
  }

  DP.prototype.setTel = function (key, keep) {
    var t = TELS[key];
    this.tel = {
      key: key, name: t.name, max: t.max,
      loans: (this.cfg.loans && keep ? this.cfg.loans : t.loans),
      reqs: (this.cfg.reqs && keep ? this.cfg.reqs : t.reqs)
    };
    if (!keep) { this.pickup = null; this.ret = null; this.sugg = false; this.msg = ""; this.cfg.refreshed = false; }
  };

  /* ---- day states as the server would send them (F28, K3, K4) ----
     av free, rq requested (selectable), bf buffer (before and after each loan), ov admin-only override day, bl blocked */
  DP.prototype.base = function (d) {
    var t = this.tel, ad = this.admin;
    if (d < TODAY) return { st: "bl", why: "past" };
    if (inAny(t.loans, d)) return { st: "bl", why: "reserved" };
    var buf = t.loans.some(function (r) {
      var s = pd(r[0]), e = pd(r[1]);
      return (d > e && d <= add(e, BUFFER)) || (d < s && d >= add(s, -BUFFER));
    });
    if (buf) return ad ? { st: "ov", why: "buffer day, needs an override reason" } : { st: "bf", why: "buffer day for checking the telescope" };
    if (d < add(TODAY, NOTICE)) return ad ? { st: "ov", why: "inside the 2-day notice period, needs an override reason" } : { st: "bl", why: "too soon" };
    if (inAny(t.reqs, d)) return { st: "rq", why: "requested by someone else, can be chosen" };
    return { st: "av", why: "available" };
  };
  var free = function (st) { return st === "av" || st === "rq" || st === "ov"; };
  DP.prototype.beyondWindow = function (d) { return !this.admin && d > add(TODAY, WINDOW); };   /* K3: limits the PICKUP day only */

  DP.prototype.validReturn = function (p, r) {
    var n = diff(p, r) + 1;
    if (n < 1 || n > this.tel.max) return false;
    for (var i = 0; i < n; i++) if (!free(this.base(add(p, i)).st)) return false;
    return true;
  };
  DP.prototype.lastReturn = function (p) {
    var best = p;
    for (var n = 1; n < this.tel.max; n++) { if (this.validReturn(p, add(p, n))) best = add(p, n); else break; }
    return best;
  };

  DP.prototype.cell = function (d) {
    var b = this.base(d), t = this.tel, P = this.pickup, R = this.ret, ro = this.cfg.mode === "readonly";
    var o = { cls: b.st, why: b.why, tag: "", disabled: true, sel: false, spoken: b.why };
    var afterP = !ro && P && d > P;
    if (free(b.st)) {
      if (this.beyondWindow(d) && !afterP) { o.cls = "bl"; o.why = o.spoken = "outside booking window"; }
      else if (afterP) {
        if (this.validReturn(P, d)) o.disabled = false;
        else {
          o.cls = "mx";
          o.why = o.spoken = (diff(P, d) + 1 > t.max) ? "beyond " + t.max + "-day limit for " + t.name : "a reserved day is in the way";
        }
      } else o.disabled = ro;
    }
    if (o.cls === "rq") o.tag = "Req.";
    else if (o.cls === "bf") o.tag = "Buffer";
    else if (o.cls === "ov") o.tag = "Ovr.";
    if (fmt(d) === fmt(TODAY)) o.tag = "Today";
    if (!ro && P) {
      var rq = (b.st === "rq") ? " rq" : "";
      if (fmt(d) === fmt(P)) { o.cls = "pu" + rq; o.tag = "Pickup"; o.sel = true; o.disabled = false; o.spoken = "selected, pickup day"; }
      else if (R && fmt(d) === fmt(R)) { o.cls = "rt" + (this.sugg ? " sg" : "") + rq; o.tag = this.sugg ? "Return?" : "Return"; o.sel = true; o.disabled = false; o.spoken = this.sugg ? "suggested return day, click to keep it" : "selected, return day"; }
      else if (R && d > P && d < R) { o.cls = "in" + rq + (b.st === "ov" ? " ov" : ""); o.tag = b.st === "rq" ? "Req." : (b.st === "ov" ? "Ovr." : ""); o.sel = true; o.disabled = false; o.spoken = "in selected range" + (b.st === "rq" ? ", requested by someone else" : ""); }
      else if (!o.disabled && d > P && fmt(d) === fmt(this.lastReturn(P))) o.tag = "Latest";
      else if (o.cls === "mx" && diff(P, d) + 1 === t.max + 1) o.tag = "Over";
    }
    return o;
  };

  /* ---- render ---- */
  DP.prototype.label = function (d, o) {
    return spoken(d) + ", " + o.spoken + ((o.disabled && !o.sel) ? ", not available" : "");
  };

  DP.prototype.monthHtml = function (m0, idx) {
    var y = m0.getUTCFullYear(), m = m0.getUTCMonth(), first = new Date(Date.UTC(y, m, 1)), n = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    var id = this.cfg.el + "-m" + idx;
    var html = '<div class="dp-month' + (idx ? " m2" : "") + '"><div class="dp-mt" id="' + id + '">' + MN[m] + " " + y + "</div>";
    html += '<div class="dp-wd" aria-hidden="true">' + ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(function (w) { return "<span>" + w + "</span>"; }).join("") + "</div>";
    html += '<div class="dp-grid" role="grid" aria-label="' + this.tel.name + " availability, " + MN[m] + " " + y + '">';
    var cells = [], i;
    for (i = 0; i < first.getUTCDay(); i++) cells.push('<span class="pad"></span>');
    for (i = 1; i <= n; i++) {
      var d = new Date(Date.UTC(y, m, i)), o = this.cell(d), ds = fmt(d);
      var cls = "dc " + o.cls + (ds === fmt(TODAY) ? " today" : "") + (this.focus === ds ? " focus" : "");
      cells.push('<div role="gridcell"><button type="button" class="' + cls + '" data-d="' + ds + '" aria-disabled="' + (o.disabled ? "true" : "false") +
        '" aria-label="' + this.label(d, o) + '" tabindex="-1"><span class="n">' + i + '</span><span class="tg">' + (o.tag || "&nbsp;") + "</span></button></div>");
    }
    for (var r = 0; r < cells.length; r += 7) {
      var row = cells.slice(r, r + 7);
      while (row.length < 7) row.push('<span class="pad"></span>');
      html += '<div class="dp-row" role="row">' + row.join("") + "</div>";
    }
    return html + "</div></div>";
  };

  DP.prototype.legendHtml = function () {
    var ro = this.cfg.mode === "readonly";
    var items = [["av", "Available"]];
    if (!ro) items.push(["pu", "Selected"]);
    items.push(["bl", "Blocked"], ["rq", "Requested"], ["bf", "Buffer (2 days around each loan)"]);
    if (this.admin) items.push(["ov", "Override (admin, reason needed)"]);
    if (!ro && this.pickup) items.push(["mx", "Over the " + this.tel.max + "-day limit"]);
    return '<ul class="dp-legend" aria-label="Calendar key">' + items.map(function (i) { return '<li><i class="sw ' + i[0] + '"></i>' + i[1] + "</li>"; }).join("") + "</ul>";
  };

  DP.prototype.summaryHtml = function () {
    var P = this.pickup, R = this.ret, t = this.tel, h = "", d;
    var nn = (P && R) ? diff(P, R) + 1 : 0;
    var pv = P ? short(P) : "Not chosen", rv = R ? short(R) : "Not chosen", nv = nn ? nn + (nn === 1 ? " day" : " days") : "-";
    h += '<div class="dp-sum" role="status" aria-live="polite"><div class="b"><span class="k">Pickup</span><span class="v' + (P ? "" : " off") + '">' + pv + "</span></div>" +
      '<div class="b"><span class="k">Return</span><span class="v' + (R ? "" : " off") + '">' + rv + (this.sugg ? " <small>(suggested)</small>" : "") + "</span></div>" +
      '<div class="b len"><span class="k">Length</span><span class="v' + (R ? "" : " off") + '">' + nv + "</span></div>" +
      '<button type="button" class="clr"' + (P ? "" : " disabled") + ">Clear dates</button></div>";
    if (!P) h += '<p class="dp-help">Click the day you will <b>pick up</b> the ' + t.name + ". Then click the day you will <b>return</b> it. The pickup day counts as day 1. Longest loan: <b>" + t.max + " days</b>.</p>";
    else if (this.sugg) h += '<p class="dp-help">Return day suggested at the longest loan (' + t.max + " days, back by " + mshort(R) + "). Click an earlier day to return sooner. Click a day before the pickup to start over.</p>";
    else h += '<p class="dp-help">Dates chosen. Click any free day to start again, or use Clear dates.</p>';
    if (P && R) {
      var rqDays = [], ovDays = [];
      for (d = P; d <= R; d = add(d, 1)) { var st = this.base(d).st; if (st === "rq") rqDays.push(d); if (st === "ov") ovDays.push(d); }
      if (rqDays.length) h += '<div class="notice warn dp-note"><b class="ic" aria-hidden="true">⚠</b><div>Someone has requested these dates; the coordinator decides. <span class="muted">Requested days in your range: ' + mshort(rqDays[0]) + " to " + mshort(rqDays[rqDays.length - 1]) + ".</span></div></div>";
      if (ovDays.length) h += '<div class="notice warn dp-note"><b class="ic" aria-hidden="true">⚠</b><div><b>Override needed.</b> Your range includes ' + ovDays.length + " buffer or notice-period day" + (ovDays.length > 1 ? "s" : "") + " (" + mshort(ovDays[0]) + (ovDays.length > 1 ? " to " + mshort(ovDays[ovDays.length - 1]) : "") + "). Enter a reason; it goes to the audit log. Reserved days can never be overridden.</div></div>" +
        '<div class="f" style="margin:8px 0 0"><label>Reason for the override <span class="req-s">*</span></label><div class="in">Borrower collects on Dec 9 before travelling</div></div>';
    }
    return h;
  };

  DP.prototype.typedHtml = function () {
    var P = this.pickup, R = this.ret;
    return '<div class="dp-typed"><div class="t">Or type the dates <span class="muted">(for screen readers and older browsers; the same checks apply)</span></div><div class="two">' +
      '<div class="f"><label>Pickup date (YYYY-MM-DD)</label><input class="in" value="' + (P ? fmt(P) : "") + '" placeholder="YYYY-MM-DD" aria-label="Pickup date, typed"></div>' +
      '<div class="f"><label>Return date (YYYY-MM-DD)</label><input class="in" value="' + (R ? fmt(R) : "") + '" placeholder="YYYY-MM-DD" aria-label="Return date, typed"></div></div></div>';
  };

  DP.prototype.render = function () {
    var ph = this.phoneMq.matches, s = (ph && this.pstart) ? this.pstart : this.start;
    this.cur = s;
    var s2 = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 1));
    var c = this.cfg, ro = c.mode === "readonly";
    var minM = new Date(Date.UTC(TODAY.getUTCFullYear(), TODAY.getUTCMonth(), 1));
    var maxM = add(TODAY, WINDOW + this.tel.max);
    var prevOff = s <= minM, nextOff = (ph ? s2 : new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 2, 1))) > maxM;
    var h = "";
    if (c.refreshed) h += '<div class="dp-refresh" role="status"><span aria-hidden="true">↻</span> Calendar refreshed just now for the ' + this.tel.name + ". Your dates were cleared.</div>";
    h += '<div class="dp-head"><button type="button" class="icon-btn prev" aria-label="Previous month"' + (prevOff ? ' aria-disabled="true" disabled' : "") + ">‹</button>" +
      '<div class="dp-title">' + this.tel.name + ' <span class="muted">availability</span></div>' +
      '<button type="button" class="icon-btn next" aria-label="Next month"' + (nextOff ? ' aria-disabled="true" disabled' : "") + ">›</button></div>";
    h += '<div class="dp-months">' + this.monthHtml(s, 0) + this.monthHtml(s2, 1) + "</div>" + this.legendHtml();
    if (!ro) {
      h += this.summaryHtml();
      if (c.typed !== false) h += this.typedHtml();
    }
    h += '<div class="sr-live" aria-live="polite" id="' + c.el + '-live">' + this.msg + "</div>";
    this.el.innerHTML = h;
    this.el.setAttribute("data-mode", c.mode);
  };

  /* ---- interaction: 1st click = pickup, longest range suggested; 2nd click = return; the next click starts again ---- */
  DP.prototype.suggest = function () { this.ret = this.lastReturn(this.pickup); this.sugg = true; };
  DP.prototype.click = function (ds) {
    var d = pd(ds), o = this.cell(d);
    if (o.disabled && !o.sel) { this.msg = spoken(d) + " is not available: " + o.why + "."; this.render(); return; }
    this.msg = "";
    if (this.pickup && this.sugg && d >= this.pickup && this.validReturn(this.pickup, d)) { this.ret = d; this.sugg = false; }
    else { this.pickup = d; this.suggest(); }
    this.focus = ds;
    this.render();
    var b = this.el.querySelector('[data-d="' + ds + '"]'); if (b) b.focus();
  };
  DP.prototype.bind = function () {
    var self = this, el = this.el;
    el.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.d) return self.click(b.dataset.d);
      if (b.classList.contains("prev")) self.shift(-1);
      else if (b.classList.contains("next")) self.shift(1);
      else if (b.classList.contains("clr")) { self.pickup = null; self.ret = null; self.sugg = false; self.msg = ""; self.render(); }
    });
    el.addEventListener("keydown", function (e) {
      var b = e.target.closest && e.target.closest(".dc"); if (!b) return;
      var d = pd(b.dataset.d), k = e.key, n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[k];
      if (n) { e.preventDefault(); var nd = add(d, n); self.focus = fmt(nd); self.render(); var t = el.querySelector('[data-d="' + fmt(nd) + '"]'); if (t) t.focus(); }
      else if (k === "Escape") { self.pickup = null; self.ret = null; self.sugg = false; self.render(); }
    });
    this.phoneMq.addListener(function () { self.render(); });
    if (this.cfg.selectId) {
      var sel = document.getElementById(this.cfg.selectId);
      sel.addEventListener("change", function () { self.setTel(sel.value, false); self.render(); });
    }
    if (this.cfg.tabsId) {
      var tabs = document.getElementById(this.cfg.tabsId);
      tabs.addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (!b) return;
        Array.prototype.forEach.call(tabs.querySelectorAll("button"), function (x) { x.classList.remove("on"); x.setAttribute("aria-selected", "false"); });
        b.classList.add("on"); b.setAttribute("aria-selected", "true");
        self.setTel(b.dataset.tel, false); self.render();
        var cta = document.getElementById(self.cfg.ctaId); if (cta) cta.textContent = "Reserve the " + TELS[b.dataset.tel].name;
      });
    }
  };
  DP.prototype.shift = function (n) {
    var base = this.cur; var nd = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + n, 1));
    if (this.phoneMq.matches && this.pstart) this.pstart = nd; else this.start = nd;
    this.render();
  };

  window.DP = { init: function (cfg) { return new DP(cfg); }, TELS: TELS };
})();
