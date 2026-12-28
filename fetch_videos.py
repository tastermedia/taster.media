import os, json, re, urllib.request
from datetime import datetime, timezone, timedelta

API_KEY = os.environ["YOUTUBE_API_KEY"]
META = {}  # id -> (description, duration seconds), used to pick home-page highlight start times
def iso_seconds(d):
    m = re.match(r'P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?', d or '')
    if not m: return 0
    dd, hh, mm, ss = (int(x or 0) for x in m.groups())
    return ((dd * 24 + hh) * 60 + mm) * 60 + ss

def api(path):
    url = f"https://www.googleapis.com/youtube/v3/{path}&key={API_KEY}"
    with urllib.request.urlopen(url) as r:
        return json.loads(r.read())

data = api("channels?part=id,contentDetails&forHandle=@taster_media")
channel = data["items"][0]
channel_id = channel["id"]
uploads_playlist = channel["contentDetails"]["relatedPlaylists"]["uploads"]

video_ids = []
next_page = ""
while True:
    pg = f"&pageToken={next_page}" if next_page else ""
    data = api(f"playlistItems?part=snippet&maxResults=50&playlistId={uploads_playlist}{pg}")
    for item in data["items"]:
        video_ids.append(item["snippet"]["resourceId"]["videoId"])
    next_page = data.get("nextPageToken", "")
    if not next_page:
        break

# The uploads playlist can lag hours-to-days behind what shows on the
# channel's Videos tab. Supplement with the search endpoint (which reflects
# the Videos tab in near real time) so brand-new uploads still get picked up
# on the next sync instead of waiting for playlist replication.
seen = set(video_ids)
search_data = api(f"search?part=id&channelId={channel_id}&order=date&type=video&maxResults=25")
for item in search_data.get("items", []):
    vid = item.get("id", {}).get("videoId")
    if vid and vid not in seen:
        video_ids.append(vid)
        seen.add(vid)

MONTHS = {'january':1,'february':2,'march':3,'april':4,'may':5,'june':6,
          'july':7,'august':8,'september':9,'october':10,'november':11,'december':12}

def parse_show_date(text, published_dt):
    candidates = []
    for m in re.finditer(r'(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}', text, re.IGNORECASE):
        try:
            dt = datetime.strptime(m.group(0).replace(",",""), "%B %d %Y").replace(tzinfo=timezone.utc)
            candidates.append(dt)
        except: pass
    for m in re.finditer(r'\b(\d{1,2})/(\d{1,2})/(20\d{2})\b', text):
        try:
            dt = datetime(int(m.group(3)),int(m.group(1)),int(m.group(2)),tzinfo=timezone.utc)
            candidates.append(dt)
        except: pass
    for m in re.finditer(r'\b(20\d{2})-(\d{2})-(\d{2})\b', text):
        try:
            dt = datetime(int(m.group(1)),int(m.group(2)),int(m.group(3)),tzinfo=timezone.utc)
            candidates.append(dt)
        except: pass
    # Year-less formats: "20-July", "20 July", "July 20", "July 20th" — infer the
    # year from the publish date, then roll back a year if that lands in the future.
    for m in re.finditer(r'\b(\d{1,2})[\-–—\s]+(January|February|March|April|May|June|July|August|September|October|November|December)\b', text, re.IGNORECASE):
        try:
            day = int(m.group(1)); month = MONTHS[m.group(2).lower()]
            for y in (published_dt.year, published_dt.year - 1):
                dt = datetime(y, month, day, tzinfo=timezone.utc)
                if dt <= published_dt + timedelta(days=7):
                    candidates.append(dt); break
        except: pass
    for m in re.finditer(r'\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*,?\s*\d{4})', text, re.IGNORECASE):
        try:
            month = MONTHS[m.group(1).lower()]; day = int(m.group(2))
            for y in (published_dt.year, published_dt.year - 1):
                dt = datetime(y, month, day, tzinfo=timezone.utc)
                if dt <= published_dt + timedelta(days=7):
                    candidates.append(dt); break
        except: pass
    valid = [dt for dt in candidates if dt <= published_dt + timedelta(days=7)]
    if valid:
        return max(valid).isoformat()
    return None

TITLE_DATE_OVERRIDES = [
    # Emptied Dec 2026: every concert description now starts with a standard
    # "Month D, YYYY - Venue - City, ST" line, which parse_show_date reads.
    # The old patterns forced all Winfield 2024 360s to Sep 20, which was wrong
    # for the Sep 19 and Sep 21 sets.
]

# ID-based overrides: (show_date, type)
# These take precedence over all automatic detection
ID_DATE_OVERRIDES = {
    'yNhJ6I9akQw': ('2025-08-08T00:00:00+00:00', '4k'),    # Magoo @ Lovegrass Aug 8 2025
    'VqFnBIL4tHw': ('2025-10-10T00:00:00+00:00', '4k'),    # Whiskey Mash Hillberry 2025
    'Pc_lSdrv3H0': ('2025-10-10T00:00:00+00:00', '4k'),    # Mountain Grass Unit Hillberry 2025
    '5s3TVwGdtQg': ('2025-08-08T00:00:00+00:00', '4k'),    # Front Porch @ Lovegrass Aug 8 2025 (4k not 360)
    '3N54tQj83zU': ('2024-10-11T00:00:00+00:00', '4k'),    # Front Porch @ Knuckleheads Oct 11 2024
    'EklPeX4QiMw': ('2025-05-30T00:00:00+00:00', '4k'),    # The Engine Room @ West Church Social
    # Previously falling back to published date â corrected show dates:
    'yeyi0680Q-o': ('2025-09-20T00:00:00+00:00', '360'),   # KC Bear Fighters @ Space Cat, Winfield 2025 (September; exact day unknown)
    'WL7Xg8--k8U': ('2025-06-06T00:00:00+00:00', '4k'),    # Crazy Folker @ George's Majestic Lounge
    'UExNYPOI0UU': ('2025-03-27T00:00:00+00:00', '4k'),    # Cameron Keeling @ Tintoretta Tattoo
    '0kdjhSyPQ1k': ('2024-09-20T00:00:00+00:00', '360'),   # Front Porch @ Winfield 2024 Stage 7 (360)
    'Kki2nnAu8gg': ('2024-09-20T00:00:00+00:00', '4k'),    # Front Porch @ Winfield Lit On The Low Road 2024
    'rbW9xQ--Y6A': ('2024-09-21T00:00:00+00:00', '4k'),    # Front Porch @ Winfield 2024 Stage 5
    'cmRiw0ahuuc': ('2024-10-04T00:00:00+00:00', '4k'),    # Michael Cleveland @ Hillberry 2024
    '-vJyLUWFBtM': ('2024-09-20T00:00:00+00:00', '4k'),    # Crying Uncle @ Winfield 2024 Stage 5
    'WuUsgJqPnu4': ('2004-01-01T00:00:00+00:00', '4k'),    # brown whörnet @ Austin — corrected: 2004 (uploaded 2022)
    'ta83THTWpk0': ('2004-01-01T00:00:00+00:00', '4k'),    # dim @ The Newport — corrected: 2004 (uploaded 2022)
    'hfY3F6Fh8YU': ('2003-06-01T00:00:00+00:00', '4k'),    # free space @ Griffin's — corrected: June 2003 (uploaded 2022)
    # Winfield 2024 360 entries — show_date kept getting overwritten by published after title rename
    'PmBUC2g18hw': ('2024-09-20T00:00:00+00:00', '360'),   # Kansas City Bear Fighters @ Winfield 2024 Stage 7
    'CPViC7zxsHE': ('2024-09-21T00:00:00+00:00', '360'),   # Front Porch @ Winfield 2024 Stage 3
    'EP5nyFC0lPE': ('2024-09-19T00:00:00+00:00', '360'),   # Front Porch @ Winfield 2024 Stage 2
    '1PQCOPrdm6w': ('2024-09-21T00:00:00+00:00', '360'),   # Crying Uncle Bluegrass Band @ Winfield 2024 Stage 3
    '4byVljNVb0w': ('2024-09-20T00:00:00+00:00', '360'),   # My Grass Is Blue @ Lit On The Low Road, Winfield 2024 (September; exact day unknown)
    'kpeDMkBvCRw': ('2026-07-20T00:00:00+00:00', '4k'),    # Front Porch @ Helmond Castle
    'bsQkyVYA8I8': ('2025-04-13T00:00:00+00:00', '4k'),    # Front Porch @ Stockyards Brewing Co.
    'nea9eAZVHdw': ('2002-01-01T00:00:00+00:00', '4k'),    # free space @ Luther's Blues (uploaded 2022, actual show ~2002)
    'IUkZdhqDu7g': ('2002-01-01T00:00:00+00:00', '4k'),    # free space @ House of Blues (uploaded 2022, actual show ~2002)
}


LIVESTREAM_IDS = {'Ky_QZWsHwsI'}  # Jingle Jam 2026 at Roots Music Project

# Title text overrides — corrected display titles keyed by video ID
TITLE_TEXT_OVERRIDES = {
    'Ky_QZWsHwsI': "Jingle Jam (live) from Roots Music Project 2026 - Livestream - Multicam - SBD",
    'z7YT7XCMVaI': "Leftover Salmon (live) from Arch Deluxe 2026 - Full Set - 4k Multi-cam - Soundboard Audio",
    'WuUsgJqPnu4': "brown whörnet (live) somewhere in Austin - Single Cam - AUD",
    'eccWVQe5yAE': "Front Porch (live) from KC Backer Party - Set 2 in Fabulous 360! - AUD",
    'bCcbZOiq32w': "Front Porch (live) from KC Backer Party - Full Show - 4k Multi-cam - Soundboard Audio",
    'FWXeGa4ZEEo': "Chris Christie (live) from the Royal Frenchmen - Audience Mic Audio",
}

# Video IDs to include even if title lacks "(live)"
LIVE_EXCEPTIONS = {'EklPeX4QiMw', 'yEp6Kjl_mX0', 'WuUsgJqPnu4', 'nioEXdSpqak', 'swscjfyTW-E'}

# Unlisted videos not returned by channel API — fetched individually every run
STATIC_IDS = {
    'z7YT7XCMVaI': ('2026-05-02T00:00:00+00:00', '4k'),  # Leftover Salmon @ Arch Deluxe (collab - on collaborator channel, not ours)
    'oi1ZsaFGDDc': ('2025-11-23T00:00:00+00:00', '4k'),  # Front Porch from Lucia Nov 2025
    '4mS8xtfxbLE': ('2025-08-30T00:00:00+00:00', '4k'),  # Front Porch from Cervantes
    '0Jprv8XmSx8': ('2025-08-27T00:00:00+00:00', '4k'),  # Front Porch from Crow Peak Brewing Co.
    'zzmkJFJe_Y4': ('2025-08-26T00:00:00+00:00', '4k'),  # Front Porch from Blue Goose Stage
    'eccWVQe5yAE': ('2025-08-15T00:00:00+00:00', '360'), # Front Porch KC Backer Party 360
    'bCcbZOiq32w': ('2025-08-15T00:00:00+00:00', '4k'),  # Front Porch KC Backer Party Full Show
    'nioEXdSpqak': ('2025-07-19T00:00:00+00:00', '4k'),  # Front Porch from Lemonade Park
    'swscjfyTW-E': ('2025-06-21T00:00:00+00:00', '4k'),  # Front Porch from Survivor's Ball
    'bsQkyVYA8I8': ('2025-04-13T00:00:00+00:00', '4k'),  # Front Porch from Stockyards Brewing Co.
}

# Individual song singles to exclude (full shows only)
EXCLUDE_IDS = {
    'sa-t5mE_lH8',  # Front Porch - Great Grandaddy's Barn
    'yVBt-KqQv90',  # Front Porch - Fever Dreams
    'arxyqBg2CaA',  # Front Porch - Angelina
    'W_D0mGVwQI8',  # Front Porch - Life Boat
    'y7b8WpNVQSw',  # Front Porch - Toolbox
    'rVoXxerJzyA',  # Front Porch - Skillet
    'ngljOpE-cE8',  # Front Porch - Roadside
    '7GNaUC3jD4U',  # Front Porch - Haystack
    'UGCyVg3F0UU',  # Front Porch - The Grove
    'RaUkKfppTIs',  # Paul Cauthen (live) from Hillberry 2024
    # Removed from the catalog — restore by deleting this line AND re-adding
    # the STATIC_IDS entry for MaP5leydx0U above.
    'MaP5leydx0U',  # Pete Bernhard (live) from Clouso in Fabulous 360!
}

def apply_title_overrides(title):
    t = title.lower()
    for pattern, date in TITLE_DATE_OVERRIDES:
        if pattern in t:
            return date
    return None

def is_360(title):
    t = title.lower()
    return 'fabulous 360' in t or '360!' in t or '360 video' in t

# Normalize camera terms to the channel standard: "Multicam" and "Single Cam".
# Catches older variants ("Multi-cam", "Multi Cam", "Single-cam", "Singlecam")
# so inconsistent titles don't need one-off overrides.
def normalize_cam_terms(title):
    title = re.sub(r'\b[Mm]ulti[\s_-]*[Cc]am\b', 'Multicam', title)
    title = re.sub(r'\b[Ss]ingle[\s_-]*[Cc]am\b', 'Single Cam', title)
    # Audio tags use the short forms everywhere: SBD (soundboard) and AUD (audience/camera mics)
    title = re.sub(r'\bSoundboard Audio\b', 'SBD', title, flags=re.I)
    title = re.sub(r'\b(Audience Mic Audio|Cam Mic)\b', 'AUD', title, flags=re.I)
    return title

videos = []
skipped_not_live = []
for i in range(0, len(video_ids), 50):
    batch = ",".join(video_ids[i:i+50])
    data = api(f"videos?part=snippet,statistics,liveStreamingDetails,contentDetails&id={batch}")
    for item in data["items"]:
        title = TITLE_TEXT_OVERRIDES.get(item["id"], item["snippet"]["title"])
        title = normalize_cam_terms(title)
        vid_id = item["id"]
        # Livestreams are listed by ID (premieres also report liveStreamingDetails, so no auto-detect).
        is_stream = vid_id in LIVESTREAM_IDS
        if "liveStreamingDetails" in item and not is_stream and "(live)" not in item["snippet"]["title"].lower():
            print(f"NOTE: possible new livestream {vid_id}: {item['snippet']['title']} (add to LIVESTREAM_IDS)")
        if "(live)" not in title.lower() and vid_id not in LIVE_EXCEPTIONS and not is_stream:
            skipped_not_live.append((vid_id, title))
            continue
        if vid_id in EXCLUDE_IDS:
            continue
        desc = item["snippet"].get("description","")
        META[vid_id] = (desc, iso_seconds(item.get("contentDetails", {}).get("duration")))
        published = item["snippet"]["publishedAt"]
        views = int(item["statistics"].get("viewCount",0))
        pub_dt = datetime.fromisoformat(published.replace("Z","+00:00"))
        if vid_id in ID_DATE_OVERRIDES:
            id_date, id_type = ID_DATE_OVERRIDES[vid_id]
            videos.append({"id":vid_id,"title":title,"views":views,"published":published,"show_date":id_date,"type":id_type})
            continue
        if is_stream:
            # Livestreams: date is when the stream started
            # Stream start is UTC; an evening show in Colorado lands on the next UTC day, so date it locally
            start = item["liveStreamingDetails"].get("actualStartTime") or published
            try:
                from zoneinfo import ZoneInfo
                local = datetime.fromisoformat(start.replace("Z", "+00:00")).astimezone(ZoneInfo("America/Denver"))
                show_date = local.strftime("%Y-%m-%dT00:00:00+00:00")
            except Exception:
                show_date = start
            videos.append({"id":vid_id,"title":title,"views":views,"published":published,"show_date":show_date,"type":"4k","livestream":True})
            continue
        show_date = apply_title_overrides(title) or parse_show_date(desc, pub_dt) or parse_show_date(title, pub_dt) or published
        videos.append({"id":vid_id,"title":title,"views":views,"published":published,"show_date":show_date,"type":"360" if is_360(title) else "4k"})

# Fetch unlisted videos by ID and merge in
static_ids_to_fetch = [vid for vid in STATIC_IDS if vid not in {v["id"] for v in videos}]
if static_ids_to_fetch:
    for i in range(0, len(static_ids_to_fetch), 50):
        chunk = static_ids_to_fetch[i:i+50]
        static_data = api(f"videos?part=snippet,statistics&id={','.join(chunk)}&key={API_KEY}")
        for item in static_data.get("items",[]):
            vid_id = item["id"]
            title = TITLE_TEXT_OVERRIDES.get(vid_id, item["snippet"]["title"])
            title = normalize_cam_terms(title)
            published = item["snippet"]["publishedAt"]
            views = int(item["statistics"].get("viewCount",0))
            show_date, vid_type = STATIC_IDS[vid_id]
            videos.append({"id":vid_id,"title":title,"views":views,"published":published,"show_date":show_date,"type":vid_type})

# ---------------------------------------------------------------------------
# Collaborations: shows posted on another channel with Taster Media as collaborator.
# YouTube's API has no "list my collabs" call, so we read the Collaborations row on
# the channel page, remember every ID we have ever seen in collabs.json (so a page
# change at YouTube never drops them), and pull real titles/views from the API.
# Only full shows count (20+ minutes); song clips are left out like on our channel.
# ---------------------------------------------------------------------------
COLLABS_FILE = "collabs.json"
MIN_COLLAB_SECONDS = 20 * 60

# Known collab IDs (seed list; new ones are discovered automatically)
COLLAB_SEED = {'yCIG7zZNjoo', 'wPTjROI30Bc', 'vF9HsSYUvT0', 'ZhDH-4re9bc', 'QxWf1CKgBPc',
               'P5rHIonOfAY', 'TRdl35UgAvM', '8JWmEOXOWTA', 'EInnNDBYBA8'}

# Other channels don't use our title format. Give a collab our-style title (and
# show date) here so the site can read band, venue, date and audio from it.
COLLAB_TITLES = {
    'yCIG7zZNjoo': ("Leftover Salmon (live) from Arch Deluxe 2026 - Full Show - 4k Multicam - SBD", "2026-05-02T00:00:00+00:00"),
}

# When a collab is the public version of one of our own uploads, hide ours.
COLLAB_REPLACES = {
    'yCIG7zZNjoo': 'z7YT7XCMVaI',  # Leftover Salmon Arch Deluxe: show the collab, not our unlisted copy
}

def iso_seconds(d):
    m = re.match(r'P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?', d or '')
    if not m: return 0
    dd, hh, mm, ss = (int(x or 0) for x in m.groups())
    return ((dd * 24 + hh) * 60 + mm) * 60 + ss

def discover_collabs():
    """IDs in the channel page's Collaborations row. Returns a set; empty on any failure."""
    found = set()
    try:
        req = urllib.request.Request(
            "https://www.youtube.com/@taster_media/featured?hl=en&gl=US",
            headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
                     "Accept-Language": "en-US,en;q=0.9", "Cookie": "CONSENT=YES+1; SOCS=CAI"})
        with urllib.request.urlopen(req, timeout=30) as r:
            html = r.read().decode("utf-8", "replace")
        m = re.search(r'ytInitialData\s*=\s*(\{.*?\});\s*</script>', html, re.S)
        if not m:
            print("Collabs: channel page had no ytInitialData")
            return found
        raw = m.group(1)
        i = raw.find('"Collaborations"')
        if i < 0:
            print("Collabs: no Collaborations row on the channel page")
            return found
        # The row's contents follow its title, up to the next section on the page.
        nxt = len(raw)
        for marker in ('"itemSectionRenderer"', '"shelfRenderer"', '"richSectionRenderer"'):
            j = raw.find(marker, i + 20)
            if j > 0: nxt = min(nxt, j)
        chunk = raw[i:nxt]
        found.update(re.findall(r'"videoId":"([\w-]{11})"', chunk))
        found.update(re.findall(r'"contentId":"([\w-]{11})"', chunk))
        # The row's "Play all" playlist lists every collab, not just the ones on screen.
        for pl in set(re.findall(r'"playlistId":"([\w-]{10,})"', chunk)):
            token = ""
            for _ in range(10):
                try:
                    d = api(f"playlistItems?part=snippet&maxResults=50&playlistId={pl}" + (f"&pageToken={token}" if token else ""))
                except Exception as e:
                    print(f"Collabs: playlist {pl} not readable ({e})")
                    break
                for it in d.get("items", []):
                    found.add(it["snippet"]["resourceId"]["videoId"])
                token = d.get("nextPageToken", "")
                if not token: break
        print(f"Collabs: found {len(found)} on the channel page")
    except Exception as e:
        print(f"Collabs: could not read the channel page ({e}); using saved list")
    return found

try:
    with open(COLLABS_FILE) as f:
        known_collabs = set(json.load(f).get("ids", []))
except Exception:
    known_collabs = set()
all_collabs = known_collabs | COLLAB_SEED | discover_collabs()
with open(COLLABS_FILE, "w") as f:
    json.dump({"ids": sorted(all_collabs)}, f, indent=2)

own_ids = {v["id"] for v in videos}
collab_candidates = [c for c in sorted(all_collabs) if c not in own_ids]
added_collabs = []
for i in range(0, len(collab_candidates), 50):
    chunk = collab_candidates[i:i+50]
    data = api(f"videos?part=snippet,statistics,contentDetails,status&id={','.join(chunk)}")
    for item in data.get("items", []):
        vid_id = item["id"]
        sn = item["snippet"]
        if sn.get("channelId") == channel_id:
            continue  # one of ours; already handled above
        if item.get("status", {}).get("privacyStatus") != "public":
            continue
        if iso_seconds(item.get("contentDetails", {}).get("duration")) < MIN_COLLAB_SECONDS and vid_id not in COLLAB_TITLES:
            continue  # song clip, not a show
        title, show_date = COLLAB_TITLES.get(vid_id, (sn["title"], None))
        title = normalize_cam_terms(title)
        published = sn["publishedAt"]
        pub_dt = datetime.fromisoformat(published.replace("Z", "+00:00"))
        if not show_date:
            show_date = apply_title_overrides(title) or parse_show_date(sn.get("description", ""), pub_dt) or parse_show_date(title, pub_dt) or published
        views = int(item["statistics"].get("viewCount", 0))
        META[vid_id] = (sn.get("description", ""), iso_seconds(item.get("contentDetails", {}).get("duration")))
        videos.append({"id": vid_id, "title": title, "views": views, "published": published,
                       "show_date": show_date, "type": "360" if is_360(title) else "4k",
                       "collab": sn.get("channelTitle", "")})
        added_collabs.append(vid_id)
        if vid_id not in COLLAB_TITLES:
            print(f"Collabs: new collab {vid_id} '{sn['title']}' from {sn.get('channelTitle')}. "
                  f"Add it to COLLAB_TITLES with our title format.")

hide = {COLLAB_REPLACES[c] for c in added_collabs if c in COLLAB_REPLACES}
if hide:
    videos = [v for v in videos if v["id"] not in hide]
print(f"Collabs: added {len(added_collabs)}, hid {len(hide)} of our own duplicate(s)")

videos.sort(key=lambda v: v["show_date"], reverse=True)

# Shows with no known date: keep show_date for sorting, but tell the sites not to display it
DATE_UNKNOWN = {'WuUsgJqPnu4', 'ta83THTWpk0', 'nea9eAZVHdw', 'IUkZdhqDu7g'}
for v in videos:
    if v["id"] in DATE_UNKNOWN:
        v["date_unknown"] = True

# Home-page highlight start (hero_start, seconds): land mid-song, not on tuning or banter.
# Uses the song timestamps in the description when there are any: picks the longest song
# that is not the first or last (openers run long on setup, closers on thank-yous) and
# starts 40% of the way into it. With no timestamps, starts 30% into the video.
TS_RE = re.compile(r'(?m)^\W*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\b')
def hero_start(desc, dur):
    stamps = sorted({(int(h or 0) * 3600 + int(m) * 60 + int(sec)) for h, m, sec in TS_RE.findall(desc or "")})
    stamps = [t for t in stamps if not dur or t < dur - 30]
    if len(stamps) >= 3:
        ends = stamps[1:] + [dur or stamps[-1] + 300]
        songs = list(zip(stamps, ends))
        inner = songs[1:-1] if len(songs) >= 4 else songs[1:]
        a, b = max(inner, key=lambda x: x[1] - x[0])
        return int(a + (b - a) * 0.4), len(stamps)
    if dur:
        return int(max(60, min(dur * 0.3, dur - 180))), 0
    return 420, 0
# Best signal when YouTube has one: the "Most replayed" graph on the watch page, i.e. the
# moments viewers rewind to. Only fetched for featured-show candidates (1,000+ views, not 360),
# skipping the first and last 8% of the video, and starting a few seconds before the peak.
def most_replayed(vid, dur):
    try:
        req = urllib.request.Request(f"https://www.youtube.com/watch?v={vid}&hl=en",
            headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
                     "Accept-Language": "en-US,en;q=0.9", "Cookie": "CONSENT=YES+1; SOCS=CAI"})
        with urllib.request.urlopen(req, timeout=20) as r:
            html = r.read().decode("utf-8", "ignore")
    except Exception as e:
        print(f"  most replayed: {vid} fetch failed ({e})")
        return None
    pts = [(int(a), float(c)) for a, c in re.findall(r'"startMillis":"?(\d+)"?,"durationMillis":"?\d+"?,"intensityScoreNormalized":([\d.eE-]+)', html)]
    if len(pts) < 20 or not dur:
        return None
    lo, hi = dur * 0.08 * 1000, dur * 0.92 * 1000
    pts = [p for p in pts if lo <= p[0] <= hi]
    if not pts:
        return None
    # smooth over neighbours so one spike from a skipped-to setlist moment does not win
    best, best_score = None, -1
    for i in range(len(pts)):
        win = pts[max(0, i - 1): i + 2]
        sc = sum(c for _, c in win) / len(win)
        if sc > best_score:
            best, best_score = pts[i][0], sc
    return max(0, int(best / 1000) - 5)

hs_from_ts = hs_from_mr = 0
for v in videos:
    desc, dur = META.get(v["id"], ("", 0))
    v["hero_start"], n = hero_start(desc, dur)
    if n: hs_from_ts += 1
    if v["views"] >= 1000 and v["type"] != "360":
        mr = most_replayed(v["id"], dur)
        if mr is not None:
            v["hero_start"] = mr
            hs_from_mr += 1
print(f"Highlights: {hs_from_mr} from YouTube's most-replayed graph, {hs_from_ts} videos have song timestamps; the rest start 30% in")
for v in sorted(videos, key=lambda x: -x["views"])[:15]:
    d = META.get(v["id"], ("", 0))[1]
    print(f"  {v['id']}  start {v['hero_start']}s of {d}s  {v['title'][:60]}")

with open("videos.json","w") as f:
    json.dump({"updated":datetime.now(timezone.utc).isoformat(),"channel":channel_id,"total":len(videos),"videos":videos},f,indent=2)

if skipped_not_live:
    print(f"Skipped {len(skipped_not_live)} channel upload(s) with no '(live)' in title "
          f"(add '(live)' to the title or whitelist the ID if any of these are shows):")
    for _sid, _stitle in skipped_not_live:
        print(f"  - {_sid}  {_stitle}")
else:
    print("No channel uploads were skipped for missing '(live)'.")
print(f"Done: {len(videos)} videos")
