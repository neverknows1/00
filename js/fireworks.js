/* ==========================================================================
   生日网站 · 烟花与彩纸粒子引擎（无任何第三方依赖）
   - 固定全屏透明画布，pointer-events: none，不拦截页面点击
   - 支持：牡丹 peony / 圆环 ring / 垂柳 willow / 爱心 heart / 文字 text
   - 仅在有点击、入场庆祝时运行；没有粒子时自动停止 requestAnimationFrame
   ========================================================================== */

(function () {
  "use strict";

  var TAU = Math.PI * 2;
  var PALETTE = {
    gold: "#f3cf96",
    cream: "#fff1d8",
    rose: "#ff9fb4",
    roseDeep: "#ff7595",
    lilac: "#bdb1ff",
    sky: "#9bd9ff",
    aqua: "#92f0dd",
    white: "#ffffff"
  };
  var CONFETTI_COLORS = ["#f3cf96", "#ffe9c4", "#ff9fb4", "#ffd1da", "#bdb1ff", "#9bd9ff", "#fff6e8"];

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function resolveColor(value) {
    if (!value) return PALETTE.gold;
    return PALETTE[value] || value;
  }

  var rgbCache = {};
  function toRgb(color) {
    var key = resolveColor(color);
    if (rgbCache[key]) return rgbCache[key];
    var hex = key.replace("#", "");
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    var num = parseInt(hex, 16);
    if (isNaN(num) || hex.length !== 6) {
      rgbCache[key] = [243, 207, 150];
    } else {
      rgbCache[key] = [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    }
    return rgbCache[key];
  }

  function cssRgb(color) {
    var c = toRgb(color);
    return "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")";
  }

  function Fireworks(canvas, options) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.options = options || {};
    this.reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.rockets = [];
    this.particles = [];
    this.confettiList = [];
    this.flashes = [];
    this.running = false;
    this.lastTime = 0;
    this.timers = [];
    this.textCache = {};

    this._tick = this._tick.bind(this);
    this._resize = this._resize.bind(this);

    window.addEventListener("resize", this._resize, { passive: true });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && this._hasItems() && !this.running) {
        this.lastTime = performance.now();
        this.running = true;
        requestAnimationFrame(this._tick);
      }
    }.bind(this));

    this._resize();
  }

  Fireworks.prototype._resize = function () {
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = this.w + "px";
    this.canvas.style.height = this.h + "px";
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };

  Fireworks.prototype._scale = function () {
    return clamp(Math.min(this.w, this.h) / 820, 0.6, 1.15);
  };

  Fireworks.prototype._density = function () {
    if (this.reduced) return 0.35;
    var base = this.w < 640 ? 0.72 : 1;
    if (this.particles.length > 1300) base *= 0.55;
    else if (this.particles.length > 850) base *= 0.78;
    return base;
  };

  Fireworks.prototype._hasItems = function () {
    return (
      this.rockets.length > 0 ||
      this.particles.length > 0 ||
      this.confettiList.length > 0 ||
      this.flashes.length > 0
    );
  };

  Fireworks.prototype._ensureLoop = function () {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame(this._tick);
  };

  Fireworks.prototype._later = function (fn, delay) {
    var id = window.setTimeout(fn, delay);
    this.timers.push(id);
    if (this.timers.length > 40) this.timers.shift();
  };

  /* ------------------------------------------------------------------ 粒子 */

  Fireworks.prototype._addParticle = function (x, y, vx, vy, color, cfg) {
    cfg = cfg || {};
    var c = toRgb(color);
    this.particles.push({
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      css: "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")",
      drag: cfg.drag == null ? 0.975 : cfg.drag,
      gravity: cfg.gravity == null ? 0.04 : cfg.gravity,
      life: 1,
      decay: 1 / (cfg.frames || 72),
      size: cfg.size == null ? 1.8 : cfg.size,
      width: cfg.width == null ? 1.5 : cfg.width,
      trailMax: cfg.trailMax == null ? 6 : cfg.trailMax,
      trail: [],
      flicker: cfg.flicker !== false,
      bloom: cfg.bloom !== false,
      hold: cfg.hold == null ? 0 : cfg.hold
    });
  };

  Fireworks.prototype._flash = function (x, y, color, radius, life) {
    this.flashes.push({
      x: x,
      y: y,
      age: 0,
      life: life || 12,
      radius: radius || 130,
      rgb: toRgb(color)
    });
  };

  /* ---------------------------------------------------------------- 文字采样 */

  Fireworks.prototype._sampleText = function (text) {
    var key = "v1:" + text;
    if (this.textCache[key]) return this.textCache[key];

    var fontSize = 128;
    var off = document.createElement("canvas");
    var octx = off.getContext("2d", { willReadFrequently: true });
    var font = 'italic 600 ' + fontSize + 'px "Cormorant Garamond", "Times New Roman", Georgia, serif';

    octx.font = font;
    var metrics = octx.measureText(text);
    var width = Math.ceil(metrics.width + fontSize * 0.7);
    var height = Math.ceil(fontSize * 1.6);
    off.width = width;
    off.height = height;

    octx.font = font;
    octx.fillStyle = "#fff";
    octx.textAlign = "center";
    octx.textBaseline = "middle";
    octx.fillText(text, width / 2, height / 2 + fontSize * 0.02);

    var data = octx.getImageData(0, 0, width, height).data;
    var raw = [];
    var maxAbsX = 1;
    var maxAbsY = 1;
    var cx = width / 2;
    var cy = height / 2;

    for (var y = 0; y < height; y += 2) {
      for (var x = 0; x < width; x += 2) {
        if (data[(y * width + x) * 4 + 3] > 128) {
          var dx = x - cx;
          var dy = y - cy;
          raw.push(dx, dy);
          if (Math.abs(dx) > maxAbsX) maxAbsX = Math.abs(dx);
          if (Math.abs(dy) > maxAbsY) maxAbsY = Math.abs(dy);
        }
      }
    }

    var total = raw.length / 2;
    var count = Math.min(total, this.w < 640 ? 96 : 204);
    var picked = [];
    if (total <= count) {
      picked = raw;
    } else {
      // 随机抽样：既保留字形，又让每一颗粒子的位置自然错落
      var indices = new Array(total);
      for (var i = 0; i < total; i++) indices[i] = i;
      for (var j = total - 1; j > 0; j--) {
        var k = Math.floor(Math.random() * (j + 1));
        var tmp = indices[j];
        indices[j] = indices[k];
        indices[k] = tmp;
      }
      for (var n = 0; n < count; n++) {
        var idx = indices[n] * 2;
        picked.push(raw[idx], raw[idx + 1]);
      }
    }

    var result = {
      points: picked,
      maxAbs: Math.max(maxAbsX, maxAbsY)
    };
    this.textCache[key] = result;
    return result;
  };

  /* ------------------------------------------------------------------ 爆炸 */

  Fireworks.prototype.burst = function (x, y, options) {
    options = options || {};
    var shape = options.shape || "peony";
    var colors = (options.colors && options.colors.length ? options.colors : ["gold"]).map(resolveColor);
    var power = (options.power || 1) * this._scale();
    var d = this._density();
    var density = d;
    var primary = colors[0];
    var secondary = colors[1] || colors[0];
    var accent = colors[2] || PALETTE.cream;
    var i, count, angle, speed, vx, vy, col;

    x = clamp(x, 8, this.w - 8);
    y = clamp(y, 8, this.h - 8);

    if (shape === "heart") {
      // 参数方程心形：x = 16 sin³t，y = -(13cos t - 5cos2t - 2cos3t - cos4t)
      var dragH = 0.962;
      var framesH = 88;
      var factor = 4.75 * power;
      count = Math.max(34, Math.round(86 * density));
      for (i = 0; i < count; i++) {
        var t = (i / count) * TAU + rand(-0.035, 0.035);
        var hx = 16 * Math.pow(Math.sin(t), 3);
        var hyRaw = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        var hy = (hyRaw - 4) * (16 / 13);
        var layer = i % 3 === 0 ? rand(0.6, 0.78) : 1;
        vx = (hx / 16) * factor * layer * rand(0.94, 1.06);
        vy = (hy / 16) * factor * layer * rand(0.94, 1.06);
        col = i % 4 === 0 ? accent : primary;
        this._addParticle(x, y, vx, vy, col, {
          drag: dragH,
          gravity: 0.022,
          frames: framesH + rand(-10, 14),
          size: rand(1.3, 2.2),
          width: rand(1.2, 1.9),
          trailMax: 5
        });
      }
      // 心形内部的柔和填充
      var fill = Math.max(14, Math.round(30 * density));
      for (i = 0; i < fill; i++) {
        angle = rand(0, TAU);
        speed = Math.sqrt(Math.random()) * 1.15 * factor;
        this._addParticle(x, y + 4 * power, Math.cos(angle) * speed, Math.sin(angle) * speed * 0.9, secondary, {
          drag: 0.958,
          gravity: 0.028,
          frames: 52 + rand(-8, 12),
          size: rand(1.2, 2),
          width: rand(1, 1.6),
          trailMax: 4
        });
      }
      this._flash(x, y, primary, 120 * power, 11);
    } else if (shape === "ring") {
      count = Math.max(38, Math.round(98 * density));
      var ringSpeed = 6.25 * power;
      for (i = 0; i < count; i++) {
        angle = (i / count) * TAU + rand(-0.03, 0.03);
        speed = ringSpeed * rand(0.97, 1.035);
        this._addParticle(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, i % 5 === 0 ? accent : primary, {
          drag: 0.964,
          gravity: 0.018,
          frames: 68 + rand(-8, 12),
          size: rand(1.4, 2.3),
          width: rand(1.3, 2),
          trailMax: 5
        });
      }
      var inner = Math.max(16, Math.round(38 * density));
      for (i = 0; i < inner; i++) {
        angle = rand(0, TAU);
        speed = Math.sqrt(Math.random()) * 2.8 * power;
        this._addParticle(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, secondary, {
          drag: 0.968,
          gravity: 0.03,
          frames: 46 + rand(-6, 10),
          size: rand(1.2, 2),
          width: rand(1, 1.6),
          trailMax: 4
        });
      }
      this._flash(x, y, primary, 130 * power, 12);
    } else if (shape === "willow") {
      count = Math.max(32, Math.round(84 * density));
      var willowSpeed = 7.2 * power;
      for (i = 0; i < count; i++) {
        angle = (i / count) * TAU + rand(-0.12, 0.12);
        speed = willowSpeed * rand(0.58, 1.02);
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed - 0.5 * power;
        col = i % 5 === 0 ? accent : primary;
        this._addParticle(x, y, vx, vy, col, {
          drag: 0.984,
          gravity: 0.058,
          frames: 104 + rand(-12, 26),
          size: rand(1.4, 2.3),
          width: rand(1.2, 2),
          trailMax: 11,
          flicker: true
        });
      }
      var glitter = Math.max(10, Math.round(20 * density));
      for (i = 0; i < glitter; i++) {
        angle = rand(0, TAU);
        speed = rand(1.4, 4.2) * power;
        this._addParticle(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, secondary, {
          drag: 0.975,
          gravity: 0.028,
          frames: 70 + rand(-10, 20),
          size: rand(1, 1.6),
          width: 1.1,
          trailMax: 5
        });
      }
      this._flash(x, y, primary, 120 * power, 11);
    } else if (shape === "text") {
      var sample = this._sampleText(options.text || "00");
      var pts = sample.points;
      var pointCount = pts.length / 2;
      var targetHalf = Math.min(this.w * (this.w < 640 ? 0.38 : 0.34), 288) * (options.power || 1);
      var finalScale = targetHalf / sample.maxAbs;
      var expansion = Math.max(0.16, finalScale - 1);
      var dragT = 0.972;
      var vFactor = expansion * (1 - dragT);
      var framesT = 150;

      // 先铺一层很轻的星尘，让文字像从星云里浮现
      var dust = Math.max(22, Math.round(46 * density));
      for (i = 0; i < dust; i++) {
        angle = rand(0, TAU);
        speed = rand(0.4, 2.4) * power;
        this._addParticle(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, i % 2 ? accent : secondary, {
          drag: 0.972,
          gravity: 0.01,
          frames: 96 + rand(-14, 26),
          size: rand(1, 1.7),
          width: 1.1,
          trailMax: 4,
          hold: 0.4
        });
      }

      for (i = 0; i < pointCount; i++) {
        var px = pts[i * 2] * power;
        var py = pts[i * 2 + 1] * power;
        var jitterScale = rand(0.985, 1.015);
        vx = px * vFactor * jitterScale;
        vy = py * vFactor * jitterScale;
        var roll = i % 9;
        col = roll === 0 ? secondary : roll === 1 ? PALETTE.white : roll === 2 || roll === 3 ? accent : primary;
        this._addParticle(x, y, vx, vy, col, {
          drag: dragT,
          gravity: 0.009,
          frames: framesT + rand(-8, 14),
          size: rand(1.8, 2.9),
          width: rand(1.5, 2.3),
          trailMax: 7,
          bloom: true,
          hold: 0.58
        });
      }
      this._flash(x, y, primary, 240 * (options.power || 1) * this._scale(), 20);
    } else {
      // 默认：牡丹 peony
      count = Math.max(40, Math.round(108 * (options.count ? options.count / 96 : 1) * density));
      var peonySpeed = 7.8 * power;
      for (i = 0; i < count; i++) {
        angle = (i / count) * TAU + rand(-0.09, 0.09);
        var radius = Math.pow(Math.random(), 0.52);
        speed = peonySpeed * radius * rand(0.72, 1.04);
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed;
        col = i % 10 === 0 ? accent : i % 3 === 0 ? secondary : primary;
        this._addParticle(x, y, vx, vy, col, {
          drag: 0.972,
          gravity: 0.044,
          frames: 74 + rand(-10, 22),
          size: rand(1.3, 2.4),
          width: rand(1.2, 2),
          trailMax: 6
        });
      }
      var core = Math.max(14, Math.round(30 * density));
      for (i = 0; i < core; i++) {
        angle = rand(0, TAU);
        speed = Math.sqrt(Math.random()) * 3.2 * power;
        this._addParticle(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, coreColor(i, secondary, accent), {
          drag: 0.965,
          gravity: 0.03,
          frames: 46 + rand(-8, 12),
          size: rand(1.1, 1.9),
          width: rand(1, 1.5),
          trailMax: 4
        });
      }
      this._flash(x, y, primary, 130 * power, 12);
    }

    this._ensureLoop();
  };

  function coreColor(i, secondary, accent) {
    return i % 3 === 0 ? accent : secondary;
  }

  /* ---------------------------------------------------------------- 升空的火箭 */

  Fireworks.prototype.launch = function (x, y, options) {
    options = options || {};
    x = clamp(x, 20, this.w - 20);
    y = clamp(y, 86, this.h * 0.78);

    if (this.reduced) {
      this.burst(x, y, options);
      return;
    }

    var shape = options.shape || "peony";
    var colors = (options.colors && options.colors.length ? options.colors : ["gold"]).map(resolveColor);
    var offset = rand(-this.w * 0.07, this.w * 0.07);
    var sx = clamp(x + offset, 24, this.w - 24);
    var duration = shape === "text" ? rand(820, 900) : clamp(620 + (1 - y / this.h) * 260, 600, 900) + rand(-40, 60);

    this.rockets.push({
      sx: sx,
      sy: this.h + 14,
      x: sx,
      y: this.h + 14,
      tx: x,
      ty: y,
      t: 0,
      duration: duration,
      options: options,
      color: cssRgb(colors[0]),
      glow: cssRgb(colors[1] || colors[0]),
      colorHex: resolveColor(colors[0]),
      rgb: toRgb(colors[0]),
      trail: [],
      emit: 0
    });

    this._ensureLoop();
  };

  /* ---------------------------------------------------------------- 彩纸 */

  Fireworks.prototype.confetti = function (x, y, options) {
    if (this.reduced) return;
    options = options || {};
    var count = Math.round((options.count || 64) * (this.w < 640 ? 0.72 : 1));
    if (this.confettiList.length > 420) count = Math.round(count * 0.4);

    var baseAngle = options.angle == null ? -Math.PI / 2 : options.angle;
    var spread = options.spread == null ? 0.65 : options.spread;
    var speedMin = options.speedMin || 8;
    var speedMax = options.speedMax || 17;
    var driftX = options.driftX || 0;
    var i;

    for (i = 0; i < count; i++) {
      var angle = baseAngle + rand(-spread, spread);
      var speed = rand(speedMin, speedMax);
      var dot = Math.random() < 0.18;
      this.confettiList.push({
        x: x + rand(-12, 12),
        y: y + rand(-8, 8),
        vx: Math.cos(angle) * speed + driftX,
        vy: Math.sin(angle) * speed,
        w: dot ? rand(4, 6) : rand(6, 11),
        h: dot ? rand(4, 6) : rand(3, 6),
        x0: x,
        rot: rand(0, TAU),
        vr: rand(-0.2, 0.2),
        flip: rand(0, TAU),
        vf: rand(0.1, 0.22),
        phase: rand(0, TAU),
        sway: rand(0.02, 0.08),
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        life: 1,
        decay: rand(0.0055, 0.009),
        dot: dot,
        width: rand(1.1, 2)
      });
    }
    this._ensureLoop();
  };

  /* ---------------------------------------------------------------- 预设氛围 */

  // 入场时的仪式感：两侧彩纸 + 三朵烟花
  Fireworks.prototype.celebrate = function (options) {
    options = options || {};
    if (this.reduced) return;
    var w = this.w;
    var h = this.h;
    var strong = options.strong ? 1 : 0;

    this.confetti(w * 0.06, h * 0.96, { count: 62 + strong * 14, angle: -Math.PI / 2 + 0.62, spread: 0.5, driftX: 1.2 });
    this.confetti(w * 0.94, h * 0.96, { count: 62 + strong * 14, angle: -Math.PI / 2 - 0.62, spread: 0.5, driftX: -1.2 });

    this.launch(w * 0.27, h * 0.38, { shape: "peony", colors: ["gold", "rose"] });
    this._later(function () {
      this.launch(w * 0.73, h * 0.32, { shape: "willow", colors: ["sky", "gold"] });
    }.bind(this), 260);
    this._later(function () {
      this.launch(w * 0.5, h * 0.3, { shape: "heart", colors: ["rose", "lilac"] });
    }.bind(this), 560);
  };

  // 每 N 朵烟花后的「专属文字烟花」
  Fireworks.prototype.finale = function (cx, cy, text) {
    cx = clamp(cx, 40, this.w - 40);
    cy = clamp(cy, 110, this.h * 0.62);
    var label = text || "00";

    this.launch(cx, cy, { shape: "text", text: label, colors: ["gold", "cream", "rose"], power: 1 });

    if (this.reduced) return;
    var self = this;
    this._later(function () {
      var leftX = clamp(cx - self.w * 0.25, 56, self.w - 56);
      var rightX = clamp(cx + self.w * 0.25, 56, self.w - 56);
      self.launch(leftX, clamp(cy + 40, 100, self.h * 0.7), { shape: "peony", colors: ["rose", "lilac"], count: 74 });
      self.launch(rightX, clamp(cy + 40, 100, self.h * 0.7), { shape: "peony", colors: ["sky", "gold"], count: 74 });
    }, 760);

    this.confetti(this.w / 2, this.h * 0.5, { count: 36, angle: -Math.PI / 2, spread: 1.15, speedMin: 6, speedMax: 12 });
  };

  /* ------------------------------------------------------------------ 主循环 */

  Fireworks.prototype._tick = function (now) {
    if (!this.running) return;

    var rawDt = now - this.lastTime;
    this.lastTime = now;
    // 以 60fps 为 1 个单位，限制单帧步长，避免切回标签页时“瞬移”
    var step = clamp(rawDt / 16.667, 0, 2.4);
    var ctx = this.ctx;
    var i, p, r;

    ctx.clearRect(0, 0, this.w, this.h);

    /* 爆炸闪光 */
    ctx.globalCompositeOperation = "lighter";
    for (i = this.flashes.length - 1; i >= 0; i--) {
      p = this.flashes[i];
      p.age += step;
      var ft = p.age / p.life;
      if (ft >= 1) {
        this.flashes.splice(i, 1);
        continue;
      }
      var radius = p.radius * (0.45 + ft * 0.95);
      var alpha = Math.pow(1 - ft, 2) * 0.34;
      var grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
      grad.addColorStop(0, "rgba(" + p.rgb[0] + "," + p.rgb[1] + "," + p.rgb[2] + "," + alpha.toFixed(3) + ")");
      grad.addColorStop(0.45, "rgba(" + p.rgb[0] + "," + p.rgb[1] + "," + p.rgb[2] + "," + (alpha * 0.35).toFixed(3) + ")");
      grad.addColorStop(1, "rgba(" + p.rgb[0] + "," + p.rgb[1] + "," + p.rgb[2] + ",0)");
      ctx.fillStyle = grad;
      ctx.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2);
    }

    /* 升空火箭 */
    for (i = this.rockets.length - 1; i >= 0; i--) {
      r = this.rockets[i];
      r.t += rawDt;
      var rt = clamp(r.t / r.duration, 0, 1);
      var ease = 1 - Math.pow(1 - rt, 2.6);
      var prevX = r.x;
      var prevY = r.y;
      r.x = r.sx + (r.tx - r.sx) * ease + Math.sin(rt * Math.PI * 2.2) * 4 * (1 - rt);
      r.y = r.sy + (r.ty - r.sy) * ease;

      r.trail.unshift(prevX, prevY);
      if (r.trail.length > 16) r.trail.length = 16;

      // 尾焰小火星
      r.emit += step;
      if (r.emit > 1.4 && rt < 0.94) {
        r.emit = 0;
        this._addParticle(r.x + rand(-2.5, 2.5), r.y + rand(4, 16), rand(-0.5, 0.5), rand(0.5, 1.6), r.colorHex, {
          drag: 0.95,
          gravity: 0.02,
          frames: rand(11, 22),
          size: rand(0.7, 1.5),
          width: 1,
          trailMax: 2,
          bloom: false
        });
      }

      // 火箭尾迹
      if (r.trail.length >= 4) {
        ctx.beginPath();
        ctx.moveTo(r.trail[r.trail.length - 2], r.trail[r.trail.length - 1]);
        for (var k = r.trail.length - 4; k >= 0; k -= 2) {
          ctx.lineTo(r.trail[k], r.trail[k + 1]);
        }
        ctx.lineTo(r.x, r.y);
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 火箭头部光点
      var headGrad = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, 11);
      headGrad.addColorStop(0, "rgba(" + r.rgb[0] + "," + r.rgb[1] + "," + r.rgb[2] + ",0.95)");
      headGrad.addColorStop(0.35, "rgba(" + r.rgb[0] + "," + r.rgb[1] + "," + r.rgb[2] + ",0.45)");
      headGrad.addColorStop(1, "rgba(" + r.rgb[0] + "," + r.rgb[1] + "," + r.rgb[2] + ",0)");
      ctx.fillStyle = headGrad;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 11, 0, TAU);
      ctx.fill();

      if (rt >= 1) {
        this.rockets.splice(i, 1);
        this.burst(r.tx, r.ty, r.options);
      }
    }

    /* 烟花粒子 */
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      p.life -= p.decay * step;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      if (p.trailMax > 0) {
        p.trail.unshift(p.x, p.y);
        if (p.trail.length > p.trailMax * 2) p.trail.length = p.trailMax * 2;
      }

      var dragPow = Math.pow(p.drag, step);
      p.vx *= dragPow;
      p.vy = p.vy * dragPow + p.gravity * step;
      p.x += p.vx * step;
      p.y += p.vy * step;

      // 超出屏幕太远的粒子直接回收
      if (p.y > this.h + 80 || p.x < -80 || p.x > this.w + 80) {
        p.life = 0;
        continue;
      }

      // 末尾闪烁：让烟花有“星火熄灭”的呼吸感
      var hold = p.hold || 0;
      var flickerStart = hold > 0 ? hold * 0.55 : 0.38;
      if (p.flicker && p.life < flickerStart && Math.random() < 0.42) continue;

      // hold > 0 的粒子（如文字烟花）会先保持高亮，再缓缓淡出
      var a = hold > 0 ? Math.min(1, p.life / hold) : clamp(p.life, 0, 1);
      var fade = p.life > 0.86 ? (1 - p.life) / 0.14 : 1;
      a *= fade;

      // 尾迹
      if (p.trail.length >= 4) {
        ctx.beginPath();
        ctx.moveTo(p.trail[p.trail.length - 2], p.trail[p.trail.length - 1]);
        for (var m = p.trail.length - 4; m >= 0; m -= 2) {
          ctx.lineTo(p.trail[m], p.trail[m + 1]);
        }
        ctx.lineTo(p.x, p.y);
        ctx.strokeStyle = p.css;
        ctx.globalAlpha = a * 0.55;
        ctx.lineWidth = Math.max(0.7, p.width * (0.5 + a * 0.5));
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // 光晕
      if (p.bloom) {
        ctx.globalAlpha = a * 0.11;
        ctx.fillStyle = p.css;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2.8, 0, TAU);
        ctx.fill();
      }

      // 粒子本体
      ctx.globalAlpha = a;
      ctx.fillStyle = p.css;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.4, p.size * (0.55 + a * 0.5)), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 彩纸：使用正常混合，颜色更接近真实纸张 */
    ctx.globalCompositeOperation = "source-over";
    for (i = this.confettiList.length - 1; i >= 0; i--) {
      p = this.confettiList[i];
      p.life -= p.decay * step;
      if (p.life <= 0 || p.y > this.h + 48) {
        this.confettiList.splice(i, 1);
        continue;
      }

      p.vy = p.vy * Math.pow(0.992, step) + 0.155 * step;
      p.vx += Math.sin(p.phase) * p.sway * step;
      p.phase += 0.1 * step;
      p.x += (p.vx + (p.x0 - p.x) * 0.0015) * step;
      p.y += p.vy * step;
      p.rot += p.vr * step;
      p.flip += p.vf * step;

      var ca = Math.min(1, p.life / 0.22);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, Math.max(0.12, Math.abs(Math.cos(p.flip))));
      ctx.globalAlpha = ca;
      ctx.fillStyle = p.color;
      if (p.dot) {
        ctx.beginPath();
        ctx.arc(0, 0, p.w / 2, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    if (this._hasItems()) {
      requestAnimationFrame(this._tick);
    } else {
      this.running = false;
      ctx.clearRect(0, 0, this.w, this.h);
    }
  };

  window.BirthdayFireworks = Fireworks;
  window.BIRTHDAY_PALETTE = PALETTE;
})();
