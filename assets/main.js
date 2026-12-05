(function () {
  var canvas = document.getElementById("wave");
  if (!canvas) return;
  var ctx = canvas.getContext("2d");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var raf = 0;
  var running = true;

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw(ts) {
    var w = canvas.clientWidth;
    var h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    var t = (ts || 0) * 0.001;
    if (reduce) t = 0.8;
    var mid = h * 0.62;
    var layers = [
      { amp: h * 0.16, freq: 0.0065, speed: 1.1, color: "rgba(226,195,122,0.55)", width: 1.6 },
      { amp: h * 0.11, freq: 0.01, speed: -0.8, color: "rgba(168,155,255,0.45)", width: 1.3 },
      { amp: h * 0.07, freq: 0.018, speed: 1.6, color: "rgba(244,239,230,0.22)", width: 1 }
    ];
    layers.forEach(function (layer, i) {
      ctx.beginPath();
      for (var x = 0; x <= w; x += 3) {
        var y = mid
          + Math.sin(x * layer.freq + t * layer.speed + i) * layer.amp
          + Math.sin(x * layer.freq * 0.45 + t * 0.7) * layer.amp * 0.35;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = layer.color;
      ctx.lineWidth = layer.width;
      ctx.shadowColor = layer.color;
      ctx.shadowBlur = 12;
      ctx.stroke();
    });
    if (!reduce && running) raf = requestAnimationFrame(draw);
  }

  resize();
  draw(0);
  if (!reduce) raf = requestAnimationFrame(draw);

  window.addEventListener("resize", function () {
    resize();
    if (reduce) draw(0);
  });

  document.addEventListener("visibilitychange", function () {
    if (reduce) return;
    if (document.hidden) {
      running = false;
      cancelAnimationFrame(raf);
    } else {
      running = true;
      raf = requestAnimationFrame(draw);
    }
  });
})();

(function () {
  var TRACKS = [
    {
      title: "고백송 ver 2.1.7",
      lyric: "BassAce",
      compose: "BassAce",
      arrange: "BassAce",
      vocal: "BassAce",
      mp3: "assets/bgm-1.mp3",
      m4a: "assets/bgm-1.m4a"
    },
    {
      title: "횡단보도에서",
      lyric: "BassAce",
      compose: "BassAce",
      arrange: "BassAce",
      vocal: "BassAce",
      mp3: "assets/bgm-2.mp3",
      m4a: "assets/bgm-2.m4a"
    },
    {
      title: "Persona",
      lyric: "임유주",
      compose: "BassAce",
      arrange: "BassAce",
      vocal: "BassAce",
      mp3: "assets/bgm-3.mp3",
      m4a: "assets/bgm-3.m4a"
    },
    {
      title: "밀린 일기",
      lyric: "BassAce",
      compose: "BassAce",
      arrange: "BassAce",
      vocal: "BassAce",
      mp3: "assets/bgm-4.mp3",
      m4a: "assets/bgm-4.m4a"
    },
    {
      title: "마음의 준비 2026",
      lyric: "BassAce",
      compose: "BassAce",
      arrange: "BassAce",
      vocal: "BassAce",
      mp3: "assets/bgm-5.mp3",
      m4a: "assets/bgm-5.m4a"
    }
  ];

  var audio = document.getElementById("bgm-audio");
  var btn = document.getElementById("bgm-toggle");
  var widget = document.querySelector(".bgm-widget");
  var titleEl = document.getElementById("bgm-title");
  if (!audio || !btn || !widget || !titleEl) return;

  var KEY = "norae-bgm-muted";
  var TARGET_VOL = 0.35;
  var FADE_MS = 1400;
  var fadeRaf = 0;
  var unlockAttached = false;
  var index = 0;
  var preloader = null;
  var readyHandler = null;

  audio.loop = false;
  audio.removeAttribute("loop");

  function prefersReduce() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (e) {
      return false;
    }
  }

  function readMuted() {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  function writeMuted(muted) {
    try {
      localStorage.setItem(KEY, muted ? "1" : "0");
    } catch (e) {}
  }

  function syncUi(muted) {
    widget.classList.toggle("is-muted", muted);
    btn.setAttribute("aria-pressed", muted ? "false" : "true");
  }

  function cancelFade() {
    if (fadeRaf) {
      cancelAnimationFrame(fadeRaf);
      fadeRaf = 0;
    }
  }

  function fadeIn() {
    cancelFade();
    if (prefersReduce()) {
      audio.volume = TARGET_VOL;
      return;
    }
    audio.volume = 0;
    var start = performance.now();
    function step(now) {
      var t = Math.min(1, (now - start) / FADE_MS);
      audio.volume = TARGET_VOL * t;
      if (t < 1) fadeRaf = requestAnimationFrame(step);
      else fadeRaf = 0;
    }
    fadeRaf = requestAnimationFrame(step);
  }

  function syncCredits(track) {
    titleEl.textContent = track.title;
    widget.querySelectorAll("[data-credit]").forEach(function (el) {
      var key = el.getAttribute("data-credit");
      if (key && track[key] != null) el.textContent = track[key];
    });
  }

  function setSources(track) {
    while (audio.firstChild) audio.removeChild(audio.firstChild);
    [
      { src: track.mp3, type: "audio/mpeg" },
      { src: track.m4a, type: "audio/mp4" }
    ].forEach(function (item) {
      var source = document.createElement("source");
      source.src = item.src;
      source.type = item.type;
      audio.appendChild(source);
    });
  }

  function preloadNext() {
    var next = TRACKS[(index + 1) % TRACKS.length];
    if (!next) return;
    if (!preloader) {
      preloader = new Audio();
      preloader.preload = "auto";
    }
    if (preloader.getAttribute("data-src") === next.mp3) return;
    preloader.setAttribute("data-src", next.mp3);
    preloader.src = next.mp3;
  }

  function clearReadyHandler() {
    if (!readyHandler) return;
    audio.removeEventListener("canplay", readyHandler);
    readyHandler = null;
  }

  function loadTrack(i, autoplay, fade) {
    index = ((i % TRACKS.length) + TRACKS.length) % TRACKS.length;
    var track = TRACKS[index];
    syncCredits(track);
    clearReadyHandler();
    audio.loop = false;
    audio.removeAttribute("loop");
    setSources(track);
    if (autoplay && !readMuted()) {
      readyHandler = function () {
        clearReadyHandler();
        if (readMuted()) return;
        if (fade) fadeIn();
        else {
          cancelFade();
          audio.volume = TARGET_VOL;
        }
        audio.play().catch(function () {
          armUnlock();
        });
      };
      audio.addEventListener("canplay", readyHandler);
    }
    audio.load();
    preloadNext();
  }

  function tryPlay() {
    if (readMuted()) return Promise.resolve(false);
    try {
      audio.loop = false;
      audio.volume = 0;
      var playPromise = audio.play();
      if (!playPromise || typeof playPromise.then !== "function") {
        fadeIn();
        syncUi(false);
        return Promise.resolve(true);
      }
      return playPromise.then(function () {
        fadeIn();
        syncUi(false);
        return true;
      }).catch(function () {
        return false;
      });
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  function detachUnlock() {
    if (!unlockAttached) return;
    unlockAttached = false;
    ["pointerdown", "click", "touchstart", "keydown", "scroll", "wheel"].forEach(function (ev) {
      window.removeEventListener(ev, onUnlock, true);
    });
  }

  function onUnlock() {
    tryPlay().then(function (ok) {
      if (ok) detachUnlock();
    });
  }

  function armUnlock() {
    if (unlockAttached || readMuted()) return;
    unlockAttached = true;
    ["pointerdown", "click", "touchstart", "keydown", "scroll", "wheel"].forEach(function (ev) {
      window.addEventListener(ev, onUnlock, { capture: true, passive: true });
    });
  }

  audio.addEventListener("ended", function () {
    if (readMuted()) return;
    loadTrack(index + 1, true, false);
  });

  btn.addEventListener("click", function (e) {
    e.preventDefault();
    e.stopPropagation();
    if (!readMuted()) {
      cancelFade();
      audio.pause();
      writeMuted(true);
      syncUi(true);
      detachUnlock();
    } else {
      writeMuted(false);
      syncUi(false);
      tryPlay().then(function (ok) {
        if (!ok) armUnlock();
      });
    }
  });

  syncCredits(TRACKS[index]);
  preloadNext();

  if (readMuted()) {
    syncUi(true);
    audio.pause();
  } else {
    syncUi(false);
    tryPlay().then(function (ok) {
      if (!ok) armUnlock();
    });
  }
})();
