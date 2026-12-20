# -*- coding: utf-8 -*-
"""Static site generator for the interior-design template.
Usage: python3 build.py <out_dir> <image_cache_dir> <video_dir>
Produces plain HTML/CSS/JS that runs on GitHub Pages without any build step."""
import sys, os, json, html, hashlib, shutil, base64, re, datetime
sys.path.insert(0, os.path.dirname(__file__))
from catalog import P
from content import HOME, TECH, TECH_IMGS, COMM_LEAD, OFFICE_TXT, COMM_TXT, PROJECTS, PORTFOLIO_CATS, HOME_FAQ
from icons import I, sprite, ic
import legal

OUT, IMGC, VIDC = sys.argv[1], sys.argv[2], sys.argv[3]
ALT = {n: a for n, s, i, a, c in P}
DEFAULT_NAME = "Nivasa Interiors"
esc = html.escape
YEAR = datetime.date.today().year

# ------------------------------------------------------------------ pages
PAGES = []   # dict(id, path, title, desc, crumbs, body_fn, group, label)
def page(id, path, title, desc, label, group="main", crumbs=None, **kw):
    d = dict(id=id, path=path, title=title, desc=desc, label=label, group=group, crumbs=crumbs or [], **kw)
    PAGES.append(d); return d
BYID = {}

def depth(path): return path.count("/")
def href(from_path, to_id, frag=""):
    to = BYID[to_id]["path"]
    return "../" * depth(from_path) + to + frag

CATS = {
  "home": dict(name="Home Interior", icon="home", path="services/home-interior/", hero="living-05",
               blurb="Kitchens, wardrobes, living rooms, bedrooms and every detail in between, designed for the way Indian families live."),
  "office": dict(name="Office Interior", icon="office", path="services/office-interior/", hero="office-03",
               blurb="Workplaces that help teams focus and collaborate, with the ceilings, partitions, networks and safety systems to match."),
  "commercial": dict(name="Commercial Interior", icon="store", path="services/commercial-interior/", hero="comm-02",
               blurb="Showrooms, restaurants, clinics and hospitality spaces built to welcome customers and stand up to daily use."),
}

def svc_list(cat):
    if cat == "home":
        return [dict(slug=s["slug"], name=s["name"], icon=s["icon"], imgs=s["imgs"], intro=s["intro"], includes=s["includes"], materials=s["materials"]) for s in HOME]
    out = []
    for slug, name, icon in TECH:
        txt = (OFFICE_TXT if cat == "office" else COMM_TXT)[slug]
        imgs = TECH_IMGS[slug]
        if cat == "commercial" and slug in COMM_LEAD:
            imgs = COMM_LEAD[slug] + [i for i in imgs if i not in COMM_LEAD[slug]]
        out.append(dict(slug=slug, name=name, icon=icon, imgs=imgs[:5], intro=txt[0], includes=txt[1],
                        materials=["Specified to suit your site and budget", "Branded, warrantied components", "Neat concealment within the interior", "Documentation at handover"]))
    return out
SVCS = {c: svc_list(c) for c in CATS}

# register pages ---------------------------------------------------
page("home", "index.html", f"{DEFAULT_NAME} | Interior Designers in Chennai", "Interior design and turnkey execution for homes, offices and commercial spaces in Chennai. Modular kitchens, wardrobes, pooja units and complete home interiors.", "Home")
page("about", "about/index.html", f"About Us | {DEFAULT_NAME}", "Meet the studio behind your interiors: how we work, what we value and the team that designs and builds your space in Chennai.", "About Us")
page("services", "services/index.html", f"Interior Design Services | {DEFAULT_NAME}", "All interior design services for homes, offices and commercial spaces: kitchens, wardrobes, ceilings, partitions, lighting, networking and more.", "Services")
for c, cd in CATS.items():
    page(f"hub-{c}", cd["path"] + "index.html", f"{cd['name']} Services in Chennai | {DEFAULT_NAME}", cd["blurb"], cd["name"], group=c, crumbs=["services"])
    for s in SVCS[c]:
        scope = {"home": "home", "office": "office", "commercial": "commercial"}[c]
        page(f"{c}-{s['slug']}", f"{cd['path']}{s['slug']}/index.html",
             f"{s['name']} {'' if c=='home' else ('for Offices' if c=='office' else 'for Commercial Spaces')} | {DEFAULT_NAME}".replace("  ", " "),
             (s["intro"][:150].rsplit(" ", 1)[0] + "…") if len(s["intro"]) > 155 else s["intro"],
             s["name"], group=c, crumbs=["services", f"hub-{c}"], svc=s, cat=c)
page("projects", "projects/index.html", f"Projects | {DEFAULT_NAME}", "Selected interior projects across homes, offices and commercial spaces in Chennai.", "Projects")
for p in PROJECTS:
    page(f"proj-{p['slug']}", f"projects/{p['slug']}/index.html", f"{p['title']}, {p['place']} | {DEFAULT_NAME}", p["brief"], p["title"], group="projects", crumbs=["projects"], proj=p)
page("gallery", "gallery/index.html", f"Gallery | {DEFAULT_NAME}", "Browse interior photographs by room and service: kitchens, wardrobes, living rooms, bedrooms, offices and more.", "Gallery")
page("process", "process/index.html", f"Our Process | {DEFAULT_NAME}", "How your interior project moves from first meeting to handover: measurement, design, approvals, production, installation and care.", "Our Process")
page("pricing", "pricing/index.html", f"Pricing & Packages | {DEFAULT_NAME}", "Indicative starting prices for kitchens, wardrobes and complete home interiors, and what affects the final quote.", "Pricing")
page("testimonials", "testimonials/index.html", f"Client Stories | {DEFAULT_NAME}", "What our clients say about working with us, in their own words and on video.", "Testimonials")
page("faq", "faq/index.html", f"Frequently Asked Questions | {DEFAULT_NAME}", "Answers to common questions about interior design cost, timelines, site visits, warranty and payments.", "FAQ")
page("contact", "contact/index.html", f"Contact Us | {DEFAULT_NAME}", "Book a free site visit, call or WhatsApp us, or find our studio on the map.", "Contact Us")
page("sitemap", "sitemap/index.html", f"Sitemap | {DEFAULT_NAME}", "A complete list of pages on this website.", "Sitemap", group="legal")
for lid, ltitle in legal.TITLES.items():
    page(lid, f"{lid}/index.html", f"{ltitle} | {DEFAULT_NAME}", f"{ltitle} for {DEFAULT_NAME}.", ltitle, group="legal")
page("404", "404.html", f"Page not found | {DEFAULT_NAME}", "The page you were looking for could not be found.", "Not found", group="system")
for p in PAGES: BYID[p["id"]] = p

# ------------------------------------------------------------------ media map
MEDIA = {}   # logical "name@WxH" -> hashed path
def hashed(name):
    return hashlib.sha1(("nv:" + name).encode()).hexdigest()[:14]
def copy_media():
    os.makedirs(f"{OUT}/assets/m", exist_ok=True)
    for f in sorted(os.listdir(IMGC)):
        name, ext = os.path.splitext(f)
        key = name.rsplit("-", 1)
        logical = f"{key[0]}@{key[1]}"
        h = hashed(logical) + ext
        shutil.copy(f"{IMGC}/{f}", f"{OUT}/assets/m/{h}")
        MEDIA[logical] = "assets/m/" + h
    os.makedirs(f"{OUT}/assets/v", exist_ok=True)
    for f in sorted(os.listdir(VIDC)):
        if not f.endswith(".mp4"): continue
        name = f[:-4]; logical = name.replace("-", "@", 1) if name.count("-") else name
        h = hashed(logical) + ".mp4"
        shutil.copy(f"{VIDC}/{f}", f"{OUT}/assets/v/{h}")
        MEDIA[logical] = "assets/v/" + h

def write_media_map():
    payload = json.dumps({"m": MEDIA, "a": ALT}, separators=(",", ":"))
    enc = base64.b64encode(payload.encode()).decode()[::-1]
    chunks = [enc[i:i+120] for i in range(0, len(enc), 120)]
    js = "/*! media index (generated) */\n(function(){var s=[\n" + ",\n".join(json.dumps(c) for c in chunks) + "\n].join('');window.__MM=s;})();\n"
    open(f"{OUT}/assets/js/media-map.js", "w").write(js)

# ------------------------------------------------------------------ helpers
def T(tag, key, text, cls="", attrs=""):
    c = f' class="{cls}"' if cls else ""
    return f'<{tag}{c} data-k="{key}"{(" " + attrs) if attrs else ""}>{text}</{tag}>'
SLOT_AR = {"hero": "16/9", "banner": "12/5", "card": "4/3", "square": "1/1"}
def M(key, img, slot="card", cls="", alt=None, defer=False):
    alt = esc(alt or ALT[img])
    d = ' data-defer="1"' if defer else ""
    return f'<div class="m m-{slot} {cls}" data-m="{key}" data-img="{img}" data-slot="{slot}" data-alt="{alt}" role="img" aria-label="{alt}"{d}></div>'
def B(field, default="", tag="span"):
    return f'<{tag} data-b="{field}">{esc(default)}</{tag}>'
def btn(text, href_, key, cls="btn", icon=None, attrs=""):
    i = ic(icon) if icon else ""
    return f'<a class="{cls}" href="{href_}" data-kl="{key}"{(" " + attrs) if attrs else ""}><span data-k="{key}">{text}</span>{i}</a>'
def wa_btn(text, key, msg="", cls="btn btn-wa"):
    return f'<a class="{cls}" href="#" data-wa="{esc(msg)}" target="_blank" rel="noopener"><svg class="ic" aria-hidden="true"><use href="#i-whatsapp"/></svg><span data-k="{key}">{text}</span></a>'
def sec(id, label, inner, cls="", tag="section", aria=None):
    a = f' aria-labelledby="{aria}"' if aria else ""
    return f'<{tag} class="sec {cls}" id="{id.split(".")[-1]}" data-section="{id}" data-label="{esc(label)}"{a}>{inner}</{tag}>'
def kicker(key, text): return T("p", key, text, "kicker")

ICONS_USED = set(I.keys())

# ------------------------------------------------------------------ chrome
def logo_svg():
    return ('<svg class="logo" viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6">'
            '<path d="M20 3 37 20 20 37 3 20Z"/><path d="M20 10 30 20 20 30 10 20Z"/><path d="M20 3v34M3 20h34" opacity=".35"/>'
            '</g><circle cx="20" cy="20" r="2.6" fill="currentColor"/></svg>')

def header(pg):
    fp = pg["path"]; h = lambda i, f="": href(fp, i, f)
    cur = pg["id"]
    def item(i, label, icon):
        a = ' aria-current="page"' if cur == i else ""
        return f'<li data-pid="{i}"><a class="nav-a" href="{h(i)}"{a}>{label}</a></li>'
    megas = []
    for c, cd in CATS.items():
        lis = "".join(f'<li data-pid="{c}-{s["slug"]}"><a href="{h(c+"-"+s["slug"])}">{ic(s["icon"])}<span>{esc(s["name"])}</span></a></li>' for s in SVCS[c])
        active = ' data-active="1"' if pg.get("group") == c else ""
        megas.append(f'''<li class="has-mega" data-pid="hub-{c}"{active}>
<button class="nav-a nav-t" type="button" aria-expanded="false" aria-controls="mega-{c}">{cd["name"]}{ic("chev","ic chev")}</button>
<div class="mega" id="mega-{c}" hidden><div class="mega-in">
<a class="mega-feat" href="{h('hub-'+c)}">{M("nav."+c, cd["hero"], "card", "mega-img", defer=True)}<span class="mega-feat-t">{ic(cd["icon"])}<b>{cd["name"]}</b><small>View all {len(SVCS[c])} services</small></span></a>
<div class="mega-body"><p class="mega-h">{cd["name"]}</p><ul class="mega-grid">{lis}</ul></div>
</div></div></li>''')
    contact_drop = f'''<li class="has-drop" data-pid="contact">
<button class="nav-a nav-t" type="button" aria-expanded="false" aria-controls="drop-contact">Contact{ic("chev","ic chev")}</button>
<div class="drop" id="drop-contact" hidden><ul>
<li data-pid="contact"><a href="{h('contact')}">{ic("phone")}<span>Contact Us</span></a></li>
<li data-pid="privacy-policy"><a href="{h('privacy-policy')}">{ic("shield")}<span>Privacy Policy</span></a></li>
<li data-pid="terms-and-conditions"><a href="{h('terms-and-conditions')}">{ic("info")}<span>Terms &amp; Conditions</span></a></li>
<li data-pid="sitemap"><a href="{h('sitemap')}">{ic("grid")}<span>Sitemap</span></a></li>
</ul></div></li>'''
    nav = (item("home", "Home", "home") + item("about", "About Us", "info") + "".join(megas) +
           item("projects", "Projects", "grid") + item("gallery", "Gallery", "image") + contact_drop)
    # drawer (mobile)
    acc = []
    for c, cd in CATS.items():
        lis = "".join(f'<li data-pid="{c}-{s["slug"]}"><a href="{h(c+"-"+s["slug"])}">{ic(s["icon"])}<span>{esc(s["name"])}</span></a></li>' for s in SVCS[c])
        acc.append(f'''<li class="dr-acc" data-pid="hub-{c}"><button type="button" class="dr-t" aria-expanded="false" aria-controls="dr-{c}">{ic(cd["icon"])}<span>{cd["name"]}</span>{ic("plus","ic dr-plus")}</button>
<ul class="dr-sub" id="dr-{c}" hidden><li data-pid="hub-{c}"><a href="{h('hub-'+c)}">{ic("arrow")}<span>All {cd["name"]}</span></a></li>{lis}</ul></li>''')
    def dli(i, label, icon):
        return f'<li data-pid="{i}"><a class="dr-a" href="{h(i)}">{ic(icon)}<span>{label}</span></a></li>'
    drawer = f'''<div class="drawer" id="drawer" hidden>
<div class="dr-scrim" data-close></div>
<div class="dr-panel" role="dialog" aria-modal="true" aria-label="Site menu">
<div class="dr-top"><a class="brand" href="{h('home')}">{logo_svg()}<span class="brand-txt"><b data-b="name">{DEFAULT_NAME}</b></span></a>
<button class="icon-btn" type="button" data-close aria-label="Close menu">{ic("close")}</button></div>
<nav aria-label="Mobile"><ul class="dr-list">
{dli("home","Home","home")}{dli("about","About Us","info")}{"".join(acc)}{dli("projects","Projects","grid")}{dli("gallery","Gallery","image")}
<li class="dr-acc" data-pid="contact"><button type="button" class="dr-t" aria-expanded="false" aria-controls="dr-contact">{ic("phone")}<span>Contact Us</span>{ic("plus","ic dr-plus")}</button>
<ul class="dr-sub" id="dr-contact" hidden><li data-pid="contact"><a href="{h('contact')}">{ic("arrow")}<span>Contact Us</span></a></li><li data-pid="privacy-policy"><a href="{h('privacy-policy')}">{ic("shield")}<span>Privacy Policy</span></a></li><li data-pid="terms-and-conditions"><a href="{h('terms-and-conditions')}">{ic("info")}<span>Terms &amp; Conditions</span></a></li><li data-pid="sitemap"><a href="{h('sitemap')}">{ic("grid")}<span>Sitemap</span></a></li></ul></li>
</ul></nav>
<div class="dr-cta"><a class="btn btn-solid" href="{h('contact','#book')}"><span>Book a free site visit</span>{ic("arrow")}</a>
<div class="dr-quick"><a href="#" data-b-href="tel" aria-label="Call us">{ic("phone")}<span data-b="phone">+91 98765 43210</span></a><a href="#" data-wa="" aria-label="WhatsApp us">{ic("whatsapp")}<span>WhatsApp</span></a></div></div>
</div></div>'''
    hdr_cls = "hd hd-over" if pg["id"] == "home" else "hd"
    return f'''<a class="skip" href="#main">Skip to content</a>
<header class="{hdr_cls}" id="top"><div class="hd-in wrap">
<a class="brand" href="{h('home')}" aria-label="Home">{logo_svg()}<span class="brand-txt"><b data-b="name">{DEFAULT_NAME}</b><small><span data-b="city">Chennai</span> · Interiors</small></span></a>
<nav class="nav" aria-label="Main"><ul class="nav-l">{nav}</ul></nav>
<a class="btn btn-solid btn-sm hd-cta" href="{h('contact','#book')}"><span>Book a visit</span></a>
<button class="burger" type="button" aria-expanded="false" aria-controls="drawer" aria-label="Open menu"><span></span><span></span><span></span></button>
</div></header>
{drawer}'''

def footer(pg):
    fp = pg["path"]; h = lambda i, f="": href(fp, i, f)
    li = lambda i, l: f'<li data-pid="{i}"><a href="{h(i)}">{l}</a></li>'
    explore = "".join(li(i, BYID[i]["label"]) for i in ["about","projects","gallery","process","pricing","testimonials","faq","contact"])
    servs = "".join(li(f"hub-{c}", cd["name"]) for c, cd in CATS.items()) + li("services", "All services")
    pop = "".join(li(i, BYID[i]["label"]) for i in ["home-modular-kitchen-design","home-wardrobes-and-loft","home-pooja-unit","home-living-room-interior","office-false-ceiling","commercial-lights-works"])
    leg = "".join(li(i, BYID[i]["label"]) for i in ["privacy-policy","terms-and-conditions","cookie-policy","disclaimer","refund-and-return-policy","sitemap"])
    soc = "".join(f'<a href="#" data-s="{s}" aria-label="{s.title()}" target="_blank" rel="noopener me">{ic(s)}</a>' for s in ["instagram","facebook","youtube","pinterest","linkedin"])
    return f'''<footer class="ft" data-section="global.footer" data-label="Footer">
<div class="ft-pattern" aria-hidden="true"></div>
<div class="wrap ft-grid">
<div class="ft-brand"><a class="brand" href="{h('home')}">{logo_svg()}<span class="brand-txt"><b data-b="name">{DEFAULT_NAME}</b><small data-b="tagline">Homes shaped around the way you live</small></span></a>
<p data-k="global.footer.about">Interior design and turnkey execution for homes, offices and commercial spaces across <span data-b="city">Chennai</span> and nearby areas.</p>
<div class="soc">{soc}</div></div>
<div><p class="ft-h">Explore</p><ul>{explore}</ul></div>
<div><p class="ft-h">Services</p><ul>{servs}{pop}</ul></div>
<div><p class="ft-h">Visit &amp; contact</p><ul class="ft-contact">
<li>{ic("pin")}<a href="#" data-b-href="maps" target="_blank" rel="noopener"><span data-b="addressFull">Placeholder Street, Anna Nagar, Chennai, Tamil Nadu 600040</span></a></li>
<li>{ic("phone")}<a href="#" data-b-href="tel"><span data-b="phone">+91 98765 43210</span></a></li>
<li>{ic("mail")}<a href="#" data-b-href="mailto"><span data-b="email">studio@nivasa-interiors.example</span></a></li>
<li>{ic("clock")}<span data-b="hours">Mon–Sat, 10:00 am – 7:00 pm</span></li></ul>
<p class="ft-h ft-h2">Legal</p><ul>{leg}</ul></div>
</div>
<div class="wrap ft-base"><p>© <span data-year>{YEAR}</span> <span data-b="name">{DEFAULT_NAME}</span>. All rights reserved.</p><p><a href="{h('sitemap')}">Sitemap</a> · <a href="{h('privacy-policy')}">Privacy</a> · <a href="{h('cookie-policy')}">Cookies</a></p></div>
</footer>
<div class="dock" role="group" aria-label="Quick contact">
<a class="dock-a" href="#" data-b-href="tel">{ic("phone")}<span>Call</span></a>
<a class="dock-a dock-wa" href="#" data-wa="" target="_blank" rel="noopener">{ic("whatsapp")}<span>WhatsApp</span></a>
<a class="dock-a dock-book" href="{h('contact','#book')}">{ic("calendar")}<span>Book visit</span></a>
</div>
<div class="fab" aria-label="Quick contact">
<a class="fab-a fab-call" href="#" data-b-href="tel" aria-label="Call us">{ic("phone")}</a>
<a class="fab-a fab-wa" href="#" data-wa="" target="_blank" rel="noopener" aria-label="Chat on WhatsApp">{ic("whatsapp")}</a>
</div>
<div class="cookie" id="cookie" hidden><p>We use essential storage to remember your preferences. See our <a href="{h('cookie-policy')}">Cookie Policy</a>.</p><button class="btn btn-sm btn-solid" type="button" data-cookie-ok><span>OK</span></button></div>
<div class="lb" id="lb" hidden role="dialog" aria-modal="true" aria-label="Image viewer"><button class="lb-x icon-btn" type="button" aria-label="Close">{ic("close")}</button><button class="lb-p icon-btn" type="button" aria-label="Previous image">{ic("arrow","ic flip")}</button><figure class="lb-f"><div class="lb-img"></div><figcaption class="lb-c"></figcaption></figure><button class="lb-n icon-btn" type="button" aria-label="Next image">{ic("arrow")}</button></div>'''

CSP = ("default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; "
       "font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://raw.githubusercontent.com https://i.ytimg.com https://i.vimeocdn.com; "
       "media-src 'self' blob: https://raw.githubusercontent.com; "
       "frame-src https://www.google.com https://maps.google.com https://www.youtube-nocookie.com https://player.vimeo.com; "
       "connect-src 'self' https://api.github.com https://raw.githubusercontent.com https://formspree.io https://api.web3forms.com; "
       "object-src 'none'; base-uri 'self'; form-action 'self' https://formspree.io https://api.web3forms.com")

def head(pg, extra_ld=""):
    r = "../" * depth(pg["path"])
    canon = pg["path"].replace("index.html", "")
    noindex = '<meta name="robots" content="noindex, nofollow">' if pg["id"] == "404" else '<meta name="robots" content="index, follow, max-image-preview:standard, noai, noimageai">'
    base404, csp = "", CSP
    if pg["id"] == "404":
        sc = "(function(){var p=location.pathname.split('/'),b=/github\\.io$/.test(location.hostname)&&p.length>2?'/'+p[1]+'/':'/';document.write('<base href=\"'+b+'\">');})();"
        hsh = base64.b64encode(hashlib.sha256(sc.encode()).digest()).decode()
        base404 = f"<script>{sc}</script>\n"
        csp = CSP.replace("script-src 'self'", f"script-src 'self' 'sha256-{hsh}'")
    return f'''<!DOCTYPE html>
<html lang="en-IN" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
{base404}<meta http-equiv="Content-Security-Policy" content="{csp}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>{esc(pg["title"])}</title>
<meta name="description" content="{esc(pg["desc"])}">
{noindex}
<link rel="canonical" href="https://harishprasun.github.io/interior-demo9/{canon}" data-canon="{canon}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{DEFAULT_NAME}">
<meta property="og:title" content="{esc(pg["title"])}">
<meta property="og:description" content="{esc(pg["desc"])}">
<meta property="og:url" content="https://harishprasun.github.io/interior-demo9/{canon}">
<meta property="og:image" content="https://harishprasun.github.io/interior-demo9/assets/social-share.jpg">
<meta property="og:locale" content="en_IN">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(pg["title"])}">
<meta name="twitter:description" content="{esc(pg["desc"])}">
<meta name="twitter:image" content="https://harishprasun.github.io/interior-demo9/assets/social-share.jpg">
<meta name="theme-color" content="#0e4b4a">
<meta name="format-detection" content="telephone=no">
<link rel="icon" href="{r}assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="{r}assets/fonts/fraunces-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="{r}assets/fonts/outfit-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{r}assets/css/styles.css">
<link rel="stylesheet" href="{r}assets/css/responsive.css">
<script src="{r}assets/js/boot.js"></script>
{extra_ld}
</head>'''

def crumbs_html(pg):
    if pg["id"] == "home": return ""
    fp = pg["path"]
    items = [("home", "Home")] + [(c, BYID[c]["label"]) for c in pg["crumbs"]]
    lis = "".join(f'<li><a href="{href(fp, i)}">{esc(l)}</a></li>' for i, l in items)
    return f'<nav class="crumbs wrap" aria-label="Breadcrumb"><ol>{lis}<li aria-current="page">{esc(pg["label"])}</li></ol></nav>'

def scripts(pg):
    r = "../" * depth(pg["path"])
    js = ["site-config", "media-map", "guard", "core", "navigation", "gallery", "main"]
    return "\n".join(f'<script src="{r}assets/js/{j}.js" defer></script>' for j in js)

def render(pg, body, extra_ld=""):
    r = "../" * depth(pg["path"])
    cls = f'pg-{pg["id"].split("-")[0]}'
    doc = (head(pg, extra_ld) + f'\n<body class="{cls}" data-page="{pg["id"]}" data-root="{r}" data-group="{pg.get("group","main")}">\n'
           + sprite(ICONS_USED) + header(pg) + f'\n<main id="main" tabindex="-1">' + crumbs_html(pg) + body + '</main>\n' + footer(pg)
           + '\n' + scripts(pg) + '\n</body>\n</html>\n')
    os.makedirs(os.path.dirname(f"{OUT}/{pg['path']}") or OUT, exist_ok=True)
    open(f"{OUT}/{pg['path']}", "w").write(doc)

# ------------------------------------------------------------------ shared blocks
def page_banner(pg, img, title, lead, kick=None, key=None):
    k = key or pg["id"]
    kk = kicker(f"{k}.banner.kicker", kick) if kick else ""
    return sec(f"{k}.banner", "Page banner", f'''<div class="pb-media">{M(k+".banner.img", img, "banner", "pb-img")}</div>
<div class="pb-body wrap">{kk}{T("h1", k+".banner.title", title, "pb-title split")}{T("p", k+".banner.lead", lead, "pb-lead")}</div>''', "pb")

def cta_band(pg, key, title="Ready to plan your space?", text="Book a free site visit. We'll measure, listen and share ideas before you commit to anything.", msg=""):
    fp = pg["path"]
    return sec(f"{key}.cta", "Call to action", f'''<div class="wrap cta-in"><div class="cta-pattern" aria-hidden="true"></div>
<div>{T("h2", key+".cta.title", title)}{T("p", key+".cta.text", text)}</div>
<div class="cta-btns">{btn("Book a free site visit", href(fp,"contact","#book"), key+".cta.b1", "btn btn-light", "arrow")}{wa_btn("Chat on WhatsApp", key+".cta.b2", msg, "btn btn-ghost-light")}</div></div>''', "cta")

def gallery_grid(key, imgs, cls="gal", cats=None, slot="card"):
    items = []
    for n, img in enumerate(imgs):
        cat = f' data-cat="{cats[n]}"' if cats else ""
        items.append(f'<li class="gal-i"{cat}><button class="gal-b" type="button" data-lb="{img}" aria-label="View larger: {esc(ALT[img])}">{M(f"{key}.{n}", img, slot)}<span class="gal-z" aria-hidden="true">{ic("plus")}</span></button></li>')
    return f'<ul class="{cls}" data-gallery="{key}">' + "".join(items) + "</ul>"

def svc_card(fp, c, s, key):
    return f'''<li class="sc"><a class="sc-a" href="{href(fp, c+"-"+s["slug"])}">{M(key, s["imgs"][0], "card", "sc-img")}
<span class="sc-b"><span class="sc-ic">{ic(s["icon"])}</span><span class="sc-t">{esc(s["name"])}</span><span class="sc-go">{ic("arrow")}</span></span></a></li>'''

# ------------------------------------------------------------------ HOME
def build_home():
    pg = BYID["home"]; fp = pg["path"]; h = lambda i, f="": href(fp, i, f)
    hero = sec("home.hero", "Hero", f'''<div class="hero-media" aria-hidden="true">
<div class="v hero-v" data-v="home.hero.video" data-vid="hero" data-poster="living-01" data-slot="hero"></div>
{M("home.hero.poster", "living-01", "hero", "hero-poster")}</div>
<div class="hero-shade" aria-hidden="true"></div><div class="hero-jali" aria-hidden="true"></div>
<div class="hero-body wrap">
<p class="kicker kicker-light"><span data-k="home.hero.kicker">Interior design studio</span> · <span data-b="city">Chennai</span></p>
{T("h1", "home.hero.title", "Rooms that feel like <em>you</em>.", "hero-title split")}
<div class="hero-cta">{btn("Book a free site visit", h("contact","#book"), "home.hero.cta", "btn btn-light btn-lg", "arrow")}
{btn("View our work", h("projects"), "home.hero.cta2", "link-light", "arrow")}</div></div>
<a class="hero-scroll" href="#trust" aria-label="Scroll to content"><span></span></a>''', "hero")

    trust_items = [("check","Free site visit & measurement"),("ruler","3D design before work starts"),("rupee","Itemised, transparent quotes"),("shield","Written warranty at handover"),("calendar","Dedicated project manager")]
    trust = sec("home.trust", "Trust strip", '<div class="trust-track"><ul class="trust-l">' + "".join(
        f'<li>{ic(i)}<span data-k="home.trust.{n}">{t}</span></li>' for n, (i, t) in enumerate(trust_items)) + '</ul></div>', "trust")
    stats = sec("home.stats", "Stat counters", '<div class="wrap stats-g">' + "".join(
        f'<div class="stat"><b class="stat-n" data-k="home.stats.n{n}" data-count>{v}</b><span data-k="home.stats.l{n}">{l}</span></div>'
        for n, (v, l) in enumerate([("500+","Projects completed"),("12","Years of experience"),("40+","Craftspeople on our team"),("98%","On-time handovers")])) +
        '<p class="stats-note" data-editonly>Placeholder numbers. This section is hidden until you enter your real figures and switch it on.</p></div>', "stats")

    # portfolio
    chips = '<button type="button" class="chip" aria-pressed="true" data-filter="all">All</button>' + "".join(
        f'<button type="button" class="chip" aria-pressed="false" data-filter="{k}">{l}</button>' for k, l, _ in PORTFOLIO_CATS)
    imgs, cats = [], []
    for k, l, lst in PORTFOLIO_CATS:
        for i in lst: imgs.append(i); cats.append(k)
    port = sec("home.portfolio", "Portfolio preview", f'''<div class="wrap">
<div class="sh">{kicker("home.portfolio.kicker","Selected work")}{T("h2","home.portfolio.title","The work speaks first.","split")}
<div class="chips" role="group" aria-label="Filter projects">{chips}</div></div>
{gallery_grid("home.portfolio.g", imgs, "gal gal-mosaic", cats)}
<div class="sh-foot">{btn("See all projects", h("projects"), "home.portfolio.more", "btn btn-line", "arrow")}{btn("Open the gallery", h("gallery"), "home.portfolio.more2", "link", "arrow")}</div></div>''', "port")

    reel = sec("home.showreel", "Signature showreel", f'''<div class="wrap reel-in">
<div class="reel-copy">{kicker("home.showreel.kicker","Showreel")}{T("h2","home.showreel.title","A walk through our favourite rooms.","split")}
{T("p","home.showreel.text","Sixteen seconds, seven spaces. Press play, sound off.")}</div>
<div class="reel-frame"><div class="v reel-v" data-v="home.showreel.video" data-vid="showreel" data-poster="living-09" data-slot="video" data-controls="1"></div>
{M("home.showreel.poster","living-09","card","reel-poster")}<button class="reel-play" type="button" aria-label="Play showreel">{ic("play")}</button></div></div>''', "reel dark")

    pillars = []
    for c, cd in CATS.items():
        pillars.append(f'''<li class="pil"><a href="{h('hub-'+c)}">{M("home.services."+c, cd["hero"], "card", "pil-img arch")}
<span class="pil-ic">{ic(cd["icon"])}</span><h3 data-k="home.services.{c}.t">{cd["name"]}</h3><p data-k="home.services.{c}.d">{cd["blurb"]}</p>
<span class="pil-go">{len(SVCS[c])} services {ic("arrow")}</span></a></li>''')
    services = sec("home.services", "Services", f'''<div class="wrap"><div class="sh">{kicker("home.services.kicker","What we do")}{T("h2","home.services.title","Three ways we shape space.","split")}</div>
<ul class="pils">{"".join(pillars)}</ul></div>''', "svcs")

    steps = [("Meet","Tell us about your home, routine and budget. We listen first."),("Measure","A free site visit to measure, photograph and check conditions."),
             ("Design","Layouts, 3D views and a material palette you can touch."),("Build","Factory-finished modules and a supervised site team."),("Handover","A walkthrough, a snag list closed, and care instructions.")]
    process = sec("home.process", "Working process", f'''<div class="wrap"><div class="sh">{kicker("home.process.kicker","How we work")}{T("h2","home.process.title","Five calm steps from idea to keys.","split")}</div>
<ol class="steps">''' + "".join(f'<li class="step"><span class="step-n">0{n+1}</span><h3 data-k="home.process.s{n}.t">{t}</h3><p data-k="home.process.s{n}.d">{d}</p></li>' for n, (t, d) in enumerate(steps)) +
        f'</ol><div class="sh-foot">{btn("See the full process", h("process"), "home.process.more", "link", "arrow")}</div></div>', "process")

    why = [("ruler","Planned to the millimetre","Every module is drawn from site measurements, so it fits the first time."),
           ("shield","Materials you can trust","Moisture-resistant boards and branded hardware, listed in your quote."),
           ("rupee","Clear, itemised pricing","Line-by-line estimates. Add or remove items before you sign."),
           ("calendar","Timelines in writing","A schedule shared upfront and updated as work moves on site."),
           ("spark","Design that ages well","Warm, practical choices over passing trends."),
           ("check","One team, start to finish","Design, production and installation managed together.")]
    whyb = sec("home.why", "Why choose us", f'''<div class="wrap why-in">
<div class="why-media">{M("home.why.img","bedroom-02","card","arch-tall")}<div class="why-badge"><b data-k="home.why.badge.t">Free</b><span data-k="home.why.badge.d">site visit &amp; consultation</span></div></div>
<div class="why-copy">{kicker("home.why.kicker","Why choose us")}{T("h2","home.why.title","Thoughtful design, honest execution.","split")}
<ul class="why-l">''' + "".join(f'<li>{ic(i)}<div><h3 data-k="home.why.{n}.t">{t}</h3><p data-k="home.why.{n}.d">{d}</p></div></li>' for n, (i, t, d) in enumerate(why)) + '</ul></div></div>', "why")

    testi = sec("home.testimonials", "Testimonials", f'''<div class="wrap"><div class="sh">{kicker("home.testimonials.kicker","Client stories")}{T("h2","home.testimonials.title","In their words.","split")}</div>
{testimonial_cards("home.testimonials", 3)}
<div class="sh-foot">{btn("Read more stories", h("testimonials"), "home.testimonials.more", "link", "arrow")}</div></div>''', "testi")

    pricing = sec("home.pricing", "Pricing", f'''<div class="wrap"><div class="sh">{kicker("home.pricing.kicker","Pricing")}{T("h2","home.pricing.title","Know where you'll start.","split")}
{T("p","home.pricing.lead","Indicative starting prices to help you plan. Your final quote is itemised after a site visit.","sh-lead")}</div>
{pricing_cards(pg, "home.pricing")}</div>''', "pricing")

    areas = sec("home.areas", "Service areas", f'''<div class="wrap areas-in"><div>{kicker("home.areas.kicker","Where we work")}
<h2><span data-k="home.areas.title">Serving homes and businesses across</span> <span data-b="city">Chennai</span></h2>
{T("p","home.areas.text","Not on the list? Message us. We often take projects in nearby towns.")}</div>
<ul class="area-chips" data-b-list="areas"></ul></div>''', "areas")

    faq = sec("home.faq", "FAQ preview", f'''<div class="wrap faq-in"><div class="sh">{kicker("home.faq.kicker","FAQ")}{T("h2","home.faq.title","Questions we hear often.","split")}
{btn("All questions", h("faq"), "home.faq.more", "btn btn-line", "arrow")}</div>{faq_list("home.faq", HOME_FAQ[:5])}</div>''', "faq")

    insta_imgs = ["living-07","kitchen-07","pooja-01","bedroom-04","wardrobe-03","dining-01","bath-02","tv-03"]
    insta = sec("home.insta", "Instagram gallery", f'''<div class="wrap"><div class="sh sh-row">{T("h2","home.insta.title","From our Instagram")}
<a class="btn btn-line" href="#" data-s="instagram" target="_blank" rel="noopener">{ic("instagram")}<span data-k="home.insta.follow">Follow us</span></a></div>
{gallery_grid("home.insta.g", insta_imgs, "gal gal-insta", slot="square")}</div>''', "insta")

    contact = sec("home.contact", "Contact & booking", contact_block(pg, "home.contact"), "contact")
    ld = '<script type="application/ld+json">' + json.dumps(faq_ld(HOME_FAQ[:5])) + '</script>'
    body = hero + trust + stats + port + reel + services + process + whyb + testi + pricing + areas + faq + insta + contact
    render(pg, body, ld)

def testimonial_cards(key, n, video=True):
    cards = []
    for i in range(n):
        vid = f'<button class="tc-play" type="button" data-video-key="{key}.c{i}.video" hidden aria-label="Play video testimonial">{ic("play")}<span>Watch video</span></button>' if video else ""
        cards.append(f'''<li class="tc"><span class="tc-q">{ic("quote")}</span>
<blockquote data-k="{key}.c{i}.quote">Placeholder testimonial. Replace this with a real review from a client, in their own words, with their permission.</blockquote>
<div class="tc-who">{M(f"{key}.c{i}.photo", ["living-03","bedroom-03","kitchen-05"][i % 3], "square", "tc-av")}<div><b data-k="{key}.c{i}.name">Client name</b><span data-k="{key}.c{i}.meta">Project type · Area</span></div></div>{vid}
<span class="tc-flag" data-editonly>Editable placeholder</span></li>''')
    return f'<ul class="tcs">{"".join(cards)}</ul>'

def pricing_cards(pg, key):
    fp = pg["path"]
    tiers = [("Kitchen & Wardrobes", "₹2.5 L", "Modular kitchen with one or two wardrobes.", ["Measured design & 3D views","BWP carcass, soft-close hardware","Installation & cleaning"]),
             ("Complete 2BHK", "₹5.5 L", "Kitchen, wardrobes, TV unit, pooja unit and basic ceilings.", ["Everything in Kitchen & Wardrobes","Living, dining & bedroom joinery","False ceiling & lighting plan"]),
             ("Complete 3BHK", "₹8 L", "Full home interiors with styling, lighting and décor.", ["Everything in Complete 2BHK","Feature walls & soft furnishings","Décor and styling day"])]
    out = []
    for n, (t, p, d, inc) in enumerate(tiers):
        feat = " pc-feat" if n == 1 else ""
        lis = "".join(f'<li>{ic("check")}<span data-k="{key}.t{n}.i{j}">{x}</span></li>' for j, x in enumerate(inc))
        out.append(f'''<li class="pc{feat}"><h3 data-k="{key}.t{n}.name">{t}</h3><p class="pc-from"><span data-k="{key}.t{n}.from">Starting from</span> <b data-k="{key}.t{n}.price">{p}</b><sup>*</sup></p>
<p data-k="{key}.t{n}.desc">{d}</p><ul>{lis}</ul>{wa_btn("Get my quote", f"{key}.t{n}.cta", f"Hi, I'd like a quote for the {t} package.", "btn " + ("btn-solid" if n == 1 else "btn-line"))}</li>''')
    return f'<ul class="pcs">{"".join(out)}</ul><p class="pc-note" data-k="{key}.note">*Indicative placeholder prices for planning only. Final prices depend on size, materials and site conditions, and are confirmed in a written quote.</p>'

def faq_list(key, items):
    return '<div class="faqs">' + "".join(
        f'<details class="fq"><summary><span data-k="{key}.q{n}">{esc(q)}</span>{ic("plus")}</summary><div class="fq-a"><p data-k="{key}.a{n}">{esc(a)}</p></div></details>'
        for n, (q, a) in enumerate(items)) + '</div>'

def faq_ld(items):
    return {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in items]}

def service_options():
    opts = ['<option value="">Choose a service</option>']
    for c, cd in CATS.items():
        opts.append(f'<optgroup label="{cd["name"]}">' + "".join(f'<option>{esc(s["name"])}</option>' for s in SVCS[c]) + '</optgroup>')
    return "".join(opts)

def contact_block(pg, key, title="Let's talk about your space."):
    fid = key.replace(".", "-")
    return f'''<div class="wrap ct-in" id="book">
<div class="ct-form-w">{kicker(key+".kicker","Book a visit")}{T("h2", key+".title", title, "split")}
{T("p", key+".lead","Share a few details. The form opens WhatsApp with your message ready to send, so we reply faster.")}
<form class="ct-form" data-enquiry novalidate>
<div class="fld"><label for="{fid}-name">Your name</label><input id="{fid}-name" name="name" autocomplete="name" required maxlength="80"></div>
<div class="fld"><label for="{fid}-phone">Phone number</label><input id="{fid}-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required pattern="[0-9+ ]{{10,16}}" maxlength="16"></div>
<div class="fld"><label for="{fid}-svc">Service</label><select id="{fid}-svc" name="service" required>{service_options()}</select></div>
<div class="fld fld-2"><div><label for="{fid}-date">Preferred visit date</label><input id="{fid}-date" name="date" type="date"></div>
<div><label for="{fid}-loc">Location</label><input id="{fid}-loc" name="location" autocomplete="address-level2" maxlength="80" placeholder="e.g. Adyar"></div></div>
<div class="fld"><label for="{fid}-msg">Message</label><textarea id="{fid}-msg" name="message" rows="3" maxlength="600"></textarea></div>
<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button class="btn btn-solid btn-lg" type="submit">{ic("whatsapp")}<span data-k="{key}.submit">Send on WhatsApp</span></button>
<p class="form-msg" role="status" aria-live="polite"></p>
<p class="form-note">By sending, you agree to our <a href="{href(pg["path"],"privacy-policy")}">Privacy Policy</a>.</p>
</form></div>
<div class="ct-side">
<div class="map" data-map><iframe title="Map showing our studio location" loading="eager" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>
<ul class="ct-l">
<li>{ic("pin")}<div><b>Studio</b><a href="#" data-b-href="maps" target="_blank" rel="noopener"><span data-b="addressFull">Placeholder Street, Anna Nagar, Chennai, Tamil Nadu 600040</span></a></div></li>
<li>{ic("phone")}<div><b>Call</b><a href="#" data-b-href="tel"><span data-b="phone">+91 98765 43210</span></a></div></li>
<li>{ic("whatsapp")}<div><b>WhatsApp</b><a href="#" data-wa="" target="_blank" rel="noopener">Message us</a></div></li>
<li>{ic("mail")}<div><b>Email</b><a href="#" data-b-href="mailto"><span data-b="email">studio@nivasa-interiors.example</span></a></div></li>
<li>{ic("clock")}<div><b>Hours</b><span data-b="hours">Mon–Sat, 10:00 am – 7:00 pm</span></div></li>
</ul></div></div>'''

# ------------------------------------------------------------------ ABOUT etc.
def build_about():
    pg = BYID["about"]; fp = pg["path"]
    vals = [("Listen before we draw","Every project starts with how you live: who cooks, who works from home, what you never want to see on the counter."),
            ("Make it practical","Beautiful rooms still need to be cleaned, repaired and lived in. We design for that."),
            ("Be clear about cost","Itemised quotes, written schedules and no surprise extras."),
            ("Finish properly","Snags closed, sites cleaned and care instructions handed over.")]
    body = page_banner(pg, "living-06", "A studio that designs for real life.", "We plan, design and build interiors for homes, offices and commercial spaces.", "About us")
    body += sec("about.story", "Our story", f'''<div class="wrap split2">
<div>{kicker("about.story.kicker","Our story")}{T("h2","about.story.title","Small studio, close attention.","split")}
{T("p","about.story.p1",'<span data-b="name">Nivasa Interiors</span> is an interior design and execution studio based in <span data-b="city">Chennai</span>. We work with families, founders and business owners who want spaces that are calm, useful and built to last.')}
{T("p","about.story.p2","Replace this paragraph with your own story: how the studio started, the kind of projects you love and what makes your team different. Keep it honest and specific.")}</div>
<div>{M("about.story.img","plan-01","card","arch")}</div></div>''')
    body += sec("about.values", "Values", f'''<div class="wrap"><div class="sh">{kicker("about.values.kicker","What we believe")}{T("h2","about.values.title","Four promises we keep.","split")}</div>
<ol class="steps steps-4">''' + "".join(f'<li class="step"><span class="step-n">0{n+1}</span><h3 data-k="about.values.{n}.t">{t}</h3><p data-k="about.values.{n}.d">{d}</p></li>' for n, (t, d) in enumerate(vals)) + '</ol></div>')
    body += sec("about.team", "Principal designer", f'''<div class="wrap split2 rev">
<div>{M("about.team.img","plan-03","card","arch")}</div>
<div>{kicker("about.team.kicker","Principal designer")}<h2><span data-b="principal">Lead Designer Name</span></h2>
{T("p","about.team.p1","Placeholder profile. Add your principal designer's background, qualifications and the kind of spaces they enjoy designing. Upload a real photo from the admin dashboard.")}
{btn("Meet us at the studio", href(fp,"contact","#book"), "about.team.cta", "btn btn-line", "arrow")}</div></div>''')
    body += cta_band(pg, "about")
    render(pg, body)

def build_services_hub():
    pg = BYID["services"]; fp = pg["path"]
    body = page_banner(pg, "kitchen-02", "Everything your space needs, in one team.", "Explore our services for homes, offices and commercial spaces.", "Services")
    for c, cd in CATS.items():
        body += sec(f"services.{c}", cd["name"], f'''<div class="wrap"><div class="sh sh-row"><div>{kicker(f"services.{c}.kicker", cd["name"])}{T("h2", f"services.{c}.title", cd["blurb"], "h-sm")}</div>
{btn("Overview", href(fp,"hub-"+c), f"services.{c}.more", "btn btn-line", "arrow")}</div>
<ul class="scs">{"".join(svc_card(fp, c, s, f"services.{c}.{s['slug']}") for s in SVCS[c])}</ul></div>''')
    body += cta_band(pg, "services")
    render(pg, body)

def build_hub(c):
    cd = CATS[c]; pg = BYID[f"hub-{c}"]; fp = pg["path"]; k = f"hub-{c}"
    body = page_banner(pg, cd["hero"], cd["name"], cd["blurb"], "Services", key=k)
    body += sec(f"{k}.grid", "Service list", f'''<div class="wrap"><div class="sh">{kicker(k+".grid.kicker", f"{len(SVCS[c])} services")}{T("h2", k+".grid.title", "Choose where to begin.", "split")}</div>
<ul class="scs">{"".join(svc_card(fp, c, s, f"{k}.grid.{s['slug']}") for s in SVCS[c])}</ul></div>''')
    body += sec(f"{k}.process", "Process", f'''<div class="wrap split2"><div>{kicker(k+".process.kicker","How it works")}{T("h2", k+".process.title","From site visit to handover, one accountable team.","split")}
{T("p", k+".process.text","We measure, design, produce and install, with a project manager who keeps you updated at each step.")}
{btn("See our process", href(fp,"process"), k+".process.more", "btn btn-line", "arrow")}</div>
<div>{M(k+".process.img", SVCS[c][1]["imgs"][0], "card", "arch")}</div></div>''')
    body += cta_band(pg, k, msg=f"Hi, I'm interested in {cd['name']}.")
    render(pg, body)

def build_service(c, s):
    pg = BYID[f"{c}-{s['slug']}"]; fp = pg["path"]; k = pg["id"]; cd = CATS[c]
    ctx = {"home": "for your home", "office": "for offices", "commercial": "for commercial spaces"}[c]
    body = page_banner(pg, s["imgs"][0], s["name"], s["intro"], cd["name"], key=k)
    body += sec(f"{k}.intro", "Overview", f'''<div class="wrap split2">
<div>{kicker(k+".intro.kicker","Overview")}{T("h2", k+".intro.title", f"{s['name']} {ctx}, planned around you.", "split")}
{T("p", k+".intro.p", f"Our team handles {s['name'].lower()} from first measurement to final finish, with drawings you approve before work begins and a written quote that lists every item.")}
<div class="btn-row">{btn("Book a free site visit", href(fp,"contact","#book"), k+".intro.cta", "btn btn-solid", "arrow")}{wa_btn("Ask on WhatsApp", k+".intro.wa", f"Hi, I'd like to know more about {s['name']} {ctx}.", "btn btn-line")}</div></div>
<div class="inc"><h3 data-k="{k}.inc.title">What's included</h3><ul class="ticks">{"".join(f'<li>{ic("check")}<span data-k="{k}.inc.{n}">{esc(x)}</span></li>' for n, x in enumerate(s["includes"]))}</ul></div></div>''')
    body += sec(f"{k}.gallery", "Gallery", f'''<div class="wrap"><div class="sh">{kicker(k+".gallery.kicker","Gallery")}{T("h2", k+".gallery.title", "Ideas to start from.", "split")}</div>
{gallery_grid(k+".gallery.g", s["imgs"][1:] if len(s["imgs"]) > 3 else s["imgs"], "gal gal-svc")}</div>''')
    body += sec(f"{k}.materials", "Materials", f'''<div class="wrap mat-in"><div>{kicker(k+".materials.kicker","Materials & options")}{T("h2", k+".materials.title", "Chosen for Chennai's climate and daily use.", "h-sm")}</div>
<ul class="mats">{"".join(f'<li><span class="mat-n">0{n+1}</span><span data-k="{k}.mat.{n}">{esc(x)}</span></li>' for n, x in enumerate(s["materials"]))}</ul></div>''', "mat")
    rel = [x for x in SVCS[c] if x["slug"] != s["slug"]]
    i = [x["slug"] for x in SVCS[c]].index(s["slug"])
    rel = (rel[i:] + rel[:i])[:4]
    body += sec(f"{k}.related", "Related services", f'''<div class="wrap"><div class="sh sh-row">{T("h2", k+".related.title", "Related services", "h-sm")}{btn("All "+cd["name"], href(fp,"hub-"+c), k+".related.more", "link", "arrow")}</div>
<ul class="scs scs-4">{"".join(svc_card(fp, c, x, f"{k}.related.{x['slug']}") for x in rel)}</ul></div>''')
    body += cta_band(pg, k, f"Planning {s['name'].lower()}?", msg=f"Hi, I'd like a quote for {s['name']} {ctx}.")
    ld = '<script type="application/ld+json">' + json.dumps({"@context":"https://schema.org","@type":"Service","name":f"{s['name']} {ctx}","serviceType":s["name"],"description":s["intro"],"areaServed":{"@type":"State","name":"Tamil Nadu"}}) + '</script>'
    render(pg, body, ld)

def build_projects():
    pg = BYID["projects"]; fp = pg["path"]
    cats = sorted(set(p["cat"] for p in PROJECTS))
    chips = '<button type="button" class="chip" aria-pressed="true" data-filter="all">All</button>' + "".join(f'<button type="button" class="chip" aria-pressed="false" data-filter="{c.lower().replace(" ","-")}">{c}</button>' for c in cats)
    cards = "".join(f'''<li class="pj" data-cat="{p["cat"].lower().replace(" ","-")}"><a href="{href(fp,"proj-"+p["slug"])}">{M("projects.card."+p["slug"], p["imgs"][0], "card", "pj-img")}
<span class="pj-b"><small>{esc(p["cat"])} · {esc(p["place"])}</small><b>{esc(p["title"])}</b><span class="pj-go">{ic("arrow")}</span></span></a></li>''' for p in PROJECTS)
    body = page_banner(pg, "living-11", "Projects", "Spaces we have planned and built across Chennai.", "Our work")
    body += sec("projects.grid", "Project list", f'''<div class="wrap"><div class="chips" role="group" aria-label="Filter projects">{chips}</div><ul class="pjs" data-filterable>{cards}</ul>
<p class="note" data-k="projects.note">Sample concept projects shown for demonstration. Replace them with your own completed work from the admin dashboard.</p></div>''')
    body += cta_band(pg, "projects")
    render(pg, body)

def build_project(p):
    pg = BYID["proj-"+p["slug"]]; fp = pg["path"]; k = pg["id"]
    body = page_banner(pg, p["imgs"][0], p["title"], p["brief"], p["cat"], key=k)
    facts = [("pin","Location",p["place"]),("grid","Category",p["cat"]),("calendar","Status","Concept / sample")]
    body += sec(f"{k}.facts", "Project facts", f'''<div class="wrap split2"><div>{kicker(k+".facts.kicker","The brief")}{T("h2", k+".facts.title", "What the client needed", "h-sm")}{T("p", k+".facts.p", p["brief"])}
{T("p", k+".facts.p2", "Describe your approach here: the layout changes, the material palette and the details that made the difference. Add before and after photos from the admin dashboard.")}</div>
<ul class="facts">{"".join(f'<li>{ic(i)}<div><small>{l}</small><b data-k="{k}.facts.{n}">{esc(v)}</b></div></li>' for n, (i, l, v) in enumerate(facts))}</ul></div>''')
    body += sec(f"{k}.gallery", "Gallery", f'<div class="wrap">{gallery_grid(k+".gallery.g", p["imgs"][1:], "gal gal-svc")}</div>')
    others = [x for x in PROJECTS if x["slug"] != p["slug"]][:3]
    body += sec(f"{k}.more", "More projects", f'''<div class="wrap"><div class="sh sh-row">{T("h2", k+".more.title","More projects","h-sm")}{btn("All projects", href(fp,"projects"), k+".more.all","link","arrow")}</div>
<ul class="pjs pjs-3">{"".join(f'<li class="pj"><a href="{href(fp,"proj-"+x["slug"])}">{M(k+".more."+x["slug"], x["imgs"][0], "card", "pj-img")}<span class="pj-b"><small>{esc(x["cat"])}</small><b>{esc(x["title"])}</b><span class="pj-go">{ic("arrow")}</span></span></a></li>' for x in others)}</ul></div>''')
    body += cta_band(pg, k)
    render(pg, body)

def build_gallery():
    pg = BYID["gallery"]
    groups = [("kitchen","Kitchens",["kitchen-01","kitchen-02","kitchen-03","kitchen-04","kitchen-05","kitchen-06","kitchen-07","kitchen-08"]),
              ("living","Living",["living-01","living-02","living-04","living-05","living-06","living-07","living-09","living-13"]),
              ("bedroom","Bedrooms",["bedroom-01","bedroom-02","bedroom-03","bedroom-04","bedroom-05","bedroom-08"]),
              ("wardrobe","Wardrobes",["wardrobe-01","wardrobe-02","wardrobe-03","wardrobe-04","wardrobe-05","wardrobe-06"]),
              ("pooja","Pooja",["pooja-01","pooja-02","pooja-03","pooja-04"]),
              ("bath","Bathrooms",["bath-01","bath-02","bath-03","bath-04","bath-05","bath-06"]),
              ("dining","Dining",["dining-01","dining-02","dining-03","dining-04","crockery-01","crockery-02"]),
              ("office","Office",["office-03","office-04","part-02","part-03","vc-01","ceil-03"]),
              ("commercial","Commercial",["comm-01","comm-02","comm-03","light-02","wall-01","ext-02"])]
    chips = '<button type="button" class="chip" aria-pressed="true" data-filter="all">All</button>' + "".join(f'<button type="button" class="chip" aria-pressed="false" data-filter="{k}">{l}</button>' for k, l, _ in groups)
    imgs, cats = [], []
    for k, l, lst in groups:
        for i in lst: imgs.append(i); cats.append(k)
    body = page_banner(pg, "living-07", "Gallery", "Browse by room. Tap any photo to view it larger.", "Inspiration")
    body += sec("gallery.grid", "Gallery grid", f'<div class="wrap"><div class="chips" role="group" aria-label="Filter gallery">{chips}</div>{gallery_grid("gallery.g", imgs, "gal gal-full", cats)}</div>')
    body += cta_band(pg, "gallery")
    render(pg, body)

def build_process():
    pg = BYID["process"]
    steps = [("Discovery call","A short call or studio visit to understand your space, needs, style and budget."),
             ("Site visit & measurement","We measure every wall, opening and service point, and check site conditions."),
             ("Concept & layout","Furniture layouts and a style direction with materials you can see and touch."),
             ("3D design & quote","3D views of key rooms and an itemised quote. Change anything before you approve."),
             ("Production","Modules are made in the factory while the site is prepared: electrical, plumbing and ceilings."),
             ("Installation","Our supervised team installs, aligns and finishes everything on site."),
             ("Handover & care","A walkthrough, snag closure, deep clean and care guide for your new interiors.")]
    body = page_banner(pg, "plan-01", "Our process", "Seven clear steps, one accountable team.", "How we work")
    body += sec("process.steps", "Steps", '<div class="wrap"><ol class="tl">' + "".join(
        f'<li class="tl-i"><span class="tl-n">0{n+1}</span><div><h2 class="h-sm" data-k="process.s{n}.t">{t}</h2><p data-k="process.s{n}.d">{d}</p></div></li>' for n, (t, d) in enumerate(steps)) + '</ol></div>')
    body += cta_band(pg, "process")
    render(pg, body)

def build_pricing():
    pg = BYID["pricing"]
    body = page_banner(pg, "kitchen-08", "Pricing & packages", "Indicative starting points to help you plan your budget.", "Pricing")
    body += sec("pricing.tiers", "Packages", f'<div class="wrap"><div class="sh">{kicker("pricing.tiers.kicker","Packages")}{T("h2","pricing.tiers.title","Three ways to start.","split")}</div>{pricing_cards(pg, "pricing.tiers")}</div>')
    factors = [("Size of the space","Carpet area and number of rooms."),("Materials & finishes","Laminate, acrylic, veneer or PU; hardware brand."),("Civil & services work","Electrical, plumbing, ceilings and flooring changes."),("Timeline","Faster timelines may need extra crews.")]
    body += sec("pricing.factors", "What affects cost", f'''<div class="wrap"><div class="sh">{kicker("pricing.factors.kicker","What affects cost")}{T("h2","pricing.factors.title","Four things that move the number.","split")}</div>
<ol class="steps steps-4">''' + "".join(f'<li class="step"><span class="step-n">0{n+1}</span><h3 data-k="pricing.f{n}.t">{t}</h3><p data-k="pricing.f{n}.d">{d}</p></li>' for n, (t, d) in enumerate(factors)) + '</ol></div>')
    body += cta_band(pg, "pricing", "Want an exact number?", "Book a free site visit and get an itemised quote.")
    render(pg, body)

def build_testimonials():
    pg = BYID["testimonials"]
    body = page_banner(pg, "living-03", "Client stories", "Reviews and video stories from people we have worked with.", "Testimonials")
    body += sec("testimonials.list", "Testimonials", f'<div class="wrap">{testimonial_cards("testimonials.list", 6)}<p class="note" data-k="testimonials.note">These are editable placeholders. Publish only genuine reviews, shared with your clients\' permission.</p></div>')
    body += cta_band(pg, "testimonials")
    render(pg, body)

def build_faq():
    pg = BYID["faq"]
    body = page_banner(pg, "dining-03", "Frequently asked questions", "Straight answers about cost, timelines and how we work.", "FAQ")
    body += sec("faq.list", "Questions", f'<div class="wrap wrap-narrow">{faq_list("faq.list", HOME_FAQ)}</div>')
    body += cta_band(pg, "faq", "Still have a question?", "Message us on WhatsApp and we will reply during working hours.")
    render(pg, body, '<script type="application/ld+json">' + json.dumps(faq_ld(HOME_FAQ)) + '</script>')

def build_contact():
    pg = BYID["contact"]
    body = page_banner(pg, "living-02", "Contact us", "Book a free site visit, call, WhatsApp or drop by the studio.", "Get in touch")
    body += sec("contact.main", "Contact form and map", contact_block(pg, "contact.main", "Tell us about your space."), "contact")
    body += sec("contact.areas", "Service areas", f'''<div class="wrap areas-in"><div>{kicker("contact.areas.kicker","Service areas")}<h2 class="h-sm"><span data-k="contact.areas.title">We work across</span> <span data-b="city">Chennai</span></h2></div><ul class="area-chips" data-b-list="areas"></ul></div>''', "areas")
    render(pg, body)

def build_sitemap():
    pg = BYID["sitemap"]; fp = pg["path"]
    groups = [("Main pages", [p for p in PAGES if p["group"] == "main"]),
              ("Home Interior", [p for p in PAGES if p["group"] == "home"]),
              ("Office Interior", [p for p in PAGES if p["group"] == "office"]),
              ("Commercial Interior", [p for p in PAGES if p["group"] == "commercial"]),
              ("Projects", [p for p in PAGES if p["group"] == "projects"]),
              ("Legal & information", [p for p in PAGES if p["group"] == "legal"])]
    cols = "".join(f'<div class="sm-g"><h2 class="h-sm">{g}</h2><ul>' + "".join(f'<li data-pid="{p["id"]}"><a href="{href(fp,p["id"])}">{esc(p["label"])}</a></li>' for p in ps) + '</ul></div>' for g, ps in groups)
    body = page_banner(pg, "plan-02", "Sitemap", "Every page on this website.", "Sitemap")
    body += sec("sitemap.list", "Page list", f'<div class="wrap sm">{cols}</div>')
    render(pg, body)

def build_legal(lid):
    pg = BYID[lid]
    body = page_banner(pg, "plan-02", legal.TITLES[lid], "Last updated: <span data-k=\"%s.updated\">%s</span>" % (lid, datetime.date.today().strftime("%d %B %Y")), "Legal", key=lid)
    body += sec(f"{lid}.body", "Policy text", f'<div class="wrap wrap-narrow prose">{legal.body(lid)}</div>')
    render(pg, body)

def build_404():
    pg = BYID["404"]
    body = sec("404.main", "Not found", f'''<div class="wrap nf"><p class="nf-n">404</p><h1 data-k="404.title">This room doesn't exist.</h1>
<p data-k="404.text">The page may have moved. Try the home page or the sitemap.</p>
<div class="btn-row"><a class="btn btn-solid" href="./index.html" data-root-link><span>Go to home</span>{ic("arrow")}</a><a class="btn btn-line" href="./sitemap/index.html" data-root-link><span>Open sitemap</span></a></div></div>''')
    render(pg, body)

# ------------------------------------------------------------------ data files
def write_data():
    os.makedirs(f"{OUT}/data", exist_ok=True)
    svc = {c: {"name": cd["name"], "path": cd["path"], "services": [
        {"slug": s["slug"], "name": s["name"], "url": BYID[f"{c}-{s['slug']}"]["path"], "intro": s["intro"], "includes": s["includes"], "images": s["imgs"]} for s in SVCS[c]]} for c, cd in CATS.items()}
    json.dump(svc, open(f"{OUT}/data/services.json", "w"), indent=2, ensure_ascii=False)
    man = {"note": "Every photo is a freely licensed image from Unsplash (unsplash.com/license) or Pexels (pexels.com/license), downloaded and stored locally. Files are renamed (hashed) inside assets/m/.",
           "closest_match_notes": {
               "wallpaper-design": "No true wallpaper photo was available; feature walls, gallery walls and panelling are used as the closest match.",
               "havc-works": "Only two HVAC-specific photos; the remaining slots use office ceilings with AC diffusers.",
               "electrical-and-plumbing-work": "Generic electrician and plumber photos; replace with your own site photos when available."},
           "images": []}
    for n, s, i, a, cats in P:
        src = f"https://images.unsplash.com/photo-{i}" if s == "u" else f"https://images.pexels.com/photos/{i}/pexels-photo-{i}.jpeg"
        page_url = f"https://unsplash.com/photos/{i}" if s == "u" else f"https://www.pexels.com/photo/{i}/"
        files = {k.split("@")[1]: v for k, v in MEDIA.items() if k.startswith(n + "@")}
        man["images"].append({"name": n, "alt": a, "services": cats, "source": "Unsplash" if s == "u" else "Pexels", "source_url": src, "source_page": page_url, "files": files})
    json.dump(man, open(f"{OUT}/data/image-manifest.json", "w"), indent=2, ensure_ascii=False)
    pages = [{"id": p["id"], "path": p["path"], "label": p["label"], "group": p["group"],
              "sections": []} for p in PAGES]
    json.dump(pages, open(f"{OUT}/data/pages.json", "w"), indent=1, ensure_ascii=False)

def write_sitemap_xml():
    base = "https://harishprasun.github.io/interior-demo9/"
    today = datetime.date.today().isoformat()
    urls = "".join(f"<url><loc>{base}{p['path'].replace('index.html','')}</loc><lastmod>{today}</lastmod><priority>{'1.0' if p['id']=='home' else '0.7'}</priority></url>\n" for p in PAGES if p["id"] != "404")
    open(f"{OUT}/sitemap.xml", "w").write(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n')

if __name__ == "__main__":
    copy_media(); write_media_map()
    build_home(); build_about(); build_services_hub()
    for c in CATS:
        build_hub(c)
        for s in SVCS[c]: build_service(c, s)
    build_projects()
    for p in PROJECTS: build_project(p)
    build_gallery(); build_process(); build_pricing(); build_testimonials(); build_faq(); build_contact(); build_sitemap()
    for lid in legal.TITLES: build_legal(lid)
    build_404(); write_data(); write_sitemap_xml()
    print("pages:", len(PAGES))
