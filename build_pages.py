"""Build one real page per show, band and venue, plus the sitemap and the 404 page.

The site itself is a single page that switches views by the part after #, which search
engines treat as one page. This script loads the live site code in a headless browser,
reads the exact data it builds (window.__TM), and writes static copies of index.html with
the right title, description, preview image and structured data for each view:

  /show/<id>/   /band/<slug>/   /venue/<slug>/   /shows/  /bands/  /venues/  /book/
  sitemap.xml   404.html

Each copy tells the app which view to open (window.__ROUTE), so a visitor lands on the
same page they would see at /#/show/<id>. The show/, band/ and venue/ folders are
generated only: they are wiped and rebuilt on every run.

Run from the repo root:  python build_pages.py   (needs: pip install playwright; playwright install chromium)
"""
import html, json, os, re, shutil, socket, subprocess, sys, time
from datetime import datetime
from playwright.sync_api import sync_playwright

SITE = "https://taster.media"
ROOT = os.path.dirname(os.path.abspath(__file__))
TEMPLATE = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
CAM = {"Multicam": "Multicam", "Single Cam": "Single Cam", "360": "360°"}


def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


def load_data():
    port = free_port()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                           cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        time.sleep(1)
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page()
            # only the site's own files are needed; skip video players, fonts and analytics
            pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(f"http://127.0.0.1:{port}") else r.abort())
            pg.goto(f"http://127.0.0.1:{port}/")
            pg.wait_for_function("window.__TM && window.__TM.shows.length > 0", timeout=30000)
            data = pg.evaluate("""() => {
              const iso = d => d instanceof Date && !isNaN(d) ? d.toISOString() : (d || null);
              const T = window.__TM;
              return {
                shows: T.shows.map(s => ({ id: s.id, label: s.artistLabel, artists: s.artists, venue: s.venue || '',
                  venueSlug: s.venueSlug || '', date: iso(s.shownDate), yearOnly: !!(s.shownDate && s.shownDate.yearOnly), published: iso(s.published), cam: s.cam,
                  audio: s.audio, live: !!s.live, extra: s.extra || '', blurb: T.blurbs[T.slug(s.artists[0] || '')] || '' })),
                artists: Object.values(T.artists).map(a => ({ slug: a.slug, name: a.name, n: a.shows.length })),
                venues: Object.values(T.venues).map(v => ({ slug: v.slug, name: v.name, n: v.shows.length })),
                blurbs: T.blurbs,
              };
            }""")
            b.close()
            return data
    finally:
        srv.terminate()


def fmt_date(iso):
    if not iso: return ""
    d = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return d.strftime("%b %-d, %Y")


def esc(s): return html.escape(s, quote=True)


def page(path, route, title, desc, image=None, jsonld=None, noindex=False):
    url = SITE + path
    h = TEMPLATE
    h = re.sub(r"<title>.*?</title>", f"<title>{esc(title)}</title>", h, count=1, flags=re.S)
    h = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m.group(1) + esc(desc), h, count=1)
    h = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + esc(title), h, count=1)
    h = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + esc(desc), h, count=1)
    if image:
        h = re.sub(r'(<meta property="og:image" content=")[^"]*', lambda m: m.group(1) + esc(image), h, count=1)
    h = re.sub(r'(<meta property="og:url" content=")[^"]*', lambda m: m.group(1) + esc(url), h, count=1)
    h = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda m: m.group(1) + esc(url), h, count=1)
    extra = f"<script>window.__ROUTE = {json.dumps(route)};</script>\n"
    if jsonld:
        extra += '  <script type="application/ld+json">' + json.dumps(jsonld, ensure_ascii=False).replace("</", "<\\/") + "</script>\n"
    if noindex:
        h = h.replace("<head>", '<head>\n  <meta name="robots" content="noindex" />', 1)
    h = h.replace('  <script src="/site/app.js', "  " + extra + '  <script src="/site/app.js', 1)
    assert "window.__ROUTE" in h, "template changed: app.js script tag not found"
    out = os.path.join(ROOT, path.strip("/"), "index.html") if path != "/404.html" else os.path.join(ROOT, "404.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, "w", encoding="utf-8").write(h)


def main():
    d = load_data()
    shows, artists, venues, blurbs = d["shows"], d["artists"], d["venues"], d["blurbs"]
    for folder in ("show", "band", "venue"):
        shutil.rmtree(os.path.join(ROOT, folder), ignore_errors=True)
    urls = ["/", "/shows/", "/bands/", "/venues/", "/book/"]

    for s in shows:
        when = s["date"][:4] if (s["date"] and s["yearOnly"]) else fmt_date(s["date"])
        where = f" at {s['venue']}" if s["venue"] else ""
        fmt = "Livestream" if s["live"] else CAM.get(s["cam"], "Multicam")
        audio = {"SBD": "soundboard", "AUD": "audience", "MTX": "matrix"}.get(s["audio"], "")
        title = f"{s['label']}{where}" + (f", {when}" if when else "") + " - taster.media"
        desc = f"{s['label']} live{where}" + ((f" in {when}" if s["yearOnly"] else f" on {when}") if when else "") + f". Full show, {fmt}" + (f", {audio} audio" if audio else "") + ", filmed by taster.media."
        if s["extra"]: title = title.replace(" - taster.media", f" ({s['extra']}) - taster.media")
        if s["blurb"]: desc += " " + s["blurb"]
        thumb = f"https://i.ytimg.com/vi/{s['id']}/maxresdefault.jpg"
        ld = {"@context": "https://schema.org", "@type": "VideoObject", "name": title.replace(" - taster.media", ""),
              "description": desc, "thumbnailUrl": [thumb, f"https://i.ytimg.com/vi/{s['id']}/hqdefault.jpg"],
              "uploadDate": s["published"] or s["date"], "embedUrl": f"https://www.youtube.com/embed/{s['id']}",
              "url": f"{SITE}/show/{s['id']}/", "publisher": {"@type": "Organization", "name": "taster.media", "url": SITE}}
        page(f"/show/{s['id']}/", f"#/show/{s['id']}", title, desc, thumb, ld)
        urls.append(f"/show/{s['id']}/")

    for a in artists:
        title = f"{a['name']} live shows - taster.media"
        desc = f"{a['n']} full live show{'s' if a['n'] != 1 else ''} by {a['name']}, filmed by taster.media."
        if blurbs.get(a["slug"]): desc += " " + blurbs[a["slug"]]
        page(f"/band/{a['slug']}/", f"#/artist/{a['slug']}", title, desc)
        urls.append(f"/band/{a['slug']}/")

    for v in venues:
        title = f"Live shows at {v['name']} - taster.media"
        desc = f"{v['n']} full live show{'s' if v['n'] != 1 else ''} filmed at {v['name']} by taster.media."
        page(f"/venue/{v['slug']}/", f"#/venue/{v['slug']}", title, desc)
        urls.append(f"/venue/{v['slug']}/")

    page("/shows/", "#/shows", "Every show - taster.media", f"Browse all {len(shows)} full live shows filmed by taster.media: multicam, single cam, 360° and livestreams.")
    page("/bands/", "#/artists", "Bands - taster.media", f"{len(artists)} bands filmed live by taster.media.")
    page("/venues/", "#/venues", "Venues - taster.media", f"{len(venues)} venues and festivals where taster.media has filmed.")
    page("/book/", "#/book", "Book taster.media", "Get your whole set filmed: several 4k cameras, the soundboard mix, edited and posted.")
    page("/404.html", "#/missing", "Page not found - taster.media", "That page is not in the archive.", noindex=True)

    today = datetime.utcnow().strftime("%Y-%m-%d")
    with open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        for u in urls:
            f.write(f"  <url><loc>{SITE}{u}</loc><lastmod>{today}</lastmod></url>\n")
        f.write("</urlset>\n")
    print(f"Built {len(shows)} show pages, {len(artists)} band pages, {len(venues)} venue pages, sitemap with {len(urls)} URLs")


if __name__ == "__main__":
    main()
