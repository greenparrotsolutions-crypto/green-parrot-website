
const express = require("express");
const router = express.Router();

const {
  adminLogin,
  getUser,
  supabaseRequest,
} = require("./supabase");

const COOKIE_NAME = "gps_admin_session";

// Read cookies without an additional package
function getCookie(req, name) {
  const cookies = (req.headers.cookie || "").split(";");

  for (const cookie of cookies) {
    const separator = cookie.indexOf("=");

    if (separator === -1) continue;

    const key = cookie.slice(0, separator).trim();

    if (key === name) {
      try {
        return decodeURIComponent(cookie.slice(separator + 1).trim());
      } catch {
        return null;
      }
    }
  }

  return null;
}

// Set secure HTTP-only cookie
function setSessionCookie(res, token, expiresIn) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";

  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/admin; Max-Age=${expiresIn}${secure}`
  );
}

// Clear login cookie
function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";

  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/admin; Max-Age=0${secure}`
  );
}

// Verify administrator
async function requireAdmin(req, res, next) {
  try {
    const token = getCookie(req, COOKIE_NAME);

    if (!token) {
      return res.redirect("/admin/login");
    }

    const user = await getUser(token);

    const admins = await supabaseRequest(
      `/rest/v1/admin_users?select=user_id&user_id=eq.${encodeURIComponent(user.id)}&limit=1`,
      { method: "GET" },
      token
    );

    if (!Array.isArray(admins) || admins.length === 0) {
      clearSessionCookie(res);
      return res.redirect("/admin/login");
    }

    req.admin = user;
    req.adminToken = token;

    next();
  } catch (error) {
    clearSessionCookie(res);
    return res.redirect("/admin/login");
  }
}

// Login page
router.get("/login", (req, res) => {
  res.render("admin/login", { error: null });
});

// Process login
router.post("/login", async (req, res) => {
  const email = (req.body.email || "").trim();
  const password = req.body.password || "";

  if (!email || !password) {
    return res.status(400).render("admin/login", {
      error: "Please enter your email and password.",
    });
  }

  try {
    const session = await adminLogin(email, password);

    const user = await getUser(session.access_token);

    // Confirm this account has administrator permissions
    const admins = await supabaseRequest(
      `/rest/v1/admin_users?select=user_id&user_id=eq.${encodeURIComponent(user.id)}&limit=1`,
      { method: "GET" },
      session.access_token
    );

    if (!Array.isArray(admins) || admins.length === 0) {
      return res.status(403).render("admin/login", {
        error: "This account does not have administrator access.",
      });
    }

    setSessionCookie(
      res,
      session.access_token,
      Math.max(60, Math.min(session.expires_in || 3600, 3600))
    );

    return res.redirect("/admin/dashboard");

  } catch (error) {
    console.error("Admin login failed:", error.message);

    return res.status(401).render("admin/login", {
      error: "Invalid email or password. Please try again.",
    });
  }
});

// Protected dashboard
router.get("/dashboard", requireAdmin, (req, res) => {
  res.render("admin/dashboard", {
    admin: req.admin,
  });
});

// Clients Management
router.get("/clients", requireAdmin, async (req, res) => {
  try {
    const clients = await supabaseRequest(
      "/rest/v1/clients?select=*&order=display_order.asc,created_at.desc",
      { method: "GET" },
      req.adminToken
    );

    res.render("admin/clients", {
      admin: req.admin,
      clients,
      error: null
    });

  } catch (error) {
    console.error("Clients loading failed:", error.message);

    res.status(500).send("Unable to load clients. Please try again.");
  }
});

// Logout
router.post("/logout", (req, res) => {
  clearSessionCookie(res);
  res.redirect("/admin/login");
});

// Media library (image uploads)
require("./adminMedia")(router, requireAdmin);

module.exports = router;
