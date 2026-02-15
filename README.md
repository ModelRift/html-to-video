# video-splash

Renders an animated HTML page into an MP4 video using Puppeteer and ffmpeg.

The script opens `index.html` in a headless browser, steps through every CSS animation frame-by-frame, captures each frame as a PNG screenshot, and stitches the result into an H.264 video with ffmpeg.

Output is rendered at native Mac Retina resolution (3456x1944 by default) for maximum quality — the page layout stays at 1920x1080 while `deviceScaleFactor` is scaled up automatically, so everything looks sharp at high DPI.

## Prerequisites

- Node.js
- ffmpeg (installed and on `PATH`)

## Usage

```bash
npm install
node render.mjs
```

This produces `splash.mp4` (7 seconds, 60 fps). Intermediate frames are written to `frames/`.

## Configuration

All settings are controlled via environment variables:

| Variable | Default | Description |
|---|---|---|
| `FRAME_WIDTH` | `3456` | Output video width in pixels |
| `FRAME_HEIGHT` | `1944` | Output video height in pixels |
| `BASE_VIEWPORT_WIDTH` | `1920` | CSS layout width |
| `BASE_VIEWPORT_HEIGHT` | `1080` | CSS layout height |
| `DEVICE_SCALE_FACTOR` | auto | Pixel density multiplier (computed from output/viewport ratio) |

Example — render at 1080p instead:

```bash
FRAME_WIDTH=1920 FRAME_HEIGHT=1080 node render.mjs
```
