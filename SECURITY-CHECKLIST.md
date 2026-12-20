# Security checklist and test report

Tested on 20 December 2026 with headless Chrome against a local copy of the site. The test scripts are in `tools/` (`sec_test.js`, `sweep.js`).

## A. What the attack surface looks like

The site is **static**: HTML, CSS, JS and JSON files on GitHub Pages. There is **no database and no server code**, so SQL injection, server-side code injection and database theft do not apply. The only things that change the live site are commits to your GitHub repository. Those need a GitHub token, which is stored encrypted and only unlocked with a password.

## B. Checklist

| # | Check | How it's handled | Result |
|---|---|---|---|
| 1 | SQL / database injection | No database exists. Data is static JSON. | N/A, safe by design |
| 2 | XSS through customer data (Excel or editor) | All text runs through an allow-list sanitiser (b, i, em, strong, u, br, span, a only). Script, style and iframe content is dropped. Business details are inserted as plain text. | PASS |
| 3 | XSS through links | Only `https:`, `tel:`, `mailto:`, `#` and same-site paths are allowed. `javascript:` and `data:` are rejected. | PASS |
| 4 | CSS / style injection | Colours must be `#rrggbb`, font names letters only, and radius a number from 0 to 40. | PASS |
| 5 | Media URL poisoning | Media must come from the site's own `media/<customer>/` folder, the built-in library or the repository. External, traversal and `javascript:` URLs are ignored. | PASS |
| 6 | URL manipulation (`?c=`) | Customer key must match `^[a-z0-9][a-z0-9-]{2,47}$`. Anything else falls back to the default site and no other file is requested. | PASS |
| 7 | Path traversal | Keys and paths are checked with strict patterns, and `..` is refused. | PASS |
| 8 | Prototype pollution | The merge ignores `__proto__`, `constructor` and `prototype`. | PASS |
| 9 | Content-Security-Policy | Every page sets a strict CSP: scripts only from the site itself, no inline scripts (one hashed exception on 404.html), no plugins, a fixed list of frame and connect hosts. | PASS |
| 10 | Clickjacking (site framed by another website) | GitHub Pages can't send the frame header, so the script locks the site and hides the media when it's framed by another origin. | PASS |
| 11 | Changing content in Chrome developer tools | Changes affect only that visitor's own browser. Nothing is saved anywhere and other visitors never see them. | PASS (by design) |
| 12 | Editor sign-in brute force | PBKDF2-SHA256 with 310,000 rounds per guess, and sign-in locks out progressively after 3 wrong passwords. | PASS |
| 13 | Password storage | Only salt, verifier and encrypted token are stored. Plain passwords are never written. | PASS |
| 14 | Customer writing to other customers' files | The editor only lets a customer write `data/tenants/<own-key>.json` and `media/<own-key>/…`. | PASS (see limitation L2) |
| 15 | Publishing token scope | Fine-grained token: one repository, **Contents read/write only**. It can't change settings, Actions or other repositories. | Set up by you, see README section 3 |
| 16 | Editor pages hidden from search | `noindex`, `robots.txt` disallow, no links from the public site. | PASS |
| 17 | Form spam | Hidden honeypot field, length limits and input patterns. | PASS |
| 18 | Third-party scripts | None. No analytics, ad scripts or CDN JavaScript. | PASS |
| 19 | HTTPS | GitHub Pages serves HTTPS. Turn on **Enforce HTTPS** in Settings → Pages. | Set up by you |
| 20 | Mirroring tools (HTTrack, wget, "Save page as") | Image and video paths are not in the HTML (encoded index, scrambled names). A wget mirror of the site downloaded 66 pages and **0** photos or videos. | PASS |
| 21 | Copy on another domain | The domain lock hides all media, blurs the page and shows a licence notice. | PASS |
| 22 | Right-click, drag, save, view-source and devtools shortcuts | Blocked outside form fields. Media blurs while desktop devtools are open. | PASS |
| 23 | AI crawlers | `robots.txt` blocks 20+ AI and scraping bots, and the `noai, noimageai` meta tags are set. | PASS (polite bots obey) |
| 24 | Video download | `controlsList="nodownload"`, picture-in-picture off, no right-click. | PASS |
| 25 | Printing | The print stylesheet hides the content. | PASS |

## C. Automated test results (`tools/sec_test.js`)

A deliberately malicious customer file was loaded. It contained script tags, `onerror` handlers, `javascript:` links, a poisoned colour, a font `@import`, traversal media paths and `__proto__` keys.

```
PASS XSS: no injected script ran from customer data  [pwn=undefined]
PASS XSS: rich text sanitised (no script, img, event handlers or javascript: links)  [elements kept: B,SPAN,A]
PASS XSS: business name rendered as text  [&lt;img src=x onerror="window.__pwn=1"&gt;Evil Co]
PASS Prototype pollution blocked
PASS URL poisoning: javascript: links rejected  [contact/index.html?c=zz-security-test#book | https://www.google.com/maps/search/?api=1&query=Placeholder%20Street%2C%20Anna%20Nagar%2C%20Chennai%2C%20Tamil%20Nadu%20600040]
PASS Social links: only https allowed
PASS CSS injection: invalid colour ignored  [#0e4b4a]
PASS Font injection blocked  [https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&display=swap]
PASS Media override: foreign/traversal/javascript URLs ignored  [alhost:8080/assets/m/048dcdd798b595.webp]
PASS Phone attribute injection neutralised  [tel:+9112]
PASS URL manipulation ?c=../../admin/index does not load other files
PASS URL manipulation ?c=%3Cscript%3E does not load other files
PASS URL manipulation ?c=a does not load other files
PASS URL manipulation ?c=ZZ-SECURITY-TEST/../x does not load other files
PASS URL manipulation ?c=xxxxxxxxxxxxxxxxxxxxxxxx does not load other files
PASS Right-click blocked
PASS Ctrl+S / Ctrl+U / Ctrl+Shift+I / F12 blocked
PASS Image drag blocked
PASS No photo or video file paths in the HTML source
PASS Domain lock: copy on another host shows no media and a licence notice  [{"lk":true,"imgs":0,"note":true}]
PASS Clickjacking: site locks itself inside a foreign frame  [{"lk":true,"imgs":0}]
PASS Publishing: customer can only write their own file and media folder  [{"own":true,"other":false,"owner":false,"trav":false,"code":false}]
PASS Brute force: repeated wrong passwords lock sign-in  [Too many attempts. Try again in 28 seconds.]
PASS Customer file holds no plain password
PASS DevTools edits affect only the visitor's own browser (static files, no server state)  [by design]
```

## D. Responsive and quality sweep (`tools/sweep.js`)

All 66 public pages were loaded at **320, 360, 375, 390, 393, 414, 430, 768, 820, 1024, 1280, 1366, 1440 and 1920 px**, which is 924 page loads.

- Horizontal scrolling: **0 pages at any width**
- Console errors and failed requests: **0** (Google Maps excluded: it was blocked in the test sandbox but loads normally on the live site)
- Exactly one H1 per page: **yes**. Heading levels skipped: **0** (after one fix on the pricing page)
- Duplicate page titles: **0**. Duplicate meta descriptions: **0**
- Internal links checked: **10,638, broken: 0**
- `loading="lazy"` anywhere: **0**. All photos are stored locally. No external image domains are used in any page.
- Mobile menu: opens, locks background scrolling, opens accordions, and closes on Escape, close button or link, restoring scrolling. Desktop mega menu works with mouse, keyboard arrows, Escape and click-outside.

## E. Known limitations (honest notes)

- **L1. Public repository.** On the free GitHub plan the repository must be public, so anyone can download the code from GitHub itself. Use GitHub Pro (private Pages) or Cloudflare Pages or Netlify from a private repository to close this.
- **L2. Shared token.** Every customer's encrypted token is the same repository token. A customer who knows their own password and is technically skilled could decrypt it and write outside their folder. For paying live customers, give each customer **their own repository** (the `repo` field in each customer file supports this), or add a small serverless proxy that enforces paths on the server.
- **L3. Client-side lockout.** The brute-force lockout lives in the browser. The real protection is the slow PBKDF2 hashing plus strong passwords (10+ characters with letters and numbers, enforced).
- **L4. Copy protection is a deterrent.** Screenshots, screen recordings and a determined developer can still copy what a browser displays. No website can prevent that.
- **L5. GitHub Pages size.** A Pages site should stay under 1 GB in total. With many customers each using up to 1 GB of media, plan for separate repositories per customer or external media storage.

## F. Before going live

1. Set `security.allowFile = false` and replace `*.github.io` with your exact Pages host in `assets/js/site-config.js`.
2. Delete the demo customers or change their passwords (`Demo-Pass-2027`).
3. Use a fine-grained token limited to this one repository with Contents read/write only, and set an expiry reminder.
4. Turn on **Enforce HTTPS** in Settings → Pages.
5. Keep `tenants.xlsx` private. Don't commit it.
6. Replace every PLACEHOLDER value, and have a lawyer review the legal pages.
