(function () {
  "use strict";

  var C = window.BINI;
  var DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // ---------- helpers ----------
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function toMin(t) { var p = t.split(":"); return +p[0] * 60 + +p[1]; }
  function formatTime(hhmm) {
    var p = hhmm.split(":").map(Number);
    var h12 = p[0] % 12 === 0 ? 12 : p[0] % 12;
    return h12 + ":" + pad(p[1]) + " " + (p[0] >= 12 ? "PM" : "AM");
  }
  function weekdayOf(iso) { var p = iso.split("-").map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay(); }
  function formatDateLong(iso) {
    var p = iso.split("-").map(Number);
    return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })
      .format(new Date(Date.UTC(p[0], p[1] - 1, p[2])));
  }
  function todayInSalon() { return new Intl.DateTimeFormat("en-CA", { timeZone: C.timeZone }).format(new Date()); }
  function nowInSalon() {
    return new Intl.DateTimeFormat("en-GB", { timeZone: C.timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  }
  function slotsForDay(weekday) {
    var h = C.hours[weekday];
    if (!h) return [];
    var out = [];
    for (var t = toMin(h.open); t <= toMin(h.close) - 30; t += C.slotMinutes) out.push(pad(Math.floor(t / 60)) + ":" + pad(t % 60));
    return out;
  }
  function label(cat, item) { return cat.title + " — " + item[0]; }

  var priceOf = {};
  C.menu.forEach(function (c) { c.items.forEach(function (i) { priceOf[label(c, i)] = i[1]; }); });

  // ---------- contact info / promo / hours ----------
  var addr = C.address;
  var fullAddress = addr.line1 + ", " + addr.city + ", " + addr.state + " " + addr.zip;
  $$("[data-tel]").forEach(function (a) { a.href = "tel:" + C.phone; if (!a.children.length) a.textContent = C.phone; });
  $$("[data-phone]").forEach(function (s) { s.textContent = C.phone; });
  $$("[data-mail]").forEach(function (a) { a.href = "mailto:" + C.email; a.textContent = C.email; });
  $$("[data-facebook]").forEach(function (a) {
    if (C.facebook) a.href = C.facebook;
    else a.hidden = true;
  });
  $("#address").innerHTML = "";
  $("#address").append(el("strong", { text: addr.line1 }), el("br"), addr.city + ", " + addr.state + " " + addr.zip, el("br"), addr.center);
  $("#footer-addr").innerHTML = "";
  $("#footer-addr").append(addr.line1, el("br"), addr.city + ", " + addr.state + " " + addr.zip);
  $("#landmarks").textContent = addr.landmarks + ".";
  $("#directions").href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(C.name + ", " + fullAddress);
  if ($("#map").getAttribute("src").indexOf(encodeURIComponent(fullAddress)) === -1)
    $("#map").src = "https://maps.google.com/maps?q=" + encodeURIComponent(fullAddress) + "&z=15&output=embed";

  $$("[data-promo]").forEach(function (n) { n.hidden = !C.promo.enabled; });
  $$("[data-promo-headline]").forEach(function (n) { n.textContent = C.promo.headline; });
  $$("[data-promo-text]").forEach(function (n) { n.textContent = C.promo.text; });

  var hoursEl = $("#hours");
  [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
    var h = C.hours[d];
    hoursEl.appendChild(el("div", {}, [
      el("dt", { text: DAY_NAMES[d] }),
      el("dd", { text: h ? formatTime(h.open) + " – " + formatTime(h.close) : "Closed" }),
    ]));
  });

  // ---------- state ----------
  var selected = [];
  var openCat = C.menu[0].id;

  // ---------- menu section ----------
  var menuGrid = $("#menu-grid");
  C.menu.forEach(function (c) {
    var ul = el("ul");
    c.items.forEach(function (i) {
      var lbl = label(c, i);
      var add = el("span", { class: "menu-item__add", "aria-hidden": "true", text: "+ Book" });
      ul.appendChild(el("li", {}, [
        el("button", {
          type: "button",
          class: "menu-item",
          "aria-label": "Add " + i[0] + " (" + c.title + ") to booking, " + i[1],
          onclick: function () {
            addService(lbl, c.id);
            add.textContent = "Added ✓";
            setTimeout(function () { add.textContent = "+ Book"; }, 1600);
          },
        }, [
          el("span", { class: "menu-item__name", text: i[0] }),
          el("span", { class: "menu-item__dots", "aria-hidden": "true" }),
          el("span", { class: "menu-item__price", text: i[1] }),
          add,
        ]),
      ]));
    });
    menuGrid.appendChild(el("article", { class: "menu-card menu-card--" + c.id }, [
      el("header", {}, [el("h3", { text: c.title }), el("p", { text: c.blurb })]),
      ul,
    ]));
  });

  // ---------- booking: services ----------
  function addService(lbl, catId) {
    if (selected.indexOf(lbl) === -1) selected.push(lbl);
    openCat = catId;
    setError("services", "");
    renderServices();
  }
  function toggleService(lbl) {
    var i = selected.indexOf(lbl);
    if (i === -1) selected.push(lbl); else selected.splice(i, 1);
    setError("services", "");
    renderServices();
  }

  function renderServices() {
    var tabs = $("#svc-tabs");
    tabs.innerHTML = "";
    C.menu.forEach(function (c) {
      var count = selected.filter(function (s) { return s.indexOf(c.title + " — ") === 0; }).length;
      tabs.appendChild(el("button", {
        type: "button",
        role: "tab",
        "aria-selected": String(openCat === c.id),
        class: "svc-tab" + (openCat === c.id ? " is-active" : ""),
        onclick: function () { openCat = c.id; renderServices(); },
      }, [c.title, count ? el("span", { class: "svc-tab__count", text: String(count) }) : null]));
    });

    var grid = $("#f-services");
    grid.innerHTML = "";
    var cat = C.menu.filter(function (c) { return c.id === openCat; })[0];
    cat.items.forEach(function (i) {
      var lbl = label(cat, i);
      var on = selected.indexOf(lbl) !== -1;
      grid.appendChild(el("button", {
        type: "button",
        class: "svc-chip" + (on ? " is-on" : ""),
        "aria-pressed": String(on),
        onclick: function () { toggleService(lbl); },
      }, [el("span", { text: i[0] }), el("span", { class: "svc-chip__price", text: i[1] })]));
    });

    var summary = $("#svc-summary");
    summary.hidden = selected.length === 0;
    var picked = $("#svc-picked");
    picked.innerHTML = "";
    var total = 0, plus = false;
    selected.forEach(function (s) {
      var p = priceOf[s] || "";
      total += Number(p.replace(/[^\d.]/g, "")) || 0;
      if (p.indexOf("+") !== -1) plus = true;
      picked.appendChild(el("li", {}, [
        s.split(" — ")[1],
        el("button", { type: "button", "aria-label": "Remove " + s, text: "×", onclick: function () { toggleService(s); } }),
      ]));
    });
    var totalEl = $("#svc-total");
    totalEl.innerHTML = "";
    totalEl.append("Estimated: ", el("strong", { text: "$" + total + (plus ? "+" : "") }));
    if (C.promo.enabled && C.promo.percent) {
      var disc = Math.round(total * (1 - C.promo.percent / 100));
      totalEl.append(el("span", { class: "svc-summary__promo" }, [
        " → ", el("strong", { text: "$" + disc + (plus ? "+" : "") }), " with " + C.promo.headline,
      ]));
    }
  }

  // ---------- booking: date & time ----------
  var dateIn = $("#f-date"), timeIn = $("#f-time"), dateHint = $("#date-hint");
  dateIn.min = todayInSalon();

  function renderTimes() {
    var date = dateIn.value;
    var prev = timeIn.value;
    timeIn.innerHTML = "";
    dateHint.hidden = true;
    if (!date) {
      timeIn.appendChild(el("option", { value: "", text: "Choose a date first" }));
      timeIn.disabled = true;
      return;
    }
    var wd = weekdayOf(date);
    var slots = slotsForDay(wd);
    if (!slots.length) {
      setError("date", "We’re closed on " + DAY_NAMES[wd] + "s — please pick another date.");
    } else {
      dateHint.textContent = DAY_NAMES[wd];
      dateHint.hidden = false;
    }
    if (date === todayInSalon()) {
      var now = nowInSalon();
      slots = slots.filter(function (t) { return t > now; });
    }
    timeIn.appendChild(el("option", { value: "", text: slots.length ? "Select a time" : "No times available" }));
    slots.forEach(function (t) { timeIn.appendChild(el("option", { value: t, text: formatTime(t) })); });
    timeIn.disabled = !slots.length;
    if (slots.indexOf(prev) !== -1) timeIn.value = prev;
  }
  dateIn.addEventListener("change", function () { setError("date", ""); setError("time", ""); renderTimes(); });
  timeIn.addEventListener("change", function () { setError("time", ""); });
  ["name", "email", "phone"].forEach(function (f) {
    $("#f-" + f).addEventListener("input", function () { setError(f, ""); });
  });

  // ---------- validation ----------
  function setError(field, msg) {
    var n = $('[data-error="' + field + '"]');
    if (n) { n.textContent = msg; n.hidden = !msg; }
    var input = $("#f-" + field);
    if (input && input.tagName !== "DIV") input.setAttribute("aria-invalid", msg ? "true" : "false");
  }

  function collect() {
    return {
      name: $("#f-name").value.trim(),
      email: $("#f-email").value.trim().toLowerCase(),
      phone: $("#f-phone").value.trim(),
      services: selected.slice(),
      date: dateIn.value,
      time: timeIn.value,
      notes: $("#f-notes").value.trim(),
      website: $("#f-website").value,
    };
  }

  function validate(b) {
    var e = {};
    if (!b.services.length) e.services = "Pick at least one service.";
    if (!b.date) e.date = "Please choose a date.";
    else if (b.date < todayInSalon()) e.date = "That date has already passed.";
    else if (!slotsForDay(weekdayOf(b.date)).length) e.date = "We’re closed that day — please pick another date.";
    else if (!b.time) e.time = "Please choose a time.";
    else if (b.date === todayInSalon() && b.time <= nowInSalon()) e.time = "That time has already passed today.";
    if (b.name.length < 2) e.name = "Please enter your name.";
    if (!EMAIL_RE.test(b.email)) e.email = "Please enter a valid email address.";
    if (b.phone.replace(/\D/g, "").length < 10) e.phone = "Please enter a valid phone number.";
    return e;
  }

  // ---------- submit ----------
  var form = $("#booking-form"), btn = $("#submit-btn"), formError = $("#form-error");

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    formError.hidden = true;
    var b = collect();
    var errs = validate(b);
    ["services", "date", "time", "name", "email", "phone"].forEach(function (f) { setError(f, errs[f] || ""); });
    var first = Object.keys(errs)[0];
    if (first) { var f = $("#f-" + first); if (f) f.focus(); return; }

    if (!C.bookingUrl) {
      showFormError("Online booking isn’t set up yet. Please call us at " + C.phone + ".");
      return;
    }

    btn.disabled = true;
    btn.textContent = "Sending…";
    b.when = formatDateLong(b.date) + " at " + formatTime(b.time);

    // text/plain avoids a CORS preflight, which Google Apps Script doesn't support.
    fetch(C.bookingUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(b) })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.ok) {
          $("#done-when").textContent = b.when;
          $("#done-email").textContent = b.email;
          $("#done-email-bad").textContent = b.email;
          $("#done-msg").hidden = Boolean(res.customerEmailFailed);
          $("#done-bounce").hidden = !res.customerEmailFailed;
          form.hidden = true;
          $("#booking-done").hidden = false;
          $("#book").scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          showFormError((res && res.error) || "Something went wrong. Please call us at " + C.phone + ".");
        }
      })
      .catch(function () {
        showFormError("Couldn’t send your booking. Please try again or call us at " + C.phone + ".");
      })
      .then(function () {
        btn.disabled = false;
        btn.textContent = "Request appointment";
      });
  });

  function showFormError(msg) {
    formError.textContent = msg;
    formError.hidden = false;
  }

  $("#book-again").addEventListener("click", function () {
    selected = [];
    form.reset();
    renderServices();
    renderTimes();
    $("#booking-done").hidden = true;
    form.hidden = false;
  });

  renderServices();
  renderTimes();
})();
