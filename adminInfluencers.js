// adminInfluencers.js — admin pages for Models & Influencers.
// Admins read/write the full row (including phone) with their own login token.
const { supabaseRequest } = require("./supabase");
const content = require("./content");
const inf = require("./influencers");
const { decodeImage, uploadPhoto, deletePhoto } = require("./photos");

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const FLASH = {
  saved: { type: "ok", text: "Saved." },
  approved: { type: "ok", text: "Approved — the profile is now live on the website." },
  rejected: { type: "ok", text: "Rejected — the profile is hidden from the website." },
  pending: { type: "ok", text: "Moved back to pending." },
  deleted: { type: "ok", text: "Deleted." },
  noconsent: { type: "err", text: "Cannot approve: this profile has no recorded consent. Open Edit and tick the consent box once the person has agreed to be shown publicly." },
};

const rest = (path, options, token) => supabaseRequest(`/rest/v1/${path}`, options, token);
const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

async function mutate(method, path, token, body) {
  const rows = await rest(
    path,
    { method, headers: { Prefer: "return=representation" }, body: body === undefined ? undefined : JSON.stringify(body) },
    token
  );
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("No matching record (or no permission).");
  return rows;
}

// Decorate rows with ready-made WhatsApp links for the admin templates.
function withWhatsApp(p) {
  const first = String(p.full_name || "").split(" ")[0];
  return {
    ...p,
    wa: inf.waLink(
      p.phone,
      `Hi ${first}, this is Green Parrot Solutions. We saw your profile in our Models & Influencers network and would like to discuss a collaboration. Are you available to chat?`
    ),
    tel: String(p.phone || "").replace(/[^0-9+]/g, ""),
  };
}

module.exports = function mountAdminInfluencers(router, requireAdmin) {
  // ---------------- list + filters ----------------
  router.get("/influencers", requireAdmin, asyncRoute(async (req, res) => {
    const f = {
      q: inf.str(req.query.q).slice(0, 80),
      area: inf.str(req.query.area).slice(0, 40),
      interest: inf.INTERESTS.includes(req.query.interest) ? req.query.interest : "",
      type: ["model", "influencer"].includes(req.query.type) ? req.query.type : "",
      ready: req.query.ready === "1" ? "1" : "",
      status: inf.STATUSES.includes(req.query.status) ? req.query.status : "",
    };
    let all = [];
    let flash = FLASH[req.query.msg] || (req.query.err ? FLASH[req.query.err] : null);
    try {
      all = await rest("influencers?select=*&order=created_at.desc&limit=1000", { method: "GET" }, req.adminToken);
    } catch (err) {
      console.error("Influencers load failed:", err.message);
      flash = { type: "err", text: "Could not load influencers. Have you run supabase/influencers-setup.sql?" };
    }
    const counts = { all: all.length };
    inf.STATUSES.forEach((s) => (counts[s] = all.filter((p) => p.status === s).length));
    const list = inf.filterProfiles(all, { ...f, includePhone: true }).map(withWhatsApp);

    res.render("admin/influencers", {
      admin: req.admin, list, counts, f, flash,
      interests: inf.INTERESTS, types: inf.TYPES, statuses: inf.STATUSES,
      areas: inf.distinctAreas(all),
    });
  }));

  // ---------------- add / edit form ----------------
  const form = (res, admin, person, error, status = 200) =>
    res.status(status).render("admin/influencer-form", {
      admin,
      person: person.phone !== undefined ? withWhatsApp(person) : person,
      interests: inf.INTERESTS, types: inf.TYPES, statuses: inf.STATUSES,
      flash: error ? { type: "err", text: error } : null,
    });

  router.get("/influencers/new", requireAdmin, (req, res) =>
    form(res, req.admin, { profile_type: "influencer", status: "approved", ready_to_collaborate: true, interests: [], service_areas: [], work_links: [], consent_at: null }, null)
  );

  router.get("/influencers/:id/edit", requireAdmin, asyncRoute(async (req, res) => {
    if (!ID_RE.test(req.params.id)) return res.redirect("/admin/influencers");
    const rows = await rest(`influencers?select=*&id=eq.${encodeURIComponent(req.params.id)}&limit=1`, { method: "GET" }, req.adminToken);
    if (!rows || !rows[0]) return res.redirect("/admin/influencers");
    form(res, req.admin, rows[0], null);
  }));

  // Photo upload for the admin form (returns the public URL).
  router.post("/influencers/photo", requireAdmin, asyncRoute(async (req, res) => {
    try {
      const image = decodeImage(req.body && req.body.data);
      res.json({ success: true, url: await uploadPhoto(image, req.adminToken) });
    } catch (err) {
      const friendly = /JPG|Photo is|valid/.test(err.message);
      if (!friendly) console.error("Admin photo upload failed:", err.message);
      res.status(friendly ? 400 : 500).json({ success: false, error: friendly ? err.message : "Upload failed. Please try again." });
    }
  }));

  router.post("/influencers/save", requireAdmin, asyncRoute(async (req, res) => {
    const b = req.body || {};
    const { record, errors } = inf.cleanInfluencerInput(b);
    const id = inf.str(b.id);
    const status = inf.STATUSES.includes(b.status) ? b.status : "pending";
    const photo = inf.str(b.photo_url);
    let photoUrl = null;
    if (photo) {
      try { const u = new URL(photo); if (!/^https?:$/.test(u.protocol)) throw new Error(); photoUrl = u.toString(); }
      catch { errors.push("Photo link is not a valid web address."); }
    }
    const notes = inf.str(b.admin_notes);
    if (notes.length > 4000) errors.push("Notes are too long.");
    const hadConsent = inf.str(b.had_consent_at);
    const consent = b.consent === "on";
    if (status === "approved" && !consent) errors.push("Tick the consent box before approving — the person must agree to be shown publicly.");

    const merged = { ...record, id, status, photo_url: photoUrl, admin_notes: notes || null, consent_at: consent ? hadConsent || new Date().toISOString() : null };
    if (errors.length) return form(res, req.admin, merged, errors.join(" "), 400);

    const row = { ...record, status, photo_url: photoUrl, admin_notes: notes || null, consent_at: merged.consent_at, updated_at: new Date().toISOString() };
    try {
      if (id) {
        if (!ID_RE.test(id)) throw new Error("Bad id.");
        await mutate("PATCH", `influencers?id=eq.${encodeURIComponent(id)}`, req.adminToken, row);
      } else {
        const newId = inf.newId();
        await rest("influencers", {
          method: "POST", headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ ...row, id: newId, slug: inf.makeSlug(record.full_name, newId), source: "admin" }),
        }, req.adminToken);
      }
    } catch (err) {
      console.error("Influencer save failed:", err.message);
      return form(res, req.admin, merged, "Could not save. Please try again.", 500);
    }
    content.invalidate();
    res.redirect("/admin/influencers?msg=saved");
  }));

  // ---------------- quick status change ----------------
  router.post("/influencers/:id/status", requireAdmin, asyncRoute(async (req, res) => {
    const to = req.body && req.body.to;
    if (!ID_RE.test(req.params.id) || !inf.STATUSES.includes(to)) return res.redirect("/admin/influencers");
    const id = encodeURIComponent(req.params.id);
    // Approving requires a recorded consent (filter makes the update match nothing otherwise).
    const guard = to === "approved" ? "&consent_at=not.is.null" : "";
    try {
      await mutate("PATCH", `influencers?id=eq.${id}${guard}`, req.adminToken, { status: to, updated_at: new Date().toISOString() });
    } catch {
      return res.redirect(`/admin/influencers?err=${to === "approved" ? "noconsent" : "saved"}`);
    }
    content.invalidate();
    res.redirect(`/admin/influencers?msg=${to}`);
  }));

  // ---------------- delete (also removes the photo file) ----------------
  router.post("/influencers/:id/delete", requireAdmin, asyncRoute(async (req, res) => {
    if (ID_RE.test(req.params.id)) {
      try {
        const rows = await mutate("DELETE", `influencers?id=eq.${encodeURIComponent(req.params.id)}`, req.adminToken);
        await deletePhoto(rows[0].photo_url, req.adminToken).catch((e) => console.error("Photo cleanup failed:", e.message));
      } catch (err) {
        console.error("Influencer delete failed:", err.message);
      }
      content.invalidate();
    }
    res.redirect("/admin/influencers?msg=deleted");
  }));
};
