/* Britain Elects website: shared header and footer.
   Every page has <div data-site-header data-active="polls"></div> and <div data-site-footer></div>;
   change the navigation here and it changes on every page. */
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
  window.BE_SITE = { root: ROOT, style: STYLE, on: on };

  var NAV = [
    { id: 'polls', label: 'Polls', href: ROOT + 'polls/' },
    { id: 'leaders', label: 'Leaders', href: ROOT + 'leaders/' },
    { id: 'predicts', label: 'Britain Predicts', href: 'https://glasgow46239.github.io/britainpredicts/' },
    { id: 'substack', label: 'Substack', href: 'https://britainelects.substack.com' }
  ];

  function header(el) {
    var active = el.getAttribute('data-active');
    el.outerHTML =
      '<header class="site-header"><div class="wrap">' +
      '<a class="brand" href="' + ROOT + '"><img src="' + STYLE + 'logo/wordmark.svg" alt="Britain Elects" width="243" height="26"></a>' +
      '<nav aria-label="Main">' + NAV.map(function (n) {
        return '<a href="' + n.href + '"' + (n.id === active ? ' aria-current="page"' : '') + '>' + n.label + '</a>';
      }).join('') + '</nav></div></header>';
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
})();
