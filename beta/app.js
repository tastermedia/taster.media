// taster.media preview build. Single page, hash routes, data from ../videos.json.
(function () {
  'use strict';

  var EMAIL = 'taster@taster.media';
  // Booking form delivery: a Web3Forms access key for taster@taster.media. Empty means the form opens the visitor's email app instead.
  var FORM_KEY = '';
  var main = document.getElementById('main');
  var bar = document.getElementById('bar');
  var nf = new Intl.NumberFormat('en-US');
  var SHOWS = [], BY_ID = {}, ARTISTS = {}, VENUES = {};

  // A line or two about each band, shown under the band name on featured shows.
  // Keyed by the band's page name (lowercase, dashes). Bands without a line show none.
  var BLURBS = {
    'front-porch': 'Old-time acid jazz punk rock barn-burning bluegrass fusion out of Eureka Springs, Arkansas. Clawhammer banjo, mandolin, guitar and fiddle, built to make you stomp.',
    'east-nash-grass': 'A band of Nashville ringers who came up playing Monday nights at a little East Nashville bar, then took home IBMA New Artist of the Year in 2024.',
    'mountain-grass-unit': 'Four young pickers out of Birmingham, Alabama, with razor-sharp picking, plenty of improvising and four-part harmony.',
    'henhouse-prowlers': "Chicago's bluegrass ambassadors. They have carried the music to more than 30 countries and pick up folk songs wherever they land.",
    'leftover-salmon': 'The Boulder band that invented Polyethnic Cajun Slamgrass in 1989 and helped start the whole jamgrass scene.',
    'shadowgrass': "Virginia bluegrass that picks fast, sings big and writes songs you'll hum on the way home.",
    'improvement-movement': 'An Atlanta prog-rock quartet that bills itself as a social betterment campaign and a non-denominational cult. Angular, jumpy and eccentric, held together by four-part harmony.',
    'the-spooklights': 'Banjos and beats. Ozark string-band tradition run through homemade electronics.',
    'jingle-jam': 'The Front Range holiday party: more than 50 Americana players sharing one stage, with all ticket sales going to Sister Carmen.',
    'moonshroom': 'Kansas City Americana started by songwriters Lily B Moonflower and Jake Keegan. Bluegrass roots with cosmic grooves and rock and roll energy on top.',
    'kansas-city-bear-fighters': 'Kansas City crooners since the winter of 2007. Speakeasy ragtime on tenor banjo and doghouse bass, usually in costume, sometimes with a bear on stage.',
    'crying-uncle-bluegrass-band': 'Brothers Miles and Teo Quale out of Alameda, California, mixing bluegrass, Dawg music, jazz and their own tunes. IBMA Momentum Band of the Year in 2023.',
    'kingongolo-kiniata': "Kinshasa street rumba with an Afro-punk edge. They build their own percussion out of scrap pulled from the city's streets.",
    'old-sound': 'Three lifelong friends from Kansas City playing traditional and original folk. Campfire cozy one minute, way out exploring the next.',
    'rapidgrass': 'A Golden, Colorado band since 2012, playing fast and pulling from gypsy jazz, bluegrass, swing and classical. RockyGrass band contest winners in 2015.',
    'pert-near-sandstone': 'A Twin Cities string band named for the sandstone bluffs along the Mississippi. Old-time music played hard, with some city grit in it.',
    'the-hillbenders': 'A Springfield, Missouri quintet that won the Telluride band contest in 2009, then turned The Who\'s Tommy into a bluegrass opera.',
    'michael-cleveland': 'An Indiana fiddler who has won IBMA Fiddle Player of the Year again and again. Classic bluegrass on a five-string fiddle, with his band Flamekeeper.',
    'the-matchsellers-and-friends': 'Kansas City bluegrass started by Andrew Morris and Julie Bates, who met teaching English in Germany. Their records run as far out as a bluegrass space opera.',
    'mike-dillon-and-punkadelick': 'Percussionist Mike Dillon\'s punk-jazz vibraphone trio, with Brian Haas on keys and Nikki Glaspie on drums.',
    'tall-tall-trees': 'Mike Savino\'s psychedelic electric banjo project out of Asheville, North Carolina. Loops, bows and mallets on a banjo.',
    'magoo': 'Denver progressive bluegrass that calls itself bluegrass with lasers. Runners-up at the Telluride band contest, big on three-part harmony and long jams.',
    'clusterpluck': 'A Southern Illinois string band from the St. Louis Metro East, throwing bluegrass, folk, rock and country into one big stew.',
    'falling-fences': 'A St. Louis band of old friends with a long Sunday residency at McGurk\'s and an annual run of St. Patrick\'s Day shows.',
    'silas-herman-and-the-tone-unit': 'Silas Herman\'s band out of Nederland, Colorado, mixing new acoustic, folk, bluegrass and a little psychedelia.',
    'whiskey-for-the-lady': 'A six-piece from Platte County in the Kansas City area, playing what they call foot-stomping metal-grass. Fast, groovy and not too serious.'
  };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- small helpers ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function slug(s) { return String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function fmtDate(d) { if (d && d.yearOnly) return String(d.getUTCFullYear()); return d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : ''; }
  function views(n) { return n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'K views' : n + ' views'; }
  function thumb(id, big) { return 'https://i.ytimg.com/vi/' + id + '/' + (big ? 'maxresdefault' : 'hqdefault') + '.jpg'; }
  // Big covers: try the full-HD cover, then the standard one, then the always-there small one.
  // YouTube answers a missing cover with a 120x90 grey "no picture" image instead of an error,
  // so check the size that actually arrived.
  window.__coverFix = function (img) {
    var steps = ['maxresdefault', 'sddefault', 'hqdefault'];
    var cur = steps.findIndex(function (k) { return img.src.indexOf('/' + k + '.jpg') > -1; });
    if (cur > -1 && cur < steps.length - 1 && (img.naturalWidth <= 120 || img.dataset.failed)) {
      img.src = img.src.replace('/' + steps[cur] + '.jpg', '/' + steps[cur + 1] + '.jpg');
    }
  };
  var ICON = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
    soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19.5 5.5a9 9 0 0 1 0 13"/></svg>'
  };

  // ---------- reading titles ----------
  // "Artist (live) from Venue YEAR - Full Show - 4k Multicam - SBD"
  // "Artist (live) from Winfield 2024 - Stage 5 in Fabulous 360!"
  var VENUE_ALIASES = { 'rotterdam bluegrass fest': 'Rotterdam Bluegrass Festival', 'rotterdam bluegrass': 'Rotterdam Bluegrass Festival',
    'stockyards brewing co.': 'Stockyards Brewing', 'stockyards brewing co': 'Stockyards Brewing', 'the royal frenchmen': 'The Royal Frenchmen' };
  function parse(v) {
    var t = v.title;
    var am = t.match(/^(.+?)\s*\(live\)/i);
    var artistRaw = am ? am[1].trim() : t.split(' - ')[0];
    var artists = artistRaw.split(/\s+w\/\s*/i).map(function (s) { return s.trim(); }).filter(Boolean);
    var vm = t.match(/(?:\bfrom|\bsomewhere in|@|\bon)\s+(.+?)(?:\s+-\s+|\s+in\s+|$)/i);
    var venue = vm ? vm[1].trim() : '';
    var ym = venue.match(/\s+((?:19|20)\d\d)$/);
    if (ym) venue = venue.slice(0, ym.index);
    venue = VENUE_ALIASES[venue.toLowerCase()] || venue;
    var is360 = v.type === '360' || /360/.test(t);
    var cam = is360 ? '360' : (/single cam/i.test(t) ? 'Single Cam' : 'Multicam');
    var audio = (t.match(/\b(SBD|AUD|MTX|Cam Mic)\b/) || [])[1] || '';
    if (!audio && /soundboard audio/i.test(t)) audio = 'SBD';
    if (!audio && /audience mic audio/i.test(t)) audio = 'AUD';
    var parts = t.split(' - ').slice(1).filter(function (p) { return !/4k|multicam|single cam|^livestream$|^(\(almost\) |mostly )?full (show|set)$|^partial show$|^full album set$|^(SBD|AUD|MTX|Cam Mic)$|soundboard audio|audience mic audio/i.test(p); });
    var extra = parts.join(', ').replace(/\s+in Fabulous 360!?/i, '');
    var date = v.show_date ? new Date(v.show_date) : null;
    if (date && v.date_unknown) date.yearOnly = true; // only the year is known (early 2000s shows)
    return {
      id: v.id, title: t, views: v.views || 0, published: new Date(v.published), date: date,
      year: date ? date.getUTCFullYear() : null,
      artists: artists, artistLabel: artistRaw, venue: venue, venueSlug: slug(venue),
      cam: cam, audio: audio, extra: extra, full: /full show/i.test(t), collab: v.collab || '', live: !!v.livestream, heroStart: v.hero_start || 420, shownDate: date
    };
  }

  function index() {
    SHOWS.forEach(function (s) {
      BY_ID[s.id] = s;
      s.artists.forEach(function (a) {
        var k = slug(a);
        (ARTISTS[k] = ARTISTS[k] || { name: a, slug: k, shows: [] }).shows.push(s);
      });
      if (s.venue) (VENUES[s.venueSlug] = VENUES[s.venueSlug] || { name: s.venue, slug: s.venueSlug, shows: [] }).shows.push(s);
    });
  }

  var byViews = function (a, b) { return b.views - a.views; };
  var byNewest = function (a, b) { return b.published - a.published; };
  var byShowDate = function (a, b) { return (b.date || 0) - (a.date || 0); };
  var sum = function (list) { return list.reduce(function (t, s) { return t + s.views; }, 0); };

  // ---------- pieces ----------
  function tile(s, byVenue) {
    var badges = '';
    if (s.live) badges += '<span class="badge blive">Livestream</span>';
    if (s.cam === '360') badges += '<span class="badge b360">360°</span>';
    var line = [byVenue ? '' : s.venue, s.shownDate ? fmtDate(s.shownDate) : ''].filter(Boolean).join(', ');
    var collab = s.collab && s.artists.indexOf(s.collab) === -1 ? 'with ' + s.collab : '';
    var meta = [s.cam === '360' ? '360°' : s.cam, s.audio === 'SBD' ? 'SBD' : s.audio ? 'AUD' : '', collab].filter(Boolean).join(', ');
    return '<a class="tile" href="#/show/' + s.id + '">' +
      '<div class="thumb"><img loading="lazy" src="' + thumb(s.id) + '" alt="" onload="__coverFix(this)" onerror="this.dataset.failed=1;__coverFix(this)" />' + (badges ? '<div class="badges">' + badges + '</div>' : '') + '</div>' +
      '<h3>' + esc(byVenue ? (s.venue || s.artistLabel) : s.artistLabel) + '</h3>' +
      '<p class="meta">' + esc(meta) + '</p>' +
      '<p>' + esc(line) + (s.extra ? '<br>' + esc(s.extra) : '') + '</p>' +
      '</a>';
  }

  // A row with a single show reads as a mistake, so it becomes one wide card instead.
  function feature(s) {
    var blurb = BLURBS[slug(s.artists[0])] || '';
    var line = [s.venue, s.shownDate ? fmtDate(s.shownDate) : ''].filter(Boolean).join(', ');
    return '<a class="feature" href="#/show/' + s.id + '">' +
      '<div class="thumb"><img loading="lazy" src="' + thumb(s.id, true) + '" alt="" onload="__coverFix(this)" onerror="this.dataset.failed=1;__coverFix(this)" /><span class="feature-play">' + ICON.play + '</span></div>' +
      '<div class="feature-copy"><p class="meta">' + esc([s.live ? 'Livestream' : '', s.cam === '360' ? '360°' : s.cam, s.audio].filter(Boolean).join(', ')) + '</p>' +
      '<h3>' + esc(s.artistLabel) + '</h3><p>' + esc(line) + (s.extra ? ', ' + esc(s.extra) : '') + '</p>' +
      (blurb ? '<p class="feature-blurb">' + esc(blurb) + '</p>' : '') + '</div></a>';
  }

  function row(title, sub, list, moreHref, big, plain) {
    if (!list.length) return '';
    if (list.length === 1 && !plain) return '<section class="row"><div class="row-head"><h2>' + esc(title) + '</h2></div><div class="feature-wrap">' + feature(list[0]) + '</div></section>';
    return '<section class="row"><div class="row-head"><h2>' + esc(title) + '</h2>' + 
      (moreHref ? '<a href="' + moreHref + '">See all</a>' : '') + '</div>' +
      '<div class="track-wrap"><button class="nudge l" aria-label="Scroll left" tabindex="-1">' + ICON.left + '</button>' +
      '<div class="track' + (big ? ' big' : '') + '">' + list.map(function (x) { return tile(x); }).join('') + '</div>' +
      '<button class="nudge r" aria-label="Scroll right" tabindex="-1">' + ICON.right + '</button></div></section>';
  }

  // A row that can switch between most watched and most recent show date.
  var SORT_ROWS = [];
  function sortRow(title, list, filter, def, big) {
    if (!list.length) return '';
    var i = SORT_ROWS.push({ list: list, filter: filter, big: big }) - 1;
    var sorted = list.slice().sort(def === 'recent' ? byShowDate : byViews).slice(0, 20);
    var more = function (k) { var q = [filter ? 'f=' + filter : '', k === 'recent' ? 's=date' : ''].filter(Boolean).join('&'); return '#/shows' + (q ? '?' + q : ''); };
    var btn = function (k, label) { return '<button type="button" class="sort-btn" data-k="' + k + '" aria-pressed="' + (k === def) + '">' + label + '</button>'; };
    return '<section class="row" data-sort-row="' + i + '"><div class="row-head"><h2>' + esc(title) + '</h2>' +
      '<div class="sort-switch" role="group" aria-label="Sort ' + esc(title) + '">' + btn('popular', 'Popular') + btn('recent', 'Recent') + '</div>' +
      '<a href="' + more(def) + '">See all</a></div>' +
      '<div class="track-wrap"><button class="nudge l" aria-label="Scroll left" tabindex="-1">' + ICON.left + '</button>' +
      '<div class="track' + (big ? ' big' : '') + '">' + sorted.map(function (x) { return tile(x); }).join('') + '</div>' +
      '<button class="nudge r" aria-label="Scroll right" tabindex="-1">' + ICON.right + '</button></div></section>';
  }
  function wireSortRows() {
    main.querySelectorAll('[data-sort-row]').forEach(function (sec) {
      var cfg = SORT_ROWS[+sec.getAttribute('data-sort-row')];
      sec.querySelectorAll('.sort-btn').forEach(function (b) {
        b.addEventListener('click', function () {
          var k = b.getAttribute('data-k');
          sec.querySelectorAll('.sort-btn').forEach(function (o) { o.setAttribute('aria-pressed', o === b); });
          var t = sec.querySelector('.track');
          t.innerHTML = cfg.list.slice().sort(k === 'recent' ? byShowDate : byViews).slice(0, 20).map(function (x) { return tile(x); }).join('');
          t.scrollLeft = 0; t.dispatchEvent(new Event('scroll'));
          var q = [cfg.filter ? 'f=' + cfg.filter : '', k === 'recent' ? 's=date' : ''].filter(Boolean).join('&');
          sec.querySelector('.row-head > a').setAttribute('href', '#/shows' + (q ? '?' + q : ''));
        });
      });
    });
  }

  function wireRows() {
    main.querySelectorAll('.track-wrap').forEach(function (w) {
      var t = w.querySelector('.track');
      var l = w.querySelector('.nudge.l'), r = w.querySelector('.nudge.r');
      var edge = function () {
        if (l) l.classList.toggle('gone', t.scrollLeft < 8);
        if (r) r.classList.toggle('gone', t.scrollLeft + t.clientWidth > t.scrollWidth - 8);
      };
      t.addEventListener('scroll', edge, { passive: true }); edge();
      w.querySelectorAll('.nudge').forEach(function (b) {
        b.addEventListener('click', function () { t.scrollBy({ left: (b.classList.contains('l') ? -1 : 1) * t.clientWidth * 0.85, behavior: 'smooth' }); });
      });
    });
  }

  function grid(list, byVenue, byYear) {
    if (!list.length) return '<p class="empty">No shows match that. Try a band name, a venue or a year.</p>';
    if (list.length === 1) return '<div class="feature-solo">' + feature(list[0]) + '</div>';
    var t = function (x) { return tile(x, byVenue); };
    if (!byYear || list.length < 8) return '<div class="grid">' + list.map(t).join('') + '</div>';
    var groups = [], cur = null;
    list.forEach(function (x) {
      var y = x.shownDate ? String(x.year) : 'Undated';
      if (!cur || cur.y !== y) { cur = { y: y, items: [] }; groups.push(cur); }
      cur.items.push(x);
    });
    return groups.map(function (g) { return '<section class="year"><h2 class="year-head">' + g.y + '<span>' + g.items.length + '</span></h2><div class="grid">' + g.items.map(t).join('') + '</div></section>'; }).join('');
  }

  // ---------- pages ----------
  // Featured show: a random show with 1,000+ views. "Next show" walks a shuffled list so nothing repeats until all have played.
  var heroOrder = null, heroPos = 0;
  // Featured video sound: always starts muted; the Sound button turns it on and the choice
  // carries over to Next. Scrolling the hero out of view mutes it until it comes back.
  var heroSound = false, heroVid = null, heroInView = true;
  var heroPre = null; // the next featured show, loading hidden so Next is instant and already sharp
  // Builds a hidden, muted background player. YouTube starts every stream blurry and steps up
  // to HD over the first seconds, so it counts as ready once it reports HD, has played 4s,
  // or 12s have passed (a slow connection should not leave the still up forever).
  function makeHeroVid(f, media) {
    media.insertAdjacentHTML('beforeend', heroIframe(f));
    var h = { f: f, vid: media.lastElementChild, ready: false, current: false, onReady: null };
    var started = null, firstT = null;
    function ready(why) {
      if (h.ready) return; h.ready = true; window.removeEventListener('message', onMsg);
      dbg(f.id + ' sharp: ' + why);
      if (h.onReady) h.onReady();
    }
    function onMsg(e) {
      if (!h.vid.isConnected) { window.removeEventListener('message', onMsg); return; }
      if (e.source !== h.vid.contentWindow) return;
      var d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (err) { return; }
      var info = d && d.info; if (!info || typeof info !== 'object') return;
      if (info.playerState === 1 && !started) { started = Date.now(); setTimeout(function () { ready('time limit'); }, 12000); }
      if (!started) return;
      if (/^(hd720|hd1080|hd1440|hd2160|highres)$/.test(info.playbackQuality || '') && Date.now() - started > 1500) ready('quality ' + info.playbackQuality);
      if (typeof info.currentTime === 'number') {
        if (firstT === null) firstT = info.currentTime;
        else if (info.currentTime - firstT >= 4) ready('played 4s');
      }
    }
    window.addEventListener('message', onMsg);
    return h;
  }
  function ytCmd(frame, func, args) { try { frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*'); } catch (e) {} }
  function applyHeroSound() {
    if (!heroVid || !heroVid.isConnected) return;
    if (heroSound && heroInView) { ytCmd(heroVid, 'unMute'); ytCmd(heroVid, 'setVolume', [100]); ytCmd(heroVid, 'playVideo'); }
    else ytCmd(heroVid, 'mute');
  }
  function heroPool() {
    var pool = SHOWS.filter(function (s) { return s.views >= 1000 && s.cam !== '360'; });
    if (!pool.length) pool = SHOWS.slice().sort(byViews).slice(0, 5);
    for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    return pool;
  }
  function heroCopy(f) {
    var where = [f.venue, f.shownDate ? fmtDate(f.shownDate) : ''].filter(Boolean).join(', ');
    var count = heroOrder.length > 1 ? '<span class="hero-count">' + (heroPos + 1) + ' of ' + heroOrder.length + '</span>' : '';
    return '<div class="cap-text"><p class="hero-tag"><span class="live-dot" aria-hidden="true"></span>Featured show' + count + '</p>' +
      '<h2 class="cap-name"><a href="#/artist/' + slug(f.artists[0]) + '">' + esc(f.artistLabel) + '</a></h2>' +
      '<p class="cap-where">' + esc(where) + '</p></div>' +
      '<div class="btns"><a class="btn btn-play" href="#/show/' + f.id + '">' + ICON.play + 'Watch the full show</a>' +
      '<button class="btn btn-ghost btn-sound" id="heroSound" type="button" aria-pressed="' + heroSound + '" aria-label="' + (heroSound ? 'Mute the featured show' : 'Hear the featured show') + '">' + (heroSound ? ICON.soundOn : ICON.soundOff) + '<span>' + (heroSound ? 'Sound on' : 'Sound off') + '</span></button>' +
      (heroOrder.length > 1 ? '<button class="btn btn-ghost btn-next" id="heroNext" type="button" aria-label="Next featured show"><span>Next show</span>' + ICON.right + '</button>' : '') + '</div>';
  }
  var DEBUG = /[?&]debug\b/.test(location.search), dbgEl = null;
  function dbg(msg) {
    if (!DEBUG) return;
    if (!dbgEl) { dbgEl = document.createElement('pre'); dbgEl.style.cssText = 'position:fixed;left:6px;right:6px;bottom:80px;z-index:200;max-height:40vh;overflow:auto;margin:0;padding:8px;font:11px/1.35 monospace;background:rgba(0,0,0,.85);color:#7fffd4;border-radius:8px;white-space:pre-wrap'; document.body.appendChild(dbgEl); }
    dbgEl.textContent = (new Date().toISOString().slice(14, 22) + ' ' + msg + '\n' + dbgEl.textContent).slice(0, 4000);
  }
  if (DEBUG) {
    dbg('UA ' + navigator.userAgent);
    dbg('reduceMotion ' + reduceMotion + ' saveData ' + !!(navigator.connection && navigator.connection.saveData));
    window.addEventListener('message', function (e) {
      if (!/youtube/.test(e.origin)) return;
      var d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (err) { return; }
      if (!d) return;
      var info = d.info && typeof d.info === 'object' ? JSON.stringify({ playerState: d.info.playerState, muted: d.info.muted, currentTime: d.info.currentTime && Math.round(d.info.currentTime) }) : String(d.info || '');
      if (d.event !== 'infoDelivery' || d.info.playerState !== undefined) dbg(e.origin.replace('https://', '') + ' ' + d.event + ' ' + info);
    });
  }
  function heroIframe(f) {
    return '<iframe class="hero-vid" tabindex="-1" aria-hidden="true" title="" allow="autoplay; encrypted-media" src="https://www.youtube.com/embed/' + f.id + '?autoplay=1&mute=1&cc_load_policy=0&vq=hd1080&controls=0&loop=1&playlist=' + f.id + '&start=' + f.heroStart + '&playsinline=1&rel=0&disablekb=1&iv_load_policy=3&enablejsapi=1"></iframe>';
  }
  // phones: hold the featured video until the logo has landed, so the spin gets the phone's full attention
  var IS_PHONE = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  var AFTER_INTRO = [];
  function flushAfterIntro() { var q = AFTER_INTRO; AFTER_INTRO = []; q.forEach(function (fn) { try { fn(); } catch (e) {} }); }
  function showHero(f, heroVideo, first) {
    var media = document.getElementById('heroMedia'), copy = document.getElementById('heroCopy');
    var img = new Image(); img.alt = '';
    img.onload = function () { window.__coverFix(img); };
    img.onerror = function () { img.dataset.failed = '1'; window.__coverFix(img); };
    img.src = thumb(f.id, true);
    var pre = heroPre && heroPre.f.id === f.id && heroPre.vid.isConnected ? heroPre : null;
    heroPre = null;
    var old = Array.prototype.slice.call(media.children).filter(function (n) { return !pre || n !== pre.vid; });
    if (pre) media.insertBefore(img, pre.vid); else media.appendChild(img); // the still sits under the video
    if (!first) { img.style.opacity = 0; requestAnimationFrame(function () { img.style.transition = 'opacity .6s'; img.style.opacity = 1; }); }
    if (heroVideo && first && IS_PHONE && !logoIntroDone) { AFTER_INTRO.push(function () { if (media.isConnected) startHeroVid(); }); }
    else if (heroVideo) startHeroVid();
    function startHeroVid() {
      var cur = pre || makeHeroVid(f, media);
      cur.current = true; heroVid = cur.vid;
      dbg((pre ? 'using preloaded video for ' : 'hero iframe added for ') + f.id + ' start ' + f.heroStart + (cur.ready ? ' (already sharp)' : ''));
      var goLive = function () {
        cur.vid.classList.add('live');
        if (heroSound) applyHeroSound();
        // once this one is showing, start warming up the next featured show out of sight
        if (heroOrder.length > 1) setTimeout(function () {
          if (heroVid !== cur.vid || !cur.vid.isConnected) return;
          if (heroPre && heroPre.vid.isConnected) heroPre.vid.remove();
          heroPre = makeHeroVid(heroOrder[(heroPos + 1) % heroOrder.length], media);
          dbg('preloading next: ' + heroPre.f.id);
        }, 1500);
      };
      if (cur.ready) goLive(); else cur.onReady = goLive;
    }
    setTimeout(function () { old.forEach(function (n) { n.remove(); }); }, first ? 0 : 700);
    copy.classList.remove('swap'); void copy.offsetWidth; if (!first) copy.classList.add('swap');
    copy.innerHTML = heroCopy(f);
    var snd = document.getElementById('heroSound');
    if (!heroVideo) dbg('hero video skipped (reduce motion or data saver)');
    if (snd) { if (!heroVideo) snd.hidden = true; snd.addEventListener('click', function () {
      dbg('sound tapped, now ' + !heroSound);
      heroSound = !heroSound; applyHeroSound();
      snd.setAttribute('aria-pressed', heroSound); snd.setAttribute('aria-label', heroSound ? 'Mute the featured show' : 'Hear the featured show');
      snd.innerHTML = (heroSound ? ICON.soundOn : ICON.soundOff) + '<span>' + (heroSound ? 'Sound on' : 'Sound off') + '</span>';
      snd.classList.toggle('on', heroSound);
    }); snd.classList.toggle('on', heroSound); }
    var next = document.getElementById('heroNext');
    if (next) next.addEventListener('click', function () {
      heroPos = (heroPos + 1) % heroOrder.length;
      showHero(heroOrder[heroPos], heroVideo, false);
      var n = document.getElementById('heroNext'); if (n) n.focus({ preventScroll: true });
    });
  }

  function homeRows(fp, winfield) {
    SORT_ROWS = [];
    return sortRow('Full shows', SHOWS.filter(function (s) { return s.cam !== '360'; }), '', 'popular', true) +
      aboutStrip() +
      sortRow('Single Cam', SHOWS.filter(function (s) { return s.cam === 'Single Cam'; }), 'single', 'popular') +
      sortRow('360° footage', SHOWS.filter(function (s) { return s.cam === '360'; }), '360', 'popular') +
      (SHOWS.some(function (s) { return s.live; }) ? row('Livestreams', '', SHOWS.filter(function (s) { return s.live; }).sort(byShowDate), '#/shows?f=live', false, true) : '');
  }


  function aboutStrip() {
    return '<section class="about-line" aria-label="Book taster.media">' +
      '<p>20+ years in TV and live events. <b>Want your show filmed?</b></p>' +
      '<div class="btns"><a class="btn btn-play" href="#/book">Book taster.media</a>' +
      '<a class="sub-link" href="https://www.youtube.com/@taster_media?sub_confirmation=1" target="_blank" rel="noopener">Subscribe on YouTube</a></div>' +
    '</section>';
  }

  // Big logo entrance, once per page load: drops in at the center like a record
  // landing on a turntable, wobbles, then glides into its spot above the headline.
  var logoIntroDone = false;
  function logoIntro() {
    var real = document.getElementById('heroLogo'), hero = real && real.closest('.hero');
    if (!real) { logoIntroDone = true; flushAfterIntro(); return; }
    dbg('intro: done=' + logoIntroDone + ' reduceMotion=' + reduceMotion + ' animate=' + !!real.animate + ' build ' + (window.BUILD || '?'));
    if (logoIntroDone || reduceMotion || !real.animate) { logoIntroDone = true; flushAfterIntro(); return; }
    logoIntroDone = true;
    // start at the very top so the landing is visible (the browser may try to restore an old scroll spot on reload)
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
    window.scrollTo(0, 0);
    hero.classList.add('intro-pending');
    var shade = document.createElement('div'); shade.className = 'logo-shade';
    var disc = document.createElement('img'); disc.className = 'logo-fly'; disc.alt = ''; disc.src = real.currentSrc || real.src;
    var size = Math.min(window.innerWidth * 0.86, window.innerHeight * 0.72, 620);
    disc.style.width = disc.style.height = size + 'px';
    disc.style.marginLeft = disc.style.marginTop = (-size / 2) + 'px';
    var halo = document.createElement('div'); halo.className = 'logo-halo';
    halo.style.width = halo.style.height = (size * 1.6) + 'px';
    halo.style.marginLeft = halo.style.marginTop = (-size * 0.8) + 'px';
    document.body.appendChild(shade); document.body.appendChild(halo); document.body.appendChild(disc);
    var finished = false, anims = [];
    function done() {
      if (finished) return; finished = true;
      anims.forEach(function (a) { try { a.cancel(); } catch (e) {} });
      real.style.visibility = ''; hero.classList.remove('intro-pending');
      disc.remove(); shade.remove(); halo.remove();
      window.removeEventListener('pointerdown', done); window.removeEventListener('keydown', done);
      flushAfterIntro();
    }
    // any tap or key skips straight to the end
    window.addEventListener('pointerdown', done); window.addEventListener('keydown', done);
    var start = function () {
      if (finished) return;
      // Phones (iPhone Safari especially) drop the frames of a blurred, fading spin, so it looks like a hover and a fall.
      // There: no blur, and the logo is fully visible early so the whole turn can be seen.
      var phone = window.matchMedia && matchMedia('(pointer: coarse)').matches;
      // iPhone browsers (all WebKit) can blend rotate(-360deg) into rotate(0) as "no turn at all", since both are the same
      // angle as a matrix. Animating the separate rotate/scale properties keeps the full turn everywhere.
      var split = window.CSS && CSS.supports && CSS.supports('rotate', '1deg') && CSS.supports('scale', '1');
      var keys = function (list) {
        if (!split) return list;
        return list.map(function (k) {
          var m = k.transform && /rotate\(([-\d.]+)deg\) scale\(([-\d.]+)(?:,([-\d.]+))?\)/.exec(k.transform);
          if (!m) return k;
          var o = {}; for (var x in k) if (x !== 'transform') o[x] = k[x];
          o.rotate = m[1] + 'deg'; o.scale = m[3] ? m[2] + ' ' + m[3] : m[2];
          return o;
        });
      };
      var drop = disc.animate(keys(phone ? [
        { transform: 'rotate(-360deg) scale(1.9)', opacity: 0, easing: 'cubic-bezier(.3,0,.7,1)' },
        { transform: 'rotate(-290deg) scale(1.75)', opacity: 1, offset: .15, easing: 'cubic-bezier(.3,.55,.5,1)' },
        { transform: 'rotate(10deg) scale(1)', opacity: 1, offset: .7, easing: 'ease-in-out' },
        { transform: 'rotate(-6deg) scale(1.04,.96)', offset: .8 },
        { transform: 'rotate(3deg) scale(.98,1.02)', offset: .9 },
        { transform: 'rotate(0deg) scale(1)' }
      ] : [
        { transform: 'rotate(-360deg) scale(1.9)', opacity: 0, filter: 'blur(8px)' }, // negative to 0 = clockwise
        { transform: 'rotate(10deg) scale(1)', opacity: 1, filter: 'blur(0px)', offset: .7 },
        { transform: 'rotate(-6deg) scale(1.04,.96)', offset: .8, filter: 'blur(0px)' },
        { transform: 'rotate(3deg) scale(.98,1.02)', offset: .9, filter: 'blur(0px)' },
        { transform: 'rotate(0deg) scale(1)', filter: 'blur(0px)' }
      ]), { duration: 2800, easing: phone ? 'linear' : 'cubic-bezier(.35,.45,.45,1)', fill: 'forwards' });
      dbg('spin start: phone=' + phone + ' split=' + split + ' state=' + drop.playState);
      [300, 900, 1600, 2400].forEach(function (t) { setTimeout(function () {
        var c = getComputedStyle(disc);
        dbg(t + 'ms: ' + drop.playState + ' rotate=' + c.rotate + ' scale=' + c.scale + ' transform=' + c.transform.slice(0, 40) + ' opacity=' + c.opacity);
      }, t); });
      anims.push(drop, halo.animate([
        { opacity: 0, transform: 'scale(.55)' },
        { opacity: 0, transform: 'scale(.6)', offset: .3 },
        { opacity: 1, transform: 'scale(1)' }
      ], { duration: 2800, easing: 'ease-in-out', fill: 'forwards' }));
      // iPhone browsers can start the animation clock seconds ahead after a busy page load, so the spin is
      // already over on the first frame drawn. For the first second, pull the clock back to real elapsed time.
      var t0 = performance.now(), fixes = 0;
      (function guard() {
        if (finished) return;
        var el = performance.now() - t0;
        anims.slice(0, 2).forEach(function (a) {
          if (a.playState === 'running' && a.currentTime > el + 120) { a.currentTime = el; fixes++; }
        });
        if (el < 1200) requestAnimationFrame(guard); else if (fixes) dbg('clock pulled back ' + fixes + 'x');
      })();
      drop.onfinish = function () {
        setTimeout(function () {
          if (finished) return;
          if (window.scrollY < 300) window.scrollTo(0, 0);
          var r = real.getBoundingClientRect();
          var dx = r.left + r.width / 2 - window.innerWidth / 2, dy = r.top + r.height / 2 - window.innerHeight / 2;
          var k = r.width / size;
          var glide = disc.animate([
            { transform: 'translate(0,0) scale(1)' },
            { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ')' }
          ], { duration: 750, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' });
          anims.push(halo.animate([
            { opacity: 1, transform: 'translate(0,0) scale(1)' },
            { opacity: .45, transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ')' }
          ], { duration: 750, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' }));
          anims.push(glide, shade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 750, fill: 'forwards' }));
          hero.classList.remove('intro-pending');
          glide.onfinish = done;
        }, 100);
      };
    };
    real.style.visibility = 'hidden';
    dbg('waiting for logo decode');
    (disc.decode ? disc.decode() : Promise.resolve()).then(function () { dbg('decoded'); start(); }, function (e) { dbg('decode failed ' + e); start(); });
    setTimeout(done, 7000); // never leave the page covered
  }

  function home() {
    // Background video on every screen size, phones included. Skipped for reduced motion or data saver.
    var heroVideo = !reduceMotion && !(navigator.connection && navigator.connection.saveData);
    var fp = ARTISTS['front-porch'];
    var winfield = VENUES['winfield'];
    if (!heroOrder) { heroOrder = heroPool(); heroPos = 0; }

    var nBands = Object.keys(ARTISTS).length, nVenues = Object.keys(VENUES).length;
    main.innerHTML =
      '<section class="hero hero-split">' +
        '<div class="hero-media" id="heroMedia"></div>' +
        '<div class="oil" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '<div class="intro-brand">' +
          '<img class="hero-logo" id="heroLogo" src="/images/logo-640.webp" alt="taster.media" width="640" height="640" />' +
          '<h1 class="intro-title"><span class="mostly">(mostly)</span> 4k Multicam Soundboard Recordings</h1>' +
          '<p class="intro-pitch">Full live sets, start to finish.</p>' +
          '<div class="btns"><a class="btn btn-play" href="#/shows">Browse ' + SHOWS.length + ' shows</a><a class="btn btn-ghost" href="#/book">Book taster.media</a></div>' +
        '</div>' +
        '<div class="intro-feature" role="group" aria-label="Featured show"><div class="caption" id="heroCopy" aria-live="polite"></div></div>' +
      '</section>' +
      '<div class="rows">' + homeRows(fp, winfield) + '</div>';

    showHero(heroOrder[heroPos], heroVideo, true);
    wireSortRows();
    logoIntro();
    var heroEl = main.querySelector('.hero');
    heroInView = true;
    if (heroEl && 'IntersectionObserver' in window) new IntersectionObserver(function (en) {
      var v = en[0].isIntersecting; if (v !== heroInView) { heroInView = v; if (heroSound) applyHeroSound(); }
    }, { threshold: 0.25 }).observe(heroEl);
    wireRows();
  }

  function showsPage(params) {
    var f = params.get('f') || 'all', s = params.get('s') || 'views', q = (params.get('q') || '').trim();
    var list = SHOWS.filter(function (x) {
      if (f === 'multicam' && x.cam !== 'Multicam') return false;
      if (f === 'single' && x.cam !== 'Single Cam') return false;
      if (f === '360' && x.cam !== '360') return false;
      if (f === 'live' && !x.live) return false;
      if (q) {
        var hay = (x.title + ' ' + x.venue + ' ' + (x.year || '')).toLowerCase();
        return q.toLowerCase().split(/\s+/).every(function (w) { return hay.indexOf(w) > -1; });
      }
      return true;
    });
    list.sort(s === 'new' ? byNewest : s === 'date' ? byShowDate : byViews);
    function link(nf_, ns) { var p = new URLSearchParams(); if (nf_ !== 'all') p.set('f', nf_); if (ns !== 'views') p.set('s', ns); if (q) p.set('q', q); var str = p.toString(); return '#/shows' + (str ? '?' + str : ''); }
    function chip(label, on, href) { return '<a class="chip' + (on ? ' on' : '') + '" href="' + href + '"' + (on ? ' aria-current="true"' : '') + '>' + label + '</a>'; }
    main.innerHTML = '<div class="page">' +
      '<div class="page-head"><h1>' + (q ? 'Shows matching “' + esc(q) + '”' : ({ multicam: 'Multicam shows', single: 'Single Cam shows', '360': 'Shows in 360°', live: 'Livestreams' }[f] || 'Every show')) + '</h1>' +
      '<p><b>' + list.length + '</b> ' + (list.length === 1 ? 'show' : 'shows') + (q ? ' found.' : ', start to finish.') + '</p></div>' +
      '<div class="filters" role="group" aria-label="Format"><span class="chip-label">Format</span>' + chip('All', f === 'all', link('all', s)) + chip('Multicam', f === 'multicam', link('multicam', s)) + chip('Single Cam', f === 'single', link('single', s)) + chip('360', f === '360', link('360', s)) + (SHOWS.some(function (x) { return x.live; }) ? chip('Livestreams', f === 'live', link('live', s)) : '') + '</div>' +
      '<div class="filters" role="group" aria-label="Sort"><span class="chip-label">Sort</span>' + chip('Most watched', s === 'views', link(f, 'views')) + chip('Newest uploads', s === 'new', link(f, 'new')) + chip('Show date', s === 'date', link(f, 'date')) + '</div>' +
      grid(list) + '</div>';
  }

  function wallPage(kind) {
    var map = kind === 'artists' ? ARTISTS : VENUES;
    var items = Object.keys(map).map(function (k) { return map[k]; });
    items.sort(function (a, b) { return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }); });
    function size(n) { return n >= 20 ? 's5' : n >= 6 ? 's4' : n >= 3 ? 's3' : n >= 2 ? 's2' : 's1'; }
    main.innerHTML = '<div class="page"><div class="page-head"><h1>' + (kind === 'artists' ? 'The bands' : 'The rooms') + '</h1>' +
      '<p>' + (kind === 'artists' ? '<b>' + items.length + '</b> bands and counting.' : '<b>' + items.length + '</b> venues and counting.') + '</p></div>' +
      '<div class="wall">' + items.map(function (i) {
        var top = i.shows.slice().sort(byViews)[0];
        return '<a class="' + size(i.shows.length) + '" data-peek="' + top.id + '" href="#/' + (kind === 'artists' ? 'artist' : 'venue') + '/' + i.slug + '">' + esc(i.name) + '<sup>' + i.shows.length + '</sup></a>';
      }).join('') + '</div></div>';
    // Desktop: hovering a name floats a still from their most watched show
    if (window.matchMedia('(hover:hover) and (min-width:761px)').matches) {
      var peek = document.createElement('div'); peek.className = 'wall-peek'; peek.innerHTML = '<img alt="" />';
      main.querySelector('.page').appendChild(peek);
      var pimg = peek.firstChild;
      main.querySelectorAll('.wall a').forEach(function (a) {
        a.addEventListener('mouseenter', function () { pimg.src = thumb(a.dataset.peek); peek.classList.add('on'); });
        a.addEventListener('mousemove', function (e) { peek.style.left = Math.min(Math.max(e.clientX, 140), innerWidth - 140) + 'px'; peek.style.top = e.clientY + 'px'; peek.classList.toggle('below', e.clientY < 200); });
        a.addEventListener('mouseleave', function () { peek.classList.remove('on'); });
      });
    }
  }

  function onePage(kind, key) {
    var map = kind === 'artist' ? ARTISTS : VENUES;
    var it = map[key];
    if (!it) return notFound();
    var list = it.shows.slice().sort(byShowDate);
    var years = list.map(function (s) { return s.shownDate ? s.year : null; }).filter(Boolean);
    var span = years.length ? (Math.min.apply(null, years) === Math.max.apply(null, years) ? String(years[0]) : Math.min.apply(null, years) + ' to ' + Math.max.apply(null, years)) : '';
    var other = {};
    list.forEach(function (s) { (kind === 'artist' ? [s.venue] : s.artists).forEach(function (o) { if (o) other[o] = 1; }); });
    var otherNames = Object.keys(other);
    var sub = '<b>' + list.length + '</b> ' + (list.length === 1 ? 'show' : 'shows') + (span ? ' filmed ' + span : '') + '.';
    if (otherNames.length) {
      var links = otherNames.slice(0, 8).map(function (n) { return '<a href="#/' + (kind === 'artist' ? 'venue' : 'artist') + '/' + slug(n) + '">' + esc(n) + '</a>'; }).join(', ');
      sub += (kind === 'artist' ? ' Played at ' : ' Bands: ') + links + (otherNames.length > 8 ? ' and ' + (otherNames.length - 8) + ' more' : '') + '.';
    }
    var blurb = kind === 'artist' ? BLURBS[key] : '';
    document.title = it.name + ' - taster.media';
    main.innerHTML = '<div class="page"><div class="page-head"><h1>' + esc(it.name) + '</h1>' + (blurb ? '<p class="page-blurb">' + esc(blurb) + '</p>' : '') + '<p>' + sub + '</p></div>' + grid(list, kind === 'artist' && it.shows.every(function (x) { return x.artists.length === 1; }), true) + '</div>';
    main.querySelectorAll('.page-head a').forEach(function (a) { a.style.color = 'var(--ring)'; a.style.textDecoration = 'none'; });
  }

  function showPage(id) {
    var s = BY_ID[id];
    if (!s) return notFound();
    var audioLabel = { SBD: 'Soundboard feed', AUD: 'Audience mics', MTX: 'Soundboard and room mics blended', 'Cam Mic': 'Camera mics' }[s.audio] || '';
    var artistLinks = s.artists.map(function (a) { return '<a href="#/artist/' + slug(a) + '">' + esc(a) + '</a>'; }).join(' with ');
    var more = [];
    s.artists.forEach(function (a) { var A = ARTISTS[slug(a)]; if (A) more = more.concat(A.shows); });
    more = more.filter(function (x, i, arr) { return x.id !== s.id && arr.indexOf(x) === i; }).sort(byShowDate);
    var V = VENUES[s.venueSlug];
    // Same band, same room, same day, other camera: the 360 and multicam cuts of one night
    var twin = s.shownDate ? SHOWS.filter(function (x) { return x.id !== s.id && x.artists[0] === s.artists[0] && x.venue === s.venue && x.shownDate && x.shownDate.toISOString().slice(0, 10) === s.shownDate.toISOString().slice(0, 10) && x.cam !== s.cam; })[0] : null;
    var atVenue = V ? V.shows.filter(function (x) { return x.id !== s.id && more.indexOf(x) === -1; }).sort(byViews) : [];
    var popular = SHOWS.filter(function (x) { return x.id !== s.id && more.indexOf(x) === -1 && atVenue.indexOf(x) === -1; }).sort(byViews).slice(0, 14);

    main.innerHTML = '<div class="page"><div class="watch">' +
      '<div class="player-col">' + '<div class="player" id="player"><button id="playBtn" aria-label="Play ' + esc(s.artistLabel) + '"><img src="' + thumb(s.id, true) + '" alt="" onload="__coverFix(this)" onerror="this.dataset.failed=1;__coverFix(this)" /><span class="big-play">' + ICON.play + '</span></button></div>' + '</div>' +
      '<div class="show-info"><h1>' + s.artists.map(function (a) { return '<a href="#/artist/' + slug(a) + '">' + esc(a) + '</a>'; }).join(' <span style="opacity:.6">w/</span> ') + '</h1>' +
        '<dl class="facts">' +
          (s.venue ? '<dt>Where</dt><dd><a href="#/venue/' + s.venueSlug + '">' + esc(s.venue) + '</a></dd>' : '') +
          (s.shownDate ? '<dt>When</dt><dd>' + fmtDate(s.shownDate) + '</dd>' : '') +
          (s.extra ? '<dt>What</dt><dd>' + esc(s.extra) + '</dd>' : '') +
          (s.live ? '<dt>Format</dt><dd>Streamed live, switched on the fly</dd>' : '') +
          '<dt>Cameras</dt><dd>' + (s.cam === '360' ? '360 camera' : s.cam === 'Multicam' ? 'Multiple 4k cameras' : 'One camera') + '</dd>' +
          (audioLabel ? '<dt>Audio</dt><dd>' + audioLabel + '</dd>' : '') +
          (s.collab ? '<dt>Posted by</dt><dd>' + esc(s.collab) + ' on their channel, filmed by taster.media</dd>' : '') +
        '</dl>' +
        (twin ? '<a class="twin" href="#/show/' + twin.id + '">' + (twin.cam === '360' ? 'This night is also in 360°. Look around the stage' : 'Also filmed in ' + twin.cam + ' this night. Watch that cut') + '</a>' : '') +
        (BLURBS[slug(s.artists[0])] ? '<p class="show-blurb">' + esc(BLURBS[slug(s.artists[0])]) + '</p>' : '') +
        '<p class="credit">Filmed by <b>taster.media</b>. <a href="#/book">Book us for your show</a> or <a href="https://www.youtube.com/@taster_media?sub_confirmation=1" target="_blank" rel="noopener">subscribe on YouTube</a>.</p>' +
        '<div class="show-actions"><a class="btn btn-ghost" href="https://www.youtube.com/watch?v=' + s.id + '" target="_blank" rel="noopener">Open on YouTube</a>' +
        '<button class="btn btn-ghost" id="copyBtn">Copy link</button></div>' +
        (s.cam === '360' ? '<p class="note">Press play, then drag the picture or use the buttons under the video to look around.</p>' : '') +
      '</div></div></div>' +
      '<div class="rows">' +
        row('More ' + s.artists[0], '', more.slice(0, 20), more.length > 20 ? '#/artist/' + slug(s.artists[0]) : '') +
        (s.venue ? row('Also at ' + s.venue, '', atVenue.slice(0, 20), atVenue.length > 20 ? '#/venue/' + s.venueSlug : '') : '') +
        row('People also watch', '', popular, '#/shows') +
      '</div>';
    wireRows();

    document.getElementById('playBtn').addEventListener('click', function () {
      document.getElementById('player').innerHTML = '<iframe title="' + esc(s.artistLabel) + ' live" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube-nocookie.com/embed/' + s.id + '?autoplay=1&rel=0&cc_load_policy=0&playsinline=1&enablejsapi=1"></iframe>';
      if (s.cam === '360' && window.Pano) window.__pano = window.Pano.attach(document.querySelector('#player iframe'), document.getElementById('player'));
    });
    document.getElementById('copyBtn').addEventListener('click', function (e) {
      var url = 'https://taster.media/show/' + s.id + '/';
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () {
        e.target.textContent = 'Link copied'; e.target.classList.add('copied');
      }, function () { prompt('Copy this link:', url); });
    });
    document.title = s.artistLabel + (s.venue ? ' at ' + s.venue : '') + ' - taster.media';
  }

  // ---------- how we film (replaces the old Essential Gear and Audio Rig pages) ----------
  function gearPage() {
    var kit = function (rows) { return '<ul class="gets">' + rows.map(function (r) { return '<li><b>' + r[0] + '</b><span>' + r[1] + '</span></li>'; }).join('') + '</ul>'; };
    main.innerHTML = '<div class="page gear">' +
      '<h1>How we film a show</h1>' +
      '<p class="lede">Every show is shot on several cameras at once and recorded straight off the soundboard, then cut into one video of the whole set.</p>' +
      '<h2 class="gear-h">The process</h2>' +
      '<ol class="steps">' +
        '<li><b>Before doors</b><span>Cameras go up around the room: a wide of the whole stage, a long shot from the soundboard, small cameras on stage for hands and faces, and the 360 camera in the middle of the band. The audio recorder gets a feed from the board plus a stereo pair of room mics.</span></li>' +
        '<li><b>The show</b><span>Everything rolls from the first tune to the encore. The cameras are locked off, so nobody is waving a camera in front of the crowd.</span></li>' +
        '<li><b>The edit</b><span>All the angles get synced and cut together in Final Cut Pro, then color graded. The board mix gets blended with the room mics in Logic Pro so you hear the band clean and the crowd too.</span></li>' +
        '<li><b>Posted</b><span>The full show goes up in 4k on YouTube and here, ready to share.</span></li>' +
      '</ol>' +
      '<h2 class="gear-h">Cameras</h2>' + kit([
        ['Sony FX30', 'The big wide shot of the whole stage.'],
        ['Sony FX2', 'The long shot from the soundboard.'],
        ['Insta360 Ace Pro and Ace Pro 2', 'Small cameras on stage for close-ups of hands, faces and instruments.'],
        ['Insta360 Luna Ultra', 'Another angle on the band, up close.'],
        ['Insta360 X5', 'The 360 camera, behind the swooping, look-around shots and the 360 videos.']
      ]) +
      '<h2 class="gear-h">Audio</h2>' + kit([
        ['Zoom H6studio', 'Records the soundboard mix and the room mics on separate tracks.'],
        ['Rode M5 matched pair', 'Stereo room mics on a bracket, for the sound of the room and the crowd.'],
        ['Deity PR-2', 'A 32-bit float pocket recorder with timecode, as a backup.']
      ]) +
      '<h2 class="gear-h">Edit</h2>' + kit([
        ['Shot in S-Log3', 'Flat color straight out of the camera, so there is room to grade every angle to match.'],
        ['Final Cut Pro', 'Multicam sync, the cut and the color grade.'],
        ['Logic Pro', 'The audio mix.']
      ]) +
      '<p class="gear-cta"><a class="btn btn-play" href="#/book">Book taster.media</a></p>' +
    '</div>';
    document.title = 'How we film - taster.media';
  }

  function bookPage() {
    main.innerHTML = '<div class="page"><div class="book">' +
      '<div><h1>Get your whole set on camera</h1>' +
        '<p class="lede">We film full shows in 4k from several angles, take the audio straight off the board, and edit the entire set into one video, or stream it live. Fans who missed it get to see it, and you get something worth sharing.</p>' +
        '<ul class="gets">' +
          '<li><b>Several 4k cameras</b><span>Wide shots of the stage plus close-ups on hands and faces, cut together so it feels like standing at the front.</span></li>' +
          '<li><b>Audio from the soundboard</b><span>When the room allows it, we record the board mix, so it sounds like your show and not like a phone.</span></li>' +
          '<li><b>The full show</b><span>Every song from the first tune to the encore, not a highlight reel.</span></li>' +
          '<li><b>Livestreams too</b><span>We can switch the cameras live and stream the show as it happens, with the board mix, then post the full stream afterward.</span></li>' +
          '<li><b>Posted where people watch</b><span>It goes up on the taster.media YouTube channel and here, ready for you to share.</span></li>' +
        '</ul>' +
        '<p class="gear-link"><a href="#/gear">See the gear and how a show gets filmed</a></p>' +
      '</div>' +
      '<form class="form" id="bookForm" novalidate><h2>Tell us about the show</h2><p>Send the basics and we will get back to you about dates.</p>' +
        '<div class="two"><div class="field"><label for="bName">Your name</label><input id="bName" required autocomplete="name" /></div>' +
        '<div class="field"><label for="bEmail">Email</label><input id="bEmail" type="email" required autocomplete="email" /></div></div>' +
        '<div class="field"><label for="bBand">Band or venue</label><input id="bBand" required /></div>' +
        '<div class="field"><label for="bWhat">What you need</label><select id="bWhat"><option>Filmed show</option><option>Livestream</option><option>Both</option><option>Not sure yet</option></select></div>' +
        '<div class="two"><div class="field"><label for="bDate">Show date</label><input id="bDate" type="date" /></div>' +
        '<div class="field"><label for="bWhere">Venue and city</label><input id="bWhere" placeholder="Knuckleheads, Kansas City" /></div></div>' +
        '<div class="field"><label for="bMsg">Anything else</label><textarea id="bMsg" placeholder="Set length, number of players, what you want the video for"></textarea></div>' +
        '<input type="text" id="bHoney" name="_honey" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px" />' +
        '<button class="btn btn-play" type="submit">Send request</button>' +
        '<p class="note">' + (FORM_KEY ? 'Goes straight to ' + EMAIL + '.' : 'Opens your email app with everything filled in, addressed to ' + EMAIL + '.') + '</p>' +
        '<p class="form-done" id="formDone" role="status"></p>' +
      '</form></div></div>';
    wireRows();
    document.getElementById('bookForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = function (id) { return document.getElementById(id).value.trim(); };
      var missing = ['bName', 'bEmail', 'bBand'].filter(function (id) { return !v(id); });
      var done = document.getElementById('formDone');
      if (missing.length) { done.style.display = 'block'; done.style.color = 'var(--amber)'; done.textContent = 'Add your name, email and band or venue so we can reply.'; document.getElementById(missing[0]).focus(); return; }
      var subject = (v('bWhat') === 'Livestream' ? 'Livestream request: ' : 'Shoot request: ') + v('bBand') + (v('bDate') ? ' on ' + v('bDate') : '');
      var btn = e.target.querySelector('button[type=submit]');
      if (document.getElementById('bHoney').value) return; // bots fill the hidden field
      btn.disabled = true; btn.textContent = 'Sending...';
      done.style.display = 'none';
      var body = 'Name: ' + v('bName') + '\nEmail: ' + v('bEmail') + '\nBand or venue: ' + v('bBand') + '\nWhat they need: ' + v('bWhat') + '\nShow date: ' + (v('bDate') || 'not set') + '\nVenue and city: ' + (v('bWhere') || 'not set') + '\n\n' + v('bMsg');
      var mail = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      if (!FORM_KEY) { location.href = mail; btn.disabled = false; btn.textContent = 'Send request'; done.style.display = 'block'; done.style.color = ''; done.textContent = 'Your email app should open with everything filled in. If it does not, write to ' + EMAIL + '.'; return; }
      var ctl = window.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 12000);
      fetch('https://api.web3forms.com/submit', {
        method: 'POST', signal: ctl ? ctl.signal : undefined,
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          access_key: FORM_KEY, subject: subject, from_name: 'taster.media booking form', replyto: v('bEmail'),
          name: v('bName'), email: v('bEmail'), 'band or venue': v('bBand'), 'what they need': v('bWhat'),
          'show date': v('bDate') || 'not set', 'venue and city': v('bWhere') || 'not set', message: v('bMsg') || '(none)'
        })
      }).then(function (r) { clearTimeout(timer); return r; }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (res) {
        if (!res.ok || String(res.j.success) === 'false') throw new Error(res.j.message || 'not sent');
        e.target.reset();
        btn.textContent = 'Request sent';
        done.style.display = 'block'; done.style.color = '';
        done.textContent = 'Thanks, your request went to ' + EMAIL + '. We will reply to the email you gave.';
      }).catch(function () {
        clearTimeout(timer); btn.disabled = false; btn.textContent = 'Send request';
        done.style.display = 'block'; done.style.color = 'var(--amber)';
        done.innerHTML = 'The form could not send right now. <a style="color:var(--ring)" href="' + mail + '">Email it instead</a>, it opens with everything filled in.';
      });
    });
  }

  function notFound() {
    main.innerHTML = '<div class="page"><div class="page-head"><h1>Nothing here</h1><p>That show or page is not in the archive. <a style="color:var(--ring)" href="#/shows">Browse every show</a> or search above.</p></div></div>';
  }

  // ---------- router ----------
  // Each show, band and venue also has a real page (/show/ID/, /band/SLUG/, /venue/SLUG/) built for
  // search engines. Those pages say which view to open in window.__ROUTE until the visitor navigates.
  function curHash() { return location.hash || window.__ROUTE || ''; }
  function route() {
    var h = curHash().replace(/^#/, '') || '/';
    var old = h.match(/^v=([\w-]+)/); // links from the old site: #v=VIDEO
    if (old) { location.replace('#/show/' + old[1]); return; }
    var qi = h.indexOf('?');
    var path = qi > -1 ? h.slice(0, qi) : h;
    var params = new URLSearchParams(qi > -1 ? h.slice(qi + 1) : '');
    var parts = path.split('/').filter(Boolean);
    document.title = 'taster.media - Live music, served whole.';
    var nav = parts[0] === 'artist' ? 'artists' : parts[0] === 'venue' ? 'venues' : parts[0] === 'show' ? 'shows' : (parts[0] || '');
    document.querySelectorAll('[data-nav]').forEach(function (a) { a.classList.toggle('on', a.dataset.nav === nav); });

    if (!parts.length) home();
    else if (parts[0] === 'shows') showsPage(params);
    else if (parts[0] === 'artists') wallPage('artists');
    else if (parts[0] === 'venues') wallPage('venues');
    else if (parts[0] === 'artist' && parts[1]) onePage('artist', parts[1]);
    else if (parts[0] === 'venue' && parts[1]) onePage('venue', parts[1]);
    else if (parts[0] === 'show' && parts[1]) showPage(parts[1]);
    else if (parts[0] === 'book') bookPage();
    else if (parts[0] === 'gear') gearPage();
    else notFound();
    var TITLES = { shows: 'Every show - taster.media', artists: 'Bands - taster.media', venues: 'Venues - taster.media', book: 'Book taster.media', gear: 'How we film - taster.media' };
    if (parts.length && TITLES[parts[0]] && !parts[1]) document.title = TITLES[parts[0]];
    if (main.querySelector('.not-found, [data-notfound]') || (parts.length && !TITLES[parts[0]] && !/^(artist|venue|show)$/.test(parts[0]))) document.title = 'Page not found - taster.media';

    var qBox = document.getElementById('q');
    if (parts[0] !== 'shows') qBox.value = ''; else qBox.value = params.get('q') || '';
    window.scrollTo(0, 0);
    if (curHash()) main.focus({ preventScroll: true });
    onScroll();
  }

  var searchToggle = document.getElementById('searchToggle');
  searchToggle.addEventListener('click', function () {
    var open = !bar.classList.contains('search-open');
    bar.classList.toggle('search-open', open);
    searchToggle.setAttribute('aria-expanded', String(open));
    if (open) document.getElementById('q').focus();
  });
  document.getElementById('q').addEventListener('blur', function () {
    setTimeout(function () { if (!document.getElementById('q').value) { bar.classList.remove('search-open'); searchToggle.setAttribute('aria-expanded', 'false'); } }, 150);
  });

  function onScroll() { bar.classList.toggle('solid', window.scrollY > 40 || !!(curHash() && curHash() !== '#/')); }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('hashchange', route);
  document.getElementById('searchForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var q = document.getElementById('q').value.trim();
    location.hash = q ? '#/shows?q=' + encodeURIComponent(q) : '#/shows';
  });

  // Captions start off in every embedded player. Viewers can still turn them on.
  var capOff = new WeakMap();
  window.addEventListener('message', function (e) {
    var host = ''; try { host = new URL(e.origin).hostname; } catch (err) { return; }
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host) || !e.source) return;
    var d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (err) { return; }
    // YouTube can load captions late (after playback starts, or from a signed-in viewer's own
    // "always show captions" setting on the youtube.com player), so switch them off again then.
    var playing = d && d.event === 'infoDelivery' && d.info && d.info.playerState === 1;
    if (d && (d.event === 'onReady' || d.event === 'initialDelivery' || d.event === 'onApiChange' || playing)) {
      var n = capOff.get(e.source) || 0;
      if (playing && n > 6) return;
      capOff.set(e.source, n + 1);
      [['unloadModule', ['captions']], ['unloadModule', ['cc']], ['setOption', ['captions', 'track', {}]]].forEach(function (c) {
        try { e.source.postMessage(JSON.stringify({ event: 'command', func: c[0], args: c[1] }), '*'); } catch (err) {}
      });
    }
  });
  document.addEventListener('load', function (ev) {
    var f = ev.target;
    if (f && f.tagName === 'IFRAME' && /youtube/.test(f.src || '') && f.contentWindow) {
      try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'yt', channel: 'widget' }), '*'); } catch (e) {}
    }
  }, true);

  main.innerHTML = '<div class="loading" aria-busy="true"><span class="sr">Loading the archive</span><div class="sk-hero"></div><div class="sk-row"><i></i><i></i><i></i><i></i></div></div>';
  fetch('../videos.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) {
    SHOWS = (d.videos || []).map(parse);
    index();
    // read by the page builder (build_pages.py) so the static pages use exactly the site's own data
    window.__TM = { shows: SHOWS, artists: ARTISTS, venues: VENUES, blurbs: BLURBS, slug: slug };
    route();
  }).catch(function () {
    main.innerHTML = '<div class="page"><div class="page-head"><h1>The archive did not load</h1><p>Check your connection and reload the page. Every show is also on <a style="color:var(--ring)" href="https://www.youtube.com/@taster_media">YouTube</a>.</p></div></div>';
  });
})();
