// publicInfluencers.js — public pages: /models, /models/:slug, /join and POST /api/join.
const express = require("express");
const content = require("./content");
const { createLimiter } = require("./rateLimit");
const { notifyTeam, escapeHtml } = require("./leads");
const { decodeImage, uploadPhoto } = require("./photos");
const inf = require("./influencers");

const router = express.Router();
const joinLimiter = createLimiter({ windowMs: 60 * 60 * 1000, max: 4 }); // 4 applications / hour / IP
const PER_PAGE = 24;
const AGENCY_WHATSAPP = "916381843483";
const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const q1 = (v, max = 80) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// ---- Listing + search ----
router.get("/models", asyncRoute(async (req, res) => {
  const all = (await content.getInfluencers()) || [];
  const filters = {
    q: q1(req.query.q),
    area: q1(req.query.area, 40),
    interest: inf.INTERESTS.includes(req.query.interest) ? req.query.interest : "",
    type: ["model", "influencer"].includes(req.query.type) ? req.query.type : "",
    ready: req.query.ready === "1" ? "1" : "",
  };
  const matches = inf.filterProfiles(all, filters);
  const pages = Math.max(1, Math.ceil(matches.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, parseInt(req.query.page, 10) || 1));

  // Query string for pagination links (everything except page)
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();

  res.render("models", {
    profiles: matches.slice((page - 1) * PER_PAGE, page * PER_PAGE),
    total: matches.length,
    everyone: all.length,
    filters,
    areas: inf.distinctAreas(all),
    interests: inf.INTERESTS,
    types: inf.TYPES,
    page, pages, qs,
  });
}));

// ---- Detail page ----
router.get("/models/:slug", asyncRoute(async (req, res) => {
  const all = (await content.getInfluencers()) || [];
  const profile = all.find((p) => p.slug === req.params.slug);
  if (!profile) return res.status(404).send("Profile not found.");

  const url = `${req.protocol}://${req.get("host")}/models/${profile.slug}`;
  const enquire =
    `https://wa.me/${AGENCY_WHATSAPP}?text=` +
    encodeURIComponent(`Hi, I'm interested in working with ${profile.full_name} (@${profile.instagram_handle}). Profile: ${url}`);
  res.render("model", { p: profile, types: inf.TYPES, enquire, url });
}));

// ---- Application form ----
router.get("/join", (req, res) => {
  res.render("join", { interests: inf.INTERESTS, types: inf.TYPES });
});

router.post("/api/join", asyncRoute(async (req, res) => {
  const b = req.body || {};

  // Spam trap (hidden field) — pretend success so bots learn nothing.
  if (typeof b.website_hp === "string" && b.website_hp.trim() !== "") return res.json({ success: true });

  if (joinLimiter(req.ip)) {
    return res.status(429).json({ success: false, errors: ["Too many submissions. Please try again in an hour."] });
  }

  const { record, errors } = inf.cleanInfluencerInput(b);
  if (!inf.truthy(b.is_adult)) errors.push("You must confirm that you are 18 years or older.");
  if (!inf.truthy(b.consent_public)) errors.push("Please agree to have your profile shown on our website.");

  let image = null;
  try {
    image = decodeImage(b.photo);
  } catch (err) {
    errors.push(err.message === "Please upload a JPG, PNG or WebP photo." && !b.photo ? "Please add a photo of yourself." : err.message);
  }
  if (errors.length) return res.status(400).json({ success: false, errors });

  try {
    const photo_url = await uploadPhoto(image); // public key: upload only
    const id = inf.newId();
    await require("./supabase").supabaseRequest("/rest/v1/influencers", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        id,
        slug: inf.makeSlug(record.full_name, id),
        ...record,
        photo_url,
        source: "form",
        consent_at: new Date().toISOString(),
        // status is NOT sent: the database forces new applications to "pending".
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    console.error("Application failed:", err.message);
    return res.status(500).json({ success: false, errors: ["Something went wrong. Please try again."] });
  }

  // Tell the team (fire and forget — never blocks or fails the applicant).
  const e = escapeHtml;
  notifyTeam({
    subject: `New ${inf.TYPES[record.profile_type]} application: ${record.full_name}`,
    html: `<h2>New application to review</h2>
      <p><strong>${e(record.full_name)}</strong> (${e(inf.TYPES[record.profile_type])}) — ${e(record.city)}</p>
      <p>Instagram: @${e(record.instagram_handle)}</p>
      <p>Open the admin panel → Influencers to review and approve.</p>`,
  }).catch((err) => console.error("Application email failed:", err.message));

  res.json({ success: true });
}));

module.exports = router;
