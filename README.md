# Inkline Defense

Inkline Defense is a browser-based canvas tower defense prototype where players draw terrain directly onto the map, build towers, and survive escalating enemy waves.

Default documentation: English  
Chinese documentation: [README.zh-CN.md](./README.zh-CN.md)

## Features

- Draw wall, water, and fire ink on the battlefield.
- Wall ink reshapes enemy routes; water and fire affect enemies without rebuilding the dashed route.
- Erasing or clearing painted ink refunds the invested ink.
- Preview tower range and attack power before placement.
- Limit tower stacking by allowing up to 2 towers in each 8x8 zone.
- Replay recorded drawing and tower placement actions.
- Fight multiple enemy types, including swift, shielded, slow-immune, and boss enemies.
- Survive 10 waves with scaling enemy health, speed, extra routes, and harder wave compositions.

## Gameplay

1. Draw terrain during the preparation phase.
2. Use walls to redirect enemies, water to slow them, and fire to damage them over time.
3. Select a tower type and enable tower placement mode to preview attack range and damage.
4. Start the wave when the route is valid.
5. Defend the base through all 10 waves to win.

The golden dashed line shows the current enemy route. If walls fully block the path, the wave cannot start.

## Requirements

- Node.js 18 or newer.
- A modern browser with ES module and Canvas support.

No npm package installation is required because the prototype has no external runtime dependencies.

## Installation

Clone the repository:

```bash
git clone <repository-url>
cd "Inkline Defense"
```

If you already have the source directory, no additional install step is needed.

## Local Development

Start the local static server:

```bash
node server.mjs
```

Open:

```text
http://127.0.0.1:4173/
```

To use a different port:

```bash
PORT=8080 node server.mjs
```

On Windows PowerShell:

```powershell
$env:PORT=8080
node server.mjs
```

## Testing

Run the core gameplay tests:

```bash
node --test tests/core.test.mjs
```

Run the page content tests:

```bash
node --test tests/page-content.test.mjs
```

Check JavaScript syntax:

```bash
node --check src/core.mjs
node --check src/app.mjs
node --check server.mjs
```

## Deployment

This project is a static browser game. The recommended deployment path is static hosting.

### Static Hosting

Upload these files and directories to any static host:

```text
index.html
styles.css
src/
```

Examples of suitable hosts include GitHub Pages, Netlify, Vercel static output, Nginx, Apache, or any object storage service that can serve static files.

Make sure `.mjs` files are served as JavaScript modules. Most modern static hosts do this automatically. If you configure a custom server, serve `.mjs` with:

```text
text/javascript; charset=utf-8
```

### Node Static Server

For a small private deployment or preview environment, run:

```bash
node server.mjs
```

The included server binds to `127.0.0.1` by default. For public access, put it behind a reverse proxy on the same machine, or deploy the static files directly with a production web server.

## Project Structure

```text
.
├── index.html
├── styles.css
├── server.mjs
├── src/
│   ├── app.mjs
│   └── core.mjs
├── tests/
│   ├── core.test.mjs
│   └── page-content.test.mjs
└── 地图涂鸦塔防设计文档.md
```

## Notes

- `src/core.mjs` contains deterministic gameplay logic and testable rules.
- `src/app.mjs` handles canvas rendering, input, UI state, replay, and game loop behavior.
- `server.mjs` is a minimal local static server for development and preview.
