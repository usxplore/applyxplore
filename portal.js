var SUPABASE_URL = "https://cpwbtsctzuqnfyjkmmbk.supabase.co";
var SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNwd2J0c2N0enVxbmZ5amttbWJrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4MzcxMjcsImV4cCI6MjA5MzQxMzEyN30.kkdtXAP5hScMJf9ymQX1ywX65fEMmfgxqcsXGJkP0Rw";

/* Shared logic for portal.html (student) and office.html (office).
   The page is chosen from the data-page attribute on <body>. */
(function(){
  "use strict";

  /* ---------- Brand ---------- */
  var BRANDS = {
    applyxplore: {
      name: "ApplyXplore",
      logo: "logo-applyxplore.jpg",
      office: "ApplyXplore office",
      prefix: "AX",
      portalUrl: "https://applyxplore.com/portal"
    },
    usxplore: {
      name: "US Xplore",
      logo: "logo-usxplore.jpg",
      office: "US Xplore office",
      prefix: "USX",
      portalUrl: "https://usxplore.com/portal"
    }
  };

  function detectBrand(){
    var params = new URLSearchParams(window.location.search);
    var over = params.get("brand");
    if (over && BRANDS[over]) return over;
    var host = window.location.hostname || "";
    if (host.indexOf("usxplore.com") !== -1) return "usxplore";
    if (host.indexOf("applyxplore.com") !== -1) return "applyxplore";
    return "applyxplore";
  }

  var brandKey = detectBrand();
  var brand = BRANDS[brandKey];
  var page = document.body.getAttribute("data-page");

  document.body.setAttribute("data-brand", brandKey);
  var logoEl = document.getElementById("brandLogo");
  if (logoEl){ logoEl.src = brand.logo; logoEl.alt = brand.name + " logo"; }
  var nameEl = document.getElementById("brandName");
  if (nameEl){ nameEl.textContent = brand.name; }
  var footerEl = document.getElementById("footerLine");
  if (footerEl){
    footerEl.textContent = (page === "office" ? "Office portal" : "Student portal") + " · " + brand.name;
  }
  document.title = (page === "office" ? "Office Portal" : "Student Portal") + " · " + brand.name;

  /* ---------- Shared data ---------- */
  var JOURNEY = [
    { title: "Profile and documents",
      means: "We set up your profile and collect the documents every university asks for, like your passport, transcripts and English test score." },
    { title: "Shortlist and choices",
      means: "Together we pick the universities and programs that fit your grades, budget and goals." },
    { title: "Applications filed",
      means: "Our team prepares each application carefully and files it through the official partner channels." },
    { title: "University review",
      means: "The university reads your file and decides. This stage can take a few weeks, and silence from the university is normal." },
    { title: "Offer and acceptance",
      means: "If the university offers you a place, the offer letter appears here for you to download, and we help you accept it on time." },
    { title: "Visa paperwork",
      means: "We prepare your visa file together: the university document, your forms and your financial papers, checked one by one." },
    { title: "Visa interview",
      means: "You attend your visa interview at the embassy. We prepare you with practice questions before the day." },
    { title: "Fly and settle",
      means: "Visa in hand, you book your flight, arrange housing and pack. We share a simple checklist for your first weeks." }
  ];
  var APP_STAGES = [
    "Application received",
    "Documents checked",
    "Filed",
    "University reviewing",
    "Offer letter",
    "Final offer letter"
  ];
  var DOC_STATUSES = ["Received", "Needed", "With our team", "Needed later"];
  var DOC_PILL = { "Received": "recv", "Needed": "need", "With our team": "team", "Needed later": "later" };
  var DEFAULT_DOCS = [
    { name: "Passport", status: "Needed" },
    { name: "Latest transcript", status: "Needed" },
    { name: "English test score", status: "Needed" },
    { name: "Certificates and degree", status: "Needed" },
    { name: "Statement of purpose", status: "Needed" },
    { name: "Financial documents", status: "Needed later" }
  ];
  var WELCOME_MESSAGE = "Welcome to your portal. This is where you can follow your applications, see what we need from you, and message our office.";

  /* ---------- Helpers ---------- */
  function $(id){ return document.getElementById(id); }
  function show(el){ if (el) el.classList.remove("hidden"); }
  function hide(el){ if (el) el.classList.add("hidden"); }
  function esc(s){
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function fmtWhen(iso){
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) +
      ", " + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  function fmtDue(iso){
    if (!iso) return "";
    var d = new Date(iso + "T00:00:00");
    if (isNaN(d.getTime())) return "";
    return "Due " + d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }
  function friendlyAuthError(err){
    var m = (err && err.message) ? err.message : "Something went wrong. Please try again.";
    if (m.toLowerCase().indexOf("invalid login credentials") !== -1){
      return "That email and password did not match. Check them and try again.";
    }
    return m;
  }
  /* Opens a file from the private student-documents bucket in a new tab. */
  function openSignedFile(path){
    sb.storage.from("student-documents").createSignedUrl(path, 3600)
      .then(function(res){
        if (res.error || !res.data || !res.data.signedUrl) return;
        window.open(res.data.signedUrl, "_blank");
      });
  }
  function wireDownload(el, path){
    el.addEventListener("click", function(ev){
      ev.preventDefault();
      openSignedFile(path);
    });
  }

  /* ---------- Connection check ---------- */
  var notConnected = SUPABASE_URL.indexOf("__") !== -1 || SUPABASE_ANON_KEY.indexOf("__") !== -1;
  if (notConnected){
    show($("notConnected"));
    return;
  }
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  function wireSignOut(){
    var btn = $("signOutBtn");
    if (!btn) return;
    btn.addEventListener("click", function(){
      sb.auth.signOut().then(function(){ window.location.reload(); });
    });
  }

  function wireSignIn(onSignedIn){
    var form = $("signInForm");
    form.addEventListener("submit", function(ev){
      ev.preventDefault();
      var errBox = $("authError");
      hide(errBox);
      var btn = $("signInBtn");
      btn.disabled = true;
      btn.textContent = "Signing in...";
      sb.auth.signInWithPassword({
        email: $("email").value.trim(),
        password: $("password").value
      }).then(function(res){
        btn.disabled = false;
        btn.textContent = "Sign in";
        if (res.error){
          errBox.textContent = friendlyAuthError(res.error);
          show(errBox);
          return;
        }
        onSignedIn(res.data.user);
      });
    });
  }

  /* ================================================================
     STUDENT PAGE
     ================================================================ */
  var S = { profile: null, student: null, tasks: [], apps: [], catalog: null, applyChoice: null, country: null, letter: null, visibleCount: 5, programsData: undefined, programsPromise: null, pickerPrograms: null, pickerPick: null, pickerTyping: false };

  function initStudent(){
    wireSignOut();
    wireSignIn(function(){ window.location.reload(); });
    $("changeForm").addEventListener("submit", onChangePassword);
    $("replyForm").addEventListener("submit", onReply);
    wireApplySection();
    sb.auth.getSession().then(function(res){
      var session = res.data.session;
      if (!session){ show($("authCard")); return; }
      loadStudentHome(session.user);
    });
  }

  function loadStudentHome(user){
    sb.from("profiles").select("*").eq("id", user.id).single()
      .then(function(res){
        if (res.error || !res.data){
          var e = $("authError");
          e.textContent = "We could not find your portal profile. Please contact our office.";
          show(e); show($("authCard"));
          sb.auth.signOut();
          return;
        }
        S.profile = res.data;
        if (S.profile.must_change_password){
          show($("changeCard"));
          return;
        }
        return sb.from("students").select("*").eq("profile_id", user.id).single();
      })
      .then(function(res){
        if (!res) return;
        if (res.error || !res.data){
          var e = $("authError");
          e.textContent = "We could not find your student record. Please contact our office.";
          show(e); show($("authCard"));
          sb.auth.signOut();
          return;
        }
        S.student = res.data;
        renderHome();
      });
  }

  function onChangePassword(ev){
    ev.preventDefault();
    var errBox = $("changeError");
    hide(errBox);
    var pw = $("newPassword").value;
    var pw2 = $("confirmPassword").value;
    if (pw.length < 8){
      errBox.textContent = "Your new password needs at least 8 characters.";
      show(errBox); return;
    }
    if (pw !== pw2){
      errBox.textContent = "The two passwords do not match. Type them again.";
      show(errBox); return;
    }
    var btn = $("changeBtn");
    btn.disabled = true;
    btn.textContent = "Saving...";
    sb.auth.updateUser({ password: pw }).then(function(res){
      if (res.error){
        btn.disabled = false;
        btn.textContent = "Save password and continue";
        errBox.textContent = friendlyAuthError(res.error);
        show(errBox);
        return;
      }
      return sb.from("profiles").update({ must_change_password: false }).eq("id", S.profile.id);
    }).then(function(res){
      if (res && res.error){
        btn.disabled = false;
        btn.textContent = "Save password and continue";
        errBox.textContent = "Your password was changed, but we could not finish the setup. Please sign in again.";
        show(errBox);
        sb.auth.signOut().then(function(){ window.location.reload(); });
        return;
      }
      if (res) window.location.reload();
    });
  }

  function renderHome(){
    var st = S.student;
    show($("signOutWrap"));
    show($("topNav"));
    show($("homeView"));
    $("welcomeTitle").textContent = "Welcome, " + (S.profile.display_name || "");
    $("studentCode").textContent = st.student_code || "";
    $("passBrand").textContent = brand.name + " journey pass";
    $("passName").textContent = S.profile.display_name || "";
    $("passCode").textContent = st.student_code || "";
    var stage = Math.min(8, Math.max(1, st.journey_stage || 1));
    $("passStagePill").textContent = "Stage " + stage;
    $("passSeat").textContent = "Stage " + stage + " of 8";
    $("passGate").textContent = JOURNEY[stage - 1].title;
    $("journeyStat").textContent = "Stage " + stage + " of 8";
    $("profileName").textContent = S.profile.display_name || "";
    $("profileLevel").textContent = st.level || "Not set yet";
    $("profileCountries").textContent = (st.target_countries && st.target_countries.length)
      ? st.target_countries.join(", ") : "Not set yet";
    $("profileEmail").textContent = S.profile.email || "";
    buildRail(stage);
    showStage(stage - 1, stage);
    loadApplications();
    loadTasks();
    loadMessages();
    loadCatalog();
  }

  var railFill = null;
  function buildRail(current){
    var rail = $("rail");
    rail.innerHTML = "";
    railFill = document.createElement("div");
    railFill.className = "fill";
    rail.appendChild(railFill);
    JOURNEY.forEach(function(s, i){
      var n = i + 1;
      var state = n < current ? "done" : (n === current ? "current" : "upcoming");
      var b = document.createElement("button");
      b.type = "button";
      b.className = "stage " + state;
      b.setAttribute("role", "option");
      b.setAttribute("aria-selected", "false");
      b.setAttribute("aria-label", "Stage " + n + ": " + s.title);
      var dot = document.createElement("span");
      dot.className = "dot";
      dot.textContent = state === "done" ? "\u2713" : String(n);
      var lab = document.createElement("span");
      lab.className = "slabel";
      lab.textContent = s.title;
      b.appendChild(dot);
      b.appendChild(lab);
      b.addEventListener("click", function(){ showStage(i, current); });
      rail.appendChild(b);
    });
    var pct = (current - 1) / (JOURNEY.length - 1);
    railFill.style.width = "calc((100% - 40px) * " + pct + ")";
  }

  function showStage(i, current){
    var s = JOURNEY[i];
    var n = i + 1;
    var state = n < current ? "done" : (n === current ? "current" : "upcoming");
    var badge = state === "done"
      ? '<span class="badge done">Completed</span>'
      : (state === "current" ? '<span class="badge">You are here</span>' : '<span class="badge later">Coming later</span>');
    var standing;
    if (state === "done") standing = "This stage is complete.";
    else if (state === "current") standing = (S.student.journey_note && S.student.journey_note.trim())
      ? esc(S.student.journey_note) : "You are on this stage now. We will update this page as things move.";
    else standing = "This stage comes later in your journey.";
    $("jdetail").innerHTML =
      "<h3>Stage " + n + " of 8: " + esc(s.title) + " " + badge + "</h3>" +
      '<div class="row"><div class="k">What this stage means</div><p>' + esc(s.means) + "</p></div>" +
      '<div class="row"><div class="k">Where things stand</div><p>' + standing + "</p></div>";
    var buttons = $("rail").querySelectorAll(".stage");
    for (var j = 0; j < buttons.length; j++){
      buttons[j].classList.toggle("selected", j === i);
      buttons[j].setAttribute("aria-selected", j === i ? "true" : "false");
    }
  }

  function loadApplications(){
    sb.from("portal_applications").select("*").eq("student_id", S.student.id)
      .order("created_at", { ascending: true })
      .then(function(res){
        var host = $("appList");
        host.innerHTML = "";
        var rows = res.data || [];
        S.apps = rows;
        $("appCount").textContent = String(rows.length);
        loadDocuments();
        if (!rows.length){
          host.innerHTML = '<div class="card"><p class="empty">No applications yet. Your choices will appear here once they are added.</p></div>';
          return;
        }
        rows.forEach(function(a){
          var card = document.createElement("div");
          card.className = "card app";
          var at = APP_STAGES.indexOf(a.stage) + 1;
          if (at < 1) at = 1;
          var stepsHtml = "";
          APP_STAGES.forEach(function(name, i){
            var nn = i + 1;
            var st = nn < at ? "done" : (nn === at ? "current" : "upcoming");
            stepsHtml += '<div class="step ' + st + '"><span class="sdot"></span><span class="st">' + esc(name) + "</span></div>";
          });
          card.innerHTML =
            "<h3>" + esc(a.university) + "</h3>" +
            '<div class="meta">' + esc(a.program) + " · " + esc(a.country) + "</div>" +
            '<div class="steps">' + stepsHtml + "</div>" +
            (a.status_text ? '<div class="statusline">' + esc(a.status_text) + "</div>" : "");
          host.appendChild(card);
        });
        if (S.catalog) renderApplyResults();
      });
  }

  /* ----- Apply to a university ----- */
  function wireApplySection(){
    var search = $("applySearch");
    if (search){
      search.addEventListener("input", function(){
        S.visibleCount = 5;
        renderApplyResults();
      });
    }
    var form = $("applyForm");
    if (form) form.addEventListener("submit", onApplySubmit);
    var cancel = $("applyCancel");
    if (cancel){
      cancel.addEventListener("click", function(ev){
        ev.preventDefault();
        closeApplyForm();
      });
    }
    var pfilter = $("applyProgramFilter");
    if (pfilter) pfilter.addEventListener("input", renderProgramList);
    var pchange = $("applyProgramChange");
    if (pchange){
      pchange.addEventListener("click", function(ev){
        ev.preventDefault();
        reopenProgramFilter();
      });
    }
    var pnot = $("applyNotListed");
    if (pnot){
      pnot.addEventListener("click", function(ev){
        ev.preventDefault();
        useTypedProgram();
      });
    }
    var pback = $("applyBackToList");
    if (pback){
      pback.addEventListener("click", function(ev){
        ev.preventDefault();
        useProgramList();
      });
    }
  }

  /* ----- Program picker (verified program titles, when we have them) ----- */
  function loadPrograms(){
    if (S.programsData !== undefined) return Promise.resolve();
    if (S.programsPromise) return S.programsPromise;
    S.programsPromise = fetch("portal-programs.json")
      .then(function(r){
        if (!r.ok) throw new Error("programs failed");
        return r.json();
      })
      .then(function(data){
        S.programsData = (data && typeof data === "object" && !Array.isArray(data)) ? data : {};
      })
      .catch(function(){
        S.programsData = {};
      })
      .then(function(){ S.programsPromise = null; });
    return S.programsPromise;
  }

  function setupProgramPicker(u){
    var list = null;
    if (S.programsData){
      var raw = S.programsData[u.name];
      if (Array.isArray(raw) && raw.length) list = raw;
    }
    S.pickerPrograms = list;
    S.pickerPick = null;
    S.pickerTyping = false;
    $("applyProgramFilter").value = "";
    $("applyProgramSelectedName").textContent = "";
    hide($("applyProgramSelected"));
    if (list){
      show($("applyPickerWrap"));
      show($("applyFilterField"));
      show($("applyProgramList"));
      hide($("applyProgramField"));
      $("applyProgram").required = false;
      renderProgramList();
      $("applyProgramFilter").focus();
    } else {
      hide($("applyPickerWrap"));
      show($("applyProgramField"));
      hide($("applyBackWrap"));
      $("applyProgram").required = true;
      $("applyProgram").focus();
    }
  }

  function renderProgramList(){
    var host = $("applyProgramList");
    if (!host || !S.pickerPrograms) return;
    var q = ($("applyProgramFilter").value || "").trim().toLowerCase();
    host.innerHTML = "";
    if (!q){
      host.innerHTML = '<p class="empty">Start typing to see the programs.</p>';
      return;
    }
    var matches = S.pickerPrograms.filter(function(t){
      return String(t).toLowerCase().indexOf(q) !== -1;
    });
    if (!matches.length){
      host.innerHTML = '<p class="empty">No program matches that. Check the spelling, or use the not listed option below.</p>';
      return;
    }
    var shown = matches.slice(0, 30);
    shown.forEach(function(t){
      var b = document.createElement("button");
      b.type = "button";
      b.className = "prow";
      b.textContent = t;
      b.addEventListener("click", function(){ selectProgram(t); });
      host.appendChild(b);
    });
    if (matches.length > shown.length){
      var note = document.createElement("p");
      note.className = "form-note";
      note.textContent = "Keep typing to narrow the list.";
      host.appendChild(note);
    }
  }

  function selectProgram(t){
    S.pickerPick = t;
    $("applyProgramSelectedName").textContent = t;
    hide($("applyFilterField"));
    hide($("applyProgramList"));
    show($("applyProgramSelected"));
  }

  function reopenProgramFilter(){
    S.pickerPick = null;
    hide($("applyProgramSelected"));
    show($("applyFilterField"));
    show($("applyProgramList"));
    renderProgramList();
    $("applyProgramFilter").focus();
  }

  function useTypedProgram(){
    S.pickerTyping = true;
    hide($("applyPickerWrap"));
    show($("applyProgramField"));
    show($("applyBackWrap"));
    $("applyProgram").required = true;
    $("applyProgram").focus();
  }

  function useProgramList(){
    S.pickerTyping = false;
    hide($("applyProgramField"));
    show($("applyPickerWrap"));
    $("applyProgram").required = false;
    if (S.pickerPick){
      hide($("applyFilterField"));
      hide($("applyProgramList"));
      show($("applyProgramSelected"));
    } else {
      show($("applyFilterField"));
      show($("applyProgramList"));
      renderProgramList();
      $("applyProgramFilter").focus();
    }
  }

  function loadCatalog(){
    fetch("portal-catalog.json")
      .then(function(r){
        if (!r.ok) throw new Error("catalog failed");
        return r.json();
      })
      .then(function(data){
        S.catalog = Array.isArray(data) ? data : [];
        renderCountryChips();
        renderLetterStrip();
        renderApplyResults();
      })
      .catch(function(){
        S.catalog = null;
        var host = $("applyResults");
        if (host){
          host.innerHTML = '<p class="empty">The university list could not load. Please try again in a moment.</p>';
        }
      });
  }

  function renderCountryChips(){
    var host = $("applyCountries");
    if (!host || !S.catalog) return;
    var counts = {};
    S.catalog.forEach(function(u){ counts[u.country] = (counts[u.country] || 0) + 1; });
    var names = Object.keys(counts).sort(function(a, b){ return counts[b] - counts[a]; });
    host.innerHTML = "";
    var all = document.createElement("button");
    all.type = "button";
    all.className = "chip" + (S.country ? "" : " on");
    all.textContent = "All countries (" + S.catalog.length + ")";
    all.addEventListener("click", function(){
      S.country = null;
      S.letter = null;
      S.visibleCount = 5;
      renderCountryChips();
      renderLetterStrip();
      renderApplyResults();
    });
    host.appendChild(all);
    names.forEach(function(name){
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip" + (S.country === name ? " on" : "");
      chip.textContent = name + " (" + counts[name] + ")";
      chip.addEventListener("click", function(){
        S.country = (S.country === name) ? null : name;
        S.letter = null;
        S.visibleCount = 5;
        renderCountryChips();
        renderLetterStrip();
        renderApplyResults();
      });
      host.appendChild(chip);
    });
    updateSearchPlaceholder();
  }

  function scopedCatalog(){
    if (!S.catalog) return [];
    return S.country
      ? S.catalog.filter(function(u){ return u.country === S.country; })
      : S.catalog;
  }

  function updateSearchPlaceholder(){
    var search = $("applySearch");
    if (!search) return;
    if (S.letter){
      search.placeholder = "Search by name in " + (S.country || "all countries") + ", letter " + S.letter;
    } else if (S.country){
      search.placeholder = "Search by name in " + S.country;
    } else {
      search.placeholder = "Start typing a name";
    }
  }

  function renderLetterStrip(){
    var host = $("applyLetters");
    if (!host) return;
    if (!S.catalog){ host.innerHTML = ""; return; }
    var seen = {};
    scopedCatalog().forEach(function(u){
      var ch = (u.name || "").trim().charAt(0).toUpperCase();
      if (ch) seen[ch] = true;
    });
    if (S.letter && !seen[S.letter]) S.letter = null;
    var letters = Object.keys(seen).sort();
    host.innerHTML = "";
    var all = document.createElement("button");
    all.type = "button";
    all.className = "chip small" + (S.letter ? "" : " on");
    all.textContent = "All letters";
    all.addEventListener("click", function(){
      S.letter = null;
      S.visibleCount = 5;
      renderLetterStrip();
      renderApplyResults();
    });
    host.appendChild(all);
    letters.forEach(function(ch){
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip small" + (S.letter === ch ? " on" : "");
      b.textContent = ch;
      b.addEventListener("click", function(){
        S.letter = (S.letter === ch) ? null : ch;
        S.visibleCount = 5;
        renderLetterStrip();
        renderApplyResults();
      });
      host.appendChild(b);
    });
    updateSearchPlaceholder();
  }

  function renderApplyResults(){
    var host = $("applyResults");
    if (!host) return;
    if (!S.catalog){
      host.innerHTML = '<p class="empty">Loading the university list...</p>';
      return;
    }
    var q = ($("applySearch").value || "").trim().toLowerCase();
    var base = scopedCatalog();
    if (S.letter){
      base = base.filter(function(u){
        return (u.name || "").trim().charAt(0).toUpperCase() === S.letter;
      });
    }
    if (!q && !S.country && !S.letter){
      host.innerHTML = '<p class="empty">Pick a country above, or start typing a name.</p>';
      return;
    }
    var matches = q
      ? base.filter(function(u){ return u.name.toLowerCase().indexOf(q) !== -1; })
      : base.slice();
    matches.sort(function(a, b){
      var x = (a.name || "").toLowerCase();
      var y = (b.name || "").toLowerCase();
      return x < y ? -1 : (x > y ? 1 : 0);
    });
    host.innerHTML = "";
    if (!matches.length){
      var msg;
      if (q && S.country){
        msg = 'No universities in ' + esc(S.country) + ' match that name. Try a different name.';
      } else if (q){
        msg = 'No universities match your search. Try a different name.';
      } else if (S.letter){
        msg = 'No universities start with the letter ' + esc(S.letter) + '. Pick another letter.';
      } else {
        msg = 'No universities match your search. Try a different name.';
      }
      host.innerHTML = '<p class="empty">' + msg + '</p>';
      return;
    }
    var shown = matches.slice(0, S.visibleCount);
    var head = document.createElement("p");
    head.className = "form-note";
    head.style.margin = "0 0 4px";
    head.textContent = "Showing " + shown.length + " of " + matches.length +
      " universities" + (S.country ? " in " + S.country : "") +
      (S.letter ? " starting with " + S.letter : "") + ".";
    host.appendChild(head);
    shown.forEach(function(u){ host.appendChild(buildApplyRow(u)); });
    if (matches.length > shown.length){
      var more = document.createElement("button");
      more.type = "button";
      more.className = "btn secondary small";
      more.style.marginTop = "10px";
      more.textContent = "Show more";
      more.addEventListener("click", function(){
        S.visibleCount += 5;
        renderApplyResults();
      });
      host.appendChild(more);
    }
  }

  function buildApplyRow(u){
    var row = document.createElement("div");
    row.className = "ures";
    var already = S.apps.some(function(a){
      return (a.university || "").toLowerCase() === u.name.toLowerCase();
    });
    var top = document.createElement("div");
    top.className = "utop";
    var left = document.createElement("div");
    left.innerHTML = '<div class="uname">' + esc(u.name) + "</div>" +
      '<div class="umeta">' + esc(u.country) + " · " + esc(u.programs) +
      (u.programs === 1 ? " program" : " programs") + "</div>";
    top.appendChild(left);
    if (already){
      var tag = document.createElement("div");
      tag.className = "already";
      tag.textContent = "Already in your applications";
      top.appendChild(tag);
    } else {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn small ubtn";
      btn.textContent = "Apply";
      btn.addEventListener("click", function(){ openApplyForm(u); });
      top.appendChild(btn);
    }
    row.appendChild(top);
    var fee = document.createElement("div");
    fee.className = "ufee";
    if (u.free){
      fee.textContent = "Free to apply.";
      row.appendChild(fee);
    } else {
      fee.textContent = "Application fee " + (u.fee_text || "") + ".";
      row.appendChild(fee);
      var note = document.createElement("div");
      note.className = "unote";
      note.textContent = "We will try to waive that amount first. If it cannot be waived, you can pay it, or simply not apply to this one.";
      row.appendChild(note);
    }
    var tui = document.createElement("div");
    tui.className = "utui";
    tui.textContent = u.tuition_text ? u.tuition_text : "Tuition is not listed yet.";
    row.appendChild(tui);
    return row;
  }

  function openApplyForm(u){
    S.applyChoice = u;
    hide($("applyError"));
    hide($("applyOk"));
    $("applyFormTitle").textContent = "Apply to " + u.name;
    $("applyFormMeta").textContent = u.country + " · " +
      (u.free ? "Free to apply." : "Application fee " + (u.fee_text || "") + ".");
    $("applyProgram").value = "";
    $("applyIntake").selectedIndex = 0;
    S.pickerPrograms = null;
    S.pickerPick = null;
    S.pickerTyping = false;
    hide($("applyPickerWrap"));
    show($("applyProgramField"));
    hide($("applyBackWrap"));
    $("applyProgram").required = true;
    hide($("applySearchWrap"));
    show($("applyFormWrap"));
    if (S.programsData !== undefined){
      setupProgramPicker(u);
    } else {
      $("applyProgram").focus();
      loadPrograms().then(function(){
        if (S.applyChoice === u &&
            !$("applyFormWrap").classList.contains("hidden") &&
            !$("applyProgram").value.trim()){
          setupProgramPicker(u);
        }
      });
    }
  }

  function closeApplyForm(){
    S.applyChoice = null;
    S.pickerPrograms = null;
    S.pickerPick = null;
    S.pickerTyping = false;
    hide($("applyFormWrap"));
    show($("applySearchWrap"));
  }

  function onApplySubmit(ev){
    ev.preventDefault();
    if (!S.applyChoice || !S.student) return;
    var errBox = $("applyError");
    hide(errBox);
    var program;
    if (S.pickerPrograms && !S.pickerTyping){
      if (!S.pickerPick){
        errBox.textContent = "Please pick your program from the list, or use the not listed option and type it.";
        show(errBox);
        return;
      }
      program = S.pickerPick;
    } else {
      program = $("applyProgram").value.trim();
      if (!program){
        errBox.textContent = "Please type the programme name.";
        show(errBox);
        return;
      }
    }
    var intake = $("applyIntake").value;
    var choice = S.applyChoice;
    var btn = $("applySubmitBtn");
    btn.disabled = true;
    btn.textContent = "Sending...";
    function fail(){
      btn.disabled = false;
      btn.textContent = "Send application request";
      errBox.textContent = "We could not send your request. Please try again in a moment.";
      show(errBox);
    }
    sb.from("portal_applications").select("id", { count: "exact", head: true })
      .eq("student_id", S.student.id)
      .then(function(res){
        if (res.error){ fail(); return null; }
        if ((res.count || 0) >= 4){
          btn.disabled = false;
          btn.textContent = "Send application request";
          errBox.textContent = "Your plan includes 4 applications. Message our office if you want to add more.";
          show(errBox);
          return null;
        }
        return sb.from("portal_applications").insert({
          student_id: S.student.id,
          university: choice.name,
          program: program,
          country: choice.country,
          stage: "Application received",
          status_text: "We received your application request for " + intake + ". Our team is preparing your file."
        });
      })
      .then(function(res){
        if (!res) return;
        btn.disabled = false;
        btn.textContent = "Send application request";
        if (res.error){ fail(); return; }
        closeApplyForm();
        var ok = $("applyOk");
        ok.textContent = "Your application to " + choice.name + " is in. You can follow it in Your applications above, and our office will prepare and file it.";
        show(ok);
        loadApplications();
      });
  }

  function loadTasks(){
    sb.from("tasks").select("*").eq("student_id", S.student.id)
      .order("created_at", { ascending: true })
      .then(function(res){
        S.tasks = res.data || [];
        renderTasks();
      });
  }

  function renderTasks(){
    var host = $("taskList");
    host.innerHTML = "";
    if (!S.tasks.length){
      host.innerHTML = '<p class="empty">No tasks right now. When we need something from you, it will appear here.</p>';
    }
    S.tasks.forEach(function(t){
      var row = document.createElement("label");
      row.className = "task" + (t.done ? " done" : "");
      var box = document.createElement("input");
      box.type = "checkbox";
      box.checked = !!t.done;
      box.setAttribute("aria-label", t.title);
      box.addEventListener("change", function(){
        var newVal = box.checked;
        sb.from("tasks").update({ done: newVal }).eq("id", t.id).then(function(res){
          if (res.error){
            box.checked = !newVal;
            return;
          }
          t.done = newVal;
          row.className = "task" + (newVal ? " done" : "");
          refreshTaskCounts();
        });
      });
      var text = document.createElement("div");
      var dueHtml = t.due_date ? ' <span class="due">' + esc(fmtDue(t.due_date)) + "</span>" : "";
      text.innerHTML = '<div class="tt">' + esc(t.title) + dueHtml + '</div>' +
        (t.detail ? '<div class="td">' + esc(t.detail) + "</div>" : "");
      row.appendChild(box);
      row.appendChild(text);
      host.appendChild(row);
    });
    refreshTaskCounts();
  }

  function refreshTaskCounts(){
    var open = S.tasks.filter(function(t){ return !t.done; }).length;
    $("openTaskCount").textContent = String(open);
    $("taskSummary").textContent = open === 0
      ? "You have no open tasks. Nice work."
      : "You have " + open + " open task" + (open === 1 ? "" : "s") + ".";
  }

  function loadDocuments(){
    sb.from("documents").select("*").eq("student_id", S.student.id)
      .order("created_at", { ascending: true })
      .then(function(res){
        var host = $("docList");
        host.innerHTML = "";
        var rows = res.data || [];
        if (!rows.length){
          host.innerHTML = '<p class="empty">No documents listed yet. Your checklist will appear here soon.</p>';
          return;
        }
        var placed = {};
        S.apps.forEach(function(a){
          var group = rows.filter(function(d){ return d.application_id === a.id; });
          if (!group.length) return;
          host.appendChild(docGroupTitle(a.university));
          group.forEach(function(d){
            placed[d.id] = true;
            host.appendChild(buildDocRow(d));
          });
        });
        var rest = rows.filter(function(d){ return !placed[d.id]; });
        if (rest.length){
          host.appendChild(docGroupTitle("For all applications"));
          rest.forEach(function(d){ host.appendChild(buildDocRow(d)); });
        }
      });
  }

  function docGroupTitle(text){
    var t = document.createElement("div");
    t.className = "docgroup";
    t.textContent = text;
    return t;
  }

  function buildDocRow(d){
    var wrap = document.createElement("div");
    wrap.className = "docwrap";
    var row = document.createElement("div");
    row.className = "doc";
    var pillText = d.status === "Needed later" ? "Needed later" : d.status;
    row.innerHTML = '<span class="dn">' + esc(d.name) + '</span>' +
      '<span class="pill ' + (DOC_PILL[d.status] || "team") + '">' + esc(pillText) + "</span>";
    wrap.appendChild(row);
    if (d.note){
      var note = document.createElement("div");
      note.className = "docnote";
      note.textContent = d.note;
      wrap.appendChild(note);
    }
    var actions = document.createElement("div");
    actions.className = "docactions";
    var hasActions = false;
    if (d.form_path){
      hasActions = true;
      var dl = document.createElement("button");
      dl.type = "button";
      dl.className = "btn secondary small";
      dl.textContent = "Download form";
      dl.addEventListener("click", function(){ openSignedFile(d.form_path); });
      actions.appendChild(dl);
      if (d.form_name){
        var fn = document.createElement("span");
        fn.className = "docfile";
        fn.textContent = d.form_name;
        actions.appendChild(fn);
      }
    }
    if (d.file_path){
      hasActions = true;
      var sent = document.createElement("div");
      sent.className = "docsent";
      sent.textContent = "You sent: " + (d.file_name || "a file");
      actions.appendChild(sent);
    }
    var canUpload = d.status === "Needed" || d.status === "Needed later" || !!d.file_path;
    if (canUpload){
      hasActions = true;
      var up = document.createElement("div");
      up.className = "docupload";
      var input = document.createElement("input");
      input.type = "file";
      input.setAttribute("aria-label", "Choose a file for " + d.name);
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn small";
      btn.textContent = "Upload";
      var err = document.createElement("div");
      err.className = "form-error hidden";
      err.setAttribute("role", "alert");
      btn.addEventListener("click", function(){
        hide(err);
        var file = input.files && input.files[0];
        if (!file){
          err.textContent = "Choose a file first, then press Upload.";
          show(err);
          return;
        }
        btn.disabled = true;
        btn.textContent = "Sending...";
        var path = "submissions/" + S.student.id + "/" + d.id + "/" + file.name;
        sb.storage.from("student-documents").upload(path, file, { upsert: true })
          .then(function(upRes){
            if (upRes.error) throw new Error("upload failed");
            return sb.from("documents").update({
              file_path: path, file_name: file.name, status: "With our team"
            }).eq("id", d.id);
          })
          .then(function(updRes){
            btn.disabled = false;
            btn.textContent = "Upload";
            if (updRes && updRes.error){
              err.textContent = "Your file could not be sent. Please try again.";
              show(err);
              return;
            }
            loadDocuments();
          })
          .catch(function(){
            btn.disabled = false;
            btn.textContent = "Upload";
            err.textContent = "Your file could not be sent. Please try again.";
            show(err);
          });
      });
      up.appendChild(input);
      up.appendChild(btn);
      actions.appendChild(up);
      actions.appendChild(err);
    }
    if (hasActions) wrap.appendChild(actions);
    return wrap;
  }

  function loadMessages(){
    sb.from("messages").select("*").eq("student_id", S.student.id)
      .order("created_at", { ascending: true })
      .then(function(res){
        var host = $("msgList");
        host.innerHTML = "";
        var rows = res.data || [];
        if (!rows.length){
          host.innerHTML = '<p class="empty">No messages yet. Messages from our office will appear here.</p>';
        }
        rows.forEach(function(m){
          var d = document.createElement("div");
          var mine = m.sender === "student";
          d.className = "msg" + (mine ? " mine" : "");
          var from = mine ? "You" : brand.office;
          d.innerHTML = '<div class="mh"><span class="from">' + esc(from) + '</span>' +
            '<span class="when">' + esc(fmtWhen(m.created_at)) + "</span></div>" +
            "<p>" + esc(m.body) + "</p>" +
            (m.action_url ? '<a class="actlink" href="' + esc(m.action_url) + '" target="_blank" rel="noopener">Open the link</a>' : "");
          host.appendChild(d);
        });
        sb.from("messages").update({ is_read: true })
          .eq("student_id", S.student.id).eq("sender", "office").eq("is_read", false)
          .then(function(){});
      });
  }

  function onReply(ev){
    ev.preventDefault();
    var text = $("replyText").value.trim();
    if (!text) return;
    var btn = $("replyBtn");
    btn.disabled = true;
    sb.from("messages").insert({
      student_id: S.student.id, sender: "student", body: text, is_read: false
    }).then(function(res){
      btn.disabled = false;
      if (res.error) return;
      $("replyText").value = "";
      loadMessages();
    });
  }

  /* ================================================================
     OFFICE PAGE
     ================================================================ */
  var O = { profile: null, students: [], current: null, apps: [] };

  function initOffice(){
    wireSignOut();
    wireSignIn(function(){ window.location.reload(); });
    sb.auth.getSession().then(function(res){
      var session = res.data.session;
      if (!session){ show($("authCard")); return; }
      loadOfficeHome(session.user);
    });
  }

  function loadOfficeHome(user){
    sb.from("profiles").select("*").eq("id", user.id).single()
      .then(function(res){
        if (res.error || !res.data || res.data.role !== "office" || res.data.brand !== brandKey){
          show($("officeOnly"));
          sb.auth.signOut();
          return;
        }
        O.profile = res.data;
        show($("signOutWrap"));
        show($("officeView"));
        $("officeWho").textContent = "Signed in as " + (O.profile.email || "") + " · " + brand.name + " office";
        buildStaticSelects();
        wireOfficeForms();
        refreshStats();
        loadStudents(true);
      });
  }

  function buildStaticSelects(){
    var j = $("jStage");
    j.innerHTML = "";
    JOURNEY.forEach(function(s, i){
      var opt = document.createElement("option");
      opt.value = String(i + 1);
      opt.textContent = "Stage " + (i + 1) + ": " + s.title;
      j.appendChild(opt);
    });
    var a = $("aStage");
    a.innerHTML = "";
    APP_STAGES.forEach(function(name){
      var opt = document.createElement("option");
      opt.value = name;
      opt.textContent = name;
      a.appendChild(opt);
    });
    var d = $("dStatus");
    d.innerHTML = "";
    DOC_STATUSES.forEach(function(name){
      var opt = document.createElement("option");
      opt.value = name;
      opt.textContent = name;
      d.appendChild(opt);
    });
  }

  function studentIds(){
    return O.students.map(function(s){ return s.id; });
  }

  function refreshStats(){
    sb.from("students").select("id", { count: "exact", head: true }).eq("brand", brandKey)
      .then(function(res){ $("statStudents").textContent = String(res.count || 0); });
    var ids = studentIds();
    if (!ids.length){
      $("statApps").textContent = "0";
      $("statTasks").textContent = "0";
      return;
    }
    sb.from("portal_applications").select("id", { count: "exact", head: true }).in("student_id", ids)
      .then(function(res){ $("statApps").textContent = String(res.count || 0); });
    sb.from("tasks").select("id", { count: "exact", head: true }).in("student_id", ids).eq("done", false)
      .then(function(res){ $("statTasks").textContent = String(res.count || 0); });
  }

  function loadStudents(selectFirst){
    sb.from("students").select("*").eq("brand", brandKey)
      .order("created_at", { ascending: true })
      .then(function(res){
        var rows = res.data || [];
        if (!rows.length){ O.students = []; renderPicker(); return; }
        var pids = rows.map(function(r){ return r.profile_id; });
        return sb.from("profiles").select("id, display_name, email").in("id", pids)
          .then(function(pres){
            var byId = {};
            (pres.data || []).forEach(function(p){ byId[p.id] = p; });
            O.students = rows.map(function(r){
              var p = byId[r.profile_id] || {};
              r.display_name = p.display_name || "";
              r.email = p.email || "";
              return r;
            });
            renderPicker();
            if (selectFirst && O.students.length) selectStudent(O.students[0].id);
            refreshStats();
          });
      });
  }

  function renderPicker(){
    var picker = $("studentPicker");
    picker.innerHTML = "";
    if (!O.students.length){
      var opt = document.createElement("option");
      opt.textContent = "No students yet";
      opt.value = "";
      picker.appendChild(opt);
      hide($("manageBody"));
      return;
    }
    O.students.forEach(function(s){
      var opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = (s.display_name || "Student") + " (" + (s.student_code || "") + ")";
      picker.appendChild(opt);
    });
    picker.onchange = function(){ selectStudent(picker.value); };
  }

  function selectStudent(id){
    O.current = null;
    for (var i = 0; i < O.students.length; i++){
      if (O.students[i].id === id) O.current = O.students[i];
    }
    if (!O.current){ hide($("manageBody")); return; }
    $("studentPicker").value = id;
    show($("manageBody"));
    $("jStage").value = String(O.current.journey_stage || 1);
    $("jNote").value = O.current.journey_note || "";
    O.apps = [];
    renderDocAppOptions();
    loadManageApps();
    loadManageTasks();
    loadManageDocs();
    loadManageMessages();
  }

  function flashSaved(el){
    show(el);
    setTimeout(function(){ hide(el); }, 1600);
  }

  /* ----- Create student ----- */
  var WORDS = ["river","maple","sunny","ocean","tiger","panda","cloud","stone",
    "amber","coral","olive","pearl","cedar","lotus","falcon","meadow",
    "harbor","willow","breeze","saffron"];

  function makeOneTimePassword(){
    function pick(){ return WORDS[Math.floor(Math.random() * WORDS.length)]; }
    var digits = String(Math.floor(1000 + Math.random() * 9000));
    return pick() + "-" + pick() + "-" + pick() + "-" + digits;
  }

  function makeStudentCode(){
    var year = String(new Date().getFullYear());
    var num = String(Math.floor(1000 + Math.random() * 9000));
    return brand.prefix + "-" + year + "-" + num;
  }

  function codeIsFree(code, triesLeft){
    return sb.from("students").select("id").eq("student_code", code).maybeSingle()
      .then(function(res){
        if (res.error) throw new Error(res.error.message);
        if (!res.data) return code;
        if (triesLeft <= 1) throw new Error("Could not create a unique student code. Please try again.");
        return codeIsFree(makeStudentCode(), triesLeft - 1);
      });
  }

  function onCreateStudent(ev){
    ev.preventDefault();
    var errBox = $("createError");
    hide(errBox);
    hide($("loginCard"));
    var name = $("cName").value.trim();
    var email = $("cEmail").value.trim().toLowerCase();
    var level = $("cLevel").value.trim();
    var countries = $("cCountries").value.split(",")
      .map(function(s){ return s.trim(); }).filter(function(s){ return s.length; });
    var btn = $("createBtn");
    btn.disabled = true;
    btn.textContent = "Creating...";

    function fail(msg){
      btn.disabled = false;
      btn.textContent = "Create student account";
      errBox.textContent = msg;
      show(errBox);
    }

    var otp = makeOneTimePassword();
    var code = null;
    var newUserId = null;
    var studentRow = null;

    codeIsFree(makeStudentCode(), 5)
      .then(function(found){
        code = found;
        var sb2 = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: { persistSession: false, autoRefreshToken: false }
        });
        return sb2.auth.signUp({ email: email, password: otp });
      })
      .then(function(res){
        if (res.error) throw new Error("Could not create the account: " + res.error.message);
        if (!res.data || !res.data.user || !res.data.user.id){
          throw new Error("The account was not created. The email may already be registered.");
        }
        newUserId = res.data.user.id;
        return sb.from("profiles").insert({
          id: newUserId, brand: brandKey, role: "student",
          display_name: name, email: email, must_change_password: true
        });
      })
      .then(function(res){
        if (res.error) throw new Error("The login was created, but the profile could not be saved: " + res.error.message);
        return sb.from("students").insert({
          profile_id: newUserId, brand: brandKey, student_code: code,
          target_countries: countries, level: level, journey_stage: 1
        }).select().single();
      })
      .then(function(res){
        if (res.error) throw new Error("The profile was saved, but the student record could not be created: " + res.error.message);
        studentRow = res.data;
        var docs = DEFAULT_DOCS.map(function(d){
          return { student_id: studentRow.id, name: d.name, status: d.status };
        });
        return sb.from("documents").insert(docs);
      })
      .then(function(res){
        if (res.error) throw new Error("The student was created, but the document checklist could not be added: " + res.error.message);
        return sb.from("messages").insert({
          student_id: studentRow.id, sender: "office", body: WELCOME_MESSAGE, is_read: false
        });
      })
      .then(function(res){
        if (res.error) throw new Error("The student was created, but the welcome message could not be posted: " + res.error.message);
        btn.disabled = false;
        btn.textContent = "Create student account";
        $("createForm").reset();
        showLoginCard(name, email, code, otp);
        /* Fire and report, never block: the account above is already
           created and good, whatever the email service does. */
        if (brandKey === "applyxplore") sendWelcomeEmail(studentRow.id, otp);
        loadStudents(false);
        refreshStats();
      })
      .catch(function(err){ fail(err.message || "Something went wrong. Please try again."); });
  }

  function showLoginCard(name, email, code, otp){
    $("lcPortal").textContent = brand.portalUrl;
    $("lcCode").textContent = code;
    $("lcUser").textContent = email;
    $("lcPass").textContent = otp;
    $("lcMsg").value =
      "Hello " + name + ", your " + brand.name + " student portal is ready.\n\n" +
      "Portal: " + brand.portalUrl + "\n" +
      "Student code: " + code + "\n" +
      "Username: " + email + "\n" +
      "One-time password: " + otp + "\n\n" +
      "Please sign in and change your password. Inside your portal you can see your application status, your tasks, your documents and messages from our office.";
    show($("loginCard"));
    $("loginCard").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* Asks the send-welcome-email Edge Function to email this student once.
     The student id and new temporary password travel from here; the server
     reads the name, email, code and brand from the database and checks that
     the caller is an office account. The result lands as one plain line on
     the login card. A failure here never undoes the account: the office can
     still copy the ready-to-send message above. */
  function sendWelcomeEmail(studentId, otp){
    var card = $("loginCard");
    var line = $("lcEmailStatus");
    if (!line){
      line = document.createElement("p");
      line.id = "lcEmailStatus";
      line.className = "login-note";
      line.setAttribute("role", "status");
      card.appendChild(line);
    }
    line.textContent = "Sending the welcome email...";
    var body = { student_id: studentId, one_time_password: otp };
    sb.functions.invoke("send-welcome-email", { body: body })
      .then(function(res){
        if (res.error){
          line.textContent = "The account is created, but the welcome email did not go out. " +
            "Please copy the message above and send it to the student yourself.";
          return;
        }
        if (res.data && res.data.already_sent){
          line.textContent = "Welcome email: already sent to this student earlier, so it was not sent again.";
          return;
        }
        if (res.data && res.data.warning){
          line.textContent = "Welcome email: " + res.data.warning;
          return;
        }
        line.textContent = (res.data && res.data.message) ||
          "Welcome email sent.";
      })
      .catch(function(){
        line.textContent = "The account is created, but the welcome email could not be sent. " +
          "Please copy the message above and send it to the student yourself.";
      });
  }

  function wireOfficeForms(){
    $("createForm").addEventListener("submit", onCreateStudent);
    $("lcCopyBtn").addEventListener("click", function(){
      var msg = $("lcMsg");
      msg.select();
      msg.setSelectionRange(0, msg.value.length);
      var btn = $("lcCopyBtn");
      function done(){
        btn.textContent = "Copied";
        setTimeout(function(){ btn.textContent = "Copy login message"; }, 1800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(msg.value).then(done, function(){
          try { document.execCommand("copy"); } catch(e) {}
          done();
        });
      } else {
        try { document.execCommand("copy"); } catch(e) {}
        done();
      }
    });

    $("journeyForm").addEventListener("submit", function(ev){
      ev.preventDefault();
      if (!O.current) return;
      var stage = parseInt($("jStage").value, 10);
      var note = $("jNote").value.trim();
      sb.from("students").update({ journey_stage: stage, journey_note: note || null })
        .eq("id", O.current.id)
        .then(function(res){
          if (res.error) return;
          O.current.journey_stage = stage;
          O.current.journey_note = note || null;
          flashSaved($("journeySaved"));
        });
    });

    $("appAddForm").addEventListener("submit", function(ev){
      ev.preventDefault();
      if (!O.current) return;
      sb.from("portal_applications").insert({
        student_id: O.current.id,
        university: $("aUni").value.trim(),
        program: $("aProg").value.trim(),
        country: $("aCountry").value.trim(),
        stage: $("aStage").value,
        status_text: $("aStatus").value.trim() || null
      }).then(function(res){
        if (res.error) return;
        $("appAddForm").reset();
        loadManageApps();
        refreshStats();
      });
    });

    $("taskAddForm").addEventListener("submit", function(ev){
      ev.preventDefault();
      if (!O.current) return;
      sb.from("tasks").insert({
        student_id: O.current.id,
        title: $("tTitle").value.trim(),
        detail: $("tDetail").value.trim() || null,
        due_date: $("tDue").value || null,
        done: false
      }).then(function(res){
        if (res.error) return;
        $("taskAddForm").reset();
        loadManageTasks();
        refreshStats();
      });
    });

    $("docAddForm").addEventListener("submit", function(ev){
      ev.preventDefault();
      if (!O.current) return;
      var name = $("dName").value.trim();
      if (!name) return;
      var formFile = ($("dFormFile").files && $("dFormFile").files[0]) || null;
      sb.from("documents").insert({
        student_id: O.current.id,
        name: name,
        status: $("dStatus").value,
        application_id: $("dApp").value || null,
        note: $("dNote").value.trim() || null
      }).select().single()
        .then(function(res){
          if (res.error || !res.data) return;
          var doc = res.data;
          function done(){
            $("docAddForm").reset();
            renderDocAppOptions();
            loadManageDocs();
          }
          if (!formFile){ done(); return; }
          var path = "forms/" + O.current.id + "/" + doc.id + "/" + formFile.name;
          sb.storage.from("student-documents").upload(path, formFile, { upsert: true })
            .then(function(upRes){
              if (upRes.error){ done(); return; }
              sb.from("documents").update({ form_path: path, form_name: formFile.name })
                .eq("id", doc.id)
                .then(function(){ done(); });
            });
        });
    });

    $("officeMsgForm").addEventListener("submit", function(ev){
      ev.preventDefault();
      if (!O.current) return;
      var link = $("omLink").value.trim();
      sb.from("messages").insert({
        student_id: O.current.id,
        sender: "office",
        body: $("omText").value.trim(),
        action_url: link || null,
        is_read: false
      }).then(function(res){
        if (res.error) return;
        $("officeMsgForm").reset();
        loadManageMessages();
      });
    });
  }

  function stageOptions(selected){
    var html = "";
    APP_STAGES.forEach(function(name){
      html += '<option value="' + esc(name) + '"' + (name === selected ? " selected" : "") + ">" + esc(name) + "</option>";
    });
    return html;
  }
  function docStatusOptions(selected){
    var html = "";
    DOC_STATUSES.forEach(function(name){
      html += '<option value="' + esc(name) + '"' + (name === selected ? " selected" : "") + ">" + esc(name) + "</option>";
    });
    return html;
  }

  function renderDocAppOptions(){
    var sel = $("dApp");
    if (!sel) return;
    var prev = sel.value;
    sel.innerHTML = "";
    var opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "For all applications";
    sel.appendChild(opt);
    (O.apps || []).forEach(function(a){
      var o = document.createElement("option");
      o.value = a.id;
      o.textContent = a.university;
      sel.appendChild(o);
    });
    sel.value = prev || "";
  }

  function loadManageApps(){
    if (!O.current) return;
    sb.from("portal_applications").select("*").eq("student_id", O.current.id)
      .order("created_at", { ascending: true })
      .then(function(res){
        var host = $("appManageList");
        host.innerHTML = "";
        var rows = res.data || [];
        O.apps = rows;
        renderDocAppOptions();
        loadManageDocs();
        if (!rows.length){
          host.innerHTML = '<p class="empty" style="margin-top:12px">No applications yet for this student.</p>';
          return;
        }
        rows.forEach(function(a){
          var row = document.createElement("div");
          row.className = "mrow";
          row.innerHTML =
            '<div class="mtitle">' + esc(a.university) + "</div>" +
            '<div class="msub">' + esc(a.program) + " · " + esc(a.country) + "</div>" +
            '<div class="mgrid">' +
              '<div class="field" style="margin:0"><label>Stage</label><select class="ma-stage">' + stageOptions(a.stage) + "</select></div>" +
              '<div class="field" style="margin:0"><label>Status text</label><input type="text" class="ma-status" value="' + esc(a.status_text || "") + '"></div>' +
            "</div>" +
            '<div class="mbtns"><button type="button" class="btn small ma-save">Save</button>' +
            '<button type="button" class="btn small danger ma-del">Delete</button></div>';
          row.querySelector(".ma-save").addEventListener("click", function(){
            sb.from("portal_applications").update({
              stage: row.querySelector(".ma-stage").value,
              status_text: row.querySelector(".ma-status").value.trim() || null
            }).eq("id", a.id).then(function(r){
              if (!r.error){ loadManageApps(); }
            });
          });
          row.querySelector(".ma-del").addEventListener("click", function(){
            if (!window.confirm("Delete this application?")) return;
            sb.from("portal_applications").delete().eq("id", a.id).then(function(){
              loadManageApps(); refreshStats();
            });
          });
          host.appendChild(row);
        });
      });
  }

  function loadManageTasks(){
    if (!O.current) return;
    sb.from("tasks").select("*").eq("student_id", O.current.id)
      .order("created_at", { ascending: true })
      .then(function(res){
        var host = $("taskManageList");
        host.innerHTML = "";
        var rows = res.data || [];
        if (!rows.length){
          host.innerHTML = '<p class="empty" style="margin-top:12px">No tasks yet for this student.</p>';
          return;
        }
        rows.forEach(function(t){
          var row = document.createElement("div");
          row.className = "mrow";
          row.innerHTML =
            '<div class="mtitle">' + esc(t.title) + "</div>" +
            '<div class="msub">' + esc(t.detail || "") + (t.due_date ? " · " + esc(fmtDue(t.due_date)) : "") + "</div>" +
            '<label class="inline-check"><input type="checkbox" class="mt-done"' + (t.done ? " checked" : "") + "> Done</label>" +
            '<div class="mbtns"><button type="button" class="btn small danger mt-del">Delete</button></div>';
          row.querySelector(".mt-done").addEventListener("change", function(ev){
            sb.from("tasks").update({ done: ev.target.checked }).eq("id", t.id)
              .then(function(){ refreshStats(); });
          });
          row.querySelector(".mt-del").addEventListener("click", function(){
            if (!window.confirm("Delete this task?")) return;
            sb.from("tasks").delete().eq("id", t.id).then(function(){
              loadManageTasks(); refreshStats();
            });
          });
          host.appendChild(row);
        });
      });
  }

  function loadManageDocs(){
    if (!O.current) return;
    sb.from("documents").select("*").eq("student_id", O.current.id)
      .order("created_at", { ascending: true })
      .then(function(res){
        var host = $("docManageList");
        host.innerHTML = "";
        var rows = res.data || [];
        if (!rows.length){
          host.innerHTML = '<p class="empty" style="margin-top:12px">No documents yet for this student.</p>';
          return;
        }
        rows.forEach(function(d){
          var appName = "For all applications";
          if (d.application_id){
            var match = (O.apps || []).filter(function(a){ return a.id === d.application_id; })[0];
            if (match) appName = match.university;
          }
          var row = document.createElement("div");
          row.className = "mrow";
          var html =
            '<div class="mtitle">' + esc(d.name) + "</div>" +
            '<div class="msub">' + esc(appName) + "</div>";
          if (d.note) html += '<div class="msub">' + esc(d.note) + "</div>";
          if (d.form_path){
            html += '<div class="msub">Form: ' + esc(d.form_name || "file") +
              ' <a href="#" class="md-formdl">Download</a></div>';
          }
          if (d.file_path){
            html += '<div class="msub">Student sent: ' + esc(d.file_name || "file") +
              ' <a href="#" class="md-filedl">Download</a></div>';
          }
          html +=
            '<div class="mgrid" style="margin-top:8px">' +
              '<div class="field" style="margin:0"><label>Status</label><select class="md-status">' + docStatusOptions(d.status) + "</select></div>" +
            "</div>" +
            '<div class="mbtns"><button type="button" class="btn small danger md-del">Delete</button></div>';
          row.innerHTML = html;
          var fdl = row.querySelector(".md-formdl");
          if (fdl) wireDownload(fdl, d.form_path);
          var sdl = row.querySelector(".md-filedl");
          if (sdl) wireDownload(sdl, d.file_path);
          row.querySelector(".md-status").addEventListener("change", function(ev){
            sb.from("documents").update({ status: ev.target.value }).eq("id", d.id)
              .then(function(){ loadManageDocs(); });
          });
          row.querySelector(".md-del").addEventListener("click", function(){
            if (!window.confirm("Delete this document row?")) return;
            sb.from("documents").delete().eq("id", d.id).then(function(){ loadManageDocs(); });
          });
          host.appendChild(row);
        });
      });
  }

  function loadManageMessages(){
    if (!O.current) return;
    sb.from("messages").select("*").eq("student_id", O.current.id)
      .order("created_at", { ascending: true })
      .then(function(res){
        var host = $("officeMsgList");
        host.innerHTML = "";
        var rows = res.data || [];
        if (!rows.length){
          host.innerHTML = '<p class="empty">No messages yet with this student.</p>';
          return;
        }
        rows.forEach(function(m){
          var fromOffice = m.sender === "office";
          var d = document.createElement("div");
          d.className = "msg" + (fromOffice ? "" : " mine");
          var from = fromOffice ? brand.office : (O.current.display_name || "Student");
          d.innerHTML = '<div class="mh"><span class="from">' + esc(from) + '</span>' +
            '<span class="when">' + esc(fmtWhen(m.created_at)) + "</span></div>" +
            "<p>" + esc(m.body) + "</p>" +
            (m.action_url ? '<a class="actlink" href="' + esc(m.action_url) + '" target="_blank" rel="noopener">Open the link</a>' : "");
          host.appendChild(d);
        });
      });
  }

  /* ---------- Boot ---------- */
  if (page === "office") initOffice();
  else initStudent();
})();
