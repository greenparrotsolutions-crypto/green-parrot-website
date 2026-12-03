const express = require("express");
const router = express.Router();
const { adminLogin, getUser, supabaseRequest } = require("./supabase");

const COOKIE_NAME = "gps_admin_session";
const MODULES = {
  clients: {
    title: "Clients", table: "clients",
    fields: [
      ["name","Client name","text",true],["slug","URL slug","text",true],
      ["industry","Industry","text"],["short_description","Short description","textarea"],
      ["description","Full description","textarea"],["logo_url","Logo image URL","url"],
      ["cover_image_url","Cover image URL","url"],["website_url","Website URL","url"],
      ["services","Services (JSON array)","json"],["gallery","Gallery (JSON array)","json"],
      ["social_links","Social links (JSON object)","json"],["seo_title","SEO title","text"],
      ["seo_description","SEO description","textarea"],["display_order","Display order","number"],
      ["is_published","Published","checkbox"]
    ]
  },
  portfolio: {
    title: "Portfolio projects", table: "portfolio_projects",
    fields: [
      ["title","Project title","text",true],["slug","URL slug","text",true],
      ["client_name","Client name","text"],["category","Category","text"],
      ["description","Description","textarea"],["website_url","Website URL","url"],
      ["thumbnail_url","Thumbnail image URL","url"],["gallery","Gallery (JSON array)","json"],
      ["deliverables","Deliverables (JSON array)","json"],["display_order","Display order","number"],
      ["is_featured","Featured","checkbox"],["is_published","Published","checkbox"]
    ]
  },
  team: {
    title: "Team members", table: "team_members",
    fields: [
      ["name","Name","text",true],["role","Role","text"],["department","Department","text"],
      ["biography","Biography","textarea"],["profile_image_url","Profile image URL","url"],
      ["skills","Skills (JSON array)","json"],["social_links","Social links (JSON object)","json"],
      ["display_order","Display order","number"],["is_published","Published","checkbox"]
    ]
  },
  influencers: {
    title: "Influencers", table: "influencers",
    fields: [
      ["name","Name","text",true],["slug","URL slug","text"],["category","Category","text"],
      ["biography","Biography","textarea"],["profile_image_url","Profile image URL","url"],
      ["instagram_url","Instagram URL","url"],["youtube_url","YouTube URL","url"],
      ["other_links","Other links (JSON object)","json"],["is_featured","Featured","checkbox"],
      ["display_order","Display order","number"],["is_published","Published","checkbox"]
    ]
  },
  services: {
    title: "Services", table: "services",
    fields: [
      ["title","Service title","text",true],["slug","URL slug","text",true],
      ["short_description","Short description","textarea"],["description","Description","textarea"],
      ["image_url","Image URL","url"],["content","Page content (JSON object)","json"],
      ["seo_title","SEO title","text"],["seo_description","SEO description","textarea"],
      ["display_order","Display order","number"],["is_published","Published","checkbox"]
    ]
  },
  testimonials: {
    title: "Testimonials", table: "testimonials",
    fields: [
      ["client_name","Customer name","text",true],["role","Role / company","text"],
      ["quote","Testimonial","textarea",true],["image_url","Photo URL","url"],
      ["rating","Rating (1–5)","number"],["display_order","Display order","number"],
      ["is_published","Published","checkbox"]
    ]
  },
  blog: {
    title: "Blog posts", table: "blog_posts",
    fields: [
      ["title","Post title","text",true],["slug","URL slug","text",true],
      ["excerpt","Excerpt","textarea"],["content","Article content","textarea"],
      ["cover_image_url","Cover image URL","url"],["author","Author","text"],
      ["seo_title","SEO title","text"],["seo_description","SEO description","textarea"],
      ["is_published","Published","checkbox"]
    ]
  }
};

function cookie(req, name) {
  const part = (req.headers.cookie || "").split(";").map(x => x.trim())
    .find(x => x.startsWith(name + "="));
  return part ? decodeURIComponent(part.slice(name.length + 1)) : null;
}
function setCookie(res, token, seconds) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/admin; Max-Age=${Math.min(seconds || 3600,3600)}${secure}`);
}
function clearCookie(res) {
  res.setHeader("Set-Cookie", `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/admin; Max-Age=0`);
}
async function requireAdmin(req, res, next) {
  try {
    const token = cookie(req, COOKIE_NAME);
    if (!token) return res.redirect("/admin/login");
    const user = await getUser(token);
    const rows = await supabaseRequest(
      `/rest/v1/admin_users?select=user_id&user_id=eq.${encodeURIComponent(user.id)}&limit=1`,
      { method: "GET" }, token
    );
    if (!Array.isArray(rows) || !rows.length) {
      clearCookie(res);
      return res.redirect("/admin/login");
    }
    req.admin = user;
    req.adminToken = token;
    next();
  } catch {
    clearCookie(res);
    res.redirect("/admin/login");
  }
}
function moduleConfig(key) {
  const config = MODULES[key];
  if (!config) throw new Error("Unknown management module");
  return config;
}
function parseValue(value, type) {
  if (type === "checkbox") return value === "on" || value === "true";
  if (type === "number") return value === "" ? 0 : Number(value);
  if (type === "json") {
    if (!value || !value.trim()) return null;
    return JSON.parse(value);
  }
  return value === "" ? null : value;
}
function buildPayload(config, body) {
  const payload = {};
  for (const [name, , type] of config.fields) {
    payload[name] = parseValue(body[name], type);
  }
  if (config.table !== "blog_posts" && config.table !== "testimonials") {
    payload.updated_at = new Date().toISOString();
  }
  if (config.table === "blog_posts" && payload.is_published) {
    payload.published_at = new Date().toISOString();
  }
  return payload;
}

router.get("/login", (req,res) => res.render("admin/login", { error: null }));
router.post("/login", async (req,res) => {
  try {
    const email = String(req.body.email || "").trim();
    const password = String(req.body.password || "");
    if (!email || !password) return res.status(400).render("admin/login",{error:"Enter your email and password."});
    const session = await adminLogin(email,password);
    const user = await getUser(session.access_token);
    const rows = await supabaseRequest(
      `/rest/v1/admin_users?select=user_id&user_id=eq.${encodeURIComponent(user.id)}&limit=1`,
      { method:"GET" }, session.access_token
    );
    if (!Array.isArray(rows) || !rows.length) {
      return res.status(403).render("admin/login",{error:"This account is not authorised as an administrator."});
    }
    setCookie(res,session.access_token,session.expires_in);
    res.redirect("/admin/dashboard");
  } catch (error) {
    res.status(401).render("admin/login",{error:"Login failed. Check your email and password."});
  }
});
router.post("/logout",(req,res)=>{clearCookie(res);res.redirect("/admin/login");});

router.get("/dashboard",requireAdmin,(req,res)=>res.render("admin/dashboard",{admin:req.admin,modules:MODULES}));
router.get("/",(req,res)=>res.redirect("/admin/dashboard"));

router.get("/enquiries",requireAdmin,async(req,res)=>{
  try {
    const enquiries = await supabaseRequest("/rest/v1/enquiries?select=*&order=created_at.desc",{method:"GET"},req.adminToken);
    res.render("admin/enquiries",{enquiries,error:null});
  } catch(error) { res.status(500).send("Could not load enquiries: "+error.message); }
});
router.post("/enquiries/:id/status",requireAdmin,async(req,res)=>{
  const allowed = ["new","contacted","qualified","closed","spam"];
  const status = String(req.body.status || "");
  if (!allowed.includes(status)) return res.status(400).send("Invalid status");
  try {
    await supabaseRequest(`/rest/v1/enquiries?id=eq.${encodeURIComponent(req.params.id)}`,
      {method:"PATCH",headers:{"Prefer":"return=minimal"},body:JSON.stringify({status})},req.adminToken);
    res.redirect("/admin/enquiries");
  } catch(error) { res.status(500).send("Could not update enquiry: "+error.message); }
});

for (const key of Object.keys(MODULES)) {
  router.get(`/${key}`,requireAdmin,async(req,res)=>{
    try {
      const config=moduleConfig(key);
      const rows=await supabaseRequest(`/rest/v1/${config.table}?select=*&order=created_at.desc`,
        {method:"GET"},req.adminToken);
      res.render("admin/list",{moduleKey:key,config,rows,error:null});
    } catch(error) { res.status(500).send("Could not load records: "+error.message); }
  });
  router.get(`/${key}/new`,requireAdmin,(req,res)=>{
    res.render("admin/form",{moduleKey:key,config:moduleConfig(key),record:{},error:null});
  });
  router.get(`/${key}/:id/edit`,requireAdmin,async(req,res)=>{
    try {
      const config=moduleConfig(key);
      const rows=await supabaseRequest(`/rest/v1/${config.table}?select=*&id=eq.${encodeURIComponent(req.params.id)}&limit=1`,
        {method:"GET"},req.adminToken);
      if(!rows.length) return res.status(404).send("Record not found");
      res.render("admin/form",{moduleKey:key,config,record:rows[0],error:null});
    } catch(error) { res.status(500).send("Could not load record: "+error.message); }
  });
  router.post(`/${key}/save`,requireAdmin,async(req,res)=>{
    const config=moduleConfig(key);
    try {
      const payload=buildPayload(config,req.body);
      const id=String(req.body.id || "");
      if(id) {
        await supabaseRequest(`/rest/v1/${config.table}?id=eq.${encodeURIComponent(id)}`,
          {method:"PATCH",headers:{"Prefer":"return=minimal"},body:JSON.stringify(payload)},req.adminToken);
      } else {
        await supabaseRequest(`/rest/v1/${config.table}`,
          {method:"POST",headers:{"Prefer":"return=minimal"},body:JSON.stringify(payload)},req.adminToken);
      }
      res.redirect(`/admin/${key}`);
    } catch(error) {
      res.status(400).render("admin/form",{moduleKey:key,config,record:{...req.body},error:error.message});
    }
  });
  router.post(`/${key}/:id/delete`,requireAdmin,async(req,res)=>{
    try {
      await supabaseRequest(`/rest/v1/${config.table}?id=eq.${encodeURIComponent(req.params.id)}`,
        {method:"DELETE",headers:{"Prefer":"return=minimal"}},req.adminToken);
      res.redirect(`/admin/${key}`);
    } catch(error) { res.status(500).send("Could not delete record: "+error.message); }
  });
}

module.exports = router;
