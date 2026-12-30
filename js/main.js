/* ==========================================================================
   生日网站 · 交互主逻辑
   - 入场火漆印 → 倒计时 → 幕布拉开 → 烟花彩纸
   - 祝福信逐字展示（可跳过 / 重播）
   - 夜空点击放烟花、心愿卡片、每 N 朵触发专属文字烟花
   - 隐藏彩蛋弹窗、星尘背景、滚动显现、焦点管理
   ========================================================================== */

(function () {
  "use strict";

  var CFG = window.BIRTHDAY_CONFIG || {};
  var root = document.documentElement;
  var reduced = false;
  var fx = null;
  var stars = null;
  var letter = null;
  var introState = "idle"; // idle | opening | revealing | done | disabled
  var introTimers = [];
  var introFinishTimer = null;
  var modalOpen = false;
  var modalLastFocus = null;
  var toastTimer = null;
  var skyToastHideTimer = null;
  var skyCount = 0;
  var firstFireworkToastShown = false;
  var eggToastShown = false;
  var badgeToastAt = 0;
  var els = {};
  var TAU = Math.PI * 2;

  /* ------------------------------------------------------------ 基础工具 */

  function $(selector, ctx) {
    return (ctx || document).querySelector(selector);
  }

  function $$(selector, ctx) {
    return Array.prototype.slice.call((ctx || document).querySelectorAll(selector));
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function h(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function getPath(path) {
    return String(path)
      .split(".")
      .reduce(function (obj, key) {
        return obj === undefined || obj === null ? undefined : obj[key];
      }, CFG);
  }

  function fillTokens(value, extra) {
    if (value === undefined || value === null) return "";
    var friend = CFG.friend || {};
    var sky = CFG.sky || {};
    var map = {
      name: friend.nickname !== undefined ? friend.nickname : "00",
      date: friend.dateLabel || "",
      dateShort: friend.dateShort || "",
      time: friend.timeLabel || "",
      n: sky.finaleEvery !== undefined ? sky.finaleEvery : 3,
      text: sky.finaleText || "00"
    };
    if (extra) {
      Object.keys(extra).forEach(function (key) {
        map[key] = extra[key];
      });
    }
    return String(value).replace(/\{(\w+)\}/g, function (match, key) {
      return Object.prototype.hasOwnProperty.call(map, key) && map[key] !== undefined && map[key] !== null
        ? String(map[key])
        : match;
    });
  }

  function setMeta(attr, key, content) {
    if (!content) return;
    var el = document.head.querySelector('meta[' + attr + '="' + key + '"]');
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute("content", content);
  }

  function jumpToTop() {
    root.classList.add("no-smooth-scroll");
    try {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    } catch (err) {
      window.scrollTo(0, 0);
    }
    window.setTimeout(function () {
      root.classList.remove("no-smooth-scroll");
    }, 90);
  }

  /* ------------------------------------------------------------ 配置渲染 */

  function orbitString(value, minLength) {
    var base = fillTokens(value || "").replace(/\s+/g, " ").trim();
    if (!base) return "";
    if (!/[·•✦|—–-]\s*$/.test(base)) base += " ·";
    base += " ";
    var out = "";
    var guard = 0;
    while (out.length < minLength && guard < 8) {
      out += base;
      guard += 1;
    }
    return out;
  }

  function bindAllText() {
    $$("[data-bind]").forEach(function (el) {
      var value = getPath(el.getAttribute("data-bind"));
      if (value === undefined || value === null) return;
      el.textContent = fillTokens(value);
    });
  }

  function renderIntro() {
    var intro = CFG.intro || {};

    if (Array.isArray(intro.titleLines) && intro.titleLines.length) {
      var titleBox = $("#intro-title");
      if (titleBox) {
        titleBox.innerHTML = "";
        intro.titleLines.forEach(function (line, index) {
          titleBox.appendChild(h("span", index === intro.titleLines.length - 1 ? "intro__title-accent" : "", fillTokens(line)));
        });
      }
    }

    var sealString = orbitString(intro.sealText, 58);
    var sealPath = $("#seal-text-path");
    if (sealPath && sealString) sealPath.textContent = sealString;

    var orbit = orbitString(CFG.hero && CFG.hero.orbitText, 62);
    var medallionPath = $("#medallion-text-path");
    if (medallionPath && orbit) medallionPath.textContent = orbit;

    var name = (CFG.friend && CFG.friend.nickname) || "00";
    if (els.introOpen) els.introOpen.setAttribute("aria-label", "拆开写给 " + name + " 的生日来信");
    if (els.heroBadge) els.heroBadge.setAttribute("aria-label", "点一下 " + name + " 的徽章，放一朵烟花");

    // 昵称较长（中文 / 三个字符以上）时，自动缩小印章与徽章里的字号，避免溢出
    var nameChars = Array.from(String(name));
    var longName = (nameChars.length > 2) || (/[^\x00-\xff]/.test(name) && nameChars.length > 1);
    $$(".seal, .medallion, .paper__seal, .brand__mark, .intro__brand-mark, .site-footer__num").forEach(function (el) {
      el.classList.toggle("is-long-name", longName);
    });
  }

  function renderHeroTitle() {
    var hero = CFG.hero || {};
    var lines = Array.isArray(hero.titleLines) ? hero.titleLines : [];
    var lineEls = $$("[data-big-line]");
    if (!lines.length) return;

    lineEls.forEach(function (el, index) {
      if (index >= lines.length) {
        el.style.display = "none";
        return;
      }
      el.style.display = "";
      el.textContent = "";
      el.appendChild(document.createTextNode(fillTokens(lines[index])));
      var isLast = index === lines.length - 1;
      el.classList.toggle("hero__big-line--indent", isLast);
      if (isLast) {
        var spark = h("span", "hero__spark", "✦");
        spark.setAttribute("aria-hidden", "true");
        el.appendChild(spark);
      }
    });

    var h1 = $("#hero-title");
    if (h1) {
      var greeting = fillTokens(hero.greetingPrefix || "亲爱的");
      h1.setAttribute("aria-label", greeting + " " + ((CFG.friend && CFG.friend.nickname) || "00") + "，" + lines.map(fillTokens).join(""));
    }
  }

  function renderHeroMeta() {
    var wrap = $("#hero-meta");
    if (!wrap) return;
    var items = (CFG.hero && CFG.hero.meta) || [];
    if (!items.length) return;
    wrap.innerHTML = "";
    items.forEach(function (item) {
      var li = h("li");
      li.appendChild(h("span", "hero__meta-label", fillTokens(item.label || "")));
      li.appendChild(h("span", "hero__meta-value", fillTokens(item.value || "")));
      wrap.appendChild(li);
    });
  }

  function renderRibbon() {
    var track = $("#ribbon-track");
    if (!track) return;
    var items = (Array.isArray(CFG.ribbon) ? CFG.ribbon : [])
      .filter(function (item) {
        return item !== undefined && item !== null && String(item).length > 0;
      })
      .map(function (item) {
        return fillTokens(item);
      });
    if (!items.length) {
      track.parentNode.style.display = "none";
      return;
    }

    var approxWidth = items.reduce(function (sum, item) {
      return sum + item.length * 19 + 104;
    }, 0);
    var repeats = Math.max(2, Math.ceil(1600 / Math.max(approxWidth, 1)));
    var group = [];
    for (var r = 0; r < repeats; r += 1) group = group.concat(items);

    track.innerHTML = "";
    for (var pass = 0; pass < 2; pass += 1) {
      group.forEach(function (item) {
        var el = h("span", "ribbon__item" + (/^[\x00-\x7F\s]+$/.test(item) ? " is-latin" : ""));
        el.appendChild(document.createTextNode(item));
        var star = h("span", "ribbon__star", "✦");
        star.setAttribute("aria-hidden", "true");
        el.appendChild(star);
        track.appendChild(el);
      });
    }
  }

  function renderSkyTitle() {
    var lines = (CFG.sky && CFG.sky.titleLines) || [];
    if (!Array.isArray(lines) || !lines.length) return;
    var spans = $$("[data-sky-title]");
    spans.forEach(function (el, index) {
      if (index >= lines.length) {
        el.style.display = "none";
        el.textContent = "";
        return;
      }
      el.style.display = "";
      el.textContent = fillTokens(lines[index]);
      var isAccent = index === lines.length - 1;
      el.classList.toggle("sky__title-line--accent", isAccent);
    });
  }

  var GLYPHS = { peony: "✦", ring: "◎", willow: "❋", heart: "♡", text: "00" };

  function renderWishes() {
    var wrap = $("#sky-wishes");
    if (!wrap) return;
    wrap.innerHTML = "";
    var wishes = (CFG.sky && CFG.sky.wishes) || [];
    var tones = ["gold", "sky", "rose", "lilac"];
    wishes.forEach(function (wish, index) {
      var btn = h("button", "wish-card");
      btn.type = "button";
      btn.setAttribute("data-wish", String(index));
      btn.setAttribute("data-tone", tones[index % tones.length]);
      btn.appendChild(h("span", "wish-card__no", fillTokens(wish.no || ("0" + (index + 1)).slice(-2))));
      var body = h("span", "wish-card__body");
      body.appendChild(h("span", "wish-card__title", fillTokens(wish.title || "")));
      body.appendChild(h("span", "wish-card__desc", fillTokens(wish.desc || "")));
      btn.appendChild(body);
      var glyph = h("span", "wish-card__glyph", GLYPHS[wish.shape] || "✦");
      glyph.setAttribute("aria-hidden", "true");
      btn.appendChild(glyph);
      wrap.appendChild(btn);
    });
  }

  function renderTickets() {
    var wrap = $("#egg-tickets");
    if (!wrap) return;
    wrap.innerHTML = "";
    var tickets = (CFG.egg && CFG.egg.tickets) || [];
    var tones = ["gold", "rose", "lilac", "sky"];
    tickets.forEach(function (ticket, index) {
      var tone = tones.indexOf(ticket.tone) >= 0 ? ticket.tone : tones[index % tones.length];
      var card = h("article", "ticket ticket--" + tone);

      var stub = h("div", "ticket__stub");
      stub.appendChild(h("span", "ticket__no", fillTokens(ticket.no || ("0" + (index + 1)).slice(-2))));
      var stubStar = h("span", "ticket__stub-star", "✦");
      stubStar.setAttribute("aria-hidden", "true");
      stub.appendChild(stubStar);

      var main = h("div", "ticket__main");
      var top = h("div", "ticket__top");
      top.appendChild(h("span", "ticket__tag", fillTokens(ticket.tag || "永久有效")));
      main.appendChild(top);
      main.appendChild(h("h3", "ticket__title", fillTokens(ticket.title || "")));
      main.appendChild(h("p", "ticket__desc", fillTokens(ticket.desc || "")));

      card.appendChild(stub);
      card.appendChild(main);
      wrap.appendChild(card);
    });
  }

  function applyConfig() {
    CFG = window.BIRTHDAY_CONFIG || {};
    ["friend", "meta", "intro", "hero", "letter", "sky", "egg", "footer"].forEach(function (key) {
      if (!CFG[key] || typeof CFG[key] !== "object") CFG[key] = {};
    });

    var meta = CFG.meta;
    if (meta.title) {
      var title = fillTokens(meta.title);
      document.title = title;
      setMeta("property", "og:title", title);
      setMeta("name", "twitter:title", title);
    }
    if (meta.description) {
      var desc = fillTokens(meta.description);
      setMeta("name", "description", desc);
      setMeta("property", "og:description", desc);
      setMeta("name", "twitter:description", desc);
    }

    bindAllText();
    renderIntro();
    renderHeroTitle();
    renderHeroMeta();
    renderRibbon();
    renderSkyTitle();
    renderWishes();
    renderTickets();
  }

  /* ------------------------------------------------------------ 页面锁定 / 焦点 */

  function setContentInert(inert) {
    $$(".skip-link, #site-header, #main, #site-footer").forEach(function (el) {
      el.inert = !!inert;
      if (inert) el.setAttribute("aria-hidden", "true");
      else el.removeAttribute("aria-hidden");
    });
  }

  function setScrollLocked(locked) {
    root.classList.toggle("is-locked", !!locked);
  }

  function trapFocus(container, event) {
    if (event.key !== "Tab") return;
    var nodes = $$('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"]), input, select, textarea', container).filter(function (el) {
      return el.getClientRects().length > 0;
    });
    if (!nodes.length) {
      event.preventDefault();
      return;
    }
    var first = nodes[0];
    var last = nodes[nodes.length - 1];
    if (event.shiftKey) {
      if (document.activeElement === first || !container.contains(document.activeElement)) {
        event.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !container.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ------------------------------------------------------------ 轻提示 */

  function showToast(text, duration) {
    if (!text || !els.toast) return;
    els.toastText.textContent = fillTokens(text);
    els.toast.classList.remove("is-show");
    void els.toast.offsetWidth;
    els.toast.classList.add("is-show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove("is-show");
    }, duration || 3200);
  }

  /* ------------------------------------------------------------ 背景星尘 */

  function initStarfield() {
    var canvas = $("#starfield");
    if (!canvas || !canvas.getContext) return null;
    var ctx = canvas.getContext("2d");
    var w = 0;
    var h = 0;
    var starsList = [];
    var meteors = [];
    var raf = 0;
    var running = false;
    var last = 0;
    var time = 0;
    var nextMeteor = 4;

    function build() {
      var count = Math.round(clamp((w * h) / 11000, 46, 150));
      starsList = [];
      for (var i = 0; i < count; i += 1) {
        var big = Math.random() < 0.075;
        starsList.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: big ? rand(1.1, 1.7) : rand(0.35, 1.1),
          base: rand(0.2, 0.7),
          amp: rand(0.12, 0.34),
          speed: rand(0.35, 1.2),
          phase: rand(0, TAU),
          warm: Math.random() < 0.3,
          big: big
        });
      }
    }

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
      if (reduced || !running) drawStatic();
    }

    function drawStars(t) {
      for (var i = 0; i < starsList.length; i += 1) {
        var s = starsList[i];
        var a = clamp(s.base + Math.sin(t * s.speed + s.phase) * s.amp, 0.05, 0.95);
        var rgb = s.warm ? "255,225,184" : "224,230,255";
        if (s.big) {
          ctx.globalAlpha = a * 0.15;
          ctx.fillStyle = "rgb(" + rgb + ")";
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 5, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = a;
        ctx.fillStyle = "rgb(" + rgb + ")";
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawStatic() {
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      drawStars(1.4);
    }

    function frame(now) {
      if (!running) return;
      var dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      time += dt;

      ctx.clearRect(0, 0, w, h);
      drawStars(time);

      nextMeteor -= dt;
      if (nextMeteor <= 0 && !reduced) {
        nextMeteor = rand(7, 13);
        if (w > 520) {
          var dir = Math.random() < 0.5 ? 1 : -1;
          meteors.push({
            x: dir === 1 ? rand(w * 0.06, w * 0.46) : rand(w * 0.54, w * 0.94),
            y: rand(h * 0.05, h * 0.3),
            vx: dir * rand(340, 480),
            vy: rand(150, 220),
            life: 0,
            dur: rand(0.65, 0.95)
          });
        }
      }

      for (var i = meteors.length - 1; i >= 0; i -= 1) {
        var m = meteors[i];
        m.life += dt / m.dur;
        if (m.life >= 1) {
          meteors.splice(i, 1);
          continue;
        }
        var age = m.life * m.dur;
        var px = m.x + m.vx * age;
        var py = m.y + m.vy * age;
        var tailX = px - m.vx * 0.17;
        var tailY = py - m.vy * 0.17;
        var alpha = Math.sin(m.life * Math.PI);
        var grad = ctx.createLinearGradient(px, py, tailX, tailY);
        grad.addColorStop(0, "rgba(255,235,200," + (alpha * 0.9).toFixed(3) + ")");
        grad.addColorStop(1, "rgba(255,235,200,0)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
      }

      raf = window.requestAnimationFrame(frame);
    }

    function start() {
      if (running) return;
      if (reduced) {
        drawStatic();
        return;
      }
      running = true;
      last = performance.now();
      raf = window.requestAnimationFrame(frame);
    }

    window.addEventListener("resize", resize, { passive: true });
    resize();
    start();

    return {
      start: start,
      stop: function () {
        running = false;
        window.cancelAnimationFrame(raf);
      }
    };
  }

  /* ------------------------------------------------------------ 滚动与导航 */

  function initScrollUI() {
    var ticking = false;

    function update() {
      ticking = false;
      var y = window.pageYOffset || root.scrollTop || 0;
      if (els.header) els.header.classList.toggle("is-scrolled", y > 24);
      if (els.progressBar) {
        var max = Math.max(1, root.scrollHeight - window.innerHeight);
        els.progressBar.style.transform = "scaleX(" + clamp(y / max, 0, 1).toFixed(4) + ")";
      }
    }

    window.addEventListener(
      "scroll",
      function () {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(update);
      },
      { passive: true }
    );
    window.addEventListener("resize", update, { passive: true });
    update();
  }

  function initReveal() {
    var items = $$("[data-reveal]");
    if (!items.length) return;

    items.forEach(function (el) {
      var delay = Number(el.getAttribute("data-reveal-delay"));
      if (isFinite(delay) && delay > 0) el.style.transitionDelay = Math.round(delay * 85) + "ms";
    });

    if (reduced || !("IntersectionObserver" in window)) {
      items.forEach(function (el) {
        el.classList.add("is-inview");
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-inview");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -6% 0px" }
    );

    items.forEach(function (el) {
      observer.observe(el);
    });
  }

  /* ------------------------------------------------------------ 逐字祝福信 */

  function createLetter() {
    var paper = $("#paper");
    var sizer = $("#letter-sizer");
    var live = $("#letter-typed");
    var sign = $("#letter-sign");
    var ps = $("#letter-ps");
    var statusEl = $("#letter-status");
    var dots = $("#typing-dots");
    var btn = $("#letter-skip");
    var accessible = $("#letter-accessible");
    var cfgLetter = CFG.letter || {};
    var statusCfg = cfgLetter.status || {};
    var typingCfg = cfgLetter.typing || {};

    if (!paper || !sizer || !live || !btn) {
      return { enableObserver: function () {} };
    }

    var paragraphs = [];
    var state = "idle"; // idle | typing | done
    var timer = null;
    var startTimer = null;
    var runId = 0;
    var observer = null;

    function num(value, fallback) {
      var n = Number(value);
      return isFinite(n) ? n : fallback;
    }

    function getParagraphs() {
      return (Array.isArray(cfgLetter.paragraphs) ? cfgLetter.paragraphs : [])
        .map(function (p) {
          return fillTokens(p);
        })
        .filter(function (p) {
          return p.length > 0;
        });
    }

    function setup() {
      paragraphs = getParagraphs();
      sizer.innerHTML = "";
      paragraphs.forEach(function (text) {
        sizer.appendChild(h("p", "", text));
      });
      if (accessible) {
        accessible.innerHTML = "";
        accessible.appendChild(h("p", "", fillTokens(cfgLetter.greeting || "")));
        paragraphs.forEach(function (text) {
          accessible.appendChild(h("p", "", text));
        });
      }
      reset();
    }

    function reset() {
      runId += 1;
      window.clearTimeout(timer);
      window.clearTimeout(startTimer);
      state = "idle";
      live.innerHTML = "";
      paper.classList.remove("is-complete");
      if (sign) sign.classList.remove("is-shown");
      if (ps) ps.classList.remove("is-shown");
      if (dots) dots.classList.remove("is-paused");
      if (statusEl) statusEl.textContent = statusCfg.typing || "正在书写…";
      btn.disabled = true;
      btn.textContent = statusCfg.skip || "直接展开全文";
    }

    function finish() {
      runId += 1;
      window.clearTimeout(timer);
      window.clearTimeout(startTimer);
      state = "done";
      paragraphs = getParagraphs();
      live.innerHTML = "";
      paragraphs.forEach(function (text) {
        live.appendChild(h("p", "", text));
      });
      paper.classList.add("is-complete");
      if (sign) sign.classList.add("is-shown");
      if (ps) ps.classList.add("is-shown");
      if (dots) dots.classList.add("is-paused");
      if (statusEl) statusEl.textContent = statusCfg.done || "书写完成";
      btn.disabled = false;
      btn.textContent = statusCfg.replay || "再读一遍";
    }

    function start() {
      if (state === "typing") return;
      runId += 1;
      window.clearTimeout(timer);
      window.clearTimeout(startTimer);

      paragraphs = getParagraphs();
      state = "typing";
      live.innerHTML = "";
      paper.classList.remove("is-complete");
      if (sign) sign.classList.remove("is-shown");
      if (ps) ps.classList.remove("is-shown");
      if (dots) dots.classList.remove("is-paused");
      if (statusEl) statusEl.textContent = statusCfg.typing || "正在书写…";
      btn.disabled = false;
      btn.textContent = statusCfg.skip || "直接展开全文";

      if (!paragraphs.length || reduced) {
        finish();
        return;
      }

      var myRun = runId;
      var charDelay = Math.max(0, num(typingCfg.charDelay, 36));
      var jitter = Math.max(0, num(typingCfg.jitter, 16));
      var commaDelay = Math.max(0, num(typingCfg.commaDelay, 90));
      var periodDelay = Math.max(0, num(typingCfg.periodDelay, 190));
      var paragraphDelay = Math.max(0, num(typingCfg.paragraphDelay, 360));
      var startDelay = Math.max(0, num(typingCfg.startDelay, 420));

      var pi = 0;
      var ci = 0;
      var chars = Array.from(paragraphs[0]);
      var pEl = document.createElement("p");
      live.appendChild(pEl);

      function advance() {
        if (myRun !== runId) return;
        if (pi >= paragraphs.length) {
          finish();
          return;
        }
        if (ci < chars.length) {
          var ch = chars[ci];
          ci += 1;
          pEl.textContent += ch;
          var delay = charDelay + Math.random() * jitter;
          if ("。！？!?".indexOf(ch) !== -1) delay += periodDelay;
          else if ("，、；：,;:".indexOf(ch) !== -1 || ch === "…") delay += commaDelay;
          timer = window.setTimeout(advance, delay);
        } else {
          pi += 1;
          if (pi < paragraphs.length) {
            ci = 0;
            chars = Array.from(paragraphs[pi]);
            pEl = document.createElement("p");
            live.appendChild(pEl);
            timer = window.setTimeout(advance, paragraphDelay);
          } else {
            finish();
          }
        }
      }

      timer = window.setTimeout(advance, startDelay);
    }

    btn.addEventListener("click", function () {
      if (state === "typing") finish();
      else if (state === "done" || state === "idle") start();
    });

    function enableObserver() {
      if (observer || state !== "idle") return;
      if (reduced || !("IntersectionObserver" in window)) {
        finish();
        return;
      }
      observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            observer.disconnect();
            observer = null;
            window.clearTimeout(startTimer);
            startTimer = window.setTimeout(function () {
              if (state === "idle") start();
            }, 300);
          });
        },
        { threshold: 0.15, rootMargin: "0px 0px -10% 0px" }
      );
      observer.observe(paper);
    }

    setup();
    return { enableObserver: enableObserver };
  }

  /* ------------------------------------------------------------ 夜空烟花 */

  function updateSkyCounter() {
    if (!els.skyCount) return;
    els.skyCount.textContent = String(skyCount);
    els.skyCount.classList.remove("is-bump");
    void els.skyCount.offsetWidth;
    els.skyCount.classList.add("is-bump");
  }

  function showSkyToast(text, strong) {
    if (!els.skyToast || !text) return;
    window.clearTimeout(skyToastHideTimer);
    els.skyToast.textContent = text;
    els.skyToast.classList.remove("is-show", "is-finale");
    void els.skyToast.offsetWidth;
    els.skyToast.classList.toggle("is-finale", !!strong);
    els.skyToast.classList.add("is-show");
    skyToastHideTimer = window.setTimeout(
      function () {
        els.skyToast.classList.remove("is-show");
      },
      strong ? 3900 : 2600
    );
  }

  function skyStageArea() {
    var w = window.innerWidth;
    var h = window.innerHeight;
    var top = 118;
    var bottom = h * 0.68;
    if (els.skyStage) {
      var r = els.skyStage.getBoundingClientRect();
      var vt = Math.max(r.top, 108);
      var vb = Math.min(r.bottom, h - 96);
      if (vb - vt > 80) {
        top = vt;
        bottom = vb;
      }
    }
    return { w: w, h: h, top: top, bottom: bottom };
  }

  function getSkyPoint(xRatio, yRatio) {
    var area = skyStageArea();
    var x = (xRatio === undefined ? rand(0.18, 0.82) : xRatio) * area.w + rand(-0.03, 0.03) * area.w;
    var y = area.top + (area.bottom - area.top) * (yRatio === undefined ? rand(0.24, 0.62) : yRatio);
    return { x: clamp(x, 44, area.w - 44), y: clamp(y, 112, area.h * 0.7) };
  }

  function emitSkyFirework(options) {
    if (!fx) return;
    options = options || {};
    var w = window.innerWidth;
    var h = window.innerHeight;
    var x = clamp(options.x === undefined ? w / 2 : options.x, 26, w - 26);
    var y = clamp(options.y === undefined ? h * 0.34 : options.y, 100, h * 0.74);

    skyCount += 1;
    updateSkyCounter();
    if (els.sky) els.sky.classList.add("has-fireworks");

    fx.launch(x, y, {
      shape: options.shape || "peony",
      colors: options.colors || ["gold", "rose"]
    });

    var every = Number(CFG.sky && CFG.sky.finaleEvery);
    if (!isFinite(every) || every < 1) every = 0;
    var isFinale = every > 0 && skyCount % every === 0;

    if (isFinale) {
      var center = getSkyPoint(0.5, 0.5);
      var text = fillTokens((CFG.sky && CFG.sky.finaleText) || (CFG.friend && CFG.friend.nickname) || "00");
      fx.finale(center.x, center.y, text);
      if (els.skyCount) {
        els.skyCount.classList.add("is-special");
        window.setTimeout(function () {
          els.skyCount.classList.remove("is-special");
        }, 1100);
      }
      showSkyToast(fillTokens((CFG.sky && CFG.sky.finaleMessage) || "彩蛋掉落 ✦ 「{text}」专属烟花已点亮"), true);
    } else if (options.toast) {
      showSkyToast(fillTokens(options.toast), false);
    }
  }

  function onSkyClick(event) {
    if (event.target.closest("button, a, input, select, textarea, label")) return;
    var selection = window.getSelection ? String(window.getSelection()) : "";
    if (selection.length > 0) return;

    var w = window.innerWidth;
    var h = window.innerHeight;
    var x = clamp(event.clientX, 30, w - 30);
    var y = clamp(event.clientY, 108, h * 0.74);
    var shapes = ["peony", "peony", "ring", "willow"];
    var palettes = [
      ["gold", "rose"],
      ["rose", "lilac"],
      ["sky", "gold"],
      ["lilac", "sky"],
      ["gold", "cream"],
      ["rose", "gold"]
    ];
    var messages = (CFG.sky && CFG.sky.clickMessages) || [];
    emitSkyFirework({
      x: x,
      y: y,
      shape: pick(shapes),
      colors: pick(palettes),
      toast: messages.length ? pick(messages) : ""
    });
  }

  function onWishClick(event) {
    var btn = event.target.closest(".wish-card");
    if (!btn) return;
    var list = (CFG.sky && CFG.sky.wishes) || [];
    var index = parseInt(btn.getAttribute("data-wish"), 10);
    var wish = list[index];
    if (!wish) return;

    var ratioX = [0.3, 0.5, 0.7][index % 3];
    var point = getSkyPoint(ratioX, index % 2 === 0 ? 0.42 : 0.34);

    btn.classList.remove("is-launched");
    void btn.offsetWidth;
    btn.classList.add("is-launched");
    window.setTimeout(function () {
      btn.classList.remove("is-launched");
    }, 720);

    emitSkyFirework({
      x: point.x,
      y: point.y,
      shape: wish.shape || "peony",
      colors: Array.isArray(wish.colors) && wish.colors.length ? wish.colors : ["gold", "rose"],
      toast: fillTokens((CFG.sky && CFG.sky.wishToast) || "「{title}」已寄给夜空 ✦", { title: fillTokens(wish.title || "") })
    });
  }

  /* ------------------------------------------------------------ 隐藏彩蛋弹窗 */

  function openModal(trigger) {
    if (modalOpen || !els.modal) return;
    if (introState !== "done" && introState !== "disabled") return;

    modalOpen = true;
    modalLastFocus = trigger || document.activeElement;
    els.modal.classList.add("is-open");
    els.modal.setAttribute("aria-hidden", "false");
    setContentInert(true);
    setScrollLocked(true);

    window.setTimeout(
      function () {
        if (els.modalClose) els.modalClose.focus({ preventScroll: true });
      },
      80
    );

    if (fx) {
      var rect = els.modalDialog ? els.modalDialog.getBoundingClientRect() : null;
      var cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      var cy = rect ? rect.top + 70 : window.innerHeight / 2;
      fx.confetti(cx, cy, { count: 36, angle: -Math.PI / 2, spread: 0.95, speedMin: 5, speedMax: 11 });
    }

    if (!eggToastShown) {
      eggToastShown = true;
      showToast(fillTokens((CFG.egg && CFG.egg.toast) || ""), 3600);
    }
  }

  function closeModal(restoreFocus) {
    if (!modalOpen || !els.modal) return;
    modalOpen = false;
    els.modal.classList.remove("is-open");
    els.modal.setAttribute("aria-hidden", "true");
    setContentInert(false);
    setScrollLocked(false);

    if (restoreFocus !== false && modalLastFocus && typeof modalLastFocus.focus === "function") {
      try {
        modalLastFocus.focus({ preventScroll: true });
      } catch (err) {
        modalLastFocus.focus();
      }
    }
    modalLastFocus = null;
  }

  /* ------------------------------------------------------------ 首屏互动 */

  function onHeroFirework() {
    if (!fx) return;
    var w = window.innerWidth;
    var h = window.innerHeight;
    fx.launch(w * 0.42, h * 0.31, { shape: "peony", colors: ["gold", "rose"], count: 96 });
    window.setTimeout(function () {
      if (fx) fx.launch(w * 0.73, h * 0.27, { shape: "ring", colors: ["lilac", "sky"] });
    }, 190);

    if (!firstFireworkToastShown) {
      firstFireworkToastShown = true;
      showToast(fillTokens((CFG.hero && CFG.hero.firstFireworkToast) || "第一朵烟花，为你点亮 ✦"), 3000);
    }
  }

  function onBadgeClick() {
    if (!fx || !els.heroBadge) return;
    var rect = els.heroBadge.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height * 0.46;

    fx.launch(cx, Math.max(140, Math.min(cy, window.innerHeight * 0.55)), {
      shape: "ring",
      colors: ["gold", "rose", "cream"],
      power: 0.92
    });
    fx.confetti(cx, cy, { count: 28, angle: -Math.PI / 2, spread: 1.05, speedMin: 5, speedMax: 11 });

    var now = Date.now();
    if (now - badgeToastAt > 1400) {
      badgeToastAt = now;
      showToast(fillTokens((CFG.hero && CFG.hero.badgeToast) || ""), 3100);
    }
  }

  /* ------------------------------------------------------------ 入场动画 */

  function clearIntroTimers() {
    introTimers.forEach(function (id) {
      window.clearTimeout(id);
    });
    introTimers = [];
    if (introFinishTimer) {
      window.clearTimeout(introFinishTimer);
      introFinishTimer = null;
    }
  }

  function introLater(fn, delay) {
    var id = window.setTimeout(fn, delay);
    introTimers.push(id);
    return id;
  }

  function resetIntroVisual() {
    if (!els.intro) return;
    clearIntroTimers();
    els.intro.classList.remove("is-opening", "is-counting", "is-revealing", "is-done", "is-final-step");
    els.intro.removeAttribute("aria-hidden");
    els.intro.style.pointerEvents = "";
    if (els.introOpen) els.introOpen.classList.remove("is-pressed");
    if (els.introCount) {
      els.introCount.textContent = "";
      els.introCount.className = "intro__count-num";
    }
    if (els.introFinal) {
      els.introFinal.textContent = "";
      els.introFinal.classList.remove("is-show");
    }
    if (els.introAction) {
      els.introAction.textContent = fillTokens((CFG.intro && CFG.intro.action) || "轻触火漆印，拆开这封信");
    }
  }

  function showIntroIdle() {
    resetIntroVisual();
    introState = "idle";
    setScrollLocked(true);
    setContentInert(true);
  }

  function focusIntroPrimary() {
    window.setTimeout(function () {
      if (introState === "idle" && els.introOpen) {
        try {
          els.introOpen.focus({ preventScroll: true });
        } catch (err) {
          els.introOpen.focus();
        }
      }
    }, 90);
  }

  function showCount(text, isFinal) {
    if (!els.introCount) return;
    els.introCount.textContent = text;
    els.introCount.className = "intro__count-num" + (isFinal ? " is-final" : "");
    void els.introCount.offsetWidth;
    els.introCount.classList.add("is-pop");
    if (els.intro) els.intro.classList.toggle("is-final-step", !!isFinal);
    if (els.introFinal) {
      els.introFinal.textContent = isFinal ? fillTokens((CFG.intro && CFG.intro.finalLabel) || "零点已至 · 生日快乐") : "";
      els.introFinal.classList.toggle("is-show", !!isFinal);
    }
  }

  function beginOpening() {
    if (introState !== "idle") return;
    introState = "opening";
    var intro = CFG.intro || {};
    if (els.intro) els.intro.classList.add("is-opening");
    if (els.introOpen) els.introOpen.classList.add("is-pressed");
    if (els.introAction) els.introAction.textContent = fillTokens(intro.openingHint || "轻轻一触，惊喜正在赶来…");

    if (fx && els.introOpen) {
      var rect = els.introOpen.getBoundingClientRect();
      fx.burst(rect.left + rect.width / 2, rect.top + rect.height / 2, {
        shape: "ring",
        colors: ["gold", "cream", "rose"],
        power: 0.72
      });
    }

    if (reduced) {
      introLater(function () {
        revealSite(true);
      }, 140);
      return;
    }

    var seq = Array.isArray(intro.sequence) && intro.sequence.length ? intro.sequence.map(String) : ["3", "2", "1", "00"];
    var firstDelay = 560;
    var gap = 520;

    introLater(function () {
      if (els.intro) els.intro.classList.add("is-counting");
    }, firstDelay - 150);

    seq.forEach(function (item, index) {
      var isFinal = index === seq.length - 1;
      introLater(function () {
        showCount(item, isFinal);
      }, firstDelay + index * gap);
    });

    var finalAt = firstDelay + (seq.length - 1) * gap;
    introLater(function () {
      revealSite(true);
    }, finalAt + 800);
  }

  function revealSite(celebrate) {
    if (introState === "done" || introState === "disabled" || introState === "revealing") return;
    clearIntroTimers();
    introState = "revealing";

    var intro = els.intro;
    if (intro) {
      intro.style.pointerEvents = "none";
      intro.classList.add("is-revealing");
    }

    setScrollLocked(false);
    setContentInert(false);
    root.classList.add("is-ready");
    if (letter) letter.enableObserver();

    if (celebrate && fx && !reduced) {
      window.setTimeout(function () {
        if (fx) fx.celebrate();
      }, 170);
    }

    var delay = reduced ? 70 : 1180;
    introFinishTimer = window.setTimeout(function () {
      introFinishTimer = null;
      introState = "done";
      if (intro) {
        intro.classList.add("is-done");
        intro.setAttribute("aria-hidden", "true");
        intro.style.pointerEvents = "";
      }
      var h1 = $("#hero-title");
      if (h1) {
        try {
          h1.focus({ preventScroll: true });
        } catch (err) {
          h1.focus();
        }
      }
    }, delay);
  }

  function activateWithoutIntro() {
    introState = "disabled";
    clearIntroTimers();
    if (els.intro) {
      els.intro.classList.add("is-done");
      els.intro.setAttribute("aria-hidden", "true");
      els.intro.style.pointerEvents = "";
    }
    setScrollLocked(false);
    setContentInert(false);
    root.classList.add("is-ready");
    if (letter) letter.enableObserver();
  }

  function replayIntro() {
    if (CFG.intro && CFG.intro.enabled === false) {
      showToast("入场动画已在 config.js 中关闭", 2600);
      return;
    }
    if (modalOpen) closeModal(false);

    resetIntroVisual();
    setScrollLocked(true);
    setContentInert(true);
    jumpToTop();
    introState = "idle";
    focusIntroPrimary();
  }

  function initIntro() {
    var search = window.location.search || "";
    var skipByParam = /[?&]skipintro(=|&|$)/i.test(search);
    var enabled = !(CFG.intro && CFG.intro.enabled === false) && !skipByParam;

    if (els.introOpen) els.introOpen.addEventListener("click", beginOpening);
    if (els.introSkip) {
      els.introSkip.addEventListener("click", function () {
        if (introState === "idle" || introState === "opening") revealSite(true);
      });
    }

    if (!enabled) {
      activateWithoutIntro();
      return;
    }

    showIntroIdle();
    jumpToTop();
    focusIntroPrimary();
  }

  /* ------------------------------------------------------------ 全局键盘 */

  function onKeydown(event) {
    if (modalOpen) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal();
      } else if (event.key === "Tab" && els.modalDialog) {
        trapFocus(els.modalDialog, event);
      }
      return;
    }

    if (introState === "idle" || introState === "opening") {
      if (event.key === "Tab" && els.introInner) {
        trapFocus(els.introInner, event);
        return;
      }
      if (event.key === "Enter" && introState === "idle") {
        if (document.activeElement === els.introSkip) return;
        event.preventDefault();
        beginOpening();
      }
    }
  }

  /* ------------------------------------------------------------ 初始化 */

  function cacheElements() {
    els = {
      intro: $("#intro"),
      introInner: $(".intro__inner"),
      introOpen: $("#intro-open"),
      introSkip: $("#intro-skip"),
      introAction: $("#intro-action-text"),
      introCount: $("#intro-count"),
      introFinal: $("#intro-count-final"),
      header: $("#site-header"),
      progressBar: $("#scroll-progress-bar"),
      heroBadge: $("#hero-badge"),
      heroFirework: $("#hero-firework"),
      letterBtn: $("#letter-skip"),
      sky: $("#sky"),
      skyStage: $("#sky-stage"),
      skyToast: $("#sky-toast"),
      skyCount: $("#sky-count"),
      skyWishes: $("#sky-wishes"),
      eggHeader: $("#egg-open-header"),
      eggSky: $("#egg-open-sky"),
      modal: $("#egg-modal"),
      modalDialog: $(".modal__dialog"),
      modalClose: $(".modal__close"),
      replay: $("#replay-intro"),
      toast: $("#toast"),
      toastText: $("#toast-text")
    };
  }

  function bindEvents() {
    if (els.heroFirework) els.heroFirework.addEventListener("click", onHeroFirework);
    if (els.heroBadge) els.heroBadge.addEventListener("click", onBadgeClick);

    if (els.sky) els.sky.addEventListener("click", onSkyClick);
    if (els.skyWishes) els.skyWishes.addEventListener("click", onWishClick);

    if (els.eggHeader) {
      els.eggHeader.addEventListener("click", function () {
        openModal(els.eggHeader);
      });
    }
    if (els.eggSky) {
      els.eggSky.addEventListener("click", function () {
        openModal(els.eggSky);
      });
    }
    if (els.modal) {
      els.modal.addEventListener("click", function (event) {
        if (event.target.closest("[data-modal-close]")) closeModal();
      });
    }
    if (els.replay) els.replay.addEventListener("click", replayIntro);

    document.addEventListener("keydown", onKeydown);
  }

  function init() {
    reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    cacheElements();
    applyConfig();

    if (window.BirthdayFireworks && $("#fx")) {
      fx = new window.BirthdayFireworks($("#fx"));
      fx.reduced = reduced;
    }

    initStarfield();

    letter = createLetter();
    initReveal();
    initScrollUI();
    bindEvents();
    initIntro();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
