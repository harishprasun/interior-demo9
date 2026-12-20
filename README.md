# Nivasa Interiors: multi-customer interior design website

A premium, mobile-first interior design website. It runs on GitHub Pages using only HTML, CSS and vanilla JavaScript. There is no build step, no framework and no server.

One copy of the site serves **many customers**. Each customer gets a unique link. That link shows the customer's own business name, phone, WhatsApp, address, map, social pages, colours, fonts, pages and content:

```
https://harishprasun.github.io/interior-demo9/index.html?c=sri-homes-7k2p
```

"Nivasa Interiors" is a placeholder business. Every contact detail, price, statistic and testimonial is a clearly marked placeholder.

---

## 1. What's inside

| Path | What it is |
|---|---|
| `index.html` + 66 folders | 67 pages: home, about, 3 service hubs, 41 service pages, projects (6 case studies), gallery, process, pricing, testimonials, FAQ, contact, sitemap, privacy, terms, cookies, disclaimer, refund & return, 404 |
| `assets/css/styles.css`, `responsive.css` | Design system (mobile first). All colours and fonts are CSS variables. |
| `assets/js/site-config.js` | **Central configuration**: default business details, colours, font pairs, media sizes, plan limits, copy protection settings |
| `assets/js/core.js` | Multi-customer engine: reads `?c=`, loads the customer file, applies everything |
| `assets/js/navigation.js`, `gallery.js`, `main.js` | Menu and mega menu, mobile drawer, gallery filters and lightbox, text animations, enquiry form |
| `assets/js/guard.js` | Copy protection and domain lock |
| `assets/m/`, `assets/v/` | Photos (3 crops per photo) and videos, with obfuscated names |
| `data/tenants/<key>.json` | One file per customer (created from Excel) |
| `data/services.json` | All services with intros, inclusions and images |
| `data/image-manifest.json` | Which photo is used for which service, with its source and licence |
| `data/pages.json` | Page IDs (used to choose which pages each customer sees) |
| `admin/` | **Website editor** for customers (click-to-edit, like Elementor) |
| `admin/owner/` | **Provider tools** for you: GitHub set-up, Excel import, customer list |
| `admin/owner/tenants-template.xlsx` | The Excel sheet: one row per customer |
| `SECURITY-CHECKLIST.md` | Security checklist and the test results |
| `IMAGE-CREDITS.md` | Photo credits and licences |
| `tools/` | Optional generator scripts (Python). You don't need these to host or edit the site. |
| `sitemap.xml`, `robots.txt`, `404.html`, `.nojekyll` | SEO and hosting files |

## 2. Put it on GitHub Pages (10 minutes)

1. Create a repository on GitHub, for example `interior-demo9`.
2. Upload **the contents** of this ZIP (not the ZIP itself) to the repository root.
3. Go to **Settings → Pages**. Under Source, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, then press Save.
4. After about a minute the site is live at `https://harishprasun.github.io/interior-demo9/`.
5. Replace `harishprasun.github.io/interior-demo9` with your real address in `sitemap.xml` and `robots.txt`. A find-and-replace across the repository also updates the fallback canonical tags. At runtime the site corrects canonical and share links by itself.

The site works inside a repository subfolder, on a custom domain, and when opened directly from `index.html` on your computer.

> **Important: public vs private code.** On the free GitHub plan, Pages only works from a **public** repository. Anyone can then download the whole repository from GitHub, so no in-browser protection can hide the code. To keep the code private, use **GitHub Pro** (about $4/month, Pages from a private repo), or host the files on Cloudflare Pages or Netlify from a private repository. The copy protection in this site stops casual copying, "Save page as", website mirroring tools and AI crawlers. It cannot stop someone who can read your repository.

## 3. Connect publishing (one time)

Customers publish their own edits. The editor saves changes to your repository through the GitHub API.

1. On GitHub: **Settings → Developer settings → Fine-grained tokens → Generate new token**.
   - Repository access: **Only select repositories → this repository**.
   - Permissions: **Contents → Read and write**. Nothing else.
   - Expiry: up to 1 year (set a reminder to renew it).
2. Open `https://…/admin/owner/`, fill in your GitHub user, repository, branch, the token and a **provider password**, then press **Connect GitHub**.
3. Your token is stored only in encrypted form in `data/owner.json`. It is locked with your password (PBKDF2, 310,000 rounds, then AES-256-GCM).

Without this step everything still works, but the editor shows **Download file** instead of **Publish**. You then upload the downloaded JSON file to `data/tenants/` yourself.

## 4. Add customers from Excel

1. Download `admin/owner/tenants-template.xlsx`. The **How to use** sheet explains every column, and the **Page IDs** sheet lists every page.
2. Add one row per customer. The key columns are:
   - `key`: the unique part of the link (`?c=key`). Make it hard to guess, for example `sri-homes-7k2p`.
   - business details, social links, `theme_preset`, `font_pair`
   - `visible_pages`: choose which menu items and pages this demo shows. Use `all`, a preset (`starter`, `home`, `office`, `commercial`) and/or page IDs, separated by commas. Home, contact, the sitemap and all legal pages are always on.
   - `status` (`active` / `suspended`) and `demo_expires` (the demo shows "This demo has ended" after this date)
   - `allowed_hosts`: extra domains allowed to show this customer's site, such as their own domain
   - `image_limit`, `video_limit`, `storage_gb`: blank means the standard plan (200 images, 30 videos, 1 GB)
   - `admin_password`: the customer's editor password (10+ characters, letters and numbers). Leave it blank to keep the current password.
3. Open `/admin/owner/`, sign in, choose the Excel file, check the preview (problems show in red), then press **Publish**.
4. Send each customer their link `…/index.html?c=KEY`, the editor link `…/admin/` and their password.

The Excel file never leaves your computer. Passwords are turned into a one-way lock before anything is published. **Keep the Excel file private and do not commit it to the repository.**

Two demo customers are included: `sri-homes-7k2p` (starter pages, terracotta theme) and `kovai-spaces-q8m3` (all pages, indigo theme). Their demo password is `Demo-Pass-2027`. **Delete them or change their passwords before going live.**

Priority of settings: `site-config.js` defaults < the Excel row < the customer's own published edits.

## 5. The customer editor (`/admin/`)

- **Click any text** in the live preview and type. **Click any photo or video** to replace it. Hover over a section to **Hide**, **Undo** or **Redo** it.
- **Sections** tab: switch any section on or off. Each section keeps its last **3 changes** for undo and redo, and this history is kept after publishing.
- **Business** tab: name, phone, WhatsApp, address, map, hours, areas served, social links.
- **Theme** tab: 6 ready palettes, 7 custom colours, 9 font pairings (including Battambang, the font the reference site uses), corner roundness. All changes show live.
- **Media** tab: usage meters for images, videos and storage against the plan limits. Delete unused files here.
- **Pages** tab: open and edit any page. The provider (you) can also switch pages on or off for each customer.
- **Preview sizes**: desktop, tablet and mobile.
- **Upload checks**: every image spot needs a different crop for each device (see the table below). A wrong-sized upload shows exactly what's wrong, a **Crop & resize** tool that makes the exact size in the browser, and step-by-step fixes for Canva, Squoosh and phones. Videos get exact HandBrake, CapCut and ffmpeg instructions.
- Changes are saved on the device automatically. **Publish** puts them live, usually within about a minute.

| Spot | Desktop | Tablet | Mobile |
|---|---|---|---|
| Hero (full screen) | 1920 × 1080 (16:9) | 1200 × 1600 (3:4) | 750 × 1334 (9:16) |
| Page banner | 1920 × 800 (12:5) | 1200 × 900 (4:3) | 720 × 900 (4:5) |
| Card / gallery | 1200 × 900 (4:3) | 960 × 960 (1:1) | 720 × 900 (4:5) |
| Video | 1280 × 720 | 768 × 1024 | 720 × 1280 |

Device breakpoints: phone below 600 px, tablet 600–1024 px, laptop and desktop above 1024 px.

## 6. Contact form

Static hosting can't send email by itself. The form therefore opens **WhatsApp** with the enquiry already written, which works right away. To receive email instead, create a free form at [Formspree](https://formspree.io) or [Web3Forms](https://web3forms.com) and paste the endpoint or access key in **Editor → Settings**, or set it for everyone in `site-config.js → form`. If the email service fails, the form falls back to WhatsApp. Call, WhatsApp, email and map links all work immediately.

## 7. Copy protection: what it does

- **Domain lock**: the design only renders on hosts listed in `site-config.js → security.allowedHosts` (default: `*.github.io`, `localhost`) plus each customer's `allowed_hosts`. On any other host, photos and videos don't load, the page blurs and a licence notice appears.
- **Before giving out demos**, set `allowFile: false` so a "Save page as" copy opened from disk also breaks. Also replace `*.github.io` with your exact address, for example `yourname.github.io`.
- Photo and video addresses are **not in the HTML**. They live in an encoded index with scrambled file names, so mirroring tools (HTTrack, wget, "Save as") download pages without the media.
- Blocked: right-click, dragging images, long-press save on phones, text selection, copy, printing, and the shortcuts Ctrl/Cmd + S, U, P, F12 and Ctrl+Shift+I/J/C. Media blurs while desktop developer tools are open.
- Images sit under a transparent shield layer. Videos have download and picture-in-picture turned off.
- `robots.txt` and the `noai` / `noimageai` meta tags tell AI crawlers (GPTBot, ClaudeBot, CCBot, Google-Extended, PerplexityBot and others) not to copy the site.
- The site refuses to run inside another website's frame.

**Honest limits:** anything a browser can display can be captured, for example with a screenshot, a screen recording or a determined developer. These measures stop the common copying methods and make cloning far more work. They are not absolute protection. See also the public-repository note in section 2.

## 8. Changing the default business, colours or fonts

Edit `assets/js/site-config.js`. Every page reads from it. Colours (`theme.colors`), presets, font pairs, plan limits, media sizes and protection settings are all in that one file.

## 9. Adding or changing pages (optional)

The pages were generated by `tools/build.py` from `tools/content.py`, `tools/catalog.py` and `tools/legal.py`. To add a service, add it to `content.py` and run `python3 tools/build.py . <image-folder> <video-folder>`. For one-off text changes, use the editor instead. No build is needed.

## 10. Quality checks done before delivery

See `SECURITY-CHECKLIST.md`. In short: 67 pages, 0 broken internal links (10,638 links checked), and no horizontal scrolling at 320, 360, 375, 390, 393, 414, 430, 768, 820, 1024, 1280, 1366, 1440 and 1920 px. There are no console errors, every page has exactly one H1, titles and descriptions are unique, every photo is local and from a permitted source, there is no `loading="lazy"`, and the security tests pass.

## 11. Legal

The legal pages are general templates for an Indian business. They reference the IT Act 2000 and the DPDP Act 2023. **Have a lawyer review them** before relying on them.
