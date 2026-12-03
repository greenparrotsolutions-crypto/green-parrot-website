// public/js/join.js — model / influencer application form
(function () {
  var form = document.getElementById("joinForm");
  if (!form) return;
  var errorsBox = document.getElementById("errors");
  var success = document.getElementById("success");
  var preview = document.getElementById("preview");
  var fileInput = document.getElementById("photo");
  var btn = document.getElementById("submitBtn");
  var photoData = null;

  function showErrors(list) {
    errorsBox.innerHTML = "";
    list.forEach(function (msg, i) {
      if (i) errorsBox.appendChild(document.createElement("br"));
      errorsBox.appendChild(document.createTextNode("• " + msg));
    });
    errorsBox.style.display = "block";
    errorsBox.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // Shrink the photo in the browser: max 1200px, JPEG — keeps uploads small and fast.
  function resize(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, 1200 / Math.max(img.width, img.height));
        var c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        var ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That file could not be read as an image.")); };
      img.src = url;
    });
  }

  fileInput.addEventListener("change", function () {
    var f = fileInput.files[0];
    photoData = null;
    if (!f) { preview.style.backgroundImage = ""; preview.textContent = "No photo yet"; return; }
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { showErrors(["Please choose a JPG, PNG or WebP photo."]); fileInput.value = ""; return; }
    resize(f).then(function (data) {
      photoData = data;
      preview.textContent = "";
      preview.style.backgroundImage = "url(" + data + ")";
    }).catch(function (e) { showErrors([e.message]); fileInput.value = ""; });
  });

  // limit interests to 8
  form.addEventListener("change", function (e) {
    if (e.target.name === "interests" && form.querySelectorAll('input[name="interests"]:checked').length > 8) {
      e.target.checked = false;
      showErrors(["You can choose up to 8 areas of interest."]);
    }
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    errorsBox.style.display = "none";
    var fd = new FormData(form);
    var payload = {};
    fd.forEach(function (v, k) { if (k !== "interests") payload[k] = v; });
    payload.interests = fd.getAll("interests");
    payload.is_adult = form.elements.is_adult.checked;
    payload.consent_public = form.elements.consent_public.checked;
    payload.photo = photoData;

    var missing = [];
    ["full_name", "city", "about", "instagram_handle", "phone"].forEach(function (k) {
      if (!String(payload[k] || "").trim()) missing.push(k.replace(/_/g, " "));
    });
    if (!payload.interests.length) missing.push("at least one area of interest");
    if (!photoData) missing.push("your photo");
    if (missing.length) return showErrors(["Please fill in: " + missing.join(", ") + "."]);
    if (!payload.is_adult || !payload.consent_public) return showErrors(["Please tick both confirmation boxes at the bottom."]);

    var label = btn.textContent;
    btn.disabled = true; btn.textContent = "Submitting…";
    fetch("/api/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().catch(function () { return { success: false }; }); })
      .then(function (j) {
        if (j.success) {
          form.style.display = "none";
          success.style.display = "block";
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else showErrors(j.errors || ["Something went wrong. Please try again."]);
      })
      .catch(function () { showErrors(["Network problem. Please check your connection and try again."]); })
      .then(function () { btn.disabled = false; btn.textContent = label; });
  });
})();
