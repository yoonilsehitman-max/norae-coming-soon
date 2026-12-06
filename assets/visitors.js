(function () {
  var NS = "norae.ai";
  var ABACUS = "https://abacus.jasoncameron.dev";
  var STORE = "norae-visit-v1";
  var CONTINENTS = [
    "asia",
    "europe",
    "north-america",
    "south-america",
    "africa",
    "oceania"
  ];
  var I18N_KEY = {
    asia: "continentAsia",
    europe: "continentEurope",
    "north-america": "continentNorthAmerica",
    "south-america": "continentSouthAmerica",
    africa: "continentAfrica",
    oceania: "continentOceania"
  };
  var LOCALES = { ko: "ko", en: "en", ja: "ja", zh: "zh-Hans", es: "es" };
  var NUM_LOCALES = { ko: "ko-KR", en: "en-US", ja: "ja-JP", zh: "zh-CN", es: "es-ES" };

  // ISO 3166-1 alpha-2 → continent, aligned with the map (RU/TR in Asia).
  var CC_TO_CONTINENT = (function () {
    var groups = {
      africa: "AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW",
      asia: "AE AF AM AZ BD BH BN BT CC CN CX CY GE HK ID IL IN IO IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE",
      europe: "AD AL AT AX BA BE BG BY CH CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM UA VA XK",
      "north-america": "AG AI AW BB BL BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MF MQ MS MX NI PA PM PR SV SX TC TT US VC VG VI",
      "south-america": "AR BO BR CL CO EC FK GF GS GY PE PY SR UY VE",
      oceania: "AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV UM VU WF WS"
    };
    var map = Object.create(null);
    Object.keys(groups).forEach(function (cont) {
      groups[cont].split(" ").forEach(function (cc) { map[cc] = cont; });
    });
    return map;
  })();

  var state = {
    today: null,
    total: null,
    country: null,
    continents: {},
    continentsOk: false
  };

  function kstDate() {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
    } catch (e) {
      var now = new Date();
      var utc = now.getTime() + now.getTimezoneOffset() * 60000;
      var kst = new Date(utc + 9 * 3600000);
      var m = String(kst.getMonth() + 1);
      var d = String(kst.getDate());
      if (m.length < 2) m = "0" + m;
      if (d.length < 2) d = "0" + d;
      return kst.getFullYear() + "-" + m + "-" + d;
    }
  }

  function currentLang() {
    return document.documentElement.getAttribute("data-lang") || "ko";
  }

  function t(key) {
    var dict = window.NORAE_I18N && (window.NORAE_I18N[currentLang()] || window.NORAE_I18N.ko);
    return (dict && dict[key]) || "";
  }

  function formatNum(n) {
    try {
      return Number(n).toLocaleString(NUM_LOCALES[currentLang()] || "en-US");
    } catch (e) {
      return String(n);
    }
  }

  function flagEmoji(cc) {
    if (!/^[A-Z]{2}$/.test(cc)) return "";
    return String.fromCodePoint(
      127397 + cc.charCodeAt(0),
      127397 + cc.charCodeAt(1)
    );
  }

  function countryName(cc) {
    try {
      var dn = new Intl.DisplayNames([LOCALES[currentLang()] || "en"], { type: "region" });
      return dn.of(cc) || cc;
    } catch (e) {
      return cc;
    }
  }

  function localPreview() {
    var host = location.hostname;
    return location.protocol === "file:" || host === "localhost" || host === "127.0.0.1";
  }

  function readStore() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE) || "null");
      if (s && s.date === kstDate()) return s;
    } catch (e) {}
    return { date: kstDate(), total: false, today: false, continent: null };
  }

  function writeStore(s) {
    try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) {}
  }

  function fetchJson(url, ms) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, ms || 5000);
    return fetch(url, { signal: ctrl.signal, cache: "no-store" })
      .then(function (res) {
        if (res.status === 404) return { value: 0 };
        if (!res.ok) throw new Error("status " + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data || typeof data.value !== "number" || !isFinite(data.value)) {
          throw new Error("bad payload");
        }
        return data.value;
      })
      .finally(function () { clearTimeout(timer); });
  }

  function abacusGet(key) {
    return fetchJson(ABACUS + "/get/" + encodeURIComponent(NS) + "/" + encodeURIComponent(key));
  }

  function abacusHit(key) {
    return fetchJson(ABACUS + "/hit/" + encodeURIComponent(NS) + "/" + encodeURIComponent(key));
  }

  function todayKey() {
    return "visits-" + kstDate();
  }

  function continentKey(id) {
    return "continent-" + id;
  }

  function fetchWithTimeout(url, ms) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, ms || 4000);
    return fetch(url, { signal: ctrl.signal, cache: "no-store" })
      .finally(function () { clearTimeout(timer); });
  }

  function fetchCountry() {
    return fetchWithTimeout("https://api.country.is/", 4000)
      .then(function (res) {
        if (!res.ok) throw new Error("country.is " + res.status);
        return res.json();
      })
      .then(function (data) {
        var cc = data && data.country;
        if (cc && /^[A-Z]{2}$/i.test(cc)) return cc.toUpperCase();
        throw new Error("no country");
      })
      .catch(function () {
        return fetchWithTimeout("https://ipapi.co/json/", 4000)
          .then(function (res) {
            if (!res.ok) throw new Error("ipapi " + res.status);
            return res.json();
          })
          .then(function (data) {
            var cc = data && (data.country_code || data.country);
            if (cc && /^[A-Z]{2}$/i.test(cc)) return cc.toUpperCase();
            throw new Error("no country");
          });
      });
  }

  function settle(promise) {
    return promise.then(
      function (v) { return { ok: true, value: v }; },
      function () { return { ok: false, value: null }; }
    );
  }

  function appendItem(parent, first, build) {
    if (!first.value) parent.appendChild(document.createTextNode(" · "));
    first.value = false;
    var span = document.createElement("span");
    span.className = "visitors-item";
    build(span);
    parent.appendChild(span);
  }

  function renderBar() {
    var bar = document.getElementById("visitors-bar");
    var stats = document.getElementById("visitors-stats");
    var root = document.getElementById("visitors");
    if (!bar || !stats || !root) return;

    var hasToday = state.today != null;
    var hasTotal = state.total != null;
    var hasCountry = !!state.country;
    if (!hasToday && !hasTotal && !hasCountry) {
      bar.hidden = true;
      root.hidden = true;
      document.documentElement.classList.remove("has-visitors-bar");
      stats.textContent = "";
      return;
    }

    stats.textContent = "";
    var first = { value: true };
    var spoken = [];

    if (hasToday) {
      spoken.push(t("visitorsToday") + " " + formatNum(state.today));
      appendItem(stats, first, function (span) {
        span.appendChild(document.createTextNode(t("visitorsToday")));
        var strong = document.createElement("strong");
        strong.textContent = formatNum(state.today);
        span.appendChild(strong);
      });
    }
    if (hasTotal) {
      spoken.push(t("visitorsTotal") + " " + formatNum(state.total));
      appendItem(stats, first, function (span) {
        span.appendChild(document.createTextNode(t("visitorsTotal")));
        var strong = document.createElement("strong");
        strong.textContent = formatNum(state.total);
        span.appendChild(strong);
      });
    }
    if (hasCountry) {
      var flag = flagEmoji(state.country);
      var name = countryName(state.country);
      spoken.push(t("visitorsCountry") + " " + (flag ? flag + " " : "") + name);
      appendItem(stats, first, function (span) {
        span.appendChild(document.createTextNode(t("visitorsCountry") + " "));
        if (flag) {
          var fl = document.createElement("span");
          fl.className = "visitors-flag";
          fl.setAttribute("aria-hidden", "true");
          fl.textContent = flag;
          span.appendChild(fl);
          span.appendChild(document.createTextNode(" "));
        }
        span.appendChild(document.createTextNode(name));
      });
    }

    var aria = t("visitorsAria");
    if (aria) root.setAttribute("aria-label", aria);
    bar.setAttribute("aria-label", spoken.join(" · "));
    bar.hidden = false;
    root.hidden = false;
    document.documentElement.classList.add("has-visitors-bar");
  }

  function fillFor(count, max) {
    var tval = max > 0 ? Math.max(0, Math.min(1, count / max)) : 0;
    var a = 0.13 + tval * 0.5;
    var r = Math.round(226 + (168 - 226) * tval * 0.4);
    var g = Math.round(195 + (155 - 195) * tval * 0.4);
    var b = Math.round(122 + (255 - 122) * tval * 0.35);
    return "rgba(" + r + "," + g + "," + b + "," + a + ")";
  }

  function renderMap() {
    var wrap = document.getElementById("visitors-map-wrap");
    if (!wrap) return;
    if (!state.continentsOk) {
      wrap.hidden = true;
      return;
    }

    var max = 0;
    CONTINENTS.forEach(function (id) {
      var n = state.continents[id];
      if (typeof n === "number" && n > max) max = n;
    });

    var any = false;
    CONTINENTS.forEach(function (id) {
      var group = document.querySelector('.continent[data-continent="' + id + '"]');
      var legendItem = document.querySelector('.visitors-legend li[data-continent="' + id + '"]');
      var n = state.continents[id];
      var ok = typeof n === "number";
      if (ok) any = true;

      if (group) {
        var paths = group.querySelectorAll("path");
        var fill = ok ? fillFor(n, max) : "rgba(226, 195, 122, 0.10)";
        for (var i = 0; i < paths.length; i++) paths[i].style.fill = fill;
        var countEl = group.querySelector(".continent-count");
        if (countEl) {
          if (ok) {
            countEl.textContent = formatNum(n);
            countEl.style.display = "";
          } else {
            countEl.textContent = "";
            countEl.style.display = "none";
          }
        }
      }

      if (legendItem) {
        if (ok) {
          legendItem.hidden = false;
          var strong = legendItem.querySelector("strong");
          if (strong) strong.textContent = formatNum(n);
          var swatch = legendItem.querySelector(".swatch");
          if (swatch) swatch.style.background = fillFor(n, max);
        } else {
          legendItem.hidden = true;
        }
      }
    });

    wrap.hidden = !any;
  }

  function render() {
    renderBar();
    renderMap();
  }

  function loadCounts() {
    var store = localPreview() ? { date: kstDate(), total: true, today: true, continent: true } : readStore();
    // On local/file preview, only read — never increment production counters.
    var skipHit = localPreview();

    var tasks = [];

    tasks.push(settle((!skipHit && !store.total) ? abacusHit("visits-total") : abacusGet("visits-total")).then(function (r) {
      if (r.ok) {
        state.total = r.value;
        if (!skipHit && !store.total) {
          store.total = true;
          writeStore(store);
        }
      }
    }));

    tasks.push(settle((!skipHit && !store.today) ? abacusHit(todayKey()) : abacusGet(todayKey())).then(function (r) {
      if (r.ok) {
        state.today = r.value;
        if (!skipHit && !store.today) {
          store.today = true;
          writeStore(store);
        }
      }
    }));

    var countryP = settle(fetchCountry()).then(function (r) {
      if (r.ok) state.country = r.value;
      return r;
    });

    var continentP = countryP.then(function (r) {
      var target = (r.ok && CC_TO_CONTINENT[r.value]) || null;
      var reads = CONTINENTS.map(function (id) {
        var shouldHit = !skipHit && !store.continent && target === id;
        return settle(shouldHit ? abacusHit(continentKey(id)) : abacusGet(continentKey(id)))
          .then(function (cr) {
            return { id: id, ok: cr.ok, value: cr.value, hit: shouldHit };
          });
      });
      return Promise.all(reads).then(function (rows) {
        var got = 0;
        rows.forEach(function (row) {
          if (row.ok) {
            state.continents[row.id] = row.value;
            got += 1;
            if (row.hit) {
              store.continent = row.id;
              writeStore(store);
            }
          }
        });
        state.continentsOk = got > 0;
        if (!skipHit && !store.continent && target && got === 0) {
          // leave store.continent empty so a later visit can retry the hit
        } else if (!skipHit && !store.continent && !target && r.ok) {
          // Known visit but unmapped country: do not retry forever.
          store.continent = "none";
          writeStore(store);
        }
      });
    });

    tasks.push(continentP);

    return Promise.all(tasks).then(function () { render(); });
  }

  function ready() {
    var root = document.getElementById("visitors");
    if (root) {
      var aria = t("visitorsAria");
      if (aria) root.setAttribute("aria-label", aria);
    }
    document.addEventListener("norae:lang", render);
    loadCounts().catch(function () { render(); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ready);
  } else {
    ready();
  }
})();
