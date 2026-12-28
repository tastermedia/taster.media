// v28
// Start every embedded YouTube player with captions off. Viewers can still turn them on with the CC button.
(function () {
  var done = new WeakSet();
  function captionsOff(win) {
    try { win.postMessage(JSON.stringify({ event: 'command', func: 'unloadModule', args: ['captions'] }), '*'); } catch (e) {}
  }
  window.addEventListener('message', function (e) {
    var host = '';
    try { host = new URL(e.origin).hostname; } catch (err) { return; }
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return;
    var d;
    try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (err) { return; }
    if (!d || !e.source) return;
    if (d.event === 'onReady' || d.event === 'initialDelivery' || d.event === 'onApiChange') captionsOff(e.source);
    // Once more when playback actually starts, since captions can load late.
    if (d.event === 'infoDelivery' && d.info && d.info.playerState === 1 && !done.has(e.source)) { done.add(e.source); captionsOff(e.source); }
  });
  // Ask each YouTube iframe to send us its player events.
  document.addEventListener('load', function (ev) {
    var f = ev.target;
    if (f && f.tagName === 'IFRAME' && /youtube/.test(f.src || '') && f.contentWindow) {
      try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: f.id || 'yt', channel: 'widget' }), '*'); } catch (e) {}
    }
  }, true);
})();
document.addEventListener("DOMContentLoaded", function () {
  var overlay = document.createElement("div");
  overlay.id = "lightbox";
  overlay.innerHTML = '<div id="lightbox-inner"><button id="lightbox-close">✕</button><div id="lightbox-title"></div><button id="lightbox-prev">‹</button><button id="lightbox-next">›</button><iframe id="lightbox-iframe" allowfullscreen allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin"></iframe><a id="lightbox-360" target="_blank" rel="noopener" style="position:absolute;bottom:100px;left:50%;transform:translateX(-50%);z-index:10;display:none;background:rgba(0,0,0,0.78);color:#fff;font-family:inherit;font-size:13px;font-weight:600;text-decoration:none;padding:8px 16px;border-radius:999px;border:1px solid rgba(255,255,255,0.4);white-space:nowrap;cursor:pointer;">360° · look around on YouTube ↗</a></div>';
  document.body.appendChild(overlay);
  var iframe = document.getElementById("lightbox-iframe");
  var lbTitle = null, lbPrev = null, lbNext = null, lb360 = null;
  var currentVideoId = null, currentSortedList = [], is360Map = {};
  var inner = document.getElementById("lightbox-inner");
  var isMob = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  function openLightbox(id, cardEl, title) {
    // 360 videos: redirect to YouTube on mobile — their app has real VR/360 controls.
    // Non-360 videos play natively in the lightbox even on mobile.
    if (isMob && is360Map[id]) {
      var a=document.createElement('a');a.href="https://www.youtube.com/watch?v="+id;a.target="_blank";a.rel="noopener";document.body.appendChild(a);a.click();document.body.removeChild(a);return;
    }
    currentVideoId = id;
    if (!lbTitle) lbTitle = document.getElementById('lightbox-title');
    if (!lbPrev) { lbPrev = document.getElementById('lightbox-prev'); lbPrev.addEventListener('click', function(){ navLightbox(-1); }); }
    if (!lbNext) { lbNext = document.getElementById('lightbox-next'); lbNext.addEventListener('click', function(){ navLightbox(1); }); }
    if (lbTitle) lbTitle.textContent = title || '';
    // Update URL hash for deep linking
    if (history.replaceState) history.replaceState(null,'','#v='+id);
    if(!lb360) lb360=document.getElementById("lightbox-360");
    if(lb360){ if(is360Map[id]){ lb360.href="https://www.youtube.com/watch?v="+id; lb360.style.display="inline-block"; } else { lb360.style.display="none"; } }
    // Show the overlay BEFORE setting iframe.src so the iframe loads while visible —
    // browsers (Chrome/Safari) suppress autoplay when the iframe loads while still hidden.
    overlay.classList.add("active");
    document.body.style.overflow="hidden";
    iframe.src="https://www.youtube-nocookie.com/embed/"+id+"?rel=0&autoplay=1&cc_load_policy=0&playsinline=1&enablejsapi=1";
    // Animate inner panel expanding from thumbnail position
    var startScale = 0.05;
    if (cardEl) {
      var rect = cardEl.getBoundingClientRect();
      var vw = window.innerWidth, vh = window.innerHeight;
      // Set transform origin to thumbnail center relative to the lightbox-inner element
      // lightbox-inner is centered in viewport, so origin offset from its center
      var innerW = inner.offsetWidth, innerH = inner.offsetHeight;
      var innerLeft = (vw - innerW) / 2, innerTop = (vh - innerH) / 2;
      var ox = ((rect.left + rect.width/2 - innerLeft) / innerW * 100).toFixed(1) + '%';
      var oy = ((rect.top + rect.height/2 - innerTop) / innerH * 100).toFixed(1) + '%';
      inner.style.transformOrigin = ox + ' ' + oy;
      // Scale factor so animation starts at actual thumbnail size
      startScale = Math.max(rect.width / innerW, 0.04);
    } else {
      inner.style.transformOrigin = '50% 50%';
    }
    inner.animate([
      {transform: 'scale('+startScale+')', opacity: 0},
      {transform: 'scale(1)', opacity: 1}
    ], {duration: 500, easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'forwards'});
  }

  function closeLightbox() {
    if (history.replaceState) history.replaceState(null,'',window.location.pathname+window.location.search);
    currentVideoId = null;
    overlay.classList.add("closing");
    // Reverse the open animation back to origin
    inner.animate([
      {transform: 'scale(1)', opacity: 1},
      {transform: 'scale(0)', opacity: 0}
    ], {duration: 300, easing: 'cubic-bezier(0.55,0,0.45,1)', fill: 'forwards'})
      .onfinish = function() {
        overlay.classList.remove("active","closing");
        inner.style.animation = '';
        iframe.src = "";
        document.body.style.overflow = "";
      };
  }

  function navLightbox(dir) {
    if (!currentVideoId || !currentSortedList.length) return;
    var idx = currentSortedList.findIndex(function(v){ return v.id===currentVideoId; });
    if (idx === -1) return;
    var next = currentSortedList[idx + dir];
    if (!next) return;
    currentVideoId = null; // allow re-open
    // Find the card element for animation origin
    var cards = document.querySelectorAll('.video');
    var nextCard = null;
    cards.forEach(function(c,i){ if(currentSortedList[idx+dir] && i===(idx+dir)) nextCard=c; });
    if (history.replaceState) history.replaceState(null,'','#v='+next.id);
    if (lbTitle) lbTitle.textContent = next.title || '';
    currentVideoId = next.id;
    iframe.src = "https://www.youtube-nocookie.com/embed/"+next.id+"?rel=0&autoplay=1&cc_load_policy=0&playsinline=1&enablejsapi=1";
    if(!lb360) lb360=document.getElementById("lightbox-360");
    if(lb360){ if(is360Map[next.id]){ lb360.href="https://www.youtube.com/watch?v="+next.id; lb360.style.display="inline-block"; } else { lb360.style.display="none"; } }
  }
  document.getElementById("lightbox-close").addEventListener("click", closeLightbox);
  overlay.addEventListener("click", function(e){ if(e.target===overlay) closeLightbox(); });
  document.addEventListener("keydown", function(e){
    if(e.key==="Escape") closeLightbox();
    if(e.key==="ArrowLeft" && overlay.classList.contains("active")) navLightbox(-1);
    if(e.key==="ArrowRight" && overlay.classList.contains("active")) navLightbox(1);
  });

  // Intersection observer for card entrance animation
  var _observer = null;
  function observeCards() {
    if (_observer) _observer.disconnect();
    _observer = new IntersectionObserver(function(entries) {
      entries.forEach(function(e) {
        if (e.isIntersecting) { e.target.classList.add('visible'); _observer.unobserve(e.target); }
      });
    }, {threshold: 0.08, rootMargin: '0px 0px -20px 0px'});
    document.querySelectorAll('.video:not(.visible)').forEach(function(c) { _observer.observe(c); });
  }

  function buildGrid(videos) {
    var grid=document.getElementById("allVideosGrid"); if(!grid) return; grid.innerHTML="";
    videos.forEach(function(video,i) {
      var card=document.createElement("div"); card.className="video";

      var thumb=document.createElement("img"); thumb.className="thumb"; thumb.alt=video.title||"";
      thumb.loading=i<8?"eager":"lazy";
      thumb.onload=function(){this.classList.add('loaded');};
      if(thumb.complete) thumb.classList.add('loaded');
      thumb.src="https://img.youtube.com/vi/"+video.id+(isMob?"/mqdefault.jpg":"/hqdefault.jpg");
      var play=document.createElement("div"); play.className="play-icon"; play.innerHTML="▶";
      card.appendChild(thumb); card.appendChild(play);
      if(video.type==='360'){
        is360Map[video.id]=true;
        var badge=document.createElement("div"); badge.className="type-badge type-badge-360"; badge.textContent="360°";
        card.appendChild(badge);
      }
      card.addEventListener("click", function(){ openLightbox(video.id, card, video.title); });
      // Hover info overlay
      var hoverInfo=document.createElement("div"); hoverInfo.className="hover-info";
      var hpt=parseTitle(video.title||"");
      var hoverTitle2=document.createElement("div"); hoverTitle2.className="hover-artist"; hoverTitle2.textContent=hpt.artist;
      var hoverDetail=document.createElement("div"); hoverDetail.className="hover-detail";
      // Hover line: prepend venue when it adds context the details string lacks
      var hpd=hpt.details;
      if(hpt.venue && (!hpd || hpd.toLowerCase().indexOf(hpt.venue.toLowerCase())===-1)){
        hpd = hpd ? (hpt.venue + " — " + hpd) : hpt.venue;
      }
      hoverDetail.textContent = hpd;
      hoverInfo.appendChild(hoverTitle2); hoverInfo.appendChild(hoverDetail);
      card.appendChild(hoverInfo);
      var info=document.createElement("div"); info.className="video-info";
      var pt=parseTitle(video.title||"");
      var ae=document.createElement("div"); ae.className="video-artist";
      var artistLink=document.createElement("span"); artistLink.className="artist-link"; artistLink.textContent=pt.artist;
      artistLink.addEventListener("click",function(e){
        e.stopPropagation();
        typeFilter="all";
        searchQuery=pt.artist.toLowerCase();
        var inp=document.getElementById('searchInput');if(inp) inp.value=pt.artist;
        document.querySelectorAll('.type-btn').forEach(function(b){b.classList.remove('active');});
        var ab=document.querySelector('.type-btn[data-type="all"]');if(ab) ab.classList.add('active');
        refresh();
        window.scrollTo({top:0,behavior:'smooth'});
      });
      ae.appendChild(artistLink);
      var ve=document.createElement("div"); ve.className="video-venue"; ve.textContent=pt.venue||'';    var te=document.createElement("p"); te.className="video-title"; te.textContent=video.title||"";
      // View count + date badge
      var metaEl=document.createElement("div"); metaEl.className="video-meta";
      var showDate=video.show_date||video.published||'';
      if(showDate&&!video.date_unknown){var sd=new Date(showDate);metaEl.textContent=sd.toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'});}
      info.appendChild(ae); info.appendChild(ve); info.appendChild(metaEl); info.appendChild(te);
      card.appendChild(info); grid.appendChild(card);
    });
    requestAnimationFrame(function(){
      var cards=grid.querySelectorAll('.video');
      cards.forEach(function(c){ c.style.transform='translateZ(0)'; c.getBoundingClientRect(); c.style.transform=''; });
      // Hero: first card gets featured treatment

      observeCards();
    });
  }

  function updateCount(n){ var el=document.getElementById("videoCount"); if(el) el.textContent=n+" video"+(n!==1?"s":""); }

  function getVideoType(v) {
    if(v.type==='360') return '360';
    var t=(v.title||'').toLowerCase();
    if(/single[\s-]?cam/.test(t)) return 'single';
    return 'multi';
  }
  function parseTitle(raw) {
    var artist='',venue='',details='';
    var lm=raw.match(/^(.+?)\s*\(live\)/i);
    artist=lm?lm[1].trim():raw.split(' - ')[0];
    // Try several venue patterns: "from X", "@ X", "on X", "somewhere in X"
    // Word boundaries on the wordy alternatives so we don't match "on" inside
    // names like "Salmon" / "Cameron" / "Jason" / "Tipton" / "Dillon".
    var fm=raw.match(/(?:\bfrom|\bsomewhere in|@|\bon)\s+(.+?)(?:\s+-\s+|\s+in\s+|$)/i);
    if(fm) venue=fm[1].trim();
    // If the venue parsed as a bare stage number, use the real venue that follows it
    if(/^stage\s*\d+$/i.test(venue)){
      var fm2=raw.match(/from\s+Stage\s*\d+\s*-\s*(.+?)(?:\s+-\s+|\s+in\s+|$)/i);
      if(fm2) venue=fm2[1].trim();
    }
    var di=raw.indexOf(' - ');
    if(di>-1) {
      details=raw.slice(di+3);
    } else {
      // Fallback for titles without " - ": use whatever follows "(live)",
      // stripped of a leading "from VENUE" we already extracted.
      var rest=raw.replace(/^.*?\(live\)\s*/i,'').replace(/^from\s+/i,'');
      if(venue && rest.indexOf(venue)===0) rest=rest.slice(venue.length).trim();
      details=rest||venue;
    }
    return {artist:artist,venue:venue,details:details};
  }

  function resetSortBtns(sortState) {
    var LABELS={date:"📅 Date",views:"👁 Views",shuffle:"🔀 Shuffle"};
    document.querySelectorAll(".sort-btn").forEach(function(b){
      b.classList.remove("active");
      b.textContent=LABELS[b.dataset.field]||b.textContent;
    });
    var active=document.querySelector('.sort-btn[data-field="'+sortState.field+'"]');
    if(active){ active.classList.add("active"); active.textContent=(LABELS[sortState.field]||"")+(sortState.field==="shuffle"?"":" "+(sortState.dir==="desc"?"↓":"↑")); }
  }

  // Show shimmer skeletons while loading
  (function(){
    var grid=document.getElementById("allVideosGrid");
    if(grid){
      grid.innerHTML='';
      for(var s=0;s<12;s++){
        grid.innerHTML+='<div class="skeleton"><div class="skeleton-thumb"></div><div class="skeleton-line"></div><div class="skeleton-line short"></div></div>';
      }
    }
  })();

  fetch("videos.json?d="+Math.floor(Date.now()/3600000))
    .then(function(r){ return r.json(); })
    .then(function(data) {
      var allVideos=data.videos||[];
      allVideos.forEach(function(v){ if(v.type==="360") is360Map[v.id]=true; });
      var sortState={field:"views",dir:"desc"};
      var searchQuery="";
      // /360.html defaults to the 360-only view; everywhere else shows all.
      var typeFilter=/\/360\.html?$/.test(location.pathname)?"360":"all";
      var searchTimer=null;

      function getSorted(videos) {
        return videos.slice().sort(function(a,b){
          if(sortState.field==="date"){ var da=a.show_date||a.published,db=b.show_date||b.published; return sortState.dir==="desc"?(db>da?1:-1):(da>db?1:-1); }
          return sortState.dir==="desc"?(b.views-a.views):(a.views-b.views);
        });
      }

      function getFiltered() {
        return allVideos.filter(function(v){
          if(searchQuery&&v.title.toLowerCase().indexOf(searchQuery)===-1) return false;
          if(typeFilter!=="all"&&getVideoType(v)!==typeFilter) return false;
          return true;
        });
      }
      function playShuffle() {
        var list=getFiltered().slice();
        for(var i=list.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var tmp=list[i]; list[i]=list[j]; list[j]=tmp; }
        list=list.slice(0,50);
        if(!list.length) return;
        var ids=list.map(function(v){ return v.id; });
        if(isMob){
          var a=document.createElement("a"); a.href="https://www.youtube.com/watch_videos?video_ids="+ids.join(","); a.target="_blank"; a.rel="noopener";
          document.body.appendChild(a); a.click(); document.body.removeChild(a); return;
        }
        currentSortedList=list; currentVideoId=ids[0];
        if(!lbTitle) lbTitle=document.getElementById("lightbox-title");
        if(!lbPrev){ lbPrev=document.getElementById("lightbox-prev"); lbPrev.addEventListener("click", function(){ navLightbox(-1); }); }
        if(!lbNext){ lbNext=document.getElementById("lightbox-next"); lbNext.addEventListener("click", function(){ navLightbox(1); }); }
        if(lbTitle) lbTitle.textContent=list[0].title||"";
        if(history.replaceState) history.replaceState(null,"","#v="+ids[0]);
        iframe.src="https://www.youtube-nocookie.com/embed/"+ids[0]+"?rel=0&autoplay=1&cc_load_policy=0&enablejsapi=1&playlist="+ids.slice(1).join(",");
        if(!lb360) lb360=document.getElementById("lightbox-360");
        if(lb360) lb360.style.display="none";
        overlay.classList.add("active");
        document.body.style.overflow="hidden";
        inner.style.transformOrigin="50% 50%";
        inner.animate([{transform:"scale(0.05)",opacity:0},{transform:"scale(1)",opacity:1}],{duration:500,easing:"cubic-bezier(0.22,1,0.36,1)",fill:"forwards"});
      }

      function refresh(){
        var filtered=getFiltered(),sorted=getSorted(filtered);
        currentSortedList = sorted;
        if(!sorted.length){
          var g=document.getElementById("allVideosGrid");
          if(g) g.innerHTML='<div class="no-results"><div class="no-results-icon">🎵</div><div class="no-results-text">No videos found</div><div class="no-results-sub">'+(searchQuery?'No results for “'+searchQuery+'”':'No videos match that filter')+'</div><button class="no-results-clear" onclick="clearAll()">Clear filters</button></div>';
          updateCount(0);
        } else { buildGrid(sorted); updateCount(filtered.length); }
      }
      refresh();

      // Pre-fill search from URL param e.g. index.html?q=front+porch
      (function(){
        var params=new URLSearchParams(window.location.search);
        var q=params.get('q');
        if(q){
          searchQuery=q.toLowerCase();
          var input=document.getElementById('searchInput');
          if(input) input.value=q;
          refresh();
        }
      })();
      // Deep link: open video from URL hash #v=videoId
      (function(){
        var hash=window.location.hash;
        var m=hash.match(/#v=([\w-]+)/);
        if(m){
          var vid=allVideos.find(function(v){return v.id===m[1];});
          if(vid) setTimeout(function(){ openLightbox(vid.id, null, vid.title); }, 400);
        }
      })();

      window.clearAll=function(){
        searchQuery="";typeFilter="all";
        var inp=document.getElementById('searchInput');if(inp) inp.value='';
        document.querySelectorAll('.type-btn').forEach(function(b){b.classList.remove('active');});
        var ab=document.querySelector('.type-btn[data-type="all"]');if(ab) ab.classList.add('active');
        refresh();
      };
      function initButtons() {
        document.querySelectorAll(".sort-btn").forEach(function(btn){
          btn.addEventListener("click", function(){
            var field=btn.dataset.field;
            if(field==="shuffle"){ playShuffle(); return; }
            if(sortState.field===field){ sortState.dir=sortState.dir==="desc"?"asc":"desc"; }
            else{ sortState.field=field; sortState.dir="desc"; }
            resetSortBtns(sortState);
            refresh();
          });
        });
        document.querySelectorAll(".type-btn").forEach(function(btn){
          btn.addEventListener("click", function(){
            typeFilter=btn.dataset.type;
            document.querySelectorAll(".type-btn").forEach(function(b){ b.classList.remove("active"); });
            btn.classList.add("active");
            refresh();
          });
        });
        // Thumbnail size slider — persisted in localStorage (px, 220-540)
        // Key is versioned so a default change resets everyone's preference.
        var SIZE_KEY='taster.size.v3';
        var DEFAULT_PX=380;
        var sizeSlider=document.getElementById('thumbSizeSlider');
        function applySizePx(px){
          document.documentElement.style.setProperty('--card-min', px + 'px');
          try{ localStorage.setItem(SIZE_KEY, String(px)); }catch(e){}
        }
        var savedPx=DEFAULT_PX;
        try{
          var raw=localStorage.getItem(SIZE_KEY);
          var n=parseInt(raw,10);
          if(n>=220&&n<=540) savedPx=n;
          // Drop any older keys on first load so they don't linger.
          localStorage.removeItem('taster.size');
          localStorage.removeItem('taster.size.v2');
        }catch(e){}
        applySizePx(savedPx);
        if(sizeSlider){
          sizeSlider.value = savedPx;
          sizeSlider.addEventListener('input', function(){ applySizePx(parseInt(sizeSlider.value,10)); });
        }
        var input=document.getElementById("searchInput");
        if(input){
          input.addEventListener("input", function(){
            clearTimeout(searchTimer);
            searchTimer=setTimeout(function(){ searchQuery=input.value.trim().toLowerCase(); refresh(); }, 150);
          });
          input.addEventListener("keydown", function(e){
            if(e.key==="Escape"){ input.value=""; searchQuery=""; refresh(); input.blur(); }
          });
        }
        resetSortBtns(sortState);
      }

      if(document.querySelector('.type-btn')){
        initButtons();
      } else {
        document.addEventListener("headerReady", function(){ initButtons(); }, {once:true});
      }
    })
    .catch(function(){ var grid=document.getElementById("allVideosGrid"); if(grid) grid.innerHTML='<p style="color:#888;padding:40px">Video archive loading...</p>'; });

  var scrollBtn=document.getElementById("scrollTopBtn");
  if(scrollBtn){
    window.addEventListener("scroll", function(){ scrollBtn.style.opacity=window.scrollY>300?1:0; scrollBtn.style.visibility=window.scrollY>300?"visible":"hidden"; });
    scrollBtn.addEventListener("click", function(){ window.scrollTo({top:0,behavior:"smooth"}); });
  }

});
