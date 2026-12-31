/* The Watch page. Its contents are the JSON block in watch/index.html (<script id="watch-config">):
     channels: [{ "name", "about", "href" }]                           where to follow
     items:    [{ "type": "Video" or "Podcast", "title", "date": "2027-01-31", "about", "url", "image"? }]
   Newest first; the first item is shown large. A YouTube link gets its own picture and plays on the page
   (nothing loads from YouTube's player until someone presses play); any other link opens where it lives. */
(function () {
  'use strict';
  var cfg = JSON.parse(document.getElementById('watch-config').textContent);
  var MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var PLAY = '<span class="wa-play"><svg viewBox="0 0 22 24" aria-hidden="true"><path d="M0 0l22 12L0 24z"/></svg></span>';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function longDate(s) { var p = s.split('-'); return +p[2] + ' ' + MONTH[p[1] - 1] + ' ' + p[0]; }
  function youtube(url) { var m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|shorts\/|embed\/))([\w-]{11})/.exec(url); return m && m[1]; }
  function item(a, i) {
    var id = youtube(a.url), src = a.image || (id && 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg');
    var inner = (src ? '<img src="' + esc(src) + '" alt="" loading="lazy">' : '') + PLAY;
    var pic = id ? '<button type="button" class="wa-pic" data-yt="' + id + '" aria-label="Play: ' + esc(a.title) + '">' + inner + '</button>'
      : '<a class="wa-pic" href="' + esc(a.url) + '" tabindex="-1" aria-hidden="true">' + inner + '</a>';
    return '<article class="wa-item' + (i ? '' : ' lead') + '">' + pic + '<div><div class="wa-meta">' + esc(a.type) + (a.date ? ' · ' + longDate(a.date) : '') + '</div>' +
      '<h3><a href="' + esc(a.url) + '">' + esc(a.title) + '</a></h3>' + (a.about ? '<p>' + esc(a.about) + '</p>' : '') + '</div></article>';
  }
  var list = document.querySelector('[data-r="items"]'), chans = document.querySelector('[data-r="channels"]');
  if (cfg.items.length) list.innerHTML = cfg.items.map(item).join('');
  if (cfg.channels.length) chans.innerHTML = cfg.channels.map(function (c) {
    return '<a href="' + esc(c.href) + '"><b>' + esc(c.name) + '</b><span>' + esc(c.about) + '</span></a>';
  }).join('');
  list.addEventListener('click', function (e) {
    var b = e.target.closest('[data-yt]');
    if (!b) return;
    var box = document.createElement('div'), f = document.createElement('iframe');
    box.className = 'wa-pic';
    f.src = 'https://www.youtube-nocookie.com/embed/' + b.getAttribute('data-yt') + '?autoplay=1';
    f.title = b.getAttribute('aria-label').replace(/^Play: /, '');
    f.allow = 'autoplay; encrypted-media; picture-in-picture';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.allowFullscreen = true;
    box.appendChild(f);
    b.replaceWith(box);
    f.focus();
  });
})();
