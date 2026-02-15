import fs from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { performance } from "node:perf_hooks"
import puppeteer from "puppeteer"

const fps = 60
const durationSeconds = 7
const totalFrames = Math.round(fps * durationSeconds)
const execFileAsync = promisify(execFile)

const formatMs = (ms) => {
  if (ms < 1000) return `${ms.toFixed(0)}ms`
  return `${(ms / 1000).toFixed(2)}s`
}

const parsePositiveNumber = (value, fallback) => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

// Target "native Mac" pixel resolution (can override via env).
// Note: yuv420p requires even dimensions; we round down if needed.
const requestedFrameWidth = parsePositiveNumber(process.env.FRAME_WIDTH, 3456)
// Default to 16:9 so it matches the original 1920x1080 layout (no letterboxing).
const requestedFrameHeight = parsePositiveNumber(process.env.FRAME_HEIGHT, 1944)
const toEvenDimension = (n) => Math.max(2, Math.floor(n / 2) * 2)
const outputWidth = toEvenDimension(requestedFrameWidth)
const outputHeight = toEvenDimension(requestedFrameHeight)

// Keep the *layout* identical to the old render (so things don't look smaller),
// then increase pixel density via deviceScaleFactor and pad to output size.
const baseViewportWidth = Math.round(parsePositiveNumber(process.env.BASE_VIEWPORT_WIDTH, 1920))
const baseViewportHeight = Math.round(parsePositiveNumber(process.env.BASE_VIEWPORT_HEIGHT, 1080))
const computedDeviceScaleFactor = Math.min(
  outputWidth / baseViewportWidth,
  outputHeight / baseViewportHeight,
)
const deviceScaleFactor = process.env.DEVICE_SCALE_FACTOR
  ? parsePositiveNumber(process.env.DEVICE_SCALE_FACTOR, computedDeviceScaleFactor)
  : computedDeviceScaleFactor

// eslint-disable-next-line no-console
console.log(
  `Rendering ${totalFrames} frames: viewport ${baseViewportWidth}x${baseViewportHeight} @ ${fps}fps -> output ${outputWidth}x${outputHeight} (dsf=${deviceScaleFactor})`,
)

const outputDir = path.resolve("frames")
await fs.rm(outputDir, { recursive: true, force: true })
await fs.mkdir(outputDir, { recursive: true })

const browser = await puppeteer.launch({
  headless: "new",
  args: ["--allow-file-access-from-files"],
})

const page = await browser.newPage()
await page.setViewport({
  width: baseViewportWidth,
  height: baseViewportHeight,
  deviceScaleFactor,
})

const fileUrl = pathToFileURL(path.resolve("index.html")).href
await page.goto(fileUrl, { waitUntil: "networkidle0" })

await page.evaluate(() => {
  document.documentElement.classList.add("freeze-animations")
  const animations = document.getAnimations({ subtree: true })
  animations.forEach((animation) => animation.pause())
  window.__splashAnimations = animations
})

const framesStart = performance.now()
for (let frame = 0; frame < totalFrames; frame += 1) {
  const timeMs = (frame / fps) * 1000
  await page.evaluate((t) => {
    const animations = window.__splashAnimations || []
    animations.forEach((animation) => {
      animation.currentTime = t
    })
  }, timeMs)

  const frameName = String(frame).padStart(5, "0")
  await page.screenshot({ path: path.join(outputDir, `frame-${frameName}.png`) })

  if (frame % 60 === 0) {
    // eslint-disable-next-line no-console
    console.log(`Rendered frame ${frame + 1} / ${totalFrames}`)
  }
}
const framesEnd = performance.now()
const framesMs = framesEnd - framesStart
// eslint-disable-next-line no-console
console.log(
  `Frame render latency: ${formatMs(framesMs)} total (${formatMs(framesMs / totalFrames)} avg/frame, ${(totalFrames / (framesMs / 1000)).toFixed(2)} fps)`,
)

await browser.close()

const outputVideo = path.resolve("splash.mp4")
const ffmpegStart = performance.now()
await execFileAsync("ffmpeg", [
  "-y",
  "-framerate",
  String(fps),
  "-i",
  path.join(outputDir, "frame-%05d.png"),
  "-c:v",
  "libx264",
  "-preset",
  "slow",
  "-crf",
  "16",
  "-movflags",
  "+faststart",
  "-tag:v",
  "avc1",
  "-pix_fmt",
  "yuv420p",
  "-vf",
  `scale=${outputWidth}:${outputHeight}:force_original_aspect_ratio=decrease,pad=${outputWidth}:${outputHeight}:(ow-iw)/2:(oh-ih)/2,setsar=1`,
  "-r",
  String(fps),
  outputVideo,
])
const ffmpegEnd = performance.now()
const ffmpegMs = ffmpegEnd - ffmpegStart
// eslint-disable-next-line no-console
console.log(
  `ffmpeg latency: ${formatMs(ffmpegMs)} total (${(durationSeconds / (ffmpegMs / 1000)).toFixed(2)}x realtime)`,
)

console.log(`Done. Frames in ${outputDir}`)
console.log(`Video saved to ${outputVideo}`)
