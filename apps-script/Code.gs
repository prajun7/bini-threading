/**
 * Bini Hair & Beauty — booking email sender (Google Apps Script).
 *
 * Paste this whole file into Extensions → Apps Script of a Google Sheet owned by
 * the salon's Gmail account, then Deploy → New deployment → Web app
 * (Execute as: Me, Who has access: Anyone). See README.md for the full steps.
 *
 * For every booking it:
 *   1. emails the owner (Reply goes straight to the customer),
 *   2. emails the customer a confirmation (Reply goes to the owner),
 *   3. adds a row to the "Bookings" tab of this spreadsheet.
 *
 * Emails are sent from the Gmail account that deploys the script. Free Gmail allows
 * ~100 recipients/day this way = about 50 bookings a day.
 */

var CONFIG = {
  OWNER_EMAIL: "binihairsalon1220@gmail.com", // where new-booking alerts go
  SALON_NAME: "Bini Hair & Beauty Salon",
  PHONE: "205-587-4963",
  ADDRESS: "1220 Concord Avenue, Richmond, VA 23228 (Hungarybrook Shopping Center)",
  LANDMARKS: "Near Parham Rd & E. Brook Rd — next to Dollar Tree and Food Lion, near the Brook Road Walmart.",
  PROMO: "20% OFF all services — grand opening special", // set to "" to hide
  ARRIVE_EARLY_MINUTES: 5,
  TIME_ZONE: "America/New_York",
  MAX_BOOKINGS_PER_HOUR: 30, // safety cap against spam bots
};

function doGet() {
  return json({ ok: true, message: "Bini booking service is running." });
}

function doPost(e) {
  try {
    var raw = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var b = clean(raw);

    // Honeypot: bots fill hidden fields. Pretend success so they move on.
    if (b.website) return json({ ok: true });

    var err = validate(b);
    if (err) return json({ ok: false, error: err });

    if (!rateLimitOk(b.email)) {
      return json({ ok: false, error: "Too many requests right now. Please call us at " + CONFIG.PHONE + "." });
    }
    if (MailApp.getRemainingDailyQuota() < 2) {
      return json({ ok: false, error: "Online booking is busy today. Please call us at " + CONFIG.PHONE + "." });
    }

    var when = formatDateLong(b.date) + " at " + formatTime(b.time);

    // 1. Owner first — if this fails, the booking failed.
    MailApp.sendEmail({
      to: CONFIG.OWNER_EMAIL,
      replyTo: b.email,
      name: CONFIG.SALON_NAME + " Website",
      subject: "New booking: " + b.name + " — " + when,
      body: ownerText(b, when),
      htmlBody: ownerHtml(b, when),
    });

    // 2. Customer confirmation — a typo'd address shouldn't lose the booking.
    var customerOk = true;
    try {
      MailApp.sendEmail({
        to: b.email,
        replyTo: CONFIG.OWNER_EMAIL,
        name: CONFIG.SALON_NAME,
        subject: "Your appointment request at " + CONFIG.SALON_NAME,
        body: customerText(b, when),
        htmlBody: customerHtml(b, when),
      });
    } catch (mailErr) {
      customerOk = false;
      console.error("Customer email failed: " + mailErr);
    }

    // 3. Log to the sheet (never let a sheet problem fail the booking).
    try {
      logBooking(b, customerOk);
    } catch (sheetErr) {
      console.error("Sheet log failed: " + sheetErr);
    }

    return json({ ok: true, customerEmailFailed: !customerOk });
  } catch (x) {
    console.error(x);
    return json({ ok: false, error: "Sorry, something went wrong. Please call us at " + CONFIG.PHONE + "." });
  }
}

// ---------- validation ----------

function clean(r) {
  var s = function (v, max) { return typeof v === "string" ? v.trim().slice(0, max) : ""; };
  var services = Array.isArray(r.services) ? r.services : [];
  return {
    name: s(r.name, 80),
    email: s(r.email, 120).toLowerCase(),
    phone: s(r.phone, 30),
    services: services
      .filter(function (x) { return typeof x === "string" && x.trim(); })
      .map(function (x) { return x.trim().slice(0, 80); })
      .slice(0, 12),
    date: s(r.date, 10),
    time: s(r.time, 5),
    notes: s(r.notes, 1000),
    website: s(r.website, 200),
  };
}

function validate(b) {
  if (b.name.length < 2) return "Please enter your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) return "Please enter a valid email address.";
  if (b.phone.replace(/\D/g, "").length < 10) return "Please enter a valid phone number.";
  if (!b.services.length) return "Please pick at least one service.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return "Please choose a date.";
  if (!/^\d{2}:\d{2}$/.test(b.time)) return "Please choose a time.";
  var today = Utilities.formatDate(new Date(), CONFIG.TIME_ZONE, "yyyy-MM-dd");
  if (b.date < today) return "That date has already passed.";
  return null;
}

function rateLimitOk(email) {
  var cache = CacheService.getScriptCache();
  var hourKey = "h" + Utilities.formatDate(new Date(), CONFIG.TIME_ZONE, "yyyyMMddHH");
  var hourCount = Number(cache.get(hourKey) || 0);
  var emailKey = "e" + email;
  var emailCount = Number(cache.get(emailKey) || 0);
  if (hourCount >= CONFIG.MAX_BOOKINGS_PER_HOUR || emailCount >= 3) return false;
  cache.put(hourKey, String(hourCount + 1), 3600);
  cache.put(emailKey, String(emailCount + 1), 600); // max 3 per email per 10 min
  return true;
}

// ---------- sheet ----------

function logBooking(b, customerOk) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return; // script not attached to a sheet
  var sheet = ss.getSheetByName("Bookings") || ss.insertSheet("Bookings");
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(["Received", "Appointment date", "Time", "Name", "Phone", "Email", "Services", "Notes", "Customer emailed?"]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, 9).setFontWeight("bold");
  }
  sheet.appendRow([
    new Date(), b.date, formatTime(b.time), b.name, "'" + b.phone, b.email,
    b.services.join(", "), b.notes, customerOk ? "yes" : "FAILED",
  ]);
}

// ---------- emails ----------
// Built with tables + inline styles: that's what Gmail, Outlook and phone mail apps render reliably.

var K = {
  ink: "#1a0d13", plum: "#4a1f33", magenta: "#a60f55", magenta2: "#c81d6b", pink: "#f4a6c4",
  blush: "#fdf0f4", gold: "#c9a14a", goldLight: "#e7c46d", text: "#2a1520", muted: "#8a5a6e",
  line: "#f1dbe4", page: "#f6eef1",
  sans: "Helvetica,Arial,sans-serif", serif: "Georgia,'Times New Roman',serif",
};
var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
var WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function dateParts(iso) {
  var p = iso.split("-").map(Number);
  var wd = new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)).getUTCDay();
  return { mon: MONTHS[p[1] - 1].slice(0, 3).toUpperCase(), day: String(p[2]), weekday: WEEKDAYS[wd], monthName: MONTHS[p[1] - 1], year: p[0] };
}

function telHref(phone) { return "tel:" + String(phone).replace(/[^\d+]/g, ""); }
function smsHref(phone) { return "sms:" + String(phone).replace(/[^\d+]/g, ""); }

/** Full email page: header, body, footer. */
function layout(preheader, body, footerNote) {
  return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>' +
    '<body style="margin:0;padding:0;background:' + K.page + '">' +
    // Hidden preview text shown in the inbox list
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">' + esc(preheader) + "</div>" +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' + K.page + '"><tr><td align="center" style="padding:28px 12px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 10px 30px rgba(74,31,51,.12)">' +
    // Header
    '<tr><td align="center" style="background:' + K.ink + ';padding:30px 24px 24px">' +
    '<div style="font-family:' + K.serif + ';font-style:italic;font-size:40px;line-height:1;color:' + K.pink + '">Bini</div>' +
    '<div style="font-family:' + K.serif + ';font-size:12px;letter-spacing:5px;color:' + K.goldLight + ';margin-top:8px">HAIR &amp; BEAUTY SALON</div>' +
    '<div style="width:60px;height:2px;background:' + K.gold + ';margin:16px auto 0;line-height:2px;font-size:0">&nbsp;</div>' +
    "</td></tr>" +
    // Body
    '<tr><td style="padding:34px 32px 8px;font-family:' + K.sans + ";font-size:15px;line-height:1.6;color:" + K.text + '">' + body + "</td></tr>" +
    // Footer
    '<tr><td align="center" style="background:' + K.ink + ";padding:24px;font-family:" + K.sans + ';font-size:13px;line-height:1.7;color:#d9c1cc">' +
    (footerNote ? '<div style="margin-bottom:10px;color:#f3dbe5">' + footerNote + "</div>" : "") +
    '<div style="font-family:' + K.serif + ";font-style:italic;color:" + K.goldLight + ';font-size:15px">Beauty · Confidence · Community</div>' +
    '<div><a href="' + telHref(CONFIG.PHONE) + '" style="color:#f3dbe5;text-decoration:none">' + esc(CONFIG.PHONE) + "</a> &nbsp;·&nbsp; " +
    '<a href="mailto:' + esc(CONFIG.OWNER_EMAIL) + '" style="color:#f3dbe5;text-decoration:none">' + esc(CONFIG.OWNER_EMAIL) + "</a></div>" +
    '<div style="color:#a98a97">' + esc(CONFIG.ADDRESS) + "</div>" +
    "</td></tr></table></td></tr></table></body></html>";
}

/** Date tile + weekday/time — the visual centrepiece of both emails. */
function appointmentCard(b) {
  var d = dateParts(b.date);
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1.5px solid ' + K.gold + ';border-radius:14px;margin:22px 0">' +
    '<tr><td width="96" align="center" valign="middle" style="background:' + K.magenta + ';border-radius:12px 0 0 12px;padding:16px 8px">' +
    '<div style="font-family:' + K.sans + ';font-size:13px;font-weight:bold;letter-spacing:2px;color:#ffd9e8">' + d.mon + "</div>" +
    '<div style="font-family:' + K.serif + ';font-size:42px;line-height:1.05;color:#ffffff">' + d.day + "</div>" +
    "</td>" +
    '<td valign="middle" style="padding:16px 20px;background:' + K.blush + ';border-radius:0 12px 12px 0">' +
    '<div style="font-family:' + K.sans + ";font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:" + K.muted + '">' + d.weekday + "</div>" +
    '<div style="font-family:' + K.serif + ";font-size:26px;line-height:1.2;color:" + K.ink + '">' + formatTime(b.time) + "</div>" +
    '<div style="font-family:' + K.sans + ";font-size:14px;color:" + K.muted + '">' + d.monthName + " " + d.day + ", " + d.year + "</div>" +
    "</td></tr></table>";
}

function sectionTitle(text) {
  return '<div style="font-family:' + K.sans + ";font-size:12px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:" + K.magenta + ';margin:26px 0 10px">' + text + "</div>";
}

function servicesList(b) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
    b.services.map(function (s) {
      var parts = s.split(" — ");
      var item = parts.length > 1 ? parts.slice(1).join(" — ") : s;
      var cat = parts.length > 1 ? parts[0] : "";
      return '<tr><td style="padding:10px 0;border-bottom:1px solid ' + K.line + '">' +
        '<span style="color:' + K.gold + ';font-size:14px">&#10022;</span>&nbsp;&nbsp;' +
        '<span style="font-size:16px;color:' + K.text + '">' + esc(item) + "</span>" +
        (cat ? '<span style="font-size:13px;color:' + K.muted + '"> &nbsp;·&nbsp; ' + esc(cat) + "</span>" : "") +
        "</td></tr>";
    }).join("") + "</table>";
}

function notesBox(b, label) {
  if (!b.notes) return "";
  return sectionTitle(label) +
    '<div style="background:#fff8e8;border-left:4px solid ' + K.gold + ';border-radius:8px;padding:12px 16px;color:' + K.text + '">' +
    esc(b.notes).replace(/\n/g, "<br>") + "</div>";
}

function button(href, label, primary) {
  var bg = primary ? K.magenta : "#ffffff";
  var color = primary ? "#ffffff" : K.magenta;
  return '<a href="' + href + '" style="display:inline-block;background:' + bg + ";color:" + color +
    ";border:1.5px solid " + K.magenta + ";border-radius:999px;padding:12px 22px;margin:4px 6px 4px 0;font-family:" + K.sans +
    ';font-size:15px;font-weight:bold;text-decoration:none">' + label + "</a>";
}

function infoBox(icon, title, html) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0"><tr>' +
    '<td style="background:' + K.blush + ';border-radius:14px;padding:18px 20px">' +
    '<div style="font-family:' + K.serif + ";font-size:19px;color:" + K.ink + ';margin-bottom:6px">' + icon + "&nbsp; " + title + "</div>" +
    '<div style="font-size:15px;color:' + K.plum + '">' + html + "</div>" +
    "</td></tr></table>";
}

function calendarLink(b) {
  var start = b.date.replace(/-/g, "") + "T" + b.time.replace(":", "") + "00";
  var endMin = Number(b.time.slice(0, 2)) * 60 + Number(b.time.slice(3)) + 60;
  var end = b.date.replace(/-/g, "") + "T" + ("0" + Math.floor(endMin / 60)).slice(-2) + ("0" + (endMin % 60)).slice(-2) + "00";
  return "https://calendar.google.com/calendar/render?action=TEMPLATE" +
    "&text=" + encodeURIComponent("Appointment at " + CONFIG.SALON_NAME) +
    "&dates=" + start + "/" + end + "&ctz=" + encodeURIComponent(CONFIG.TIME_ZONE) +
    "&location=" + encodeURIComponent(CONFIG.ADDRESS) +
    "&details=" + encodeURIComponent("Services: " + b.services.join(", ") + "\nPlease arrive " + CONFIG.ARRIVE_EARLY_MINUTES +
      " minutes early.\nTo cancel or reschedule, call " + CONFIG.PHONE + ".");
}

function customerHtml(b, when) {
  var first = esc(b.name.split(" ")[0]);
  var body =
    '<h1 style="margin:0 0 6px;font-family:' + K.serif + ";font-weight:normal;font-size:30px;color:" + K.magenta + '">Thank you, ' + first + "!</h1>" +
    '<p style="margin:0;font-size:16px;color:' + K.muted + '">We&rsquo;ve received your appointment request. We can&rsquo;t wait to see you!</p>' +
    appointmentCard(b) +
    sectionTitle("Your services") + servicesList(b) +
    notesBox(b, "Your notes") +
    '<div style="margin:22px 0 6px">' + button(calendarLink(b), "Add to Google Calendar", true) + "</div>" +

    sectionTitle("Before your visit") +
    infoBox("&#9200;", "Please arrive " + CONFIG.ARRIVE_EARLY_MINUTES + " minutes early",
      "This gives us time to get you settled in so your appointment can start right on time.") +
    infoBox("&#128222;", "Need to cancel or reschedule?",
      'Please call us as soon as possible at <a href="' + telHref(CONFIG.PHONE) + '" style="color:' + K.magenta + ';font-weight:bold;text-decoration:none">' +
      esc(CONFIG.PHONE) + "</a> so we can offer your time to another guest. You can also email us or simply reply to this email." +
      contactTable([["Phone", CONFIG.PHONE, telHref(CONFIG.PHONE)], ["Email", CONFIG.OWNER_EMAIL, "mailto:" + CONFIG.OWNER_EMAIL]]) +
      '<div style="margin-top:12px">' + button(telHref(CONFIG.PHONE), "&#128222; Call " + esc(CONFIG.PHONE), false) + "</div>") +
    infoBox("&#128205;", "Where to find us",
      esc(CONFIG.ADDRESS) + "<br>" + esc(CONFIG.LANDMARKS) +
      '<div style="margin-top:10px"><a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(CONFIG.ADDRESS) +
      '" style="color:' + K.magenta + ';font-weight:bold;text-decoration:none">Get directions &rarr;</a></div>') +

    (CONFIG.PROMO
      ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 26px"><tr>' +
        '<td align="center" style="background:' + K.ink + ";border:1.5px solid " + K.gold + ';border-radius:14px;padding:18px">' +
        '<div style="font-family:' + K.serif + ";font-size:22px;color:" + K.goldLight + '">' + esc(CONFIG.PROMO) + "</div>" +
        '<div style="font-size:13px;color:#f3dbe5;margin-top:4px">Applied at the salon — see you soon!</div>' +
        "</td></tr></table>"
      : '<div style="height:20px"></div>');

  return layout("Your appointment on " + when + " — please arrive " + CONFIG.ARRIVE_EARLY_MINUTES + " minutes early.", body,
    "Questions? Just reply to this email — it goes straight to the salon.");
}

function ownerHtml(b, when) {
  var first = esc(b.name.split(" ")[0]);
  var reSubject = encodeURIComponent("Your appointment at Bini on " + when);
  var sheetUrl = "";
  try { sheetUrl = SpreadsheetApp.getActiveSpreadsheet().getUrl(); } catch (e) {}

  var body =
    '<div style="display:inline-block;background:' + K.magenta + ';color:#ffffff;font-size:11px;font-weight:bold;letter-spacing:2px;border-radius:999px;padding:5px 12px">NEW BOOKING</div>' +
    '<h1 style="margin:12px 0 4px;font-family:' + K.serif + ";font-weight:normal;font-size:30px;color:" + K.ink + '">' + esc(b.name) + "</h1>" +
    '<p style="margin:0;font-size:16px;color:' + K.muted + '">requested an appointment through your website.</p>' +
    appointmentCard(b) +
    sectionTitle("Customer contact") +
    contactTable([["Name", b.name, ""], ["Phone", b.phone, telHref(b.phone)], ["Email", b.email, "mailto:" + b.email]]) +
    '<div style="margin:14px 0 6px">' +
    button(telHref(b.phone), "&#128222; Call " + esc(b.phone), true) +
    button(smsHref(b.phone), "&#128172; Text " + esc(b.phone), false) +
    button("mailto:" + esc(b.email) + "?subject=" + reSubject, "&#9993; Email " + esc(b.email), false) +
    "</div>" +

    sectionTitle("Services") + servicesList(b) +
    notesBox(b, "Customer notes") +

    infoBox("&#9989;", "Next step",
      "Call, text or reply to confirm the time with " + first + ". Hitting <strong>Reply</strong> on this email writes straight to them.") +
    (sheetUrl
      ? '<p style="margin:16px 0 26px;font-size:14px;color:' + K.muted + '">All bookings are saved in your <a href="' + sheetUrl +
        '" style="color:' + K.magenta + ';font-weight:bold">Bookings sheet</a>.</p>'
      : '<div style="height:20px"></div>');

  return layout(b.name + " — " + b.services.length + " service" + (b.services.length > 1 ? "s" : "") + " on " + when, body,
    "Sent automatically by your website booking form.");
}

/** Label / value rows with the value written out in full (phone numbers and emails always visible). */
function contactTable(rows) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px">' +
    rows.map(function (r) {
      var value = '<span style="font-size:17px;font-weight:bold;color:' + K.ink + ';word-break:break-all">' + esc(r[1]) + "</span>";
      if (r[2]) value = '<a href="' + esc(r[2]) + '" style="text-decoration:none">' + value + "</a>";
      return '<tr><td width="70" valign="top" style="padding:9px 0;border-bottom:1px solid ' + K.line + ";font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:" + K.muted + '">' + r[0] + "</td>" +
        '<td style="padding:7px 0;border-bottom:1px solid ' + K.line + '">' + value + "</td></tr>";
    }).join("") + "</table>";
}

// Plain-text versions (shown by mail apps that don't display HTML).

function ownerText(b, when) {
  return ["NEW BOOKING from your website", "",
    b.name + " requested an appointment.", "",
    "When:  " + when,
    "Phone: " + b.phone,
    "Email: " + b.email, "",
    "Services:\n  - " + b.services.join("\n  - "),
    b.notes ? "\nNotes: " + b.notes : "", "",
    "Reply to this email to write to " + b.name.split(" ")[0] + " directly."].join("\n");
}

function customerText(b, when) {
  return ["Hi " + b.name.split(" ")[0] + ",", "",
    "Thank you! We've received your appointment request at " + CONFIG.SALON_NAME + ".", "",
    "When: " + when,
    "Services:\n  - " + b.services.join("\n  - "),
    b.notes ? "Your notes: " + b.notes : "", "",
    "PLEASE ARRIVE " + CONFIG.ARRIVE_EARLY_MINUTES + " MINUTES EARLY so your appointment can start on time.", "",
    "NEED TO CANCEL OR RESCHEDULE?",
    "Please call us as soon as possible at " + CONFIG.PHONE + " so we can offer your time to another guest.",
    "Email: " + CONFIG.OWNER_EMAIL + " (or just reply to this email).", "",
    "Where to find us:", CONFIG.ADDRESS, CONFIG.LANDMARKS, "",
    CONFIG.PROMO ? CONFIG.PROMO + "\n" : "",
    CONFIG.SALON_NAME, CONFIG.PHONE].join("\n");
}

// ---------- helpers ----------

function formatTime(hhmm) {
  var p = hhmm.split(":").map(Number);
  var h12 = p[0] % 12 === 0 ? 12 : p[0] % 12;
  return h12 + ":" + ("0" + p[1]).slice(-2) + " " + (p[0] >= 12 ? "PM" : "AM");
}

function formatDateLong(iso) {
  var d = dateParts(iso);
  return d.weekday + ", " + d.monthName + " " + d.day + ", " + d.year;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Run this once from the Apps Script editor to grant permissions and send yourself a test. */
function testSetup() {
  var res = doPost({ postData: { contents: JSON.stringify({
    name: "Test Customer", email: CONFIG.OWNER_EMAIL, phone: "555-555-5555",
    services: ["Threading — Eyebrows"], date: Utilities.formatDate(new Date(Date.now() + 864e5), CONFIG.TIME_ZONE, "yyyy-MM-dd"),
    time: "11:00", notes: "This is a test booking.",
  }) } });
  console.log(res.getContent());
}
