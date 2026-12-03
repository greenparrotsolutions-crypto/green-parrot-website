// photos.js — validates and uploads profile photos to the public "influencer-photos" bucket.
const crypto = require("crypto");
// Loaded lazily so the site still boots if Supabase is not configured.
const supabaseRequest = (...args) => require("./supabase").supabaseRequest(...args);

const BUCKET = "influencer-photos";
const MAX_BYTES = 3 * 1024 * 1024;

// Decide the real type from the file's first bytes (never trust the browser's claim).
function sniff(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (buf.length > 12 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", ext: "png" };
  if (buf.length > 12 && buf.slice(0, 4).toString("latin1") === "RIFF" && buf.slice(8, 12).toString("latin1") === "WEBP") return { mime: "image/webp", ext: "webp" };
  return null;
}

// "data:image/...;base64,...." -> { buffer, mime, ext }   (throws a user-friendly Error)
function decodeImage(dataUrl) {
  const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(typeof dataUrl === "string" ? dataUrl : "");
  if (!m) throw new Error("Please upload a JPG, PNG or WebP photo.");
  const buffer = Buffer.from(m[1], "base64");
  if (buffer.length > MAX_BYTES) throw new Error("Photo is larger than 3 MB.");
  const type = sniff(buffer);
  if (!type) throw new Error("That file is not a valid JPG, PNG or WebP image.");
  return { buffer, ...type };
}

const publicUrl = (name) => `${process.env.SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${name}`;

// token = admin's token for admin uploads; omit for visitors (server uses the public key).
async function uploadPhoto({ buffer, mime, ext }, token = null) {
  const name = `${crypto.randomUUID()}.${ext}`;
  await supabaseRequest(
    `/storage/v1/object/${BUCKET}/${name}`,
    { method: "POST", headers: { "Content-Type": mime, "x-upsert": "false" }, body: buffer, signal: AbortSignal.timeout(15000) },
    token
  );
  return publicUrl(name);
}

// Best-effort cleanup when a profile is deleted (admin only).
async function deletePhoto(url, token) {
  const prefix = `/storage/v1/object/public/${BUCKET}/`;
  const i = typeof url === "string" ? url.indexOf(prefix) : -1;
  if (i < 0) return;
  const name = url.slice(i + prefix.length);
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) return;
  await supabaseRequest(`/storage/v1/object/${BUCKET}/${name}`, { method: "DELETE" }, token);
}

module.exports = { decodeImage, uploadPhoto, deletePhoto, MAX_BYTES };
