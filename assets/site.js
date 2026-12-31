/* Britain Elects website: shared header and footer.
   Every page has <div data-site-header data-active="polls"></div> and <div data-site-footer></div>;
   change the navigation here and it changes on every page.

   TRACKERS below is the one list of poll trackers. It fills the Polls drop-down and the index at polls/
   (<div data-tracker-index></div>). To add a tracker, add a line; leave out `menu` to keep it off the
   drop-down while still listing it in the index. */
(function () {
  var STYLE = 'https://glasgow46239.github.io/style/';
  var me = document.currentScript || document.querySelector('script[src*="assets/site.js"]');
  var ROOT = me.src.replace(/assets\/site\.js.*$/, '');
  /* Text colour for type on a filled tile: white, or the ink on light colours (the style guide's rule).
     Works from the hex, so it also covers fills that aren't parties (e.g. the ink Net tile). */
  function on(hex) {
    var lum = function (h) {
      var c = [1, 3, 5].map(function (i) { var x = parseInt(h.substr(i, 2), 16) / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return '#FFFFFF';
    var L = lum(hex), ink = '#1A1A1A';
    return 1.05 / (L + 0.05) >= (L + 0.05) / (lum(ink) + 0.05) ? '#FFFFFF' : ink;
  }

  var TRACKERS = [
    { group: 'Voting intention', items: [
      { href: 'polls/westminster/', name: 'Westminster', title: 'Westminster voting intention', about: 'All voters, by age, social grade, nation and region', menu: true }
    ] },
    { group: 'Party leaders', items: [
      { href: 'polls/leaders/', name: 'Leaders compared', title: 'Party leaders compared', about: 'Who is Britain’s most popular party leader?', menu: true },
      { href: 'polls/leaders/burnham/', name: 'Andy Burnham', about: 'With every prime minister since 1997 compared', menu: true },
      { href: 'polls/leaders/badenoch/', name: 'Kemi Badenoch', about: 'With Leaders of the Opposition since 2005 compared', menu: true },
      { href: 'polls/leaders/farage/', name: 'Nigel Farage', about: 'Positive and negative views', menu: true },
      { href: 'polls/leaders/davey/', name: 'Ed Davey', about: 'Positive and negative views', menu: true },
      { href: 'polls/leaders/polanski/', name: 'Zack Polanski', about: 'Positive and negative views', menu: true }
    ] },
    { group: 'Issues', items: [
      { href: 'polls/economy/', name: 'The economy', about: 'Which party do voters trust most?', menu: true },
      { href: 'polls/rejoin/', name: 'Rejoining the EU', about: 'Remain or Leave, then Rejoin or Stay out, since 2015', menu: true },
      { href: 'polls/independence/', name: 'Scottish independence', about: 'Should Scotland be an independent country?', menu: true }
    ] }
  ];
  window.BE_SITE = { root: ROOT, style: STYLE, on: on, trackers: TRACKERS };

  var NAV = [
    { id: 'polls', label: 'Polls', href: ROOT + 'polls/', menu: TRACKERS },
    { id: 'predicts', label: 'Model', href: ROOT + 'predicts/' },
    { id: 'watch', label: 'Watch', href: ROOT + 'watch/' },
    { id: 'about', label: 'About', href: ROOT + 'about/' },
    { id: 'contact', label: 'Contact', href: ROOT + 'contact/' }
  ];
  var here = location.href.replace(/[?#].*$/, '').replace(/index\.html$/, '');
  /* aria-current: "page" on the link to this very page, "true" on the section it belongs to */
  function current(href, inSection) { return href === here ? ' aria-current="page"' : inSection ? ' aria-current="true"' : ''; }

  function menuHTML(n) {
    return '<div class="nav-menu" id="menu-' + n.id + '" hidden>' + n.menu.map(function (g) {
      var items = g.items.filter(function (t) { return t.menu; });
      return items.length ? '<div class="nav-group"><div class="nav-label">' + g.group + '</div>' + items.map(function (t) {
        return '<a href="' + ROOT + t.href + '"' + current(ROOT + t.href) + '>' + t.name + '</a>';
      }).join('') + '</div>' : '';
    }).join('') + '<a class="nav-all" href="' + n.href + '">All trackers &rarr;</a></div>';
  }
  function header(el) {
    var active = el.getAttribute('data-active');
    var box = document.createElement('div');
    box.innerHTML =
      '<header class="site-header"><div class="wrap">' +
      '<a class="brand" href="' + ROOT + '"><img src="' + STYLE + 'logo/wordmark.svg" alt="Britain Elects" width="243" height="26"></a>' +
      '<nav aria-label="Main">' + NAV.map(function (n) {
        var link = '<a href="' + n.href + '"' + current(n.href, n.id === active) + '>' + n.label + '</a>';
        return n.menu ? '<div class="nav-item">' + link +
          '<button type="button" class="nav-toggle" aria-expanded="false" aria-controls="menu-' + n.id + '" aria-label="Show the list of ' + n.label.toLowerCase() + '">' +
          '<svg aria-hidden="true" viewBox="0 0 10 6"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>' + menuHTML(n) + '</div>' : link;
      }).join('') + '</nav></div></header>';
    var head = box.firstChild;
    el.replaceWith(head);
    head.querySelectorAll('.nav-item').forEach(dropdown);
  }
  /* The drop-down opens on hover with a mouse, and from the arrow button by touch or keyboard. */
  function dropdown(item) {
    var btn = item.querySelector('.nav-toggle'), menu = item.querySelector('.nav-menu'), timer = null, byHover = false;
    function set(open) { clearTimeout(timer); menu.hidden = !open; btn.setAttribute('aria-expanded', open); if (!open) byHover = false; }
    item.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(timer);
      if (menu.hidden) { set(true); byHover = true; }
    });
    item.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'mouse' && byHover) timer = setTimeout(function () { set(false); }, 200);
    });
    // a click on the arrow while the mouse holds the menu open keeps it open
    btn.addEventListener('click', function () { if (byHover) byHover = false; else set(menu.hidden); });
    item.addEventListener('focusout', function (e) { if (e.relatedTarget && !item.contains(e.relatedTarget)) set(false); });
    document.addEventListener('pointerdown', function (e) { if (!item.contains(e.target)) set(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || menu.hidden) return;
      if (menu.contains(document.activeElement)) btn.focus();
      set(false);
    });
  }
  function trackerIndex(el) {
    el.innerHTML = TRACKERS.map(function (g) {
      return '<section class="dir-sec"><h2>' + g.group + '</h2><div class="dir">' + g.items.map(function (t) {
        return '<a href="' + ROOT + t.href + '"><b>' + (t.title || t.name) + '</b><span>' + t.about + '</span></a>';
      }).join('') + '</div></section>';
    }).join('');
  }
  function footer(el) {
    el.outerHTML =
      '<footer class="site-footer"><div class="wrap">' +
      '<img src="' + STYLE + 'logo/wordmark-mono-black.svg" alt="Britain Elects" width="168" height="18">' +
      '<span>Polling aggregates by Britain Elects. <a href="https://britainelects.substack.com">Read the Substack</a></span>' +
      '</div></footer>';
  }
  document.querySelectorAll('[data-site-header]').forEach(header);
  document.querySelectorAll('[data-site-footer]').forEach(footer);
  document.querySelectorAll('[data-tracker-index]').forEach(trackerIndex);
})();
