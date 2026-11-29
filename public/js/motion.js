// public/js/motion.js — small, dependency-free motion layer for the homepage
(function () {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  document.addEventListener("DOMContentLoaded", function () {
    if (!document.getElementById("gpLoader")) document.documentElement.classList.add("gp-ready");
    // 1. Split the hero headline into words (keeps the existing <span> line)
    var h1 = document.querySelector(".gp-hero-copy h1");
    if (h1) {
      var i = 0;
      var wrap = function (node) {
        Array.from(node.childNodes).forEach(function (n) {
          if (n.nodeType === 3 && n.textContent.trim()) {
            var frag = document.createDocumentFragment();
            n.textContent.trim().split(/\s+/).forEach(function (w) {
              var o = document.createElement("span");
              o.className = "mw";
              o.innerHTML = "<b></b>";
              o.firstChild.textContent = w;
              o.firstChild.style.setProperty("--i", i++);
              frag.appendChild(o);
              frag.appendChild(document.createTextNode(" "));
            });
            node.replaceChild(frag, n);
          } else if (n.nodeType === 1) {
            wrap(n);
          }
        });
      };
      wrap(h1);
    }

    // 2. Spotlight follows the cursor on service cards
    document.querySelectorAll(".gp-service-card").forEach(function (card) {
      card.addEventListener("pointermove", function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty("--mx", e.clientX - r.left + "px");
        card.style.setProperty("--my", e.clientY - r.top + "px");
      });
    });

    // 3. Scroll progress line
    var bar = document.createElement("div");
    bar.className = "gp-progress-line";
    document.body.appendChild(bar);
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        var max = document.documentElement.scrollHeight - innerHeight;
        bar.style.transform = "scaleX(" + (max > 0 ? scrollY / max : 0) + ")";
        ticking = false;
      });
    }, { passive: true });

    // 4. Magnetic primary buttons (mouse only)
    if (matchMedia("(hover: hover)").matches) {
      document.querySelectorAll(".gp-btn-primary").forEach(function (btn) {
        btn.addEventListener("pointermove", function (e) {
          var r = btn.getBoundingClientRect();
          btn.style.setProperty("--tx", (e.clientX - r.left - r.width / 2) * 0.18 + "px");
          btn.style.setProperty("--ty", (e.clientY - r.top - r.height / 2) * 0.25 + "px");
        });
        btn.addEventListener("pointerleave", function () {
          btn.style.setProperty("--tx", "0px");
          btn.style.setProperty("--ty", "0px");
        });
      });
    }
  });
})();
