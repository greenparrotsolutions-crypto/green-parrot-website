// public/js/main.js
// The header (sticky glass + mobile menu) is handled inside views/partials/header.ejs.
// Handling it here as well made the menu toggle twice, so this file only does the shared basics.
document.addEventListener("DOMContentLoaded", () => {
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();
  if (window.lucide) lucide.createIcons();
});
