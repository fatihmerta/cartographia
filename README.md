# Cartographia — Medieval Fantasy Map Studio

Browser-based, 100% client-side medieval fantasy world map maker with Turkish (`TR`) and English (`EN`) interface support. No backend, no account, and no API keys required.

## Features / Özellikler

- **Landmass Sculpting (`M`)**: Organic coastline brush with adjustable roughness, live inked coastline strokes, coastal glow, and concentric vintage shoreline ripples.
- **Biome & Ocean Painting (`B`)**: 13 seamless painterly textures (9 land biomes + 4 ocean styles) painted with feathered edges clipped cleanly to land or sea.
- **90+ Fantasy Map Stamps (`S`)**: Hand-painted world stamps (mountains, forests, castles, cities, ruins, wonders, ships, monsters) + **18 dedicated Parchment Pen-and-Ink stamps**, plus custom PNG/SVG stamp upload, scatter brush, category shuffle, and **Land Only / Sea Only** locks.
- **Paths, Rivers & Borders (`P`)**: Tapered rivers, trade roads, sea lanes, and kingdom borders with strict **Land Only** and **Sea Only** terrain clipping.
- **Curved Medieval Typography (`T`)**: 7 medieval Google Fonts, arc curvature, outline halos, and parchment scroll banners.
- **Multi-Select & Transform Gizmos (`V`)**: Marquee box selection, `Shift+Click`, `Ctrl+A`, Select Same Stamp, corner resize handles, rotate handle, bulk edit, duplicate (`Ctrl+D`), and delete (`Del`).
- **Custom Map Sizes & 7 Cartographic Frames (`E`)**: Custom dimensions (`512×512` to `4096×4096`), live extend/crop or proportional resize, 7 customizable map frames, hex/square grids, and atmospheric filters.
- **Procedural World Generator & 4K Export**: Generate painted fantasy or ancient parchment worlds in one click, auto-save locally in IndexedDB, save/load `.harita.json` projects, and export crisp 1x/2x PNG or JPG maps.

## Run Locally / Yerelde Çalıştırma

```bash
npm install
npm run dev
```

## Deploy to GitHub Pages (Free Browser Access)

This repository includes `.github/workflows/deploy.yml` and relative asset paths (`base: './'`) so anyone can use the app directly in their browser without installing anything:

1. Push this repository to GitHub (branch `main`).
2. Go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Wait ~1 minute for the workflow to finish — your live app will be available at `https://<your-username>.github.io/<repo-name>/`.

## Assets & License

- **Source code**: MIT License (`LICENSE`).
- **Fonts**: Loaded via Google Fonts under the SIL Open Font License (OFL).
- **Stamps & Textures**: Original AI-generated assets created specifically for this project (not sourced from third-party commercial map makers). Users may also upload their own custom PNG/SVG stamps directly in the browser.
