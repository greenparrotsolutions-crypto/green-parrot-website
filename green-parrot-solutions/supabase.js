require("dotenv").config();

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY in .env");
}

async function supabaseRequest(endpoint, options = {}, accessToken = null) {
  const headers = {
    apikey: SUPABASE_KEY,
    "Content-Type": "application/json",
    ...(options.headers || {})
  };

  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(`${SUPABASE_URL}${endpoint}`, {
    ...options,
    headers
  });

  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; }
  catch { data = raw; }

  if (!response.ok) {
    const message = data?.message || data?.msg || data?.error_description ||
      data?.error || (typeof data === "string" ? data : "Supabase request failed");
    throw new Error(message);
  }
  return data;
}

async function adminLogin(email, password) {
  return supabaseRequest("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });
}

async function getUser(token) {
  return supabaseRequest("/auth/v1/user", { method: "GET" }, token);
}

module.exports = { supabaseRequest, adminLogin, getUser };
