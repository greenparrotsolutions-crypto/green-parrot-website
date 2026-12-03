// influencers.js — shared rules for Models & Influencers (form, admin, public pages).
const crypto = require("crypto");

const INTERESTS = [
  "Fashion", "Beauty & Makeup", "Fitness & Health", "Food & Cooking", "Travel",
  "Tech & Gadgets", "Lifestyle", "Gaming", "Education", "Finance", "Parenting",
  "Entertainment", "Automotive", "Real Estate", "Home & Decor", "Sports",
];
const TYPES = { model: "Model", influencer: "Influencer", both: "Model & Influencer" };
const STATUSES = ["pending", "approved", "rejected"];

// Columns the public website may read. NEVER add phone / admin_notes / consent_at here.
const PUBLIC_COLUMNS =
  "id,slug,profile_type,full_name,photo_url,city,service_areas,interests,instagram_handle," +
  "followers,ready_to_collaborate,past_work,work_links,about,status,created_at";

const str = (v) => (typeof v === "string" ? v.trim() : "");
const truthy = (v) => v === true || ["yes", "on", "true", "1"].includes(String(v).toLowerCase());

function cleanUrl(value) {
  try {
    const u = new URL(str(value));
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function cleanInstagram(value) {
  const s = str(value)
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .split(/[/?#]/)[0];
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s.toLowerCase() : null;
}

const asList = (v) => (Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,\n]/) : []);

// Validates form / admin input. Returns { record, errors }. Does NOT touch photo, status or consent.
function cleanInfluencerInput(body) {
  const b = body && typeof body === "object" ? body : {};
  const errors = [];
  const rec = {};

  rec.full_name = str(b.full_name);
  if (!rec.full_name) errors.push("Full name is required.");
  else if (rec.full_name.length > 100) errors.push("Name is too long (max 100 characters).");

  rec.profile_type = TYPES[b.profile_type] ? b.profile_type : null;
  if (!rec.profile_type) errors.push("Please choose Model, Influencer or both.");

  // phone: keep only digits and + - ( ) spaces; must contain 8–15 digits
  const phone = str(b.phone).replace(/[^0-9+\-()\s]/g, "").replace(/\s+/g, " ").trim();
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) errors.push("Please enter a valid phone / WhatsApp number.");
  rec.phone = phone;

  rec.city = str(b.city);
  if (!rec.city) errors.push("City is required.");
  else if (rec.city.length > 60) errors.push("City name is too long.");

  const seen = new Set();
  rec.service_areas = asList(b.service_areas)
    .map(str).filter(Boolean)
    .filter((a) => !seen.has(a.toLowerCase()) && seen.add(a.toLowerCase()));
  if (rec.service_areas.length === 0 && rec.city) rec.service_areas = [rec.city];
  if (rec.service_areas.length > 10) errors.push("Please list at most 10 service areas.");
  if (rec.service_areas.some((a) => a.length > 40)) errors.push("Each service area must be under 40 characters.");

  rec.interests = [...new Set(asList(Array.isArray(b.interests) ? b.interests : [b.interests]).map(str))].filter((i) => INTERESTS.includes(i));
  if (rec.interests.length === 0) errors.push("Choose at least one area of interest.");
  if (rec.interests.length > 8) errors.push("Choose at most 8 areas of interest.");

  rec.instagram_handle = cleanInstagram(b.instagram_handle);
  if (!rec.instagram_handle) errors.push("Please enter a valid Instagram username.");

  const f = str(String(b.followers == null ? "" : b.followers)).replace(/[, ]/g, "");
  if (f === "") rec.followers = null;
  else if (/^\d{1,10}$/.test(f) && +f <= 1e9) rec.followers = +f;
  else { rec.followers = null; errors.push("Followers must be a number."); }

  rec.ready_to_collaborate = truthy(b.ready_to_collaborate);

  rec.past_work = str(b.past_work) || null;
  if (rec.past_work && rec.past_work.length > 1500) errors.push("Past work is too long (max 1500 characters).");

  const links = asList(b.work_links).map(str).filter(Boolean);
  rec.work_links = links.map(cleanUrl).filter(Boolean);
  if (rec.work_links.length !== links.length) errors.push("Every work link must be a full web address starting with https://");
  if (rec.work_links.length > 5) errors.push("Please add at most 5 work links.");

  rec.about = str(b.about);
  if (rec.about.length < 10) errors.push("Please write a short 'About you' (at least 10 characters).");
  else if (rec.about.length > 1500) errors.push("'About you' is too long (max 1500 characters).");

  return { record: rec, errors };
}

function slugify(name) {
  return (
    String(name).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim()
      .replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "profile"
  );
}
const makeSlug = (name, id) => `${slugify(name)}-${String(id).replace(/-/g, "").slice(0, 6)}`;
const newId = () => crypto.randomUUID();

// WhatsApp click-to-chat link. Indian 10-digit numbers get 91 added automatically.
function waNumber(phone) {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.length === 10) d = "91" + d;
  else if (d.length === 11 && d.startsWith("0")) d = "91" + d.slice(1);
  else if (d.length === 12 && d.startsWith("0")) d = d.slice(1); // 0091… style
  return d;
}
function waLink(phone, text) {
  const n = waNumber(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text || "")}` : null;
}

// Case-insensitive search used by BOTH the public page and the admin list.
function filterProfiles(list, f = {}) {
  const has = (hay, needle) => String(hay || "").toLowerCase().includes(needle);
  const q = str(f.q).toLowerCase();
  const area = str(f.area).toLowerCase();
  return list.filter((p) => {
    if (f.status && p.status !== f.status) return false;
    if (f.type === "model" && !["model", "both"].includes(p.profile_type)) return false;
    if (f.type === "influencer" && !["influencer", "both"].includes(p.profile_type)) return false;
    if (f.interest && !(p.interests || []).includes(f.interest)) return false;
    if (f.ready && !p.ready_to_collaborate) return false;
    if (area && !(has(p.city, area) || (p.service_areas || []).some((a) => has(a, area)))) return false;
    if (q) {
      const fields = [p.full_name, p.instagram_handle, p.city];
      if (f.includePhone) fields.push(p.phone);
      if (!fields.some((x) => has(x, q))) return false;
    }
    return true;
  });
}

const distinctAreas = (list) =>
  [...new Set(list.flatMap((p) => [p.city, ...(p.service_areas || [])]).filter(Boolean).map((a) => a.trim()))]
    .sort((a, b) => a.localeCompare(b));

module.exports = {
  INTERESTS, TYPES, STATUSES, PUBLIC_COLUMNS,
  cleanInfluencerInput, makeSlug, newId, waNumber, waLink, filterProfiles, distinctAreas, str, truthy,
};
