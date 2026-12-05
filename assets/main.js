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
