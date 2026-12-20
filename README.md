# Bini Hair & Beauty Salon — website

A one-page site for Bini Hair & Beauty Salon (Richmond, VA): services, menu & prices,
about, location, and online booking. Plain HTML/CSS/JavaScript, hosted free on GitHub Pages.

When a customer books, the salon's Gmail sends two emails (free, via Google Apps Script):

- **to the owner**: the booking details. Hitting Reply goes straight to the customer.
- **to the customer**: a confirmation. Hitting Reply goes to the owner.

Every booking is also saved as a row in a Google Sheet.

```
index.html          the page
styles.css          the design
config.js           ← EDIT THIS: prices, hours, phone, address, promo, booking URL
app.js              menu, hours and booking form logic
favicon.svg
apps-script/Code.gs the email sender (lives in Google Apps Script, not on GitHub Pages)
```

## Edit the content

Everything is in [`config.js`](config.js): prices, phone, address, the 20% promo and **opening hours**.
The hours drive both the "Hours" list and the bookable time slots (use `null` for a closed day).
Commit and push, and the site updates in about a minute.

## Set up booking emails (one time, ~5 minutes)

Do this signed in to the salon's Gmail (`binihairsalon1220@gmail.com`). Emails will come from that address.

1. Go to <https://sheets.new> to create a Google Sheet. Name it **Bini Bookings**.
2. In the sheet: **Extensions → Apps Script**.
3. Delete what's in `Code.gs`, paste in everything from [`apps-script/Code.gs`](apps-script/Code.gs), and click **Save**.
   (Check `CONFIG` at the top: `OWNER_EMAIL` is where booking alerts go.)
4. Pick **testSetup** in the function dropdown and click **Run**. Google will ask for permission.
   Click *Advanced → Go to project (unsafe)*. That warning shows because it's your own unpublished script.
   You should get two test emails, and a **Bookings** tab appears in the sheet.
5. **Deploy → New deployment** → gear icon → **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**

   Click **Deploy** and copy the **Web app URL** (`https://script.google.com/macros/s/…/exec`).
6. Paste that URL into `bookingUrl` in [`config.js`](config.js), then commit and push.

**If you change `Code.gs` later:** Deploy → Manage deployments → ✏️ → Version: *New version* → Deploy.
The URL stays the same.

**Limits:** a free Gmail account can send to about 100 recipients a day this way, which is about **50 bookings a day**.
If it's ever exceeded, the site asks customers to call instead.

## Publish on GitHub Pages (free)

1. The repo must be **public** for free GitHub Pages:
   GitHub → repo → **Settings → General → Danger Zone → Change visibility → Public**.
2. **Settings → Pages** → Source: **Deploy from a branch** → Branch: **main**, folder **/ (root)** → **Save**.
3. After about a minute the site is live at **https://prajun7.github.io/bini-threading/**.

A custom domain (e.g. `binisalon.com`, ~$10–12/yr) can be added later under Settings → Pages → Custom domain.

## Preview locally

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

## Good to know

- There's no double-booking check. Bookings are *requests*, and the owner confirms or adjusts by replying or calling.
  All bookings are listed in the Google Sheet.
- Spam protection: a hidden honeypot field, max 3 bookings per email per 10 minutes, and max 30 bookings an hour.
