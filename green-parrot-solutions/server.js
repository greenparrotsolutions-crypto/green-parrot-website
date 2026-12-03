require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const nodemailer = require("nodemailer");
const { supabaseRequest } = require("./supabase");

const app = express();
const PORT = process.env.PORT || 3000;
app.set("view engine","ejs");
app.set("views",path.join(__dirname,"views"));
app.use(express.urlencoded({extended:true,limit:"2mb"}));
app.use(express.json({limit:"2mb"}));
app.use(express.static(path.join(__dirname,"public")));

const adminRoutes = require("./admin");
app.use("/admin",adminRoutes);

async function published(table) {
  try {
    return await supabaseRequest(`/rest/v1/${table}?select=*&is_published=eq.true&order=display_order.asc`,
      {method:"GET"});
  } catch(error) {
    console.error(`Loading ${table} failed:`,error.message);
    return [];
  }
}
app.get("/",async(req,res)=>{
  const [clients,projects,influencers,services,team,testimonials] = await Promise.all([
    published("clients"),published("portfolio_projects"),published("influencers"),
    published("services"),published("team_members"),published("testimonials")
  ]);
  res.render("index",{clients,projects,influencers,services,team,testimonials});
});
app.get("/about",(req,res)=>res.render("about"));
app.get("/contact",(req,res)=>res.render("contact"));
app.get("/team",async(req,res)=>res.render("team",{team:await published("team_members")}));
app.get("/clients/:slug",async(req,res)=>{
  try {
    const rows=await supabaseRequest(`/rest/v1/clients?select=*&slug=eq.${encodeURIComponent(req.params.slug)}&is_published=eq.true&limit=1`,{method:"GET"});
    if(!rows.length) return res.status(404).render("404");
    res.render("client-detail",{client:rows[0]});
  } catch(error) { res.status(500).send("Unable to load client page."); }
});
app.get("/services/:slug",async(req,res)=>{
  try {
    const rows=await supabaseRequest(`/rest/v1/services?select=*&slug=eq.${encodeURIComponent(req.params.slug)}&is_published=eq.true&limit=1`,{method:"GET"});
    if(!rows.length) return res.status(404).render("404");
    res.render("service",{service:rows[0]});
  } catch(error) { res.status(500).send("Unable to load service page."); }
});
app.get("/robots.txt",(req,res)=>res.type("text").send("User-agent: *\nAllow: /\nSitemap: https://www.greenparrotsolutions.com/sitemap.xml"));
app.get("/sitemap.xml",(req,res)=>res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://www.greenparrotsolutions.com/</loc></url><url><loc>https://www.greenparrotsolutions.com/about</loc></url><url><loc>https://www.greenparrotsolutions.com/contact</loc></url></urlset>`));

app.post("/api/contact",async(req,res)=>{
  const {name,business,phone,email,service,budget,message}=req.body || {};
  if(!name || !business || !phone || !service) return res.status(400).json({success:false,message:"Please complete the required fields."});
  const enquiry={name,business,phone,email:email||null,service,budget:budget||null,message:message||null,status:"new"};
  try {
    await supabaseRequest("/rest/v1/enquiries",{method:"POST",headers:{"Prefer":"return=minimal"},body:JSON.stringify(enquiry)});
    if(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.MAIL_TO) {
      const transporter=nodemailer.createTransport({
        host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),
        secure:String(process.env.SMTP_SECURE)==="true",
        auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}
      });
      await transporter.sendMail({
        from:process.env.MAIL_FROM||process.env.SMTP_USER,to:process.env.MAIL_TO,
        subject:`New website enquiry from ${name}`,
        text:`Name: ${name}\nBusiness: ${business}\nPhone: ${phone}\nEmail: ${email||"-"}\nService: ${service}\nBudget: ${budget||"-"}\nMessage: ${message||"-"}`
      });
    }
    res.json({success:true,message:"Thank you. Your enquiry has been received."});
  } catch(error) {
    console.error("Contact submission failed:",error.message);
    res.status(500).json({success:false,message:"We could not submit your enquiry. Please try again."});
  }
});

app.use((req,res)=>res.status(404).render("404"));
app.listen(PORT,()=>console.log(`Green Parrot website running on port ${PORT}`));
