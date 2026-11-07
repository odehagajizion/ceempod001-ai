# Ceempod Landing Page

The approved Ceempod landing page as a static website: plain HTML and CSS, no framework, no build step, no runtime dependencies.

## Requirements
- Node.js 18 or newer (only used for the tiny local server). Check with `node --version`.
- Internet access in the browser to load the Google Fonts (see Fonts).

## Run locally (Windows, macOS, Linux)
```bash
npm run dev
```
Then open http://localhost:3000. To use another port on Windows PowerShell: `$env:PORT=4000; npm run dev`.

There is nothing to install: `npm install` is not needed because the project has no dependencies. You can also open `index.html` directly in a browser.

## Project structure
```
ceempod-landing/
├── index.html        Entire page (all sections, inline SVG icon sprite and illustrations)
├── css/styles.css    Design tokens, components and responsive rules
├── assets/           Official logo files (lockups, marks) and favicon.svg
├── server.mjs        Zero-dependency static server for local development
├── package.json      Scripts only (dev / start)
└── README.md
```

## Responsive behaviour
Breakpoints in `css/styles.css`: desktop (default, designed at 1440px), tablet 600-1023px (designed at 768px), mobile up to 599px (designed at 390px). Rule order is kept identical to the approved design.

## Design tokens
Indigo `#4338E8`, Deep indigo `#3328CB`, Navy `#10152D`, Soft `#F5F6FF`, Amber `#FFB020`, Slate `#64748B`. Tokens live at the top of `css/styles.css` on `.lp`.

## Fonts
Plus Jakarta Sans (headings) and Inter (body) are loaded from Google Fonts in the `<head>` of `index.html`. Offline, the browser falls back to system fonts. To self-host, download both families, place the files in `fonts/`, add `@font-face` rules to `css/styles.css` and remove the Google Fonts links.

## External services
Only Google Fonts. No APIs, keys or environment variables.

## Known limitations
- The page is a design implementation, not a product: the Get Started buttons and the CTA field are visual only and do not submit anywhere, and the sign-in, app and social destinations do not exist yet.
- Several links are placeholders that point to anchors not on this page (for example About, Guild, Help, Privacy, Terms, Cookies, Sign in, Venture, Opportunities).
- The mobile menu button is visual only: below 1024px the navigation links are hidden and the menu icon does not open anything yet.
- Product mockups are labelled "Illustrative concept" and use sample content.
- The FAQ uses native `<details>` elements; no JavaScript is used anywhere.
