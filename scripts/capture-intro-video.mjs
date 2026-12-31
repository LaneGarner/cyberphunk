#!/usr/bin/env node
// Repeatable capture for public/intro-desktop.mp4 and public/intro-mobile.mp4 from the real built app (?intro=live).
// Uses Playwright + CDP screencast frames encoded via system ffmpeg (no Playwright ffmpeg bundle required).
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("/workspace/daily-brief-box/repo/node_modules/playwright");

const baseUrl = process.argv[2] || "http://127.0.0.1:4174";
const outDir = path.resolve("public");
const tmpDir = "/tmp/cp-intro-cap";
fs.rmSync(tmpDir, { recursive: true, force: true });
fs.mkdirSync(tmpDir, { recursive: true });

async function capture(name, width, height) {
  const dir = path.join(tmpDir, name);
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
  });
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await page.goto(`${baseUrl}/?intro=live&time=14:30`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("button.start-button", { timeout: 25000 });
  await page.waitForTimeout(300);

  let idx = 0;
  cdp.on("Page.screencastFrame", async (ev) => {
    const f = path.join(dir, `frame-${String(idx++).padStart(4, "0")}.jpg`);
    fs.writeFileSync(f, Buffer.from(ev.data, "base64"));
    await cdp.send("Page.screencastFrameAck", { sessionId: ev.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 86, maxWidth: width, maxHeight: height, everyNthFrame: 1 });
  await page.click("button.start-button", { force: true });
  await page.waitForTimeout(4200);
  await cdp.send("Page.stopScreencast").catch(() => {});
  await ctx.close();
  await browser.close();

  const frames = fs.readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort();
  if (frames.length < 4) throw new Error(`Too few screencast frames for ${name}: ${frames.length}`);
  const fps = Math.max(8, Math.min(30, Math.round(frames.length / 4.2)));
  const outMp4 = path.join(outDir, `intro-${name}.mp4`);
  execFileSync("ffmpeg", [
    "-y", "-framerate", String(fps), "-i", path.join(dir, "frame-%04d.jpg"),
    "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "26",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an",
    outMp4,
  ], { stdio: "inherit" });
  const sizeKb = Math.round(fs.statSync(outMp4).size / 1024);
  console.log(`Captured ${outMp4} (${sizeKb} KB, ${frames.length} frames @ ${fps}fps)`);
}

await capture("desktop", 1280, 720);
await capture("mobile", 390, 844);
