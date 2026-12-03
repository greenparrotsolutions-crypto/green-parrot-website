// leads.js — everything about contact-form enquiries.
require("dotenv").config();
const nodemailer = require("nodemailer");
const { createLimiter } = require("./rateLimit");

let sb = null;
try {
  sb = require("./supabase");
} catch (err) {
  console.error("Leads will not be saved to Supabase:", err.message);
}

// ---- Email (Gmail) ----
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
});

const escapeHtml = (v) =>
  String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const oneLine = (v) => String(v || "").replace(/[\r\n]+/g, " ").trim();

async function sendLeadEmail(lead) {
  const e = escapeHtml;
  await transporter.sendMail({
    from: `"Green Parrot Website" <${process.env.GMAIL_USER}>`,
    to: process.env.GMAIL_USER,
    replyTo: lead.email || undefined,
    subject: `New Lead: ${oneLine(lead.name)} (${oneLine(lead.business)})`,
    html: `
      <h2>New Lead from Website</h2>
      <p><strong>Name:</strong> ${e(lead.name)}</p>
      <p><strong>Business:</strong> ${e(lead.business)}</p>
      <p><strong>Phone:</strong> ${e(lead.phone)}</p>
      <p><strong>Email:</strong> ${e(lead.email) || "Not provided"}</p>
      <p><strong>Service:</strong> ${e(lead.service)}</p>
      <p><strong>Budget:</strong> ${e(lead.budget) || "Not provided"}</p>
      <p><strong>Message:</strong> ${e(lead.message).replace(/\n/g, "<br>") || "None"}</p>
      <p><strong>Submitted:</strong> ${e(lead.createdAt)}</p>
    `,
  });
}

// ---- Validation ----
const LIMITS = { name: 100, business: 150, phone: 40, email: 200, service: 150, budget: 100, message: 2000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateLead(body) {
  const b = body && typeof body === "object" ? body : {};
  const str = (k) => (typeof b[k] === "string" ? b[k].trim() : "");
  const lead = {
    name: str("name"),
    business: str("business"),
    phone: str("phone"),
    email: str("email"),
    service: str("service"),
    budget: str("budget"),
    message: str("message"),
  };

  const errors = [];
  if (!lead.name) errors.push("Name is required.");
  if (!lead.business) errors.push("Business name is required.");
  if (!lead.phone) errors.push("Phone / WhatsApp is required.");
  if (!lead.service) errors.push("Please select what you need.");
  if (lead.email && !EMAIL_RE.test(lead.email)) errors.push("Please enter a valid email address.");
  for (const [k, max] of Object.entries(LIMITS)) {
    if (lead[k].length > max) errors.push(`${k} is too long (max ${max} characters).`);
  }
  return { lead, errors };
}

// ---- Saving to Supabase ----
async function saveLead(lead) {
  if (!sb) throw new Error("Supabase is not configured.");
  await sb.supabaseRequest("/rest/v1/leads", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      name: lead.name,
      business: lead.business,
      phone: lead.phone,
      email: lead.email || null,
      service: lead.service,
      budget: lead.budget || null,
      message: lead.message || null,
    }),
    signal: AbortSignal.timeout(6000),
  });
}

// ---- Simple per-IP rate limit: 5 submissions / 10 minutes ----
const tooManyRequests = createLimiter({ windowMs: 10 * 60 * 1000, max: 5 });

// Generic "email the team" helper (used for new model/influencer applications).
async function notifyTeam({ subject, html, replyTo }) {
  await transporter.sendMail({
    from: `"Green Parrot Website" <${process.env.GMAIL_USER}>`,
    to: process.env.GMAIL_USER,
    replyTo: replyTo || undefined,
    subject: oneLine(subject),
    html,
  });
}

module.exports = { validateLead, saveLead, sendLeadEmail, tooManyRequests, notifyTeam, escapeHtml };
