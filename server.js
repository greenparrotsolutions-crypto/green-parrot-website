// server.js
require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const nodemailer = require("nodemailer");
const { supabaseRequest } = require("./supabase");

const app = express();
const PORT = process.env.PORT || 3000;

// ---- View engine ----
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// ---- Static files ----
app.use(express.static(path.join(__dirname, "public")));

// ---- Body parsing ----
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// ---- Admin backend ----
const adminRoutes = require("./admin");
app.use("/admin", adminRoutes);

// ---- Lead storage (JSON file) ----
// See README.md for the important Vercel persistence caveat.
const LEADS_FILE = path.join(__dirname, "data", "leads.json");

function readLeads() {
  try {
    const raw = fs.readFileSync(LEADS_FILE, "utf-8");
    return JSON.parse(raw);
  } catch (err) {
    return [];
  }
}

function saveLead(lead) {
  const leads = readLeads();
  leads.push(lead);
  fs.writeFileSync(LEADS_FILE, JSON.stringify(leads, null, 2));
}
// ---- Email notification ----
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD,
  },
  tls: {
    rejectUnauthorized: false,
  },
});
async function sendLeadEmail(lead) {
  const mailOptions = {
    from: `"Green Parrot Website" <${process.env.GMAIL_USER}>`,
    to: process.env.GMAIL_USER,
    subject: `New Lead: ${lead.name} (${lead.business})`,
    html: `
      <h2>New Lead from Website</h2>
      <p><strong>Name:</strong> ${lead.name}</p>
      <p><strong>Business:</strong> ${lead.business}</p>
      <p><strong>Phone:</strong> ${lead.phone}</p>
      <p><strong>Email:</strong> ${lead.email || "Not provided"}</p>
      <p><strong>Service:</strong> ${lead.service}</p>
      <p><strong>Budget:</strong> ${lead.budget || "Not provided"}</p>
      <p><strong>Message:</strong> ${lead.message || "None"}</p>
      <p><strong>Submitted:</strong> ${lead.createdAt}</p>
    `,
  };

  await transporter.sendMail(mailOptions);
}

// ---- Routes ----
// ---- Dynamic Homepage Data ----

async function getPublishedRecords(table) {
  try {
    return await supabaseRequest(
      `/rest/v1/${table}?select=*&is_published=eq.true&order=display_order.asc`,
      { method: "GET" }
    );
  } catch (error) {
    console.error(`Failed to load ${table}:`, error.message);
    return [];
  }
}

// ---- Homepage ----

app.get("/", async (req, res) => {
  try {
    const [clients, projects, influencers, services] = await Promise.all([
      getPublishedRecords("clients"),
      getPublishedRecords("portfolio_projects"),
      getPublishedRecords("influencers"),
      getPublishedRecords("services")
    ]);

    res.render("index", {
      clients,
      projects,
      influencers,
      services
    });

  } catch (error) {
    console.error("Homepage error:", error.message);

    res.render("index", {
      clients: [],
      projects: [],
      influencers: [],
      services: []
    });
  }
});

app.get("/about", (req, res) => {
  res.render("about");
});

app.get("/contact", (req, res) => {
  res.render("contact");
});
app.get("/websites", (req, res) => {
  res.render("websites");
});

const servicePages = {
  "website-development": {
    title: "Website Development",
    heading: "Websites That Turn Visitors Into Customers",
    description: "Professional, responsive and high-performance websites designed to strengthen your online presence and grow your business.",
    introTitle: "Website Development Solutions",
    intro: "We create modern digital experiences tailored to your business goals.",
    offerings: [
      { title: "Business Websites", description: "Professional websites that showcase your business, services and brand." },
      { title: "Landing Pages", description: "Conversion-focused pages designed to generate enquiries and leads." },
      { title: "Custom Development", description: "Tailored website functionality to match your requirements." }
    ],
    benefits: [
      { title: "Mobile Responsive", description: "A seamless experience across mobile, tablet and desktop." },
      { title: "SEO Friendly", description: "A search-engine-friendly website structure." },
      { title: "Performance Focused", description: "Fast-loading pages and smooth user experiences." }
    ],
    process: [
      { title: "Discovery", description: "Understand your business and requirements." },
      { title: "Design", description: "Create the website layout and visual experience." },
      { title: "Development", description: "Build and test your website." },
      { title: "Launch", description: "Publish your website and provide support." }
    ]
  },

  "ecommerce-development": {
    title: "Ecommerce Development",
    heading: "Build an Online Store That Sells",
    description: "Launch a professional ecommerce store with product management, shopping cart, checkout and order management.",
    introTitle: "Complete Ecommerce Solutions",
    intro: "We help businesses sell products online through easy-to-manage ecommerce websites.",
    offerings: [
      { title: "Online Store Development", description: "Custom ecommerce websites designed around your products." },
      { title: "Product Management", description: "Add, edit and manage products through an easy backend." },
      { title: "Shopping & Checkout", description: "Smooth cart, checkout and order experiences." }
    ],
    benefits: [
      { title: "Easy Management", description: "Manage products and orders without coding." },
      { title: "Secure Payments", description: "Integrate suitable online payment gateways." },
      { title: "Scalable Store", description: "Build a store that can grow with your business." }
    ],
    process: [
      { title: "Planning", description: "Understand products and store requirements." },
      { title: "Design", description: "Plan the shopping experience." },
      { title: "Development", description: "Build and integrate store functionality." },
      { title: "Launch", description: "Test and launch your online store." }
    ]
  },

  "branding": {
    title: "Branding & Identity",
    heading: "Create a Brand People Remember",
    description: "Build a distinctive brand identity that communicates your business values and makes your business recognisable.",
    introTitle: "Build a Strong Brand Identity",
    intro: "We create consistent visual identities that help businesses stand out.",
    offerings: [
      { title: "Logo Design", description: "Memorable logos that represent your business." },
      { title: "Brand Identity", description: "Colours, typography and visual guidelines." },
      { title: "Marketing Creatives", description: "Branded designs for digital and print marketing." }
    ],
    benefits: [
      { title: "Brand Recognition", description: "Create a consistent and recognisable identity." },
      { title: "Professional Image", description: "Build trust through professional visual communication." },
      { title: "Consistency", description: "Maintain a consistent brand across platforms." }
    ],
    process: [
      { title: "Research", description: "Understand your business and audience." },
      { title: "Strategy", description: "Define your brand direction." },
      { title: "Creation", description: "Develop your visual identity." },
      { title: "Delivery", description: "Provide your final brand assets." }
    ]
  },

  "social-media-management": {
    title: "Social Media Management",
    heading: "Build Your Brand on Social Media",
    description: "Grow your online presence through strategic content planning, creative production and consistent social media management.",
    introTitle: "Social Media Growth Solutions",
    intro: "We help businesses maintain an active and engaging social media presence.",
    offerings: [
      { title: "Content Planning", description: "Monthly content calendars and platform strategies." },
      { title: "Creative Production", description: "Posts, reels, graphics and promotional content." },
      { title: "Account Management", description: "Publishing, scheduling and audience engagement." }
    ],
    benefits: [
      { title: "Consistent Presence", description: "Maintain regular communication with your audience." },
      { title: "Brand Awareness", description: "Improve your brand visibility." },
      { title: "Audience Engagement", description: "Build stronger relationships with followers." }
    ],
    process: [
      { title: "Audit", description: "Review your current social media presence." },
      { title: "Planning", description: "Develop your content strategy." },
      { title: "Production", description: "Create and prepare content." },
      { title: "Management", description: "Publish, monitor and improve." }
    ]
  },

  "meta-advertising": {
    title: "Meta Advertising",
    heading: "Reach the Right Audience With Meta Ads",
    description: "Generate enquiries, increase brand awareness and promote your business through Facebook and Instagram advertising.",
    introTitle: "Facebook & Instagram Advertising",
    intro: "Create targeted campaigns that connect your business with potential customers.",
    offerings: [
      { title: "Lead Generation Ads", description: "Campaigns designed to generate qualified enquiries." },
      { title: "Reels & Video Ads", description: "Creative video campaigns for Facebook and Instagram." },
      { title: "Retargeting", description: "Reconnect with people who have interacted with your business." }
    ],
    benefits: [
      { title: "Audience Targeting", description: "Reach audiences based on relevant targeting options." },
      { title: "Campaign Tracking", description: "Monitor campaign performance and results." },
      { title: "Optimisation", description: "Improve campaigns based on performance data." }
    ],
    process: [
      { title: "Research", description: "Understand your audience and objectives." },
      { title: "Strategy", description: "Plan campaign structure and budget." },
      { title: "Launch", description: "Create and publish advertisements." },
      { title: "Optimise", description: "Monitor and improve campaign performance." }
    ]
  },

  "google-advertising": {
    title: "Google Advertising",
    heading: "Get Discovered When Customers Search",
    description: "Reach people actively searching for your products and services through targeted Google advertising campaigns.",
    introTitle: "Google Ads Management",
    intro: "Connect your business with customers through relevant search and display campaigns.",
    offerings: [
      { title: "Search Ads", description: "Appear when potential customers search for your services." },
      { title: "Display Campaigns", description: "Promote your business across relevant websites." },
      { title: "Remarketing", description: "Reconnect with previous website visitors." }
    ],
    benefits: [
      { title: "Search Visibility", description: "Reach customers with relevant search intent." },
      { title: "Measurable Results", description: "Track clicks, conversions and campaign performance." },
      { title: "Budget Control", description: "Manage advertising budgets and bidding strategies." }
    ],
    process: [
      { title: "Research", description: "Identify keywords and target audiences." },
      { title: "Setup", description: "Configure campaigns and tracking." },
      { title: "Launch", description: "Publish your Google Ads campaigns." },
      { title: "Optimise", description: "Improve performance using campaign data." }
    ]
  },

  "video-content-creation": {
    title: "Video & Content Creation",
    heading: "Content That Captures Attention",
    description: "Create engaging promotional videos, reels and digital content that communicates your brand story.",
    introTitle: "Creative Content Production",
    intro: "Turn your business ideas into engaging content for digital platforms.",
    offerings: [
      { title: "Promotional Videos", description: "Professional videos to showcase your products and services." },
      { title: "Instagram Reels", description: "Short-form content designed for social media." },
      { title: "Creative Campaigns", description: "Visual content for product launches and promotions." }
    ],
    benefits: [
      { title: "Brand Storytelling", description: "Communicate your business message visually." },
      { title: "Audience Attention", description: "Create engaging and relevant content." },
      { title: "Platform Ready", description: "Content prepared for your chosen platforms." }
    ],
    process: [
      { title: "Briefing", description: "Understand your content requirements." },
      { title: "Concept", description: "Develop creative ideas and scripts." },
      { title: "Production", description: "Create and edit the content." },
      { title: "Delivery", description: "Deliver content ready for publishing." }
    ]
  },

  "influencer-marketing": {
    title: "Influencer Marketing",
    heading: "Connect Your Brand With Influential Creators",
    description: "Promote your business through relevant influencer collaborations and creator-led campaigns.",
    introTitle: "Influencer Campaign Solutions",
    intro: "Build meaningful partnerships between your brand and relevant content creators.",
    offerings: [
      { title: "Creator Research", description: "Identify influencers relevant to your target audience." },
      { title: "Campaign Management", description: "Coordinate influencer collaborations and deliverables." },
      { title: "Reel Promotions", description: "Promote products and services through creator content." }
    ],
    benefits: [
      { title: "Audience Reach", description: "Introduce your business to new audiences." },
      { title: "Creator Partnerships", description: "Work with relevant content creators." },
      { title: "Campaign Tracking", description: "Monitor campaign deliverables and performance." }
    ],
    process: [
      { title: "Discovery", description: "Understand your brand and campaign goals." },
      { title: "Selection", description: "Identify suitable creators." },
      { title: "Collaboration", description: "Coordinate content and promotions." },
      { title: "Review", description: "Evaluate campaign performance." }
    ]
  },

  "crm-automation": {
    title: "CRM & Automation",
    heading: "Manage Leads. Automate Your Business.",
    description: "Organise customer information, manage sales pipelines and automate follow-ups through connected CRM solutions.",
    introTitle: "Smarter Customer Management",
    intro: "Bring your customer communication and business processes into one organised system.",
    offerings: [
      { title: "CRM Implementation", description: "Set up customer records and sales pipelines." },
      { title: "Workflow Automation", description: "Automate repetitive tasks and follow-ups." },
      { title: "Lead Management", description: "Track enquiries from first contact to conversion." }
    ],
    benefits: [
      { title: "Organised Data", description: "Keep customer information structured." },
      { title: "Faster Follow-ups", description: "Reduce missed leads through automation." },
      { title: "Better Visibility", description: "Monitor sales activities and progress." }
    ],
    process: [
      { title: "Analysis", description: "Understand your current business workflow." },
      { title: "Configuration", description: "Set up CRM modules and pipelines." },
      { title: "Automation", description: "Configure workflows and integrations." },
      { title: "Support", description: "Test the system and assist your team." }
    ]
  },

  "customer-support": {
    title: "Customer Support",
    heading: "Deliver Better Customer Experiences",
    description: "Provide dependable customer assistance through dedicated support teams that handle enquiries, resolve queries and maintain customer communication.",
    introTitle: "Dedicated Customer Support Services",
    intro: "Help your customers receive timely assistance throughout their journey with your business.",
    offerings: [
      { title: "Customer Query Handling", description: "Respond to customer questions and service enquiries." },
      { title: "Order & Service Assistance", description: "Assist customers with order updates and service-related requests." },
      { title: "Customer Follow-ups", description: "Maintain communication and follow up on customer requirements." }
    ],
    benefits: [
      { title: "Better Experience", description: "Provide consistent and helpful customer communication." },
      { title: "Reliable Assistance", description: "Help customers get answers to their questions." },
      { title: "Business Focus", description: "Allow your internal team to focus on core operations." }
    ],
    process: [
      { title: "Understanding", description: "Learn your business and support requirements." },
      { title: "Setup", description: "Define communication channels and processes." },
      { title: "Support", description: "Handle customer enquiries and requests." },
      { title: "Reporting", description: "Review support activities and improve service." }
    ]
  },

  "telecalling-team": {
    title: "Telecalling Team",
    heading: "Turn Business Enquiries Into Conversations",
    description: "Extend your business reach with dedicated telecalling support for lead follow-ups, appointment scheduling, customer outreach and sales coordination.",
    introTitle: "Professional Telecalling Services",
    intro: "Connect with prospects and customers through organised, professional telephone communication.",
    offerings: [
      { title: "Lead Follow-ups", description: "Contact incoming leads and follow up on business enquiries." },
      { title: "Appointment Scheduling", description: "Coordinate appointments, consultations and callbacks." },
      { title: "Customer Outreach", description: "Conduct customer calls and promotional outreach based on your requirements." }
    ],
    benefits: [
      { title: "Faster Lead Response", description: "Follow up with potential customers in a timely manner." },
      { title: "Consistent Communication", description: "Maintain organised calling activities." },
      { title: "Sales Coordination", description: "Support your sales team with prospect communication." }
    ],
    process: [
      { title: "Requirements", description: "Understand your target audience and calling goals." },
      { title: "Preparation", description: "Prepare calling scripts and lead information." },
      { title: "Calling", description: "Conduct calls and record outcomes." },
      { title: "Reporting", description: "Share call updates and follow-up status." }
    ]
  }
};

app.get("/services/:slug", (req, res) => {
  const service = servicePages[req.params.slug];

  if (!service) {
    return res.status(404).send("Service not found.");
  }

  res.render("service", { service });
});


app.get("/privacy-policy", (req, res) => {
  res.render("legal", {
    title: "Privacy Policy",
    heading: "Privacy Policy",
    body: "Add your actual privacy policy content here before launch.",
  });
});

app.get("/terms", (req, res) => {
  res.render("legal", {
    title: "Terms & Conditions",
    heading: "Terms & Conditions",
    body: "Add your actual terms and conditions content here before launch.",
  });
});

app.get("/robots.txt", (req, res) => {
  res.type("text/plain");
  res.send(
    "User-agent: *\nAllow: /\nSitemap: https://www.greenparrotsolutions.com/sitemap.xml"
  );
});

app.get("/sitemap.xml", (req, res) => {
  res.type("application/xml");
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://www.greenparrotsolutions.com/</loc><priority>1.0</priority></url>
  <url><loc>https://www.greenparrotsolutions.com/about</loc><priority>0.8</priority></url>
  <url><loc>https://www.greenparrotsolutions.com/contact</loc><priority>0.8</priority></url>
</urlset>`);
});

// ---- Contact API (used by both the Contact page form and the service modal) ----
app.post("/api/contact", async (req, res) => {
  const { name, business, phone, email, service, budget, message } = req.body;

  const errors = [];
  if (!name || !name.trim()) errors.push("Name is required.");
  if (!business || !business.trim()) errors.push("Business name is required.");
  if (!phone || !phone.trim()) errors.push("Phone / WhatsApp is required.");
  if (!service || !service.trim()) errors.push("Please select what you need.");

  if (errors.length > 0) {
    return res.status(400).json({ success: false, errors });
  }

  const lead = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    name: name.trim(),
    business: business.trim(),
    phone: phone.trim(),
    email: (email || "").trim(),
    service: service.trim(),
    budget: (budget || "").trim(),
    message: (message || "").trim(),
    createdAt: new Date().toISOString(),
  };

   try {
    saveLead(lead);
  } catch (err) {
    console.error("Failed to save lead to JSON backup:", err.message);
    // Don't block the response on this — email is now the primary channel
  }

  try {
    await sendLeadEmail(lead);
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error("Failed to send lead email:", err.message);
    return res.status(500).json({
      success: false,
      errors: ["Something went wrong. Please try again."],
    });
  }
});

// ---- 404 ----
app.use((req, res) => {
  res.status(404).send("Page not found.");
});

app.listen(PORT, () => {
  console.log(`Green Parrot Solutions site running at http://localhost:${PORT}`);
});

module.exports = app;
