/* Vela TV focus engine for web hosts — VIDAA / D-pad remote support.
 *
 * Drop-in, framework-agnostic: the Expo web build renders pressables as
 * role="button" divs with tabIndex, so arrow keys only need what a TV
 * platform's focus engine does natively — pick which element holds real DOM
 * focus next. Vela's own TV focus machinery (guided mode) takes it from there:
 * focus looks, focus memory, route focus and the Escape/Back scope stack all
 * run on real focus, exactly as they do for the native TV apps.
 *
 * Behaviour:
 *   - Arrow keys      move DOM focus spatially; an overlay ring marks the seat.
 *                     With no mounted element in that direction, the press
 *                     scrolls instead — home rows lazy-mount on scroll, so a
 *                     press past the edge reveals the next row, which the
 *                     following press then reaches.
 *   - OK / Enter      left to the focused element — the app's pressables
 *                     activate on Enter themselves
 *   - Back            a remote's Back (VIDAA 461, some builds 8/10009) is
 *                     offered to the app's Escape scope stack first (menus and
 *                     modals close); only an unconsumed press leaves the route
 *                     via history.back(), and at the root it passes through so
 *                     the TV can exit to the launcher. A keyboard Escape goes
 *                     to the app's own listener the same way.
 *   - Focus auto-follows DOM changes (MutationObserver) and moves the app
 *     makes itself (route focus, pointer presses — focusin)
 *   - Scroll containers follow the focused element
 *   - Open modal dialogs ([aria-modal="true"], role="alertdialog") trap focus
 *
 * Enable: VIDAA/SmartTV user agents get it automatically; anything else can
 * force it with ?tv=1 or flip localStorage.vela_tv_nav = "1". window.__velaTvNav
 * reports the detection so the bundle declares the host's TV focus mode. On
 * desktop every press is untouched: the engine is inert for normal web users.
 */
(function () {
  "use strict";
  if ('__velaTvNav' in window) return;
  var enabled = detectTV();
  window.__velaTvNav = enabled;

  // Plex endpoints are called client-side by the bundle, but a TV walled
  // garden cannot reach the open web (or LAN subnets it is not on) — route
  // them through the page's own origin. The server relays /api/v2/* to
  // plex.tv, and /__pms__/<host>/<path> to the named *.plex.direct server:
  // plex's own published URIs (a Plex Media Server, or Ether answering beside
  // one) are the only hosts the flow can produce, so this is not an open
  // relay — the server-side check pins the *.plex.direct suffix anyway.
  if (enabled && typeof window.fetch === 'function') {
    var realFetch = window.fetch;
    window.fetch = function (input, init) {
      try {
        var u = typeof input === 'string' ? input : input && input.url;
        if (u) {
          var target = null;
          if (u.indexOf('https://plex.tv/') === 0) target = location.origin + u.slice('https://plex.tv'.length);
          else if (/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.plex\.direct(:\d+)?\//.test(u)) {
            var m = new URL(u);
            target = location.origin + '/__pms__/' + m.host + m.pathname + m.search;
          }
          if (target) input = typeof input === 'string' ? target : new Request(target, input);
        }
      } catch (_) {}
      return realFetch.call(this, input, init);
    };
  }

  var FOCUSABLE = [
    'a[href]', 'button', '[role="button"]', '[role="link"]', '[role="tab"]',
    '[role="menuitem"]', '[role="option"]', '[role="switch"]', '[role="checkbox"]',
    '[role="radio"]', '[role="slider"]', 'input', 'select', 'textarea',
    '[tabindex="0"]', '[data-tv-focusable]'
  ].join(',');
  var BACK_CODES = { 8: 1, 461: 1, 10009: 1 };
  var DIR = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };
  var current = null;

  function detectTV() {
    try {
      if (/(vidaa|hisense|smart[-_ ]?tv|tizen|webos|netcast|bravia|maple)/i.test(navigator.userAgent)) return true;
      if (/[?&]tv=1\b/.test(location.search)) return true;
      return localStorage.getItem('vela_tv_nav') === '1';
    } catch (_) { return false; }
  }

  // The ring is a fixed overlay, never a class on app elements: styling the
  // seat's card (position:relative/z-index) re-anchors the skin's inset:0
  // overlay anchors and changes the very regions the scorer measures — each
  // press used to flip the geometry back, which looked like focus bouncing
  // between two spots.
  var ringEl = null, ringQueued = false;
  function ring() {
    if (!ringEl) {
      ringEl = document.createElement('div');
      ringEl.setAttribute('aria-hidden', 'true');
      ringEl.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;' +
        'border:3px solid #fff;border-radius:8px;box-sizing:border-box;display:none;' +
        'box-shadow:0 0 18px rgba(255,255,255,0.45);';
      document.documentElement.appendChild(ringEl);
    }
    return ringEl;
  }
  function repaint() {
    ringQueued = false;
    var t = current && document.contains(current) ? paintTarget(current) : null;
    var b = t && t.getBoundingClientRect();
    if (!b || b.width < 2 || b.height < 2) { if (ringEl) ringEl.style.display = 'none'; return; }
    var el = ring();
    el.style.display = 'block';
    el.style.left = (b.left - 4) + 'px';
    el.style.top = (b.top - 4) + 'px';
    el.style.width = (b.width + 8) + 'px';
    el.style.height = (b.height + 8) + 'px';
  }
  function queueRepaint() {
    if (ringQueued) return;
    ringQueued = true;
    requestAnimationFrame(repaint);
  }
  document.addEventListener('scroll', queueRepaint, true);
  window.addEventListener('resize', queueRepaint, true);

  /** The box the remote should treat the element as. The skin's press targets are
   * absolute overlay anchors (inset:0) whose own box can collapse to zero height;
   * the parent's box is the real region. */
  function rect(el) {
    var r = el.getBoundingClientRect();
    if ((r.width < 2 || r.height < 2) && el.parentElement) {
      var cs = getComputedStyle(el);
      if (cs.position === 'absolute' || cs.position === 'fixed') {
        var pr = el.parentElement.getBoundingClientRect();
        if (pr.width >= 2 && pr.height >= 2) return pr;
      }
    }
    return r;
  }

  function focusable(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    var r = rect(el);
    if (r.width < 2 || r.height < 2) return false;
    var cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || cs.pointerEvents === 'none') return false;
    return true;
  }

  // When a modal dialog is open, focus is trapped inside it.
  function modalRoot() {
    var mods = document.querySelectorAll('[aria-modal="true"],[role="alertdialog"]');
    for (var i = mods.length - 1; i >= 0; i--) if (focusable(mods[i])) return mods[i];
    return null;
  }

  /** An element the remote may sit on. tabindex="-1" is programmatic-only (a
   * route's skip-to-content landmark, the skin's directionalFocus:false
   * controls): never a directional target, and never a "focusable ancestor"
   * burying its children either — the page's <main tabindex="-1"> would
   * otherwise swallow every control on the screen. */
  function candidate(el) {
    if (!el || !el.matches || !el.matches(FOCUSABLE)) return false;
    if (el.getAttribute('tabindex') === '-1') return false;
    if (el.closest('[aria-hidden="true"],[inert]')) return false;
    // Same-page fragment links are skip-to-content aids, not D-pad targets.
    if (el.tagName === 'A' && (el.getAttribute('href') || '').charAt(0) === '#') return false;
    // Skip elements buried under a focusable ancestor — the ancestor owns the click.
    var p = el.parentElement, nested = false;
    while (p) {
      if (p.matches && p.matches(FOCUSABLE) && p.getAttribute('tabindex') !== '-1' && focusable(p)) { nested = true; break; }
      p = p.parentElement;
    }
    return !nested && focusable(el);
  }

  /** `seat` scopes buried targets: a small link wholly inside a card's region
   * ("Season 1", "Episode 2") is a real destination, not pointer detail — but
   * arrows should still land on the card first. So buried targets only join
   * the candidate set while the seat is their own card, letting a press
   * toward the label descend onto it; includeBuried lists them all (used when
   * re-matching a seat by identity, where strict keys can't collide). */
  function candidates(seat, includeBuried) {
    var modal = modalRoot();
    var all = document.querySelectorAll(FOCUSABLE), raw = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (modal && !modal.contains(el)) continue;
      if (candidate(el)) raw.push({ el: el, r: rect(el) });
    }
    var out = [];
    for (i = 0; i < raw.length; i++) {
      var it = raw[i], burier = null;
      if (it.r.height <= 24 || it.r.width <= 24) {
        for (var j = 0; j < raw.length; j++) {
          var o = raw[j];
          if (o === it) continue;
          var b = o.r;
          if (it.r.left >= b.left && it.r.right <= b.right &&
              it.r.top >= b.top && it.r.bottom <= b.bottom &&
              b.width * b.height > it.r.width * it.r.height * 2) { burier = o.el; break; }
        }
      }
      if (!burier || burier === seat || includeBuried) out.push(it.el);
    }
    return out;
  }

  function isTextInput(el) {
    if (!el) return false;
    var t = (el.tagName || '').toLowerCase();
    return t === 'input' || t === 'textarea' || el.isContentEditable;
  }

  function score(from, to, dir) {
    var a = rect(from), b = rect(to);
    var ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    var bx = b.left + b.width / 2, by = b.top + b.height / 2;
    var dx = bx - ax, dy = by - ay;
    var primary = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    if (primary <= 1) return -1;                       // must be strictly in that direction
    var secondary = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    // Overlap on the cross-axis cancels the misalignment penalty — but never
    // the directional distance itself: a far, perfectly-aligned element must
    // not beat a nearer one between here and there.
    var overlap = dir === 'left' || dir === 'right'
      ? Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
      : Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    return primary + Math.max(secondary * 2 - overlap * 3, 0);
  }

  function nearest(dir) {
    if (!current) return null;
    var best = null, bestScore = Infinity;
    var list = candidates(current);
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el === current) continue;
      var s = score(current, el, dir);
      if (s >= 0 && s < bestScore) { bestScore = s; best = el; }
    }
    return best;
  }

  /** No mounted element lies that way: rows and shelf items lazy-mount on
   * scroll, so a press past the edge scrolls the nearest container that can
   * move (a shelf for left/right, the page for up/down) to reveal the next
   * batch — which the following press then reaches. Without this the seat
   * dead-ends on the last mounted row and the page never scrolls. */
  function scrollPast(el, dir) {
    var vert = dir === 'up' || dir === 'down';
    for (var node = el; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
      var cs = getComputedStyle(node);
      if (!(vert ? /(auto|scroll)/.test(cs.overflowY) : /(auto|scroll)/.test(cs.overflowX))) continue;
      var max = vert ? node.scrollHeight - node.clientHeight : node.scrollWidth - node.clientWidth;
      if (max <= 4) continue;
      var pos = vert ? node.scrollTop : node.scrollLeft;
      var forward = dir === 'down' || dir === 'right';
      if (forward ? pos >= max - 4 : pos <= 4) continue;    // already at this edge — try the outer scroller
      var amt = Math.round((vert ? node.clientHeight : node.clientWidth) * 0.6);
      node.scrollBy(vert ? 0 : (forward ? amt : -amt), vert ? (forward ? amt : -amt) : 0);
      return;
    }
    var page = Math.round(innerHeight * 0.6);
    window.scrollBy(vert ? 0 : (dir === 'right' ? page : -page), vert ? (dir === 'down' ? page : -page) : 0);
  }

  function firstFocusable() {
    var list = candidates(null), best = null, area = -1;
    for (var i = 0; i < list.length; i++) {
      var r = rect(list[i]);
      if (r.top > innerHeight || r.bottom < 0) continue;
      var a = r.width * r.height;
      if (a > area) { area = a; best = list[i]; }
    }
    return best || list[0] || null;
  }

  var currentRect = null, currentKey = null;
  function keyOf(el) {
    return el && [el.getAttribute('role') || '', el.getAttribute('aria-label') || '', el.getAttribute('href') || ''].join('\u0001');
  }
  // RN-web re-renders swap focused nodes (a row re-render loses the anchor).
  // The seat is the logical target, not the node: re-seat prefers a candidate
  // with the same identity nearest where it was — firstFocusable would pick
  // the biggest card and visibly bounce the seat back.
  function sameSeat() {
    if (!currentKey) return null;
    var list = candidates(current, true), best = null, bestD = Infinity;
    for (var i = 0; i < list.length; i++) {
      if (keyOf(list[i]) !== currentKey) continue;
      if (!currentRect) return list[i];
      var r = rect(list[i]);
      var d = Math.abs(r.left - currentRect.left) + Math.abs(r.top - currentRect.top);
      if (d < bestD) { bestD = d; best = list[i]; }
    }
    return best;
  }
  // The ring belongs on the element owning the region the seat covers — an
  // overlay anchor's own box can be degenerate while its parent is the card.
  function paintTarget(el) {
    var r = el.getBoundingClientRect();
    if ((r.width < 2 || r.height < 2) && el.parentElement) {
      var cs = getComputedStyle(el);
      if (cs.position === 'absolute' || cs.position === 'fixed') return el.parentElement;
    }
    return el;
  }

  /** Move the ring without touching DOM focus (the app moved focus itself). */
  function mark(el) {
    if (current !== el) {
      current = el || null;
      currentKey = keyOf(current);
      currentRect = current ? rect(current) : null;
    }
    repaint();
  }

  /** Move the ring and real DOM focus. Real focus is the interface the app
   * already understands: its focus styles, focus memory and route focus all
   * read it, and Enter then activates the element by itself. */
  function focus(el) {
    if (current === el) return;
    var old = current;
    mark(el);
    if (old) { try { old.blur(); } catch (_) {} }
    if (!current) return;
    // A custom target without a tab order still needs to be DOM-focusable.
    if (current.tabIndex < 0) current.tabIndex = 0;
    try { current.focus({ preventScroll: true }); } catch (_) { try { current.focus(); } catch (_) {} }
    try { current.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {}
  }

  function clickFocused() {
    if (!current) return;
    if (typeof current.click === 'function') current.click();
    else current.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }

  var held = {};
  document.addEventListener('keyup', function (e) { held[e.keyCode || e.which || e.key] = false; }, true);
  window.addEventListener('blur', function () { held = {}; }, true);
  // keyCode covers VIDAA's CEF; e.key is the fallback for newer engines.
  var KEY_DIR = { ArrowLeft: 'left', ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down' };
  function dirOf(e) { return DIR[e.keyCode || e.which] || KEY_DIR[e.key] || null; }
  function isBack(e) {
    var code = e.keyCode || e.which;
    return !!(BACK_CODES[code] || e.key === 'Escape' || e.key === 'BrowserBack' || e.key === 'GoBack');
  }

  // The ring follows real focus wherever it lands — the app's own route focus,
  // a pointer press, Tab — not just seats this engine picked.
  document.addEventListener('focusin', function (e) {
    if (!enabled || e.target === current) return;
    var el = e.target;
    // Whatever really holds focus is the seat — an overlay anchor's box can
    // measure degenerate while it genuinely owns the card's region.
    if (el && el.nodeType === 1 && el.matches(FOCUSABLE) && el.getAttribute('tabindex') !== '-1' &&
        !el.closest('[aria-hidden="true"],[inert]')) mark(el);
  }, true);

  document.addEventListener('keydown', function (e) {
    // Fully inert until a TV is detected: native arrows, Enter and Back untouched.
    if (!enabled) return;
    var code = e.keyCode || e.which || e.key;
    // One action per physical press: this CEF build does not set e.repeat,
    // so held keys arrive as fresh keydowns. Ignore the key until keyup.
    if (!e.__velaEscape) {
      if (held[code]) { e.preventDefault(); e.stopPropagation(); return; }
      held[code] = true;
    }
    if (isBack(e)) {
      // In a text field, Back is the browser/OS's job (IME close).
      if (isTextInput(document.activeElement)) return;
      // A keyboard Escape is settled after the app's own scope stack has had
      // it (the bubble listener below), so a menu or modal can close first.
      if (e.key === 'Escape') return;
      // A remote's Back is never the Escape the app's scope stack listens
      // for: offer it one before treating the press as "leave the route".
      var esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
      esc.__velaEscape = true;
      document.dispatchEvent(esc);
      if (esc.defaultPrevented || modalRoot()) { e.preventDefault(); e.stopPropagation(); return; }
      if (history.length > 1) { e.preventDefault(); e.stopPropagation(); history.back(); }
      // At the root page, let the event through so VIDAA can exit to the launcher.
      return;
    }
    var dir = dirOf(e);
    var isOk = code === 13 || e.key === 'Enter';
    if (!dir && !isOk) return;
    reseats = 0;
    // The app may have moved real focus since the last press (route focus, a
    // click, Tab): the remote picks up from wherever focus actually is.
    var dom = document.activeElement;
    if (dom && dom !== document.body && dom !== current && dom.nodeType === 1 &&
        dom.matches(FOCUSABLE) && dom.getAttribute('tabindex') !== '-1' &&
        !dom.closest('[aria-hidden="true"],[inert]')) mark(dom);
    if (isOk) {
      // A really-focused element answers Enter itself — RN-web presses fire on
      // Enter, links navigate, inputs take it. Click only as a fallback for a
      // seat that never gained DOM focus.
      if (dom && dom !== document.body) return;
      if (current) { e.preventDefault(); clickFocused(); }
      return;
    }
    if (!current || !document.contains(current)) {
      e.preventDefault(); e.stopPropagation(); focus(sameSeat() || firstFocusable()); return;
    }
    // Inside text inputs, Left/Right edit the caret; Up/Down leave the field.
    if (isTextInput(current) && (dir === 'left' || dir === 'right')) return;
    e.preventDefault();
    e.stopPropagation();
    var next = nearest(dir);
    if (next) focus(next);
    else scrollPast(current, dir);
  }, true);

  // The keyboard Escape this engine does not consume (see the capture handler):
  // settled once every listener has had it — the app's Escape scope stack
  // (menus, modals) gets first claim, then it means "leave the route".
  document.addEventListener('keydown', function (e) {
    if (!enabled || e.key !== 'Escape' || e.__velaEscape || e.defaultPrevented || isTextInput(document.activeElement)) return;
    setTimeout(function () {
      if (e.defaultPrevented) return;
      if (modalRoot()) return;         // an unscoped dialog is still not "leave the route"
      if (history.length > 1) history.back();
    });
  });

  // Re-seat if the focused node was re-rendered away (RN-web swaps nodes often)
  // or a modal opened over it — deferred and capped: focusing scrolls the
  // replacement into view, which can redraw the tree again, and a churning
  // route would otherwise re-seat forever without yielding.
  var reseats = 0, reseatTimer = 0;
  function seatLost() {
    if (!enabled) return false;
    // Real focus is ground truth: a node swap or an app redirect leaves focus
    // on the replacement — adopt it instead of re-seating.
    var ae = document.activeElement;
    if (ae && ae !== document.body && ae !== current && ae.nodeType === 1 &&
        ae.matches(FOCUSABLE) && ae.getAttribute('tabindex') !== '-1' &&
        !ae.closest('[aria-hidden="true"],[inert]')) { mark(ae); return false; }
    if (!current) return false;
    var modal = modalRoot();
    if (!document.contains(current) || !!current.closest('[aria-hidden="true"],[inert]') ||
        (modal && !modal.contains(current))) return true;
    // A focused element stays the seat even with a degenerate box; only an
    // unfocused dead box counts as lost.
    if (!focusable(current)) return document.activeElement !== current;
    return false;
  }
  new MutationObserver(function () {
    if (reseatTimer || !seatLost()) return;
    reseatTimer = setTimeout(function () {
      reseatTimer = 0;
      if (!seatLost()) return;
      // Past the cap the tree is churning: adopt wherever real focus is, and
      // stop refocusing — any key re-seats.
      if (++reseats > 8) {
        var ae = document.activeElement;
        mark(ae && ae !== document.body && ae.nodeType === 1 ? ae : null);
        return;
      }
      focus(sameSeat() || firstFocusable());
    }, 60);
  }).observe(document.documentElement, {
    childList: true, subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'inert', 'aria-modal', 'aria-hidden', 'tabindex', 'disabled', 'aria-disabled']
  });
})();
