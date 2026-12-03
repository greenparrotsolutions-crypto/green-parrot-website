// content.js — loads editable site content from Supabase for the PUBLIC pages.
//
// Every loader returns null when Supabase is unreachable / not set up yet, and the
// caller falls back to built-in defaults. A database problem can never take the
// public site down.

let sb = null;
try {
  sb = require("./supabase");
} catch (err) {
  console.error("Supabase not configured, using built-in content:", err.message);
}

const defaultServices = require("./servicePages");
const { PUBLIC_COLUMNS } = require("./influencers");

const TTL_MS = 30 * 1000;
const cache = new Map();

async function cached(key, loader) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  try {
    const value = await loader();
    cache.set(key, { at: Date.now(), value });
    return value;
  } catch (err) {
    console.error(`Content load failed (${key}):`, err.message);
    return hit ? hit.value : null; // serve stale copy if we have one
  }
}

function invalidate() {
  cache.clear();
}

const request = (endpoint) =>
  sb.supabaseRequest(endpoint, { method: "GET", signal: AbortSignal.timeout(4000) });

// ---- Clients ----
function getClients() {
  if (!sb) return Promise.resolve(null);
  return cached("clients", () =>
    request(
      "/rest/v1/clients?select=id,name,industry,website_url,logo_url,description" +
        "&is_published=eq.true&order=display_order.asc,created_at.desc"
    )
  );
}

// ---- Portfolio projects ----
const defaultProjects = [
  { title: "Nest Build", category: "Construction / Container Homes", description: "A business website showcasing container homes, building solutions and customer enquiries.", project_url: "https://www.nestbuild.co.nz/", group_key: "website" },
  { title: "Manchester Suites", category: "Hospitality", description: "A hospitality website designed to present accommodation and make it easier for customers to explore the property.", project_url: "https://www.manchestersuites.in/", group_key: "website" },
  { title: "Amora Graphix", category: "Creative / Design", description: "A creative business website presenting design services and helping potential customers discover the brand.", project_url: "https://www.amoragraphix.com/", group_key: "website" },
  { title: "Sockmakers", category: "Fashion / Ecommerce", description: "An online shopping experience with product management that makes adding and updating products easier through the backend.", project_url: "https://sockmakers.com/", group_key: "ecommerce" },
  { title: "DreamPro", category: "Online Store", description: "An ecommerce website designed to showcase products and provide customers with an online shopping experience.", project_url: "https://dreampro.in/", group_key: "ecommerce" },
  { title: "Poster Culture", category: "Posters / Ecommerce", description: "An ecommerce experience for showcasing poster products and allowing customers to browse and shop online.", project_url: "https://posterculture.in/", group_key: "ecommerce" },
];

async function getProjects() {
  if (!sb) return defaultProjects;
  const rows = await cached("projects", () =>
    request(
      "/rest/v1/portfolio_projects?select=id,title,category,description,project_url,image_url,group_key" +
        "&is_published=eq.true&order=display_order.asc,created_at.asc"
    )
  );
  // null = table missing / database down -> show the built-in six.
  // An empty array is a real answer (admin hid everything) and is respected.
  return Array.isArray(rows) ? rows : defaultProjects;
}

// ---- Models & influencers (approved profiles only; phone is never requested) ----
// Returns [] when there are none, null when the database cannot be reached.
function getInfluencers() {
  if (!sb) return Promise.resolve(null);
  return cached("influencers", () =>
    request(
      `/rest/v1/influencers?select=${PUBLIC_COLUMNS}&status=eq.approved&order=created_at.desc&limit=1000`
    )
  );
}

// ---- Service pages ----
const SERVICE_LISTS = { offerings: 8, benefits: 8, process: 8 };
const SERVICE_TEXT = {
  title: 120,
  heading: 160,
  description: 400,
  introTitle: 160,
  intro: 400,
};
const ITEM_TITLE_MAX = 100;
const ITEM_DESC_MAX = 300;

// Validates admin input. Returns { value, errors }.
function cleanServiceContent(input) {
  const errors = [];
  const value = {};
  const body = input && typeof input === "object" ? input : {};

  for (const [key, max] of Object.entries(SERVICE_TEXT)) {
    const v = typeof body[key] === "string" ? body[key].trim() : "";
    if (!v) errors.push(`${key} cannot be empty.`);
    else if (v.length > max) errors.push(`${key} must be ${max} characters or fewer.`);
    else value[key] = v;
  }

  for (const [key, maxItems] of Object.entries(SERVICE_LISTS)) {
    const raw = Array.isArray(body[key]) ? body[key] : [];
    const items = [];
    for (const item of raw) {
      const t = item && typeof item.title === "string" ? item.title.trim() : "";
      const d = item && typeof item.description === "string" ? item.description.trim() : "";
      if (!t && !d) continue; // ignore fully blank rows
      if (!t || !d) { errors.push(`Every ${key} item needs both a title and a description.`); break; }
      if (t.length > ITEM_TITLE_MAX || d.length > ITEM_DESC_MAX) { errors.push(`A ${key} item is too long.`); break; }
      items.push({ title: t, description: d });
    }
    if (items.length === 0) errors.push(`Add at least one ${key} item.`);
    else if (items.length > maxItems) errors.push(`Use at most ${maxItems} ${key} items.`);
    else value[key] = items;
  }

  return { value, errors };
}

function getServiceOverrides() {
  if (!sb) return Promise.resolve(null);
  return cached("services", async () => {
    const rows = await request("/rest/v1/service_pages?select=slug,content");
    const map = {};
    (rows || []).forEach((r) => { map[r.slug] = r.content; });
    return map;
  });
}

// Lenient merge: use each stored field only if it is valid, else keep the default.
function mergeService(base, override) {
  if (!override || typeof override !== "object") return base;
  const merged = { ...base };
  for (const key of Object.keys(SERVICE_TEXT)) {
    if (typeof override[key] === "string" && override[key].trim()) merged[key] = override[key];
  }
  for (const key of Object.keys(SERVICE_LISTS)) {
    if (Array.isArray(override[key]) && override[key].length) {
      const items = override[key].filter((i) => i && typeof i.title === "string" && typeof i.description === "string");
      if (items.length) merged[key] = items;
    }
  }
  return merged;
}

async function getService(slug) {
  const base = defaultServices[slug];
  if (!base) return null;
  const overrides = await getServiceOverrides();
  return mergeService(base, overrides && overrides[slug]);
}

module.exports = {
  getClients,
  getProjects,
  getInfluencers,
  getService,
  mergeService,
  cleanServiceContent,
  defaultServices,
  invalidate,
};
