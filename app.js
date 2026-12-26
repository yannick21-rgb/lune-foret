/* Digitixx — renders the whole page from window.I18N.
   One source of truth; switching language re-renders every section at once. */
(function () {
  const ORDER = ["moon-mountain","violet-nebula","wet-forest","wild-life","wedding-dress","flowers","calm-wall-collection"];
  const LABELS = { en: "English", fr: "Français", es: "Español", pt: "Português", it: "Italiano" };
  const ROOMS = ["salon", "chambre", "cuisine"];
  const ROOM_IMAGES = {
    salon: "mockups/rooms/salon.jpg",
    chambre: "mockups/rooms/chambre.jpg",
    cuisine: "mockups/rooms/cuisine.jpg",
  };
  // Coins réels du cadre / de la toile dans chaque photo 1200x1500,
  // ordre [haut-gauche, haut-droit, bas-droit, bas-gauche].
  const ROOM_ART = {
    salon: {
      quad: [[389.4, 157.8], [838.8, 154.8], [838.8, 768.6], [388.8, 768.6]],
      fit: "contain",
      margin: 0.97,
    },
    chambre: {
      quad: [[373.6, 88.9], [978.5, 94.9], [968.2, 941.5], [383.5, 949.1]],
      fit: "contain",
      margin: 0.97,
    },
    cuisine: {
      quad: [[67.5, 228.8], [707.2, 322.5], [705, 979.5], [63, 1041]],
      fit: "cover",
      margin: 1,
    },
  };
  const STAGE_W = 1200;
  const STAGE_H = 1500;
  const ART_BASE_W = 240;
  const ART_BASE_H = 300;
  const viewerState = { room: "salon", collection: "moon-mountain", print: 0 };
  let roomsPreloaded = false;
  let projectionResizeBound = false;

  function text(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function setMeta(selector, value) {
    const el = document.querySelector(selector);
    if (el) el.setAttribute("content", value);
  }

  function card(key, t, lang) {
    const p = t.products[key];
    const slug = key === "calm-wall-collection" ? "calm-wall" : key;
    const images = p.alts
      .map((alt, i) => '<figure class="print"><img src="images/' + key + "/" + String(i + 1).padStart(2, "0") + '.jpg" alt="' + alt + '" loading="lazy" decoding="async"><figcaption>' + alt + "</figcaption></figure>")
      .join("");

    if (key === "calm-wall-collection") {
      const shots = [
        ["moon-mountain", p.alts[0]],
        ["violet-nebula", p.alts[1]],
        ["wet-forest", p.alts[2]],
      ];
      const images = shots
        .map(function (shot) {
          return '<figure class="print"><img src="images/' + shot[0] + "/01.jpg\" alt='" + shot[1] + "' loading=\"lazy\" decoding=\"async\"><figcaption>" + shot[1] + "</figcaption></figure>";
        })
        .join("");
      return (
        '<article class="bundle">' +
          '<div class="bundle-images">' + images + "</div>" +
          '<div class="bundle-body">' +
            '<p class="eyebrow">' + p.badge + "</p>" +
            '<h3><a href="/' + lang + '/collections/' + slug + '/">' + p.name + '</a></h3>' +
            "<p>" + p.description + "</p>" +
            '<div class="price"><strong>' + p.price.eur + "</strong><span>" + p.save + "</span></div>" +
            '<button class="button" type="button" onclick="buy(\'' + key + '\')">' + p.buyBundle + "</button>" +
          "</div>" +
        "</article>"
      );
    }

    return (
      '<article class="product">' +
        '<div class="product-images">' + images + "</div>" +
        '<div class="product-body">' +
          '<h3><a href="/' + lang + '/collections/' + slug + '/">' + p.name + '</a></h3>' +
          "<p>" + p.description + "</p>" +
          '<div class="price"><strong>' + p.price.eur + "</strong><span>" + p.count + "</span></div>" +
          '<button class="button" type="button" onclick="buy(\'' + key + '\')">' + p.buy + "</button>" +
        "</div>" +
      "</article>"
    );
  }

  function preloadRooms() {
    if (roomsPreloaded) return;
    roomsPreloaded = true;
    ROOMS.forEach(function (room) {
      const img = new Image();
      img.src = ROOM_IMAGES[room];
    });
  }

  function dist(a, b) {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  }

  function homography(from, to) {
    const A = [];
    const b = [];
    for (let i = 0; i < 4; i++) {
      const x = from[i][0];
      const y = from[i][1];
      const X = to[i][0];
      const Y = to[i][1];
      A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]);
      b.push(X);
      A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]);
      b.push(Y);
    }
    const n = 8;
    for (let col = 0; col < n; col++) {
      let piv = col;
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
      }
      if (Math.abs(A[piv][col]) < 1e-12) return null;
      if (piv !== col) {
        let tmp = A[col];
        A[col] = A[piv];
        A[piv] = tmp;
        tmp = b[col];
        b[col] = b[piv];
        b[piv] = tmp;
      }
      const d = A[col][col];
      for (let c = col; c < n; c++) A[col][c] /= d;
      b[col] /= d;
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const f = A[r][col];
        if (!f) continue;
        for (let c = col; c < n; c++) A[r][c] -= f * A[col][c];
        b[r] -= f * b[col];
      }
    }
    return [
      [b[0], b[1], b[2]],
      [b[3], b[4], b[5]],
      [b[6], b[7], 1],
    ];
  }

  function projectPoint(H, p) {
    const x = p[0];
    const y = p[1];
    const w = H[2][0] * x + H[2][1] * y + H[2][2];
    return [
      (H[0][0] * x + H[0][1] * y + H[0][2]) / w,
      (H[1][0] * x + H[1][1] * y + H[1][2]) / w,
    ];
  }

  // Quad de l'impression 4:5 dans le repère de la photo (1200x1500).
  function getPrintQuad(spec) {
    const q = spec.quad;
    if (spec.fit === "cover") return q;
    const W = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2;
    const H = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2;
    const plane = homography([[0, 0], [W, 0], [W, H], [0, H]], q);
    if (!plane) return q;
    const margin = spec.margin || 0.97;
    let iw = margin * W;
    let ih = iw * 5 / 4;
    if (ih > margin * H) {
      ih = margin * H;
      iw = ih * 4 / 5;
    }
    const xp = (W - iw) / 2;
    const yp = (H - ih) / 2;
    return [[xp, yp], [xp + iw, yp], [xp + iw, yp + ih], [xp, yp + ih]]
      .map(function (p) { return projectPoint(plane, p); });
  }

  function applyProjection() {
    const stage = document.getElementById("roomStage");
    const el = document.getElementById("artProjection");
    const spec = ROOM_ART[viewerState.room];
    if (!stage || !el || !spec) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const sx = rect.width / STAGE_W;
    const sy = rect.height / STAGE_H;
    const printQuad = getPrintQuad(spec).map(function (p) {
      return [p[0] * sx, p[1] * sy];
    });
    const H = homography(
      [[0, 0], [ART_BASE_W, 0], [ART_BASE_W, ART_BASE_H], [0, ART_BASE_H]],
      printQuad
    );
    if (!H) return;
    // matrix3d est en ordre colonne : x' = h00*x + h01*y + h02, etc.
    const m = [
      H[0][0], H[1][0], 0, H[2][0],
      H[0][1], H[1][1], 0, H[2][1],
      0, 0, 1, 0,
      H[0][2], H[1][2], 0, H[2][2],
    ];
    el.style.transform = "matrix3d(" + m.map(function (v) { return Number(v.toFixed(8)); }).join(",") + ")";
  }

  function bindProjectionResize() {
    if (projectionResizeBound) return;
    const stage = document.getElementById("roomStage");
    if (!stage) return;
    projectionResizeBound = true;
    if (window.ResizeObserver) {
      new ResizeObserver(applyProjection).observe(stage);
    } else {
      window.addEventListener("resize", applyProjection);
    }
  }

  function updateRoomViewer(t) {
    const product = t.products[viewerState.collection];
    if (!product) return;

    const roomPhoto = document.getElementById("roomPhoto");
    const roomStage = document.getElementById("roomStage");
    const artPrint = document.getElementById("artPrint");
    const roomName = t.hero.rooms[viewerState.room];

    if (roomPhoto) {
      roomPhoto.src = ROOM_IMAGES[viewerState.room];
      roomPhoto.alt = t.hero.roomAlt.replace("{room}", roomName.toLocaleLowerCase());
    }
    if (roomStage) roomStage.dataset.room = viewerState.room;
    if (artPrint) {
      artPrint.src = "images/" + viewerState.collection + "/" + String(viewerState.print + 1).padStart(2, "0") + ".jpg";
      artPrint.alt = product.alts[viewerState.print];
    }

    document.querySelectorAll("#roomTabs .room-tab").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.dataset.room === viewerState.room ? "true" : "false");
    });
    document.querySelectorAll("#artThumbs .art-thumb").forEach(function (btn) {
      btn.setAttribute("aria-pressed", Number(btn.dataset.index) === viewerState.print ? "true" : "false");
    });
    applyProjection();
  }

  function renderRoomViewer(t) {
    const tabs = document.getElementById("roomTabs");
    const select = document.getElementById("artCollection");
    const thumbs = document.getElementById("artThumbs");
    if (!tabs || !select || !thumbs) return;

    const collections = ORDER.filter(function (key) {
      return key !== "calm-wall-collection" && t.products[key];
    });
    if (collections.indexOf(viewerState.collection) === -1) viewerState.collection = collections[0];
    const product = t.products[viewerState.collection];
    if (viewerState.print >= product.alts.length) viewerState.print = 0;

    tabs.setAttribute("aria-label", t.hero.roomsLabel);
    tabs.innerHTML = ROOMS.map(function (room) {
      return (
        '<button class="room-tab" type="button" data-room="' + room + '" aria-pressed="' +
        (room === viewerState.room ? "true" : "false") + '">' + t.hero.rooms[room] + "</button>"
      );
    }).join("");
    tabs.querySelectorAll(".room-tab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        viewerState.room = btn.dataset.room;
        updateRoomViewer(t);
      });
    });

    text("artCollectionLabel", t.hero.collectionLabel);
    select.innerHTML = collections.map(function (key) {
      return '<option value="' + key + '"' + (key === viewerState.collection ? " selected" : "") + ">" + t.products[key].name + "</option>";
    }).join("");
    select.onchange = function () {
      viewerState.collection = select.value;
      viewerState.print = 0;
      renderRoomViewer(t);
    };

    thumbs.setAttribute("aria-label", t.hero.artLabel);
    thumbs.dataset.count = String(product.alts.length);
    thumbs.innerHTML = product.alts.map(function (alt, i) {
      return (
        '<button class="art-thumb" type="button" data-index="' + i + '" aria-pressed="' +
        (i === viewerState.print ? "true" : "false") + '" title="' + alt + '">' +
          '<img src="images/' + viewerState.collection + "/" + String(i + 1).padStart(2, "0") + '.jpg" alt="' + alt + '" decoding="async">' +
        "</button>"
      );
    }).join("");
    thumbs.querySelectorAll(".art-thumb").forEach(function (btn) {
      btn.addEventListener("click", function () {
        viewerState.print = Number(btn.dataset.index);
        updateRoomViewer(t);
      });
    });

    text("heroImageNote", t.hero.imageNote);
    bindProjectionResize();
    updateRoomViewer(t);
    preloadRooms();
  }

  function render(lang) {
    const t = window.I18N[lang];
    if (!t) return;

    document.documentElement.lang = lang;
    document.title = t.meta.title;
    setMeta('meta[name="description"]', t.meta.description);
    setMeta('meta[property="og:title"]', t.meta.ogTitle);
    setMeta('meta[property="og:description"]', t.meta.ogDescription);

    text("banner", t.banner);
    text("brandTagline", t.brandTagline);
    text("navCollections", t.nav.collections);
    text("navSizes", t.nav.sizes);
    text("navHow", t.nav.how);

    text("heroEyebrow", t.hero.eyebrow);
    text("heroTitle", t.hero.title);
    text("heroLead", t.hero.lead);
    text("heroShop", t.hero.shop);
    text("heroSizes", t.hero.sizes);
    text("heroNote", t.hero.note);
    renderRoomViewer(t);

    text("collectionsEyebrow", t.collections.eyebrow);
    text("collectionsTitle", t.collections.title);
    text("collectionsIntro", t.collections.intro);
    document.getElementById("products").innerHTML = ORDER.map(function (key) {
      return card(key, t, lang);
    }).join("");

    text("sizesEyebrow", t.sizes.eyebrow);
    text("sizesTitle", t.sizes.title);
    text("sizesIntro", t.sizes.intro);
    text("sizesThSize", t.sizes.th.size);
    text("sizesThUse", t.sizes.th.use);
    text("sizesThAspect", t.sizes.th.aspect);
    document.getElementById("sizesBody").innerHTML = t.sizes.rows
      .map(function (r) {
        return "<tr><td>" + r[0] + "</td><td>" + r[1] + "</td><td>" + r[2] + "</td></tr>";
      })
      .join("");
    text("sizesNote", t.sizes.note);

    text("howEyebrow", t.how.eyebrow);
    text("howTitle", t.how.title);
    text("howIntro", t.how.intro);
    document.getElementById("steps").innerHTML = t.how.steps
      .map(function (s, i) {
        return (
          '<div class="step"><div class="num">0' + (i + 1) + "</div><h3>" + s.title + "</h3><p>" + s.text + "</p></div>"
        );
      })
      .join("");
    text("noteTitle", t.how.noteTitle);
    text("noteText", t.how.note);

    text("footerTagline", t.footer.tagline);
    text("footerCollections", t.footer.collections);
    text("footerSizes", t.footer.sizes);
    text("footerLicense", t.footer.license);
    text("footerContact", t.footer.contact);

    const select = document.getElementById("langSelect");
    if (select) select.value = lang;
  }

  function buildSwitcher() {
    const box = document.getElementById("langSwitch");
    if (!box) return;
    box.innerHTML = '<select id="langSelect" aria-label="Language">' +
      Object.keys(LABELS)
        .map(function (lang) {
          return '<option value="' + lang + '">' + LABELS[lang] + "</option>";
        })
        .join("") +
      "</select>";
    box.querySelector("select").addEventListener("change", function (e) {
      setLang(e.target.value, true);
    });
  }

  function setLang(lang, updateUrl) {
    if (!window.I18N[lang]) lang = "en";
    render(lang);
    try {
      localStorage.setItem("digitixx-lang", lang);
    } catch (e) {
      /* private mode: ignore */
    }
    if (updateUrl) {
      const url = new URL(window.location.href);
      url.searchParams.set("lang", lang);
      window.history.replaceState(null, "", url);
    }
  }

  function init() {
    buildSwitcher();
    const params = new URLSearchParams(window.location.search);
    let lang = params.get("lang");
    if (!lang) {
      try {
        lang = localStorage.getItem("digitixx-lang");
      } catch (e) {
        lang = null;
      }
    }
    if (!lang) {
      const nav = (navigator.language || "en").slice(0, 2).toLowerCase();
      lang = nav === "pt" || nav === "es" || nav === "it" || nav === "fr" ? nav : "en";
    }
    setLang(lang, params.has("lang"));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();