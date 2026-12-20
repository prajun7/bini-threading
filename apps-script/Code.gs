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
  PROMO: "20% OFF all services — grand opening special", // set to "" to hide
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
      htmlBody: shell("New appointment request", ownerHtml(b, when)),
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
        htmlBody: shell("Thank you, " + esc(b.name.split(" ")[0]) + "!", customerHtml(b, when)),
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

function rows(b, when, withContact) {
  var r = [["When", esc(when)], ["Services", b.services.map(esc).join("<br>")]];
  if (withContact) {
    r.unshift(
      ["Name", esc(b.name)],
      ["Phone", '<a href="tel:' + esc(b.phone) + '">' + esc(b.phone) + "</a>"],
      ["Email", '<a href="mailto:' + esc(b.email) + '">' + esc(b.email) + "</a>"]
    );
  }
  if (b.notes) r.push(["Notes", esc(b.notes).replace(/\n/g, "<br>")]);
  var td = "padding:10px 12px;border-bottom:1px solid #f3d6e1;";
  return '<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:16px 0">' +
    r.map(function (x) {
      return '<tr><td style="' + td + 'color:#8a5a6e;font-size:13px;text-transform:uppercase;letter-spacing:.06em;width:90px;vertical-align:top">' +
        x[0] + '</td><td style="' + td + 'color:#2a1520;font-size:15px">' + x[1] + "</td></tr>";
    }).join("") + "</table>";
}

function ownerHtml(b, when) {
  return "<p style=\"margin:0 0 8px\">You have a new appointment request from the website.</p>" +
    rows(b, when, true) +
    "<p style=\"margin:0\">Hit <strong>Reply</strong> to email " + esc(b.name) + ", or call " +
    '<a href="tel:' + esc(b.phone) + '">' + esc(b.phone) + "</a> to confirm.</p>";
}

function customerHtml(b, when) {
  return "<p style=\"margin:0 0 8px\">We've received your appointment request. Here are the details:</p>" +
    rows(b, when, false) +
    "<p style=\"margin:0 0 8px\">We'll reach out if we need to adjust the time. Need to change or cancel? " +
    'Just reply to this email or call us at <a href="tel:' + CONFIG.PHONE + '">' + CONFIG.PHONE + "</a>.</p>" +
    (CONFIG.PROMO
      ? '<p style="margin:16px 0 0;padding:12px 14px;background:#fdeef3;border-radius:8px;color:#a60f55"><strong>' + esc(CONFIG.PROMO) + "</strong></p>"
      : "") +
    '<p style="margin:16px 0 0;color:#8a5a6e;font-size:13px">' + esc(CONFIG.SALON_NAME) + "<br>" + esc(CONFIG.ADDRESS) + "</p>";
}

function shell(title, inner) {
  return '<div style="background:#faf3f5;padding:24px 12px;font-family:Helvetica,Arial,sans-serif">' +
    '<div style="max-width:560px;margin:0 auto">' +
    '<div style="background:#1a0d13;border-radius:14px 14px 0 0;padding:22px 24px;text-align:center">' +
    '<div style="font-family:Georgia,serif;font-size:30px;color:#e7c46d;font-style:italic">Bini</div>' +
    '<div style="font-size:11px;letter-spacing:.3em;color:#f6c6d8;margin-top:4px">HAIR &amp; BEAUTY SALON</div></div>' +
    '<div style="background:#fff;border-radius:0 0 14px 14px;padding:24px;color:#2a1520;font-size:15px;line-height:1.55">' +
    '<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-weight:normal;color:#a60f55;font-size:22px">' + title + "</h1>" +
    inner + "</div></div></div>";
}

function ownerText(b, when) {
  return ["New appointment request from the website", "",
    "Name: " + b.name, "Phone: " + b.phone, "Email: " + b.email, "When: " + when,
    "Services:\n  - " + b.services.join("\n  - "), b.notes ? "Notes: " + b.notes : ""].join("\n");
}

function customerText(b, when) {
  return ["Hi " + b.name + ",", "", "We've received your appointment request at " + CONFIG.SALON_NAME + ".", "",
    "When: " + when, "Services:\n  - " + b.services.join("\n  - "), b.notes ? "Notes: " + b.notes : "", "",
    "Need to change or cancel? Reply to this email or call " + CONFIG.PHONE + ".", "",
    CONFIG.SALON_NAME, CONFIG.ADDRESS].join("\n");
}

// ---------- helpers ----------

function formatTime(hhmm) {
  var p = hhmm.split(":").map(Number);
  var h12 = p[0] % 12 === 0 ? 12 : p[0] % 12;
  return h12 + ":" + ("0" + p[1]).slice(-2) + " " + (p[0] >= 12 ? "PM" : "AM");
}

function formatDateLong(iso) {
  var p = iso.split("-").map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)); // noon UTC: same calendar day everywhere in the US
  return Utilities.formatDate(d, "UTC", "EEEE, MMMM d, yyyy");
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
