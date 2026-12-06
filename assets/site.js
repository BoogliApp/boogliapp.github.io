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

  // App buttons open a page with both stores; a phone goes straight to its own store.
  (function () {
    var ua = navigator.userAgent, key = /Android/i.test(ua) ? 'android' : (/iPhone|iPad|iPod/i.test(ua) ? 'ios' : '');
    if (!key) return;
    document.querySelectorAll('a.app-link').forEach(function (a) { if (a.dataset[key]) a.href = a.dataset[key]; });
  })();
})();
