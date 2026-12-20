/*!
 * SITE CONFIGURATION — central defaults for every page.
 * ------------------------------------------------------------------
 * Edit the values below to change the default (demo) business.
 * Each customer (tenant) can override any of these through:
 *   1. their row in tenants.xlsx  (imported in /admin/owner/)
 *   2. their own edits in the admin dashboard (/admin/)
 * Order of priority: this file  <  Excel row  <  customer's published edits.
 * Values marked PLACEHOLDER must be replaced before going live.
 */
(function () {
  'use strict';
  var CONFIG = {
    version: '1.0.0',

    business: {
      name: 'Nivasa Interiors',                       // PLACEHOLDER business name
      tagline: 'Homes shaped around the way you live', // PLACEHOLDER tagline
      principal: 'Lead Designer Name',                // PLACEHOLDER (photographer / principal designer)
      phone: '+91 98765 43210',                       // PLACEHOLDER
      whatsapp: '919876543210',                       // PLACEHOLDER, digits only with country code
      email: 'studio@nivasa-interiors.example',       // PLACEHOLDER
      address: 'Placeholder Street, Anna Nagar',      // PLACEHOLDER
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600040',
      country: 'IN',
      hours: 'Mon–Sat, 10:00 am – 7:00 pm',
      areas: ['Anna Nagar', 'Adyar', 'Velachery', 'T. Nagar', 'OMR', 'Porur', 'Tambaram', 'ECR'],
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Anna+Nagar+Chennai',
      mapQuery: 'Anna Nagar, Chennai, Tamil Nadu',
      geo: { lat: 13.0850, lng: 80.2101 },
      priceRange: '₹₹'
    },

    social: {
      facebook: 'https://www.facebook.com/',          // PLACEHOLDER
      instagram: 'https://www.instagram.com/',        // PLACEHOLDER
      youtube: 'https://www.youtube.com/',            // PLACEHOLDER
      pinterest: 'https://www.pinterest.com/',        // PLACEHOLDER
      linkedin: ''
    },

    /* Colour theme — every colour on the site comes from these values. */
    theme: {
      preset: 'peacock',
      colors: {
        bg: '#f5efe6',       // page background (ivory)
        surface: '#fffaf3',  // cards and panels
        ink: '#1e1a16',      // main text
        muted: '#6a6157',    // secondary text
        brand: '#0e4b4a',    // primary (peacock teal)
        accent: '#b88a3e',   // highlight (brass)
        line: '#e2d8ca'      // borders and dividers
      },
      fonts: { display: 'Fraunces', body: 'Outfit' },
      radius: 18
    },

    presets: {
      peacock:  { bg: '#f5efe6', surface: '#fffaf3', ink: '#1e1a16', muted: '#6a6157', brand: '#0e4b4a', accent: '#b88a3e', line: '#e2d8ca' },
      terracotta:{ bg: '#f7f1ea', surface: '#fffbf6', ink: '#24170f', muted: '#6e5d52', brand: '#9c4a2f', accent: '#c99a4b', line: '#eadccd' },
      teak:     { bg: '#f3eee8', surface: '#fbf8f4', ink: '#1c1712', muted: '#675d53', brand: '#5a3b24', accent: '#a7894f', line: '#e0d6ca' },
      indigo:   { bg: '#f2f1f6', surface: '#fbfbfe', ink: '#15162a', muted: '#5d5f74', brand: '#27306b', accent: '#c19a55', line: '#dcdcea' },
      sage:     { bg: '#f1f3ee', surface: '#fafbf8', ink: '#1a1f19', muted: '#5f685c', brand: '#3e5a44', accent: '#b08d57', line: '#dde3d8' },
      charcoal: { bg: '#121212', surface: '#1b1b1b', ink: '#f2ede6', muted: '#b3aca2', brand: '#d4b26a', accent: '#d4b26a', line: '#2e2c29' }
    },

    /* Font pairings offered in the admin dashboard (Google Fonts). */
    fontPairs: [
      { id: 'fraunces-outfit', display: 'Fraunces', body: 'Outfit', local: true },
      { id: 'playfair-inter', display: 'Playfair Display', body: 'Inter' },
      { id: 'cormorant-jost', display: 'Cormorant Garamond', body: 'Jost' },
      { id: 'marcellus-manrope', display: 'Marcellus', body: 'Manrope' },
      { id: 'dmserif-dmsans', display: 'DM Serif Display', body: 'DM Sans' },
      { id: 'italiana-mulish', display: 'Italiana', body: 'Mulish' },
      { id: 'syne-figtree', display: 'Syne', body: 'Figtree' },
      { id: 'poppins-poppins', display: 'Poppins', body: 'Poppins' },
      { id: 'battambang', display: 'Battambang', body: 'Battambang' }
    ],

    /* Media slot sizes. Uploads are checked against these. */
    slots: {
      hero:   { d: [1920, 1080], t: [1200, 1600], m: [750, 1334], label: 'Full-screen hero' },
      banner: { d: [1920, 800],  t: [1200, 900],  m: [720, 900],  label: 'Page banner' },
      card:   { d: [1200, 900],  t: [960, 960],   m: [720, 900],  label: 'Card / gallery image' },
      square: { d: [960, 960],   t: [960, 960],   m: [720, 900],  label: 'Square tile' },
      video:  { d: [1280, 720],  t: [768, 1024],  m: [720, 1280], label: 'Video' }
    },

    /* Plan limits per customer website. */
    quota: { images: 200, videos: 30, bytes: 1073741824, maxImageBytes: 5242880, maxVideoBytes: 26214400 },

    /* Contact form. provider: 'whatsapp' (default, works on GitHub Pages)
       or 'formspree' / 'web3forms' with the endpoint below. */
    form: { provider: 'whatsapp', endpoint: '', accessKey: '' },

    /* Showreel: leave both empty to use the self-hosted clip. */
    showreel: { youtubeId: '', vimeoId: '' },

    /* Copy protection. allowedHosts: sites allowed to render this design.
       A host starting with "*." allows its sub-domains.
       Set allowFile to false before sharing demos so a "Save page as"
       copy opened from disk does not render. */
    security: {
      domainLock: true,
      allowedHosts: ['*.github.io', 'localhost', '127.0.0.1'],
      allowFile: true,
      blockContextMenu: true,
      blockShortcuts: true,
      licenseText: 'This design is licensed. Copying is not permitted.'
    },

    /* Publishing (admin). Filled in by the owner set-up page. */
    repo: { owner: 'harishprasun', name: 'interior-demo9', branch: 'main', basePath: '' },

    siteUrl: 'https://harishprasun.github.io/interior-demo9/'   // used for canonical URLs and sitemap
  };

  Object.freeze(CONFIG.presets);
  window.SITE_CONFIG = CONFIG;
})();
