
// supabase.js

require("dotenv").config({ override: true });

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
console.log("Supabase URL:", SUPABASE_URL);
console.log("Supabase key prefix:", SUPABASE_KEY?.slice(0, 15));
console.log("Supabase key length:", SUPABASE_KEY?.length);

// Check configuration
if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("Supabase environment variables are missing.");
}

// Common request function
async function supabaseRequest(endpoint, options = {}, accessToken = null) {
  const headers = {
    "Content-Type": "application/json",
    apikey: SUPABASE_KEY,
    ...options.headers,
  };

  if (accessToken) {
  headers.Authorization = `Bearer ${accessToken}`;
}

  const response = await fetch(`${SUPABASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new Error(
      data?.msg || data?.message || data?.error_description ||
      data?.error || "Supabase request failed."
    );
  }

  return data;
}

// Administrator login
async function adminLogin(email, password) {
  return supabaseRequest(
    "/auth/v1/token?grant_type=password",
    {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }
  );
}

// Verify logged-in user
async function getUser(accessToken) {
  return supabaseRequest(
    "/auth/v1/user",
    { method: "GET" },
    accessToken
  );
}

// Read database records
async function getRecords(table, accessToken = null) {
  return supabaseRequest(
    `/rest/v1/${encodeURIComponent(table)}?select=*`,
    { method: "GET" },
    accessToken
  );
}

module.exports = {
  supabaseRequest,
  adminLogin,
  getUser,
  getRecords,
};
