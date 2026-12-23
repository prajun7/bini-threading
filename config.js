/*
 * ===== EDIT THIS FILE to change prices, hours, contact info or the promo. =====
 * The whole site updates from it.
 */
window.BINI = {
  /*
   * The Google Apps Script "Web app URL" that sends the booking emails.
   * See README.md -> "Set up booking emails". Looks like:
   * https://script.google.com/macros/s/XXXXXXXX/exec
   */
  bookingUrl: "https://script.google.com/macros/s/AKfycbz2qL7aFSU5P0biqB9EB4bihKTiVkNZKQbFtSKKaFxui2nwWq0QMD74ULX2Gr8dnqmG/exec",

  name: "Bini Hair & Beauty Salon",
  phone: "205-587-4963",
  email: "binihairsalon1220@gmail.com",
  facebook: "https://www.facebook.com/people/Bini-Hair-Beauty/61590422074951/", // "" hides the Facebook links
  address: {
    line1: "1220 Concord Avenue",
    city: "Richmond",
    state: "VA",
    zip: "23228",
    center: "Hungarybrook Shopping Center",
    landmarks:
      "Near Parham Rd & E. Brook Rd — next to Dollar Tree and Food Lion, near the Brook Road Walmart",
  },
  timeZone: "America/New_York",

  /* Set enabled: false when the opening offer ends. */
  promo: { enabled: true, headline: "20% OFF", text: "all services — grand opening special", percent: 20 },

  /*
   * Opening hours (24h "HH:MM"). Used for the Hours list AND the booking time slots.
   * Use null for a closed day.
   * TODO(owner): confirm these — they are placeholders.
   */
  hours: {
    0: { open: "11:00", close: "17:00" }, // Sunday
    1: { open: "10:00", close: "19:00" }, // Monday
    2: { open: "10:00", close: "19:00" }, // Tuesday
    3: { open: "10:00", close: "19:00" }, // Wednesday
    4: { open: "10:00", close: "19:00" }, // Thursday
    5: { open: "10:00", close: "19:00" }, // Friday
    6: { open: "10:00", close: "19:00" }, // Saturday
  },
  slotMinutes: 30, // minutes between bookable time slots

  menu: [
    {
      id: "threading",
      title: "Threading",
      blurb: "Precise, gentle shaping with pure cotton thread.",
      items: [
        ["Eyebrows", "$15"],
        ["Chin", "$12"],
        ["Upper Lip", "$10"],
        ["Full Face", "$60"],
        ["Sideburns", "$10"],
        ["Forehead", "$8"],
        ["Neck", "$15"],
        ["Cheeks", "$12"],
      ],
    },
    {
      id: "waxing",
      title: "Waxing",
      blurb: "Smooth, long-lasting results from head to toe.",
      items: [
        ["Full Arms", "$45"],
        ["Half Arms", "$25"],
        ["Full Legs", "$60"],
        ["Half Legs", "$35"],
        ["Full Back", "$60"],
        ["Full Front", "$60"],
        ["Lower Back", "$30"],
        ["Stomach", "$30"],
        ["Chest", "$25"],
        ["Brazilian", "$60"],
      ],
    },
    {
      id: "hair",
      title: "Haircuts & Styling",
      blurb: "Cuts, blowouts and color for men, women and kids.",
      items: [
        ["Men & Women Haircut", "$25"],
        ["Kids Cut (Under 10)", "$20"],
        ["Shampoo", "$8"],
        ["Shampoo & Blowout", "$25"],
        ["Haircut & Blowout", "$42"],
        ["Single Color", "$80+"],
      ],
    },
    {
      id: "tinting",
      title: "Tinting",
      blurb: "Define brows and lashes without daily makeup.",
      items: [
        ["Eyebrow Tint", "$20"],
        ["Eyelash Tint", "$25"],
      ],
    },
    {
      id: "lashes",
      title: "Eyelashes",
      blurb: "Fuller, fluttery lashes in minutes.",
      items: [
        ["Cluster Lashes", "$40"],
        ["Strip Lashes", "$18"],
      ],
    },
  ],
};
