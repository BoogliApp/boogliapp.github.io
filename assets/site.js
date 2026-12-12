(function () {
  // Fade things in as they scroll into view.
  var items = document.querySelectorAll('.fx');
  if ('IntersectionObserver' in window) {
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -5% 0px' });
    items.forEach(function (el) { seen.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  // Phone menu.
  var burger = document.querySelector('.burger'), menu = document.getElementById('menu');
  function setMenu(open) {
    menu.hidden = !open;
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.body.style.overflow = open ? 'hidden' : '';
  }
  burger.addEventListener('click', function () { setMenu(menu.hidden); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) setMenu(false); });
  window.addEventListener('resize', function () { if (window.innerWidth > 767 && !menu.hidden) setMenu(false); });

  // Contact form: posts to the form service if one is set, otherwise opens the visitor's email app.
  document.querySelectorAll('form.contact').forEach(function (form) {
    var note = form.querySelector('.form-note');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      if (form._gotcha.value) return;
      var action = form.getAttribute('action'), to = form.dataset.mailto;
      var name = form.first_name.value.trim() + ' ' + form.last_name.value.trim();
      if (action) {
        note.textContent = 'Sending…';
        fetch(action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } })
          .then(function (r) { if (!r.ok) throw new Error(); form.reset(); note.textContent = 'Thank you! Your message was sent.'; })
          .catch(function () { note.textContent = 'Sorry, that did not send. Please try again.'; });
      } else if (to) {
        location.href = 'mailto:' + to + '?subject=' + encodeURIComponent('Message from ' + name) +
          '&body=' + encodeURIComponent(form.message.value + '\n\n' + name + '\n' + form.email.value);
        note.textContent = 'Your email app should open with the message ready to send.';
      } else {
        note.textContent = 'This form is not connected yet.';
      }
    });
  });

  // Product photos: clicking a thumbnail shows it large.
  document.querySelectorAll('.shots').forEach(function (box) {
    var main = box.querySelector('.shot-main img');
    box.querySelectorAll('.shot-thumbs button').forEach(function (b) {
      b.addEventListener('click', function () {
        var img = b.querySelector('img');
        main.src = img.src; main.alt = img.alt;
        box.querySelectorAll('.shot-thumbs button').forEach(function (x) { x.removeAttribute('aria-current'); });
        b.setAttribute('aria-current', 'true');
      });
    });
  });

  // Newsletter: opens the visitor's email app with a sign-up request.
  document.querySelectorAll('form.news-form').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      location.href = 'mailto:' + form.dataset.mailto + '?subject=' + encodeURIComponent('Add me to the Boogli list') +
        '&body=' + encodeURIComponent('Please add ' + form.email.value + ' to the Boogli list.');
      form.querySelector('.form-note').textContent = 'Your email app should open with the request ready to send.';
    });
  });

  // Arrows on carousels and slideshows.
  document.querySelectorAll('.carousel, .slides').forEach(function (box) {
    var strip = box.querySelector('ul'), prev = box.querySelector('.car-prev'), next = box.querySelector('.car-next');
    function step() {
      var first = strip.querySelector('li');
      return first ? first.getBoundingClientRect().width + (parseFloat(getComputedStyle(strip).columnGap) || 0) : strip.clientWidth;
    }
    function update() {
      prev.disabled = strip.scrollLeft < 4;
      next.disabled = strip.scrollLeft > strip.scrollWidth - strip.clientWidth - 4;
    }
    prev.addEventListener('click', function () { strip.scrollBy({ left: -step(), behavior: 'smooth' }); });
    next.addEventListener('click', function () { strip.scrollBy({ left: step(), behavior: 'smooth' }); });
    strip.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  });
  // Scene parallax: tells each scene how far its section has scrolled, so its layers can move at different speeds.
  (function () {
    var scenes = document.querySelectorAll('.scene');
    if (!scenes.length || !window.requestAnimationFrame || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var sec = scenes[0].closest('.heroes') || scenes[0].closest('.sec'), queued = false;
    function update() {
      queued = false;
      var r = sec.getBoundingClientRect(), y = Math.min(Math.max(-r.top, 0), r.height).toFixed(1) + 'px';
      scenes.forEach(function (s) { s.style.setProperty('--sy', y); });
    }
    function ask() { if (!queued) { queued = true; requestAnimationFrame(update); } }
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    update();
  })();

  // The opening carousel: arrows and dots move the strip; the dots follow swipes.
  document.querySelectorAll('.heroes').forEach(function (box) {
    var track = box.querySelector('.heroes-track'), prev = box.querySelector('.car-prev'), next = box.querySelector('.car-next');
    var dots = box.querySelectorAll('.heroes-dots button'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function at() { return Math.round(track.scrollLeft / (track.clientWidth || 1)); }
    function go(i) { track.scrollTo({ left: i * track.clientWidth, behavior: calm ? 'auto' : 'smooth' }); }
    function update() {
      var i = at();
      prev.disabled = i <= 0; next.disabled = i >= dots.length - 1;
      dots.forEach(function (d, n) { if (n === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    }
    prev.addEventListener('click', function () { go(at() - 1); });
    next.addEventListener('click', function () { go(at() + 1); });
    dots.forEach(function (d, n) { d.addEventListener('click', function () { go(n); }); });
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  });

  // Shipping by ZIP: asks the shop helper for USPS postage, then opens Stripe's checkout with that postage.
  // If the helper cannot be reached, the Buy button keeps its plain link (flat shipping).
  document.querySelectorAll('form.ship').forEach(function (form) {
    var buy = form.parentNode.querySelector('a.btn.buy'), out = form.querySelector('.ship-out'), zip = form.querySelector('input');
    var api = form.dataset.shop, item = form.dataset.item, quoted = null;
    if (!buy || !window.fetch) return;
    form.hidden = false;
    function say(text, bad) { out.textContent = text; out.classList.toggle('bad', !!bad); }
    function money(cents) { return '$' + (cents / 100).toFixed(2); }
    function quote() {
      var z = zip.value.trim();
      if (!/^[0-9]{5}$/.test(z)) { say('Enter a 5-digit US ZIP code.', true); zip.focus(); return Promise.resolve(null); }
      if (quoted && quoted.zip === z) return Promise.resolve(quoted);
      say('Checking postage…');
      return fetch(api + '/rate?zip=' + z + '&item=' + encodeURIComponent(item)).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || !d.cents) { say((d && d.error) || 'Could not get shipping. Please try again.', true); return null; }
        quoted = d;
        say('Shipping to ' + d.zip + ': ' + money(d.cents) + (d.estimated ? ' (standard rate)' : ' (USPS Ground Advantage)'));
        return d;
      }).catch(function () { say('Could not get shipping just now. Buy now uses our standard rate.', true); return null; });
    }
    zip.addEventListener('input', function () { quoted = null; });
    form.addEventListener('submit', function (e) { e.preventDefault(); quote(); });
    buy.addEventListener('click', function (e) {
      if (buy.dataset.plain) return;                      // helper failed earlier: let the plain link work
      e.preventDefault();
      if (!zip.value.trim()) { say('Enter your ZIP code to see shipping.', true); zip.focus(); return; }
      buy.setAttribute('aria-busy', 'true');
      quote().then(function (d) {
        if (!d) { buy.removeAttribute('aria-busy'); if (!/^[0-9]{5}$/.test(zip.value.trim())) return; buy.dataset.plain = '1'; return; }
        return fetch(api + '/checkout', { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ zip: d.zip, item: item }) }).then(function (r) { return r.json(); }).then(function (c) {
          if (c && c.url) { location.href = c.url; return; }
          throw new Error('no checkout');
        });
      }).catch(function () {
        buy.removeAttribute('aria-busy'); buy.dataset.plain = '1';
        say('Checkout hit a snag. Press Buy now again to use our standard rate.', true);
      });
    });
  });

  // Shopping cart (12 Dec 2026): kept in this browser (localStorage). Product pages get "Add to cart", the header
  // gets a cart link, /cart/ lists the monsters, quotes postage for a ZIP (one package per monster) and opens Stripe's
  // checkout for the whole cart through the shop helper. Up to 3 of each; preorders ship on their own date.
  (function () {
    var KEY = 'boogli-cart', MAX = 3, script = document.querySelector('script[src*="assets/site.js"]');
    if (!script || !window.localStorage || !window.fetch) return;
    var root = script.getAttribute('src').replace(/assets\/site\.js.*$/, '');
    var ITEMS = {
      sludge: { name: 'Sludge', full: 'Sludge Monster Phone Stand', cents: 3999, img: 'assets/sludge-cutout.webp', url: 'store/p/sludge/', note: 'Ships now' },
      grumble: { name: 'Grumble', full: 'Grumble Monster Phone Stand', cents: 3999, img: 'assets/grumble-cutout.webp', url: 'store/p/grumble/', note: 'Preorder · ships in early February 2027', preorder: true }
    };
    function read() { try { var c = JSON.parse(localStorage.getItem(KEY) || '{}'); var o = {}; Object.keys(ITEMS).forEach(function (k) { var n = Math.min(MAX, Math.max(0, parseInt(c[k], 10) || 0)); if (n) o[k] = n; }); return o; } catch (e) { return {}; } }
    function write(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} badge(); }
    function count(c) { return Object.keys(c).reduce(function (s, k) { return s + c[k]; }, 0); }
    function money(cents) { return '$' + (cents / 100).toFixed(2); }
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    var API = (document.querySelector('[data-shop]') || { dataset: {} }).dataset.shop || 'https://boogli-shop.boogli.workers.dev';
    // Flat shipping for a cart, from the helper (the same numbers Stripe will charge).
    function shipping(c) {
      var p = Object.keys(c).map(function (k) { return k + ':' + c[k]; }).join(',');
      return fetch(API + '/rate?items=' + encodeURIComponent(p)).then(function (r) { return r.json(); }).then(function (d) { return d && d.cents != null ? d : null; }).catch(function () { return null; });
    }
    // Opens Stripe's checkout for the whole cart. onFail is called if it cannot.
    function checkoutNow(btn, onFail) {
      var c = read(); if (!count(c)) return;
      btn.disabled = true; btn.setAttribute('aria-busy', 'true');
      fetch(API + '/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: c }) })
        .then(function (r) { return r.json(); }).then(function (r) { if (r && r.url) { location.href = r.url; return; } throw new Error('no checkout'); })
        .catch(function () { btn.disabled = false; btn.removeAttribute('aria-busy'); onFail && onFail(); });
    }

    // Quantity stepper (− 1 +) used on product pages and in the cart. onChange gets the new number.
    function stepper(value, max, label, onChange) {
      var box = el('div', 'stepper'), minus = el('button', 'st-btn', '−'), plus = el('button', 'st-btn', '+'), num = el('output', 'st-num', String(value));
      box.setAttribute('role', 'group'); box.setAttribute('aria-label', label);
      minus.type = plus.type = 'button'; minus.setAttribute('aria-label', 'One fewer'); plus.setAttribute('aria-label', 'One more');
      num.setAttribute('aria-live', 'polite');
      function set(v) { value = Math.max(1, Math.min(max, v)); num.textContent = value; minus.disabled = value <= 1; plus.disabled = value >= max; }
      minus.addEventListener('click', function () { set(value - 1); onChange && onChange(value); });
      plus.addEventListener('click', function () { set(value + 1); onChange && onChange(value); });
      set(value); box.appendChild(minus); box.appendChild(num); box.appendChild(plus);
      box.get = function () { return value; };
      return box;
    }

    // Header link: shown once something is in the cart, and always on store and cart pages.
    var link = null, top = document.querySelector('header.top');
    if (top) {
      link = el('a', 'cart-link'); link.href = root + 'cart/';
      link.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg><span>Cart</span> <b><span>0</span></b>';
      var social = top.querySelector('.social'); top.insertBefore(link, social || null);
    }
    var always = /\/(store|cart)\//.test(location.pathname);
    function badge() {
      if (!link) return;
      var n = count(read());
      link.querySelector('b span').textContent = n;
      link.setAttribute('aria-label', 'Cart, ' + n + (n === 1 ? ' item' : ' items'));
      link.classList.toggle('on', n > 0 || always);
    }
    badge();

    // Slide-in panel after "Add to cart": what's in the cart, totals, Checkout and View cart. Esc, the close button
    // or a click outside closes it; focus goes into the panel and back to the button afterwards.
    var panel = null, lastFocus = null;
    function closePanel() { if (!panel) return; panel.classList.remove('open'); document.documentElement.classList.remove('panel-open'); setTimeout(function () { if (panel) panel.hidden = true; }, 250); if (lastFocus) lastFocus.focus(); }
    function openPanel(added) {
      var c = read(), keys = Object.keys(c);
      if (!panel) {
        panel = el('div', 'cart-panel'); panel.hidden = true;
        panel.innerHTML = '<div class="cp-back"></div><aside class="cp-box" role="dialog" aria-modal="true" aria-labelledby="cp-title" tabindex="-1"><div class="cp-head"><h2 id="cp-title">Added to your cart</h2><button type="button" class="cp-close" aria-label="Close">\u00d7</button></div><ul class="cp-list"></ul><dl class="cp-sum"></dl><p class="cp-msg" role="status"></p><button type="button" class="btn primary cp-go">Checkout</button><a class="btn cp-view">View cart</a><button type="button" class="cp-keep">Keep shopping</button></aside>';
        document.body.appendChild(panel);
        panel.querySelector('.cp-back').addEventListener('click', closePanel);
        panel.querySelector('.cp-close').addEventListener('click', closePanel);
        panel.querySelector('.cp-keep').addEventListener('click', closePanel);
        panel.querySelector('.cp-view').href = root + 'cart/';
        panel.querySelector('.cp-go').addEventListener('click', function () { checkoutNow(this, function () { panel.querySelector('.cp-msg').textContent = 'Checkout hit a snag. Please try again, or email hello@boogli.com.'; }); });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel && !panel.hidden) closePanel(); });
      }
      var list = panel.querySelector('.cp-list'), sum = panel.querySelector('.cp-sum'), sub = 0; list.textContent = ''; panel.querySelector('.cp-msg').textContent = '';
      keys.forEach(function (k) {
        var it = ITEMS[k], li = el('li', k === added ? 'just' : ''), img = el('img'); img.src = root + it.img; img.alt = ''; img.width = 64; img.height = 64;
        var t = el('div'); t.appendChild(el('strong', null, it.name)); t.appendChild(el('span', null, 'Qty ' + c[k] + ' \u00b7 ' + it.note));
        li.appendChild(img); li.appendChild(t); li.appendChild(el('span', 'cp-amt', money(it.cents * c[k]))); list.appendChild(li); sub += it.cents * c[k];
      });
      sum.innerHTML = '<dt>Subtotal</dt><dd>' + money(sub) + '</dd><dt>Shipping</dt><dd class="sh">\u2026</dd><dt class="total">Total</dt><dd class="total tt">' + money(sub) + '</dd>';
      shipping(c).then(function (d) { if (!d) { sum.querySelector('.sh').textContent = 'At checkout'; return; } sum.querySelector('.sh').textContent = money(d.cents); sum.querySelector('.tt').textContent = money(sub + d.cents); });
      lastFocus = document.activeElement; panel.hidden = false;
      requestAnimationFrame(function () { panel.classList.add('open'); document.documentElement.classList.add('panel-open'); panel.querySelector('.cp-box').focus(); });
    }

    // Product pages (owner, 12 Dec 2026): one way to buy. A quantity picker and an "Add to cart" button replace the
    // ZIP box and the Buy now / Preorder now link, which stay in the page for visitors without scripts.
    document.querySelectorAll('form.ship[data-item]').forEach(function (form) {
      var item = form.dataset.item, buy = form.parentNode.querySelector('a.btn.buy');
      if (!ITEMS[item] || !buy) return;
      form.hidden = true; form.classList.add('replaced'); buy.hidden = true; buy.style.display = 'none';
      var wrap = el('div', 'add-row'), sel = stepper(1, MAX, 'Quantity of ' + ITEMS[item].name), add = el('button', 'btn primary add', 'Add to cart');
      var msg = el('p', 'added'); msg.setAttribute('role', 'status'); add.type = 'button';
      wrap.appendChild(sel); wrap.appendChild(add);
      buy.parentNode.insertBefore(wrap, buy); buy.parentNode.insertBefore(msg, buy);
      var note = buy.parentNode.querySelector('.buy-note');
      if (note) note.textContent = ITEMS[item].preorder ? 'Preorder: charged at checkout, ships in early February 2027. Flat-rate shipping: $9.99 for one, $14.99 for two, $19.99 for three.'
                                                   : 'Flat-rate shipping: $9.99 for one, $14.99 for two, $19.99 for three. Secure checkout by Stripe.';
      add.addEventListener('click', function () {
        var c = read(), have = c[item] || 0, want = sel.get(), n = Math.min(MAX, have + want);
        msg.textContent = '';
        if (have >= MAX) { msg.appendChild(document.createTextNode('You already have ' + MAX + ' ' + ITEMS[item].name + ' in your cart, the most for one order. ')); }
        else {
          c[item] = n; write(c);
          // The button itself confirms for a moment, then goes back to "Add to cart".
          add.textContent = '\u2713 Added to cart'; add.classList.add('done'); add.disabled = true;
          clearTimeout(add._t); add._t = setTimeout(function () { add.textContent = 'Add to cart'; add.classList.remove('done'); add.disabled = false; }, 1800);
          if (n < have + want) msg.appendChild(document.createTextNode(MAX + ' is the most per order. '));
          openPanel(item);
          return;
        }
        var a = el('a', 'btn go-cart', 'View cart and check out'); a.href = root + 'cart/'; msg.appendChild(a);
      });
    });

    // Cart page.
    var box = document.getElementById('cart');
    if (!box) return;
    var api = box.dataset.shop, quoted = null;
    function draw() {
      var c = read(), keys = Object.keys(c);
      box.textContent = '';
      if (!keys.length) {
        if (box._io) { box._io.disconnect(); box._io = null; }
        var oldBar = document.querySelector('.cart-bar'); if (oldBar) oldBar.classList.remove('show');
        var p = el('p', 'cart-empty', 'Your cart is empty. '); var a = el('a', null, 'Meet the monsters'); a.href = root + 'store/'; p.appendChild(a); box.appendChild(p); return;
      }
      var list = el('ul', 'cart-rows'), sub = 0;
      keys.forEach(function (k) {
        var it = ITEMS[k], n = c[k], row = el('li', 'cart-row');
        var img = el('img'); img.src = root + it.img; img.alt = ''; img.width = 96; img.height = 96;
        var info = el('div'), nm = el('a', 'nm', it.full); nm.href = root + it.url; info.appendChild(nm); info.appendChild(el('span', 'note', it.note));
        var qty = el('div', 'qty-cell'), sel = stepper(n, MAX, 'Quantity of ' + it.name, function (v) { var c2 = read(); c2[k] = v; write(c2); quoted = null; draw(); });
        var rm = el('button', 'rm', 'Remove'); rm.type = 'button';
        rm.addEventListener('click', function () { var c2 = read(); delete c2[k]; write(c2); quoted = null; draw(); });
        qty.appendChild(sel); qty.appendChild(rm);
        sub += it.cents * n;
        row.appendChild(img); row.appendChild(info); row.appendChild(qty); row.appendChild(el('div', 'amt', money(it.cents * n)));
        list.appendChild(row);
      });
      box.appendChild(list);
      var sum = el('div', 'cart-sum');
      var pre = keys.filter(function (k) { return ITEMS[k].preorder; }), now = keys.filter(function (k) { return !ITEMS[k].preorder; });
      if (pre.length && now.length) sum.appendChild(el('p', 'cart-split', 'Your order ships in two parts: ' + now.map(function (k) { return ITEMS[k].name; }).join(' and ') +
        ' ships now, and ' + pre.map(function (k) { return ITEMS[k].name; }).join(' and ') + ' ships in early February 2027. Shipping is charged for each shipment.'));
      var out = el('p', 'ship-out cart-ship'); out.setAttribute('role', 'status');
      function say(t, bad) { out.textContent = t; out.classList.toggle('bad', !!bad); }
      var dl = el('dl'); dl.innerHTML = '<dt>Subtotal</dt><dd>' + money(sub) + '</dd><dt>Shipping</dt><dd class="sh">…</dd><dt class="total">Total</dt><dd class="total tt">' + money(sub) + '</dd>';
      var go = el('button', 'btn primary checkout', 'Checkout'); go.type = 'button';
      sum.appendChild(dl); sum.appendChild(out); sum.appendChild(go);
      sum.appendChild(el('p', 'buy-note', 'Flat-rate shipping by USPS Ground Advantage within the United States. Secure checkout by Stripe; you enter your address there.'));
      box.appendChild(sum);
      var itemsParam = keys.map(function (k) { return k + ':' + c[k]; }).join(',');
      function show(d) { dl.querySelector('.sh').textContent = money(d.cents); dl.querySelector('.tt').textContent = money(sub + d.cents); }
      function quote() {
        if (quoted && quoted.items === itemsParam) return Promise.resolve(quoted);
        return fetch(api + '/rate?items=' + encodeURIComponent(itemsParam)).then(function (r) { return r.json(); }).then(function (d) {
          if (!d || d.cents == null) { say((d && d.error) || 'Could not work out shipping. Please try again.', true); return null; }
          d.items = itemsParam; quoted = d; say(''); show(d); return d;
        }).catch(function () { say('Could not reach checkout just now. Please try again.', true); return null; });
      }
      go.addEventListener('click', function () { checkoutNow(go, function () { say('Checkout hit a snag. Please try again, or email hello@boogli.com.', true); }); });
      // Phones: a bar fixed to the bottom with the total and Checkout, shown while the main button is out of view.
      var bar = document.querySelector('.cart-bar');
      if (!bar) { bar = el('div', 'cart-bar'); bar.innerHTML = '<span class="cb-total"></span><button type="button" class="btn primary">Checkout</button>'; document.body.appendChild(bar);
        bar.querySelector('button').addEventListener('click', function () { checkoutNow(this, function () { say('Checkout hit a snag. Please try again, or email hello@boogli.com.', true); }); }); }
      var setBar = function (t) { bar.querySelector('.cb-total').textContent = 'Total ' + t; };
      setBar(money(sub));
      var oldShow = show; show = function (d) { oldShow(d); setBar(money(sub + d.cents)); };
      if (window.IntersectionObserver) { if (box._io) box._io.disconnect(); box._io = new IntersectionObserver(function (en) { bar.classList.toggle('show', !en[0].isIntersecting && go.isConnected && count(read()) > 0); }); box._io.observe(go); }
      quote();
    }
    draw();
    window.addEventListener('storage', function (e) { if (e.key === KEY) { quoted = null; draw(); badge(); } });
  })();

  // App buttons open a page with both stores; a phone goes straight to its own store.
  (function () {
    var ua = navigator.userAgent, key = /Android/i.test(ua) ? 'android' : (/iPhone|iPad|iPod/i.test(ua) ? 'ios' : '');
    if (!key) return;
    document.querySelectorAll('a.app-link').forEach(function (a) { if (a.dataset[key]) a.href = a.dataset[key]; });
  })();
})();
