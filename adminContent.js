// adminContent.js — admin pages for Leads, Clients, Portfolio and Service Pages.
// All reads/writes use the logged-in admin's own token, so Supabase row-level
// security (see supabase/backend-setup.sql) is the real gatekeeper.
const { supabaseRequest } = require("./supabase");
const content = require("./content");

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const LEAD_STATUSES = ["new", "contacted", "won", "lost"];
const FLASH = {
  saved: { type: "ok", text: "Saved." },
  deleted: { type: "ok", text: "Deleted." },
  reset: { type: "ok", text: "Restored to the original content." },
};

const rest = (path, options, token) => supabaseRequest(`/rest/v1/${path}`, options, token);
const flashFrom = (req) => FLASH[req.query.msg] || null;
const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// PATCH/DELETE that match zero rows (wrong id, or blocked by RLS) are silent in PostgREST,
// so we ask for the rows back and treat "none" as a failure.
async function mutate(method, path, token, body) {
  const rows = await rest(
    path,
    { method, headers: { Prefer: "return=representation" }, body: body === undefined ? undefined : JSON.stringify(body) },
    token
  );
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("No matching record (or no permission).");
  return rows;
}

// ---- Form-cleaning helpers ----
const str = (v) => (typeof v === "string" ? v.trim() : "");

function cleanUrl(value, label, errors, { required = false } = {}) {
  const v = str(value);
  if (!v) {
    if (required) errors.push(`${label} is required.`);
    return null;
  }
  try {
    const u = new URL(v);
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error();
    return u.toString();
  } catch {
    errors.push(`${label} must be a full web address starting with https://`);
    return null;
  }
}

function cleanText(value, label, max, errors, { required = false } = {}) {
  const v = str(value);
  if (required && !v) errors.push(`${label} is required.`);
  if (v.length > max) errors.push(`${label} must be ${max} characters or fewer.`);
  return v || null;
}

function cleanOrder(value) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? Math.max(0, Math.min(9999, n)) : 0;
}

const csvCell = (v) => {
  let s = String(v == null ? "" : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
  return `"${s.replace(/"/g, '""')}"`;
};

module.exports = function mountAdminContent(router, requireAdmin) {
  // =====================================================================
  // LEADS
  // =====================================================================
  router.get("/leads", requireAdmin, asyncRoute(async (req, res) => {
    const filter = LEAD_STATUSES.includes(req.query.status) ? req.query.status : "all";
    let all = [];
    let flash = null;
    try {
      all = await rest("leads?select=*&order=created_at.desc&limit=500", { method: "GET" }, req.adminToken);
    } catch (err) {
      console.error("Leads load failed:", err.message);
      flash = { type: "err", text: "Could not load leads. Have you run supabase/backend-setup.sql?" };
    }
    const counts = { all: all.length };
    LEAD_STATUSES.forEach((s) => (counts[s] = all.filter((l) => l.status === s).length));
    const leads = filter === "all" ? all : all.filter((l) => l.status === filter);
    res.render("admin/leads", { admin: req.admin, leads, counts, filter, statuses: LEAD_STATUSES, flash });
  }));

  router.get("/leads/export.csv", requireAdmin, asyncRoute(async (req, res) => {
    const rows = await rest("leads?select=*&order=created_at.desc&limit=5000", { method: "GET" }, req.adminToken);
    const cols = ["created_at", "status", "name", "business", "phone", "email", "service", "budget", "message", "notes"];
    const csv = [cols.join(",")].concat(rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))).join("\r\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send("\ufeff" + csv);
  }));

  router.post("/leads/:id/update", requireAdmin, asyncRoute(async (req, res) => {
    const { id } = req.params;
    const status = str(req.body && req.body.status);
    const notes = str(req.body && req.body.notes);
    if (!ID_RE.test(id) || !LEAD_STATUSES.includes(status) || notes.length > 4000) {
      return res.status(400).json({ success: false, error: "Invalid status or notes too long." });
    }
    try {
      await mutate("PATCH", `leads?id=eq.${encodeURIComponent(id)}`, req.adminToken, { status, notes: notes || null });
      res.json({ success: true });
    } catch (err) {
      console.error("Lead update failed:", err.message);
      res.status(500).json({ success: false, error: "Could not save changes." });
    }
  }));

  router.post("/leads/:id/delete", requireAdmin, asyncRoute(async (req, res) => {
    const { id } = req.params;
    if (!ID_RE.test(id)) return res.status(400).json({ success: false, error: "Invalid id." });
    try {
      await mutate("DELETE", `leads?id=eq.${encodeURIComponent(id)}`, req.adminToken);
      res.json({ success: true });
    } catch (err) {
      console.error("Lead delete failed:", err.message);
      res.status(500).json({ success: false, error: "Could not delete the lead." });
    }
  }));

  // =====================================================================
  // CLIENTS
  // =====================================================================
  // NB: the template variable must not be called "client" — that is a reserved EJS option.
  const clientForm = (res, admin, record, error, status = 200) =>
    res.status(status).render("admin/client-form", { admin, record, flash: error ? { type: "err", text: error } : null });

  router.get("/clients", requireAdmin, asyncRoute(async (req, res) => {
    let clients = [];
    let flash = flashFrom(req);
    try {
      clients = await rest("clients?select=*&order=display_order.asc,created_at.desc", { method: "GET" }, req.adminToken);
    } catch (err) {
      console.error("Clients load failed:", err.message);
      flash = { type: "err", text: "Could not load clients. Have you run supabase/backend-setup.sql?" };
    }
    res.render("admin/clients", { admin: req.admin, clients, flash });
  }));

  router.get("/clients/new", requireAdmin, (req, res) =>
    clientForm(res, req.admin, { is_published: true, display_order: 0 }, null)
  );

  router.get("/clients/:id/edit", requireAdmin, asyncRoute(async (req, res) => {
    if (!ID_RE.test(req.params.id)) return res.redirect("/admin/clients");
    const rows = await rest(`clients?select=*&id=eq.${encodeURIComponent(req.params.id)}&limit=1`, { method: "GET" }, req.adminToken);
    if (!rows || !rows[0]) return res.redirect("/admin/clients");
    clientForm(res, req.admin, rows[0], null);
  }));

  router.post("/clients/save", requireAdmin, asyncRoute(async (req, res) => {
    const b = req.body || {};
    const errors = [];
    const record = {
      name: cleanText(b.name, "Client name", 120, errors, { required: true }),
      industry: cleanText(b.industry, "Industry", 120, errors),
      description: cleanText(b.description, "Description", 600, errors),
      website_url: cleanUrl(b.website_url, "Website link", errors),
      logo_url: cleanUrl(b.logo_url, "Logo link", errors),
      display_order: cleanOrder(b.display_order),
      is_published: b.is_published === "on",
    };
    const id = str(b.id);
    if (errors.length) return clientForm(res, req.admin, { ...record, id }, errors.join(" "), 400);

    try {
      if (id) {
        if (!ID_RE.test(id)) throw new Error("Bad id.");
        await mutate("PATCH", `clients?id=eq.${encodeURIComponent(id)}`, req.adminToken, record);
      } else {
        await rest("clients", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(record) }, req.adminToken);
      }
    } catch (err) {
      console.error("Client save failed:", err.message);
      return clientForm(res, req.admin, { ...record, id }, "Could not save. Please try again.", 500);
    }
    content.invalidate();
    res.redirect("/admin/clients?msg=saved");
  }));

  router.post("/clients/:id/toggle", requireAdmin, asyncRoute(async (req, res) => {
    if (!ID_RE.test(req.params.id)) return res.redirect("/admin/clients");
    const id = encodeURIComponent(req.params.id);
    const rows = await rest(`clients?select=is_published&id=eq.${id}&limit=1`, { method: "GET" }, req.adminToken);
    if (rows && rows[0]) {
      await mutate("PATCH", `clients?id=eq.${id}`, req.adminToken, { is_published: !rows[0].is_published });
      content.invalidate();
    }
    res.redirect("/admin/clients?msg=saved");
  }));

  router.post("/clients/:id/delete", requireAdmin, asyncRoute(async (req, res) => {
    if (ID_RE.test(req.params.id)) {
      await mutate("DELETE", `clients?id=eq.${encodeURIComponent(req.params.id)}`, req.adminToken).catch((e) =>
        console.error("Client delete failed:", e.message)
      );
      content.invalidate();
    }
    res.redirect("/admin/clients?msg=deleted");
  }));

  // =====================================================================
  // PORTFOLIO PROJECTS
  // =====================================================================
  const GROUPS = { website: "Business & Service Websites", ecommerce: "Ecommerce Websites" };
  const projectForm = (res, admin, project, error, status = 200) =>
    res.status(status).render("admin/project-form", { admin, project, groups: GROUPS, flash: error ? { type: "err", text: error } : null });

  router.get("/projects", requireAdmin, asyncRoute(async (req, res) => {
    let projects = [];
    let flash = flashFrom(req);
    try {
      projects = await rest("portfolio_projects?select=*&order=display_order.asc,created_at.asc", { method: "GET" }, req.adminToken);
    } catch (err) {
      console.error("Projects load failed:", err.message);
      flash = { type: "err", text: "Could not load projects. Have you run supabase/backend-setup.sql?" };
    }
    res.render("admin/projects", { admin: req.admin, projects, groups: GROUPS, flash });
  }));

  router.get("/projects/new", requireAdmin, (req, res) =>
    projectForm(res, req.admin, { group_key: "website", is_published: true, display_order: 0 }, null)
  );

  router.get("/projects/:id/edit", requireAdmin, asyncRoute(async (req, res) => {
    if (!ID_RE.test(req.params.id)) return res.redirect("/admin/projects");
    const rows = await rest(`portfolio_projects?select=*&id=eq.${encodeURIComponent(req.params.id)}&limit=1`, { method: "GET" }, req.adminToken);
    if (!rows || !rows[0]) return res.redirect("/admin/projects");
    projectForm(res, req.admin, rows[0], null);
  }));

  router.post("/projects/save", requireAdmin, asyncRoute(async (req, res) => {
    const b = req.body || {};
    const errors = [];
    const record = {
      title: cleanText(b.title, "Project name", 120, errors, { required: true }),
      category: cleanText(b.category, "Category", 120, errors),
      description: cleanText(b.description, "Description", 600, errors),
      project_url: cleanUrl(b.project_url, "Website link", errors, { required: true }),
      image_url: cleanUrl(b.image_url, "Preview image link", errors),
      group_key: GROUPS[b.group_key] ? b.group_key : "website",
      display_order: cleanOrder(b.display_order),
      is_published: b.is_published === "on",
    };
    const id = str(b.id);
    if (errors.length) return projectForm(res, req.admin, { ...record, id }, errors.join(" "), 400);

    try {
      if (id) {
        if (!ID_RE.test(id)) throw new Error("Bad id.");
        await mutate("PATCH", `portfolio_projects?id=eq.${encodeURIComponent(id)}`, req.adminToken, record);
      } else {
        await rest("portfolio_projects", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(record) }, req.adminToken);
      }
    } catch (err) {
      console.error("Project save failed:", err.message);
      return projectForm(res, req.admin, { ...record, id }, "Could not save. Please try again.", 500);
    }
    content.invalidate();
    res.redirect("/admin/projects?msg=saved");
  }));

  router.post("/projects/:id/toggle", requireAdmin, asyncRoute(async (req, res) => {
    if (!ID_RE.test(req.params.id)) return res.redirect("/admin/projects");
    const id = encodeURIComponent(req.params.id);
    const rows = await rest(`portfolio_projects?select=is_published&id=eq.${id}&limit=1`, { method: "GET" }, req.adminToken);
    if (rows && rows[0]) {
      await mutate("PATCH", `portfolio_projects?id=eq.${id}`, req.adminToken, { is_published: !rows[0].is_published });
      content.invalidate();
    }
    res.redirect("/admin/projects?msg=saved");
  }));

  router.post("/projects/:id/delete", requireAdmin, asyncRoute(async (req, res) => {
    if (ID_RE.test(req.params.id)) {
      await mutate("DELETE", `portfolio_projects?id=eq.${encodeURIComponent(req.params.id)}`, req.adminToken).catch((e) =>
        console.error("Project delete failed:", e.message)
      );
      content.invalidate();
    }
    res.redirect("/admin/projects?msg=deleted");
  }));

  // =====================================================================
  // SERVICE PAGES
  // =====================================================================
  router.get("/services", requireAdmin, asyncRoute(async (req, res) => {
    let edited = {};
    let flash = flashFrom(req);
    try {
      const rows = await rest("service_pages?select=slug,updated_at", { method: "GET" }, req.adminToken);
      (rows || []).forEach((r) => (edited[r.slug] = r.updated_at));
    } catch (err) {
      console.error("Service pages load failed:", err.message);
      flash = { type: "err", text: "Could not check saved edits. Have you run supabase/backend-setup.sql?" };
    }
    const list = Object.entries(content.defaultServices).map(([slug, s]) => ({ slug, title: s.title, edited: edited[slug] || null }));
    res.render("admin/services", { admin: req.admin, list, flash });
  }));

  router.get("/services/:slug/edit", requireAdmin, asyncRoute(async (req, res) => {
    const base = content.defaultServices[req.params.slug];
    if (!base) return res.redirect("/admin/services");
    let override = null;
    try {
      const rows = await rest(`service_pages?select=content&slug=eq.${encodeURIComponent(req.params.slug)}&limit=1`, { method: "GET" }, req.adminToken);
      override = rows && rows[0] ? rows[0].content : null;
    } catch (err) {
      console.error("Service page load failed:", err.message);
    }
    res.render("admin/service-form", {
      admin: req.admin,
      slug: req.params.slug,
      service: content.mergeService(base, override),
      isEdited: !!override,
      flash: null,
    });
  }));

  router.post("/services/:slug", requireAdmin, asyncRoute(async (req, res) => {
    const { slug } = req.params;
    if (!content.defaultServices[slug]) return res.status(404).json({ success: false, errors: ["Unknown service."] });
    const { value, errors } = content.cleanServiceContent(req.body);
    if (errors.length) return res.status(400).json({ success: false, errors });
    try {
      await rest(
        "service_pages?on_conflict=slug",
        {
          method: "POST",
          headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ slug, content: value, updated_at: new Date().toISOString() }),
        },
        req.adminToken
      );
      content.invalidate();
      res.json({ success: true });
    } catch (err) {
      console.error("Service page save failed:", err.message);
      res.status(500).json({ success: false, errors: ["Could not save. Please try again."] });
    }
  }));

  router.post("/services/:slug/reset", requireAdmin, asyncRoute(async (req, res) => {
    const { slug } = req.params;
    if (content.defaultServices[slug]) {
      await rest(`service_pages?slug=eq.${encodeURIComponent(slug)}`, { method: "DELETE" }, req.adminToken).catch((e) =>
        console.error("Service reset failed:", e.message)
      );
      content.invalidate();
    }
    res.redirect("/admin/services?msg=reset");
  }));
};
