// adminMedia.js — image library for the admin panel (Supabase Storage, bucket: site-images)
const { supabaseRequest } = require("./supabase");

const BUCKET = "site-images";
const FOLDERS = ["logos", "clients", "portfolio", "general"];
const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 4 * 1024 * 1024; // Vercel request limit is about 4.5 MB

const publicUrl = (path) => `${process.env.SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;

module.exports = function mountMedia(router, requireAdmin) {
  // Media library page
  router.get("/media", requireAdmin, async (req, res) => {
    const images = [];
    let error = null;
    try {
      for (const folder of FOLDERS) {
        const files = await supabaseRequest(
          `/storage/v1/object/list/${BUCKET}`,
          { method: "POST", body: JSON.stringify({ prefix: folder, limit: 200, sortBy: { column: "created_at", order: "desc" } }) },
          req.adminToken
        );
        (files || []).filter((f) => f.id).forEach((f) =>
          images.push({ folder, name: f.name, path: `${folder}/${f.name}`, url: publicUrl(`${folder}/${f.name}`) })
        );
      }
    } catch (err) {
      console.error("Media list failed:", err.message);
      error = "Could not load images. Check that the 'site-images' storage bucket exists (see supabase/media-setup.sql).";
    }
    res.render("admin/media", { admin: req.admin, images, folders: FOLDERS, error });
  });

  // Upload (the browser sends a resized image as base64 JSON)
  router.post("/media/upload", requireAdmin, async (req, res) => {
    try {
      const { folder, name, data } = req.body || {};
      const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(data || "");
      if (!FOLDERS.includes(folder) || !match) return res.status(400).json({ success: false, error: "Choose a folder and a JPG, PNG or WebP image." });

      const buffer = Buffer.from(match[2], "base64");
      if (buffer.length > MAX_BYTES) return res.status(413).json({ success: false, error: "Image is larger than 4 MB." });

      const base = String(name || "image").replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "image";
      const path = `${folder}/${Date.now().toString(36)}-${base}.${TYPES[match[1]]}`;

      await supabaseRequest(
        `/storage/v1/object/${BUCKET}/${path}`,
        { method: "POST", headers: { "Content-Type": match[1], "x-upsert": "false" }, body: buffer },
        req.adminToken
      );
      res.json({ success: true, path, url: publicUrl(path) });
    } catch (err) {
      console.error("Media upload failed:", err.message);
      res.status(500).json({ success: false, error: "Upload failed. Please try again." });
    }
  });

  // Delete
  router.post("/media/delete", requireAdmin, async (req, res) => {
    try {
      const path = String((req.body || {}).path || "");
      if (!FOLDERS.includes(path.split("/")[0]) || path.includes("..")) return res.status(400).json({ success: false, error: "Invalid file." });
      await supabaseRequest(`/storage/v1/object/${BUCKET}/${path}`, { method: "DELETE" }, req.adminToken);
      res.json({ success: true });
    } catch (err) {
      console.error("Media delete failed:", err.message);
      res.status(500).json({ success: false, error: "Could not delete the image." });
    }
  });
};
