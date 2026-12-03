// server.js
require("dotenv").config();
const express = require("express");
const path = require("path");
const content = require("./content");
const publicInfluencers = require("./publicInfluencers");
const { validateLead, saveLead, sendLeadEmail, tooManyRequests } = require("./leads");

const app = express();
app.set("trust proxy", 1); // Vercel sits behind a proxy; needed for the real client IP
const PORT = process.env.PORT || 3000;

// ---- View engine ----
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// ---- Static files ----
app.use(express.static(path.join(__dirname, "public")));

// ---- Body parsing ----
app.use(express.json({ limit: "6mb" })); // 6 MB so admin image uploads work
app.use(express.urlencoded({ extended: true }));
// ---- Admin backend ----
// If Supabase is misconfigured, only /admin is affected; the public site stays online.
try {
  const adminRoutes = require("./admin");
  app.use("/admin", adminRoutes);
} catch (err) {
  console.error("Admin routes disabled:", err.message);
  app.use("/admin", (req, res) => res.status(503).sendFile(path.join(__dirname, "public", "backup.html")));
}

// ---- Routes ----
app.get("/", async (req, res, next) => {
  try {
    const [clients, projects] = await Promise.all([content.getClients(), content.getProjects()]);
    res.render("index", { clients: clients || [], projects });
  } catch (err) {
    next(err);
  }
});

app.get("/about", (req, res) => {
  res.render("about");
});

app.get("/contact", (req, res) => {
  res.render("contact");
});
app.use(publicInfluencers); // /models, /models/:slug, /join, POST /api/join

app.get("/websites", (req, res) => {
  res.render("websites");
});

// (servicePages now lives in servicePages.js)

app.get("/services/:slug", async (req, res, next) => {
  try {
    const service = await content.getService(req.params.slug);
    if (!service) return res.status(404).send("Service not found.");
    res.render("service", { service });
  } catch (err) {
    next(err);
  }
});

app.get("/privacy-policy", (req, res) => {
  res.render("legal", {
    title: "Privacy Policy",
    heading: "Privacy Policy",
    body: "Add your actual privacy policy content here before launch.",
  });
});

app.get("/terms", (req, res) => {
  res.render("legal", {
    title: "Terms & Conditions",
    heading: "Terms & Conditions",
    body: "Add your actual terms and conditions content here before launch.",
  });
});

app.get("/robots.txt", (req, res) => {
  res.type("text/plain");
  res.send(
    "User-agent: *\nAllow: /\nSitemap: https://www.greenparrotsolutions.com/sitemap.xml"
  );
});

app.get("/sitemap.xml", async (req, res, next) => {
  try {
    const base = "https://www.greenparrotsolutions.com";
    const profiles = (await content.getInfluencers()) || [];
    const pages = [
      ["/", "1.0"],
      ["/about", "0.8"],
      ["/websites", "0.8"],
      ["/contact", "0.8"],
      ["/models", "0.7"],
      ["/join", "0.5"],
      ...Object.keys(content.defaultServices).map((slug) => [`/services/${slug}`, "0.7"]),
      ...profiles.map((p) => [`/models/${p.slug}`, "0.5"]),
    ];
    res.type("application/xml");
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([p, pr]) => `  <url><loc>${base}${p}</loc><priority>${pr}</priority></url>`).join("\n")}
</urlset>`);
  } catch (err) {
    next(err);
  }
});

// ---- Contact API (used by both the Contact page form and the service modal) ----
app.post("/api/contact", async (req, res) => {
  // Spam trap: real visitors never see or fill this hidden field.
  if (req.body && typeof req.body.website_hp === "string" && req.body.website_hp.trim() !== "") {
    return res.status(200).json({ success: true });
  }

  if (tooManyRequests(req.ip)) {
    return res.status(429).json({
      success: false,
      errors: ["Too many requests. Please wait a few minutes and try again."],
    });
  }

  const { lead, errors } = validateLead(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ success: false, errors });
  }
  lead.createdAt = new Date().toISOString();

  // Save to the database AND email the team. The enquiry counts as received if
  // either one works, so a Gmail hiccup no longer loses a lead (or vice versa).
  const [saved, emailed] = await Promise.allSettled([saveLead(lead), sendLeadEmail(lead)]);
  if (saved.status === "rejected") console.error("Failed to save lead:", saved.reason && saved.reason.message);
  if (emailed.status === "rejected") console.error("Failed to email lead:", emailed.reason && emailed.reason.message);

  if (saved.status === "fulfilled" || emailed.status === "fulfilled") {
    return res.status(200).json({ success: true });
  }
  return res.status(500).json({
    success: false,
    errors: ["Something went wrong. Please try again."],
  });
});

// ---- Backup page for unexpected server errors ----
app.get("/backup", (req, res) => res.sendFile(path.join(__dirname, "public", "backup.html")));

// ---- 404 ----
app.use((req, res) => {
  res.status(404).send("Page not found.");
});

// ---- Error handler: show the backup page instead of a blank 500 ----
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err.message);
  if (res.headersSent) return next(err);
  res.status(500).sendFile(path.join(__dirname, "public", "backup.html"));
});

app.listen(PORT, () => {
  console.log(`Green Parrot Solutions site running at http://localhost:${PORT}`);
});

module.exports = app;
