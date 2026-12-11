// Renders the slides of every post in a weekly batch into JPEGs (1080x1350, 4:5 portrait).
//   node scripts/render.mjs posts/2026-12-14.json          -> docs/p/<date>-<n>.jpg (what Meta fetches)
//   node scripts/render.mjs posts/2026-12-14.json --preview -> also previews/<date>.png contact sheet
// Slide types (see WRITER.md): cover, list, tips, app, quote, end.
// App slides take a real screenshot of app.aboutdogs.co.uk (Playwright, phone size) and put it in a phone frame.
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, unlinkSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const W = 1080, H = 1350;
const C = { bg1: '#33231a', bg2: '#1a110b', ink: '#f6ead6', gold: '#e0ac4c', muted: '#d2bd9e', card: '#2b1d14', line: '#5a4330' };
const SERIF = "Georgia, Caladea, 'DejaVu Serif', serif";
const SANS = "Arial, 'Liberation Sans', 'DejaVu Sans', sans-serif";
const logo = 'data:image/png;base64,' + readFileSync(root + 'assets/logo.png').toString('base64');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function wrap(text, size, width, ratio = 0.52) {
  const max = Math.max(8, Math.floor(width / (size * ratio)));
  const out = [];
  for (const para of String(text ?? '').split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      if ((line + ' ' + w).trim().length > max && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim();
    }
    out.push(line);
  }
  return out;
}
function fit(text, sizes, width, maxLines, ratio = 0.56) {
  for (const s of sizes) { const l = wrap(text, s, width, ratio); if (l.length <= maxLines) return { size: s, lines: l }; }
  const s = sizes.at(-1); return { size: s, lines: wrap(text, s, width, ratio).slice(0, maxLines) };
}
const lines = (arr, x, y, size, lh, attrs) => arr.map((l, i) => `<text x="${x}" y="${y + i * lh}" ${attrs} font-size="${size}">${esc(l)}</text>`).join('');

function frame(inner, { n, total, series, footer = true, reel = false }) {
  if (reel) footer = false;
  const dots = total > 1 && !reel ? Array.from({ length: total }, (_, i) => `<circle cx="${W / 2 - (total - 1) * 11 + i * 22}" cy="1290" r="6" fill="${i === n ? C.gold : C.line}"/>`).join('') : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}">
  <defs><radialGradient id="g" cx="15%" cy="0%" r="110%"><stop offset="0" stop-color="${C.bg1}"/><stop offset="1" stop-color="${C.bg2}"/></radialGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  ${footer ? `<image href="${logo}" xlink:href="${logo}" x="70" y="1150" width="120" height="120"/>
  <text x="200" y="1205" font-family="${SERIF}" font-weight="700" font-size="40" fill="${C.ink}">AboutDogs</text>
  <text x="200" y="1248" font-family="${SANS}" font-size="27" fill="${C.muted}">Free app · app.aboutdogs.co.uk</text>
  ${series ? `<text x="${W - 80}" y="1222" text-anchor="end" font-family="${SANS}" font-size="26" fill="${C.muted}">${esc(series)}</text>` : ''}` : ''}
  ${dots}
  ${inner}
</svg>`;
}

function eyebrow(t, y = 150) {
  return t ? `<text x="90" y="${y}" font-family="${SANS}" font-weight="700" font-size="32" letter-spacing="3" fill="${C.gold}">${esc(String(t).toUpperCase())}</text><rect x="90" y="${y + 26}" width="110" height="7" rx="3.5" fill="${C.gold}"/>` : '';
}

const slideSvg = {
  cover(s) {
    const t = fit(s.title, [104, 92, 82, 72, 64], 900, 5, 0.55);
    const lh = Math.round(t.size * 1.12);
    let y = 330;
    let out = eyebrow(s.eyebrow) + lines(t.lines, 90, y, t.size, lh, `font-family="${SERIF}" font-weight="700" fill="${C.ink}"`);
    y += t.lines.length * lh + 40;
    if (s.body) out += lines(wrap(s.body, 42, 900).slice(0, 7), 90, y + 10, 42, 58, `font-family="${SANS}" fill="${C.muted}"`);
    if (s.swipe !== false && s._total > 1 && !s._reel) out += `<text x="${W - 90}" y="1090" text-anchor="end" font-family="${SANS}" font-weight="700" font-size="34" fill="${C.gold}">Swipe →</text>`;
    return out;
  },
  list(s) {
    const t = fit(s.title, [64, 56, 50], 900, 2, 0.55);
    let out = eyebrow(s.eyebrow) + lines(t.lines, 90, 270, t.size, Math.round(t.size * 1.15), `font-family="${SERIF}" font-weight="700" fill="${C.ink}"`);
    let y = 270 + t.lines.length * Math.round(t.size * 1.15) + 30;
    const items = (s.items || []).slice(0, 5);
    const gap = Math.min(170, Math.floor((1100 - y) / Math.max(1, items.length)));
    items.forEach((it, i) => {
      const nm = fit(it.name, [42, 38, 34], 800, 1, 0.55);
      out += `<rect x="80" y="${y}" width="${W - 160}" height="${gap - 18}" rx="22" fill="${C.card}" stroke="${C.line}" stroke-width="2"/>`;
      out += `<circle cx="130" cy="${y + 52}" r="26" fill="${C.gold}"/><text x="130" y="${y + 63}" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="30" fill="${C.bg2}">${i + 1}</text>`;
      out += `<text x="180" y="${y + 64}" font-family="${SERIF}" font-weight="700" font-size="${nm.size}" fill="${C.ink}">${esc(nm.lines[0])}</text>`;
      out += lines(wrap(it.line, 30, 800).slice(0, 2), 180, y + 108, 30, 38, `font-family="${SANS}" fill="${C.muted}"`);
      y += gap;
    });
    return out;
  },
  tips(s) {
    const t = fit(s.title, [72, 62, 54], 900, 3, 0.55);
    const lh = Math.round(t.size * 1.15);
    let out = eyebrow(s.eyebrow) + lines(t.lines, 90, 280, t.size, lh, `font-family="${SERIF}" font-weight="700" fill="${C.ink}"`);
    let y = 280 + t.lines.length * lh + 50;
    for (const it of (s.items || []).slice(0, 6)) {
      const l = wrap(it, 38, 840).slice(0, 3);
      if (y + l.length * 52 > 1110) break;
      out += `<circle cx="104" cy="${y - 12}" r="9" fill="${C.gold}"/>` + lines(l, 135, y, 38, 52, `font-family="${SANS}" fill="${C.ink}"`);
      y += l.length * 52 + 30;
    }
    return out;
  },
  quote(s) {
    const t = fit(s.text, [76, 66, 58, 50], 880, 7, 0.55);
    const lh = Math.round(t.size * 1.2);
    const y0 = Math.max(300, 620 - (t.lines.length * lh) / 2);
    let out = eyebrow(s.eyebrow) + `<text x="80" y="${y0 - 20}" font-family="${SERIF}" font-size="200" fill="${C.gold}" opacity="0.5">“</text>`;
    out += lines(t.lines, 100, y0 + 60, t.size, lh, `font-family="${SERIF}" font-weight="700" fill="${C.ink}"`);
    if (s.by) out += `<text x="100" y="${y0 + 60 + t.lines.length * lh + 40}" font-family="${SANS}" font-size="34" fill="${C.gold}">${esc(s.by)}</text>`;
    return out;
  },
  end(s) {
    const t = fit(s.title || 'Find it in the free AboutDogs app', [80, 70, 62], 900, 3, 0.55);
    const lh = Math.round(t.size * 1.12);
    let out = `<image href="${logo}" xlink:href="${logo}" x="${W / 2 - 210}" y="110" width="420" height="420"/>`;
    out += lines(t.lines, W / 2, 640, t.size, lh, `text-anchor="middle" font-family="${SERIF}" font-weight="700" fill="${C.ink}"`);
    const y = 640 + t.lines.length * lh + 30;
    const body = s.body || 'Nearly 8,000 vets, walks, groomers, beaches and dog-friendly places on one map. No account, no ads.';
    out += lines(wrap(body, 38, 860).slice(0, 4), W / 2, y, 38, 52, `text-anchor="middle" font-family="${SANS}" fill="${C.muted}"`);
    out += `<rect x="${W / 2 - 300}" y="${y + 230}" width="600" height="96" rx="48" fill="${C.gold}"/><text x="${W / 2}" y="${y + 292}" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="40" fill="${C.bg2}">app.aboutdogs.co.uk</text>`;
    out += `<text x="${W / 2}" y="${y + 380}" text-anchor="middle" font-family="${SANS}" font-size="30" fill="${C.muted}">iPhone · Android · web — search “AboutDogs”</text>`;
    return out;
  },
};

// App slide: title on top, real app screenshot in a phone frame below.
// For reels, app slides are "live": the app is scrolled smoothly and filmed frame by frame.
let browser;
const MOTION_FPS = 20;
async function appPage(url) {
  if (!browser) { const { chromium } = await import('playwright'); browser = await chromium.launch(); }
  const pg = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 });
  await pg.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await pg.waitForTimeout(2500);
  return pg;
}
// Scroll the app's main scrolling area to y (instantly, so every frame is deterministic).
const scrollTo = (pg, y) => pg.evaluate((y) => {
  const all = [document.scrollingElement, ...document.querySelectorAll('main, div, section')];
  const el = all.find((e) => e && e.scrollHeight > e.clientHeight + 50 && (e === document.scrollingElement || /(auto|scroll)/.test(getComputedStyle(e).overflowY)));
  if (el) el.scrollTop = y; else window.scrollTo(0, y);
}, y);
async function appShots(s, motion) {
  const url = s.url || `https://app.aboutdogs.co.uk/?place=${encodeURIComponent(s.place)}`;
  const pg = await appPage(url);
  const from = s.scroll || 0;
  if (!motion) { if (from) { await scrollTo(pg, from); await pg.waitForTimeout(1000); } const b = await pg.screenshot(); await pg.close(); return [b]; }
  const to = s.scrollTo ?? from + 650;
  const hold = Math.round(0.8 * MOTION_FPS), move = Math.round(2.8 * MOTION_FPS);
  const shots = [];
  await scrollTo(pg, from); await pg.waitForTimeout(800);
  const first = await pg.screenshot();
  for (let i = 0; i < hold; i++) shots.push(first);
  for (let i = 1; i <= move; i++) {
    const t = i / move, e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // ease in-out
    await scrollTo(pg, Math.round(from + (to - from) * e));
    await pg.waitForTimeout(60);
    shots.push(await pg.screenshot());
  }
  const last = shots.at(-1);
  for (let i = 0; i < hold; i++) shots.push(last);
  await pg.close();
  return shots;
}
async function appSlide(s, meta) {
  const shots = await appShots(s, meta.reel);
  const t = fit(s.title, [60, 52, 46], 920, 2, 0.55);
  const lh = Math.round(t.size * 1.12);
  const top = 120 + t.lines.length * lh + (s.body ? 60 : 20);
  const phoneH = 1110 - top, phoneW = Math.round(phoneH * 0.5) + 24; // screenshot is 1:2
  const px = Math.round((W - phoneW) / 2);
  let inner = lines(t.lines, W / 2, 130 + t.size * 0.3, t.size, lh, `text-anchor="middle" font-family="${SERIF}" font-weight="700" fill="${C.ink}"`);
  if (s.body) inner += `<text x="${W / 2}" y="${120 + t.lines.length * lh + 30}" text-anchor="middle" font-family="${SANS}" font-size="32" fill="${C.muted}">${esc(s.body)}</text>`;
  inner += `<rect x="${px}" y="${top}" width="${phoneW}" height="${phoneH + 24}" rx="56" fill="#0d0906" stroke="${C.line}" stroke-width="4"/>`;
  const bg = await sharp(Buffer.from(frame(inner, meta))).png().toBuffer();
  const sw = phoneW - 24, sh = phoneH;
  const mask = Buffer.from(`<svg width="${sw}" height="${sh}"><rect width="${sw}" height="${sh}" rx="40" fill="#fff"/></svg>`);
  const compose = async (shot) => {
    const screen = await sharp(shot).resize(sw, sh, { fit: 'cover', position: 'top' }).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
    return sharp(bg).composite([{ input: screen, left: px + 12, top: top + 12 }]);
  };
  const img = await compose(shots[0]);
  if (shots.length > 1) {
    img.motion = [];
    for (const sh of shots) img.motion.push(await (await compose(sh)).flatten({ background: C.bg2 }).jpeg({ quality: 90 }).toBuffer());
  }
  return img;
}

// Reel: each slide becomes a 9:16 scene (1080x1920), joined with crossfades. Still scenes get a slow zoom;
// live app scenes play the filmed scroll. Busy slides stay on screen longer.
// Output docs/v/<date>.mp4 (H.264, 30 fps, silent AAC track) for Instagram Reels and Facebook video.
const FADE = 0.5, FPS = 30;
function sceneLength(s, motionFrames) {
  if (motionFrames) return +(motionFrames / MOTION_FPS).toFixed(2);
  const n = (s.items || []).length;
  if (s.type === 'list') return Math.min(6.5, 2.6 + 0.9 * n);
  if (s.type === 'tips') return Math.min(6.5, 2.6 + 1.0 * n);
  if (s.type === 'quote') return 4.2;
  if (s.type === 'cover') return s.body ? 4.2 : 3.4;
  return 3.6;
}
async function reelFrame(slideJpg, isEnd) {
  const bg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="1920">
  <defs><radialGradient id="g" cx="15%" cy="0%" r="120%"><stop offset="0" stop-color="${C.bg1}"/><stop offset="1" stop-color="${C.bg2}"/></radialGradient></defs>
  <rect width="1080" height="1920" fill="url(#g)"/>
  ${isEnd ? '' : `<image href="${logo}" xlink:href="${logo}" x="440" y="70" width="200" height="200"/>`}
  <text x="540" y="1760" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="44" fill="${C.gold}">app.aboutdogs.co.uk</text>
  <text x="540" y="1820" text-anchor="middle" font-family="${SANS}" font-size="32" fill="${C.muted}">Free · iPhone · Android · web</text>
</svg>`;
  return sharp(Buffer.from(bg)).composite([{ input: slideJpg, left: 0, top: 300 }]).jpeg({ quality: 92 }).toBuffer();
}
async function makeReel(date, scenes) {
  const dir = join(tmpdir(), 'adreel-' + date);
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const n = scenes.length, args = ['-y'], parts = [], lens = [];
  for (const [i, sc] of scenes.entries()) {
    const isEnd = sc.slide.type === 'end';
    const len = sceneLength(sc.slide, sc.motion?.length);
    lens.push(len);
    if (sc.motion) {
      for (const [k, f] of sc.motion.entries()) writeFileSync(join(dir, `m${i}_${String(k).padStart(4, '0')}.jpg`), await reelFrame(f, isEnd));
      args.push('-framerate', String(MOTION_FPS), '-i', join(dir, `m${i}_%04d.jpg`));
      parts.push(`[${i}:v]fps=${FPS},trim=duration=${len},setpts=PTS-STARTPTS,format=yuv420p[s${i}]`);
    } else {
      writeFileSync(join(dir, `${i}.jpg`), await reelFrame(sc.buf, isEnd));
      args.push('-loop', '1', '-t', String(len), '-i', join(dir, `${i}.jpg`));
      parts.push(`[${i}:v]scale=1188:2112,zoompan=z='min(zoom+0.0006,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.round(len * FPS)}:s=1080x1920:fps=${FPS},trim=duration=${len},setpts=PTS-STARTPTS,format=yuv420p[s${i}]`);
    }
  }
  const total = lens.reduce((a, b) => a + b, 0) - (n - 1) * FADE;
  args.push('-f', 'lavfi', '-t', total.toFixed(2), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
  let last = 's0', at = lens[0];
  for (let i = 1; i < n; i++) { const off = (at - FADE * i).toFixed(2); parts.push(`[${last}][s${i}]xfade=transition=fade:duration=${FADE}:offset=${off}[x${i}]`); last = `x${i}`; at += lens[i]; }
  args.push('-filter_complex', parts.join(';'), '-map', `[${last}]`, '-map', `${n}:a`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart');
  mkdirSync(root + 'docs/v', { recursive: true });
  args.push(root + `docs/v/${date}.mp4`);
  execFileSync('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
  rmSync(dir, { recursive: true, force: true });
  console.log(`  reel: docs/v/${date}.mp4 (${total.toFixed(1)} s)`);
  return `docs/v/${date}.mp4`;
}

async function renderSlide(s, meta) {
  if (s.type === 'app') return appSlide(s, meta);
  const fn = slideSvg[s.type];
  if (!fn) throw new Error(`Unknown slide type "${s.type}"`);
  return sharp(Buffer.from(frame(fn({ ...s, _total: meta.total, _reel: meta.reel }), { ...meta, footer: s.type !== 'end' })));
}

export async function renderBatch(file, { preview = false } = {}) {
  const batch = JSON.parse(readFileSync(file, 'utf8'));
  mkdirSync(root + 'docs/p', { recursive: true });
  mkdirSync(root + 'previews', { recursive: true });
  const written = [];
  for (const p of batch.posts) {
    for (const f of readdirSync(root + 'docs/p')) if (f.startsWith(p.date + '-')) unlinkSync(root + 'docs/p/' + f);
    if (existsSync(root + `docs/v/${p.date}.mp4`)) unlinkSync(root + `docs/v/${p.date}.mp4`);
    const thumbs = [], scenes = [];
    for (const [i, s] of p.slides.entries()) {
      const img = await renderSlide(s, { n: i, total: p.slides.length, series: p.series, reel: p.format === 'reel' });
      const out = `docs/p/${p.date}-${i + 1}.jpg`;
      const buf = await img.flatten({ background: C.bg2 }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
      await sharp(buf).toFile(root + out);
      written.push(out); scenes.push({ slide: s, buf, motion: img.motion });
      if (preview) thumbs.push(await sharp(buf).resize(360, 450).toBuffer());
    }
    if (p.format === 'reel') written.push(await makeReel(p.date, scenes));
    if (preview) {
      await sharp({ create: { width: 370 * thumbs.length + 10, height: 470, channels: 3, background: '#ffffff' } })
        .composite(thumbs.map((t, i) => ({ input: t, left: 10 + i * 370, top: 10 }))).png().toFile(root + `previews/${p.date}.png`);
    }
    console.log(`${p.date} ${p.series}: ${p.slides.length} slide(s)`);
  }
  if (browser) await browser.close();
  return written;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (!files.length) { console.error('Usage: node scripts/render.mjs posts/<week>.json [--preview]'); process.exit(1); }
  for (const f of files) { if (!existsSync(f)) throw new Error(`No such file: ${f}`); await renderBatch(f, { preview: process.argv.includes('--preview') }); }
}
