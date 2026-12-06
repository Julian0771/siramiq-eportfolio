/* ============================================================================
   SiramIQ · e-Portfolio — behaviour layer
   TTTM2213 Mobile Application Programming · ZHU LIYU · A206734

   Everything here is progressive enhancement. With JavaScript disabled the
   page is already complete: navigation works, every card, video, reflection
   and link is visible, and the current section is marked in the markup.
   ========================================================================== */
(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;
  root.classList.add("js");

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  var canMove = function () { return !reduceMotion.matches; };

  var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
  var caf = window.cancelAnimationFrame || clearTimeout;

  /* ------------------------------------------------------------------ *
   * 1. Sticky navigation: travelling highlight + current section + progress
   * ------------------------------------------------------------------ */
  var header = doc.querySelector("header.nav");
  var nav = header && header.querySelector("nav[aria-label]");
  var pill = nav && nav.querySelector(".nav-pill");
  var bar = header && header.querySelector(".reader-progress");

  var pairs = nav
    ? Array.prototype.map.call(nav.querySelectorAll('a[href^="#"]'), function (link) {
        return { link: link, section: doc.getElementById(link.hash.slice(1)) };
      }).filter(function (p) { return p.section; })
    : [];

  var activeIndex = -1;
  var pillFrame = 0;
  var scrollFrame = 0;

  function placePill() {
    pillFrame = 0;
    if (!pill || !nav || activeIndex < 0 || !pairs[activeIndex]) return;

    var link = pairs[activeIndex].link;
    var x = link.offsetLeft;
    var y = link.offsetTop;
    var w = link.offsetWidth;
    var h = link.offsetHeight;

    if (!w || !h) { return; }

    pill.style.width = w + "px";
    pill.style.height = h + "px";
    pill.style.transform = "translate(" + x + "px," + y + "px)";
    nav.classList.add("has-pill");
    pill.style.opacity = "1";
  }

  function schedulePill() {
    if (!pillFrame) pillFrame = raf(placePill);
  }

  function setActive(index) {
    if (index === activeIndex) return;
    if (activeIndex >= 0 && pairs[activeIndex]) {
      pairs[activeIndex].link.removeAttribute("aria-current");
    }
    activeIndex = index;
    if (pairs[index]) {
      pairs[index].link.setAttribute("aria-current", "location");
      schedulePill();
    }
  }

  function readScroll() {
    scrollFrame = 0;
    if (!header) return;

    var total = doc.documentElement.scrollHeight;
    var max = total - window.innerHeight;
    var y = window.pageYOffset || doc.documentElement.scrollTop || 0;

    if (bar) {
      header.style.setProperty("--read-progress", max > 0 ? Math.min(y / max, 1).toFixed(4) : 0);
    }

    if (!pairs.length) return;

    var threshold = header.getBoundingClientRect().bottom + 26;
    var current = 0;
    for (var i = 0; i < pairs.length; i++) {
      if (pairs[i].section.getBoundingClientRect().top <= threshold) current = i;
    }
    if (Math.ceil(y + window.innerHeight) >= total - 2) current = pairs.length - 1;

    setActive(current);
  }

  function scheduleRead() {
    if (!scrollFrame) scrollFrame = raf(readScroll);
  }

  if (header) {
    window.addEventListener("scroll", scheduleRead, { passive: true });
    window.addEventListener("resize", scheduleRead, { passive: true });
    window.addEventListener("hashchange", scheduleRead);
    if (bar) header.style.setProperty("--read-progress", 0);
    readScroll();
  }

  /* the pill has to be measured after the webfonts settle */
  window.addEventListener("resize", schedulePill, { passive: true });
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(schedulePill);
  window.addEventListener("load", schedulePill);

  /* ------------------------------------------------------------------ *
   * 2. Reveal on approach — content is visible by default, this only
   *    adds a short fade for elements that come up from below the fold.
   * ------------------------------------------------------------------ */
  var revealables = doc.querySelectorAll(
    ".sec-head, .card, .chips li, .res li, .prose p"
  );

  if (revealables.length) {
    var counters = [];
    var mark = function (el, index) {
      el.setAttribute("data-reveal", "");
      el.style.setProperty("--i", Math.min(index, 6));
    };

    // stagger siblings inside the same parent, so grids cascade
    Array.prototype.forEach.call(revealables, function (el) {
      var parent = el.parentNode;
      var slot = -1;
      for (var i = 0; i < counters.length; i++) {
        if (counters[i].parent === parent) { slot = i; break; }
      }
      if (slot === -1) {
        counters.push({ parent: parent, n: 0 });
        slot = counters.length - 1;
      }
      mark(el, counters[slot].n);
      counters[slot].n++;
    });

    if ("IntersectionObserver" in window && canMove()) {
      var io = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (!entries[i].isIntersecting) continue;
          entries[i].target.classList.add("is-in");
          io.unobserve(entries[i].target);
        }
      // trigger slightly *before* the element enters the viewport, so the
      // reader never sees a solid element blink out and fade back in
      }, { rootMargin: "0px 0px 8% 0px", threshold: 0 });

      Array.prototype.forEach.call(revealables, function (el) { io.observe(el); });

      var settle = function () {
        if (canMove()) return;
        Array.prototype.forEach.call(revealables, function (el) {
          el.classList.add("is-in");
          io.unobserve(el);
        });
      };
      if (reduceMotion.addEventListener) {
        reduceMotion.addEventListener("change", settle);
      } else if (reduceMotion.addListener) {
        reduceMotion.addListener(settle);
      }
    } else {
      Array.prototype.forEach.call(revealables, function (el) {
        el.classList.add("is-in");
      });
    }
  }

  /* ------------------------------------------------------------------ *
   * 3. The printed plate leans towards the pointer
   * ------------------------------------------------------------------ */
  var hero = doc.getElementById("home");
  var art = doc.querySelector(".hero-art");

  /* pause the slow ambient loops while the hero is off screen */
  if (hero && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      hero.classList.toggle("is-resting", !entries[0].isIntersecting);
    }).observe(hero);
  }

  if (hero && art && finePointer.matches && canMove()) {
    var targetX = 0;
    var targetY = 0;
    var shownX = 0;
    var shownY = 0;
    var tiltFrame = 0;
    var tilting = false;

    var renderTilt = function () {
      tiltFrame = 0;
      shownX += (targetX - shownX) * 0.18;
      shownY += (targetY - shownY) * 0.18;
      hero.style.setProperty("--mx", shownX.toFixed(3));
      hero.style.setProperty("--my", shownY.toFixed(3));
      if (Math.abs(targetX - shownX) > 0.004 || Math.abs(targetY - shownY) > 0.004) {
        tiltFrame = raf(renderTilt);
      } else {
        tilting = false;
      }
    };

    var onMove = function (event) {
      if (!canMove()) return;
      var box = art.getBoundingClientRect();
      if (!box.width || !box.height) return;
      targetX = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width / 2) / (box.width / 2)));
      targetY = Math.max(-1, Math.min(1, (event.clientY - box.top - box.height / 2) / (box.height / 2)));
      if (!tilting) { tilting = true; tiltFrame = raf(renderTilt); }
    };

    var onLeave = function () {
      targetX = 0;
      targetY = 0;
      if (!tilting) { tilting = true; tiltFrame = raf(renderTilt); }
    };

    hero.addEventListener("pointermove", onMove, { passive: true });
    hero.addEventListener("pointerleave", onLeave, { passive: true });
    window.addEventListener("blur", onLeave);

    var reset = function () {
      targetX = 0;
      targetY = 0;
      shownX = 0;
      shownY = 0;
      if (tiltFrame) { caf(tiltFrame); tiltFrame = 0; tilting = false; }
      hero.style.setProperty("--mx", 0);
      hero.style.setProperty("--my", 0);
    };

    if (reduceMotion.addEventListener) reduceMotion.addEventListener("change", reset);
    else if (reduceMotion.addListener) reduceMotion.addListener(reset);
  }

  /* ------------------------------------------------------------------ *
   * 4. Cards: a soft light follows the pointer
   * ------------------------------------------------------------------ */
  if (finePointer.matches) {
    Array.prototype.forEach.call(doc.querySelectorAll("article.card"), function (card) {
      var frame = 0;
      var lastEvent = null;
      var paint = function () {
        frame = 0;
        if (!lastEvent) return;
        var box = card.getBoundingClientRect();
        card.style.setProperty("--px", (lastEvent.clientX - box.left).toFixed(0) + "px");
        card.style.setProperty("--py", (lastEvent.clientY - box.top).toFixed(0) + "px");
      };
      card.addEventListener("pointermove", function (event) {
        lastEvent = event;
        if (!frame) frame = raf(paint);
      }, { passive: true });
    });
  }

  /* ------------------------------------------------------------------ *
   * 5. Back to the top, once the fold is behind the reader
   * ------------------------------------------------------------------ */
  var toTop = doc.querySelector(".to-top");
  if (toTop) {
    var toTopFrame = 0;
    var syncToTop = function () {
      toTopFrame = 0;
      var y = window.pageYOffset || doc.documentElement.scrollTop || 0;
      toTop.classList.toggle("is-on", y > window.innerHeight * 0.75);
    };
    window.addEventListener("scroll", function () {
      if (!toTopFrame) toTopFrame = raf(syncToTop);
    }, { passive: true });
    syncToTop();
  }
})();
