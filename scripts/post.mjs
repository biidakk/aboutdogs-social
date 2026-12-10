// Daily poster. Run by .github/workflows/post.yml; posts only from 19:00 UK time.
// Finds today's post (UK date) with status "approved" in posts/*.json and publishes it to the
// AboutDogs Facebook Page and Instagram (@aboutdogscouk). One slide = single photo; 2-10 slides = carousel
// (Instagram) / multi-photo post (Facebook). Images must already be live at
// https://biidakk.github.io/aboutdogs-social/p/<date>-<n>.jpg (rendered by scripts/render.mjs, served by GitHub Pages).
//
// Secret: META_PAGE_TOKEN = long-lived Page access token for AboutDogs (see SETUP.md). Never commit it.
// Flags: --check (test the token, post nothing) · --dry-run (show what would be posted)
//        --now (ignore the 19:00 gate) · --date YYYY-MM-DD (post that day's post)
// Each platform is recorded in posted.json as it succeeds, so a re-run never double-posts.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const SITE = process.env.SITE_BASE || 'https://biidakk.github.io/aboutdogs-social';
const IMG_BASE = SITE + '/p';
const GRAPH = `https://graph.facebook.com/${process.env.GRAPH_VERSION || 'v27.0'}`;
const POST_HOUR = Number(process.env.POST_HOUR || 19); // UK time

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const dateArg = args.includes('--date') ? args[args.indexOf('--date') + 1] : null;
const token = process.env.META_PAGE_TOKEN;

const ukNow = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(method, path, params = {}) {
  const u = new URL(path.startsWith('http') ? path : `${GRAPH}/${path}`);
  params = { ...params, access_token: token };
  let res;
  if (method === 'GET') { for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v); res = await fetch(u); }
  else res = await fetch(u, { method, body: new URLSearchParams(params) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    const e = json.error || {};
    throw new Error(`${method} ${u.pathname} failed (${res.status}): ${e.message || JSON.stringify(json)}${e.code === 190 ? ' — the key has expired or was cancelled; make a new one (SETUP.md).' : ''}`);
  }
  return json;
}

// Instagram can't link in captions: batch captions say "(link in bio)". On Facebook we say
// "(link on our Page)" instead of pasting a URL, because Meta is limiting link posts for some Pages.
const captionFor = (p, platform) => {
  if (platform === 'facebook') return (p.facebookCaption || p.caption).replace(/\(?\blink in (our )?bio\b\)?/gi, '(link on our Page)');
  return p.caption;
};

let pageCache;
async function page() {
  if (!pageCache) pageCache = await api('GET', 'me', { fields: 'id,name,instagram_business_account{id,username}' });
  return pageCache;
}
async function igAccount() {
  const pg = await page();
  if (!pg.instagram_business_account) throw new Error(`The key works for "${pg.name}" but no Instagram account is linked to that Page.`);
  return pg.instagram_business_account;
}
async function waitReady(id, tries = 30) {
  for (let i = 0; i < tries; i++) {
    const r = await api('GET', id, { fields: 'status_code' });
    if (r.status_code === 'FINISHED') return;
    if (r.status_code === 'ERROR' || r.status_code === 'EXPIRED') throw new Error(`Instagram media ${id}: ${r.status_code}`);
    await sleep(3000);
  }
  throw new Error(`Instagram media was not ready after ${tries * 3} seconds.`);
}

const publishers = {
  async facebook(p, images, video) {
    const pg = await page();
    if (video) return (await api('POST', `${pg.id}/videos`, { file_url: video, description: captionFor(p, 'facebook') })).id;
    if (images.length === 1) {
      const r = await api('POST', `${pg.id}/photos`, { url: images[0], message: captionFor(p, 'facebook') });
      return r.post_id || r.id;
    }
    const ids = [];
    for (const url of images) ids.push((await api('POST', `${pg.id}/photos`, { url, published: 'false' })).id);
    const params = { message: captionFor(p, 'facebook') };
    ids.forEach((id, i) => { params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
    return (await api('POST', `${pg.id}/feed`, params)).id;
  },
  async instagram(p, images, video) {
    const ig = await igAccount();
    let creation;
    if (video) {
      creation = (await api('POST', `${ig.id}/media`, { media_type: 'REELS', video_url: video, cover_url: images[0], caption: captionFor(p, 'instagram'), share_to_feed: 'true' })).id;
      await waitReady(creation, 100);
      return (await api('POST', `${ig.id}/media_publish`, { creation_id: creation })).id;
    }
    if (images.length === 1) {
      creation = (await api('POST', `${ig.id}/media`, { image_url: images[0], caption: captionFor(p, 'instagram') })).id;
    } else {
      const kids = [];
      for (const url of images) kids.push((await api('POST', `${ig.id}/media`, { image_url: url, is_carousel_item: 'true' })).id);
      for (const k of kids) await waitReady(k);
      creation = (await api('POST', `${ig.id}/media`, { media_type: 'CAROUSEL', children: kids.join(','), caption: captionFor(p, 'instagram') })).id;
    }
    await waitReady(creation);
    return (await api('POST', `${ig.id}/media_publish`, { creation_id: creation })).id;
  },
};

async function check() {
  if (!token) throw new Error('META_PAGE_TOKEN is not set.');
  const pg = await page();
  const ig = pg.instagram_business_account;
  const dbg = await api('GET', 'debug_token', { input_token: token }).catch(() => null);
  const exp = dbg?.data?.expires_at;
  console.log(`Key OK for Facebook Page "${pg.name}" (${pg.id}). Instagram: ${ig ? '@' + ig.username : 'NOT LINKED'}. Expires: ${exp ? new Date(exp * 1000).toISOString().slice(0, 10) : 'never'}`);
  if (dbg?.data?.scopes) console.log('Permissions:', dbg.data.scopes.join(', '));
  if (!ig) process.exit(1);
}

async function main() {
  if (flag('--check')) return check();
  const now = ukNow();
  const date = dateArg || now.date;
  if (!dateArg && !flag('--now') && now.hour < POST_HOUR) { console.log(`UK time is ${now.hour}:xx, before ${POST_HOUR}:00. Nothing to do yet.`); return; }

  const posts = readdirSync(root + 'posts').filter((f) => /^\d{4}-\d{2}-\d{2}.*\.json$/.test(f))
    .flatMap((f) => JSON.parse(readFileSync(root + 'posts/' + f, 'utf8')).posts.map((p) => ({ ...p, file: f })))
    .filter((p) => p.date === date);
  const post = posts.find((p) => p.status === 'approved');
  if (!post) { console.log(`No approved post for ${date}.` + (posts.length ? ` Found: ${posts.map((p) => `${p.file} (${p.status})`).join(', ')}` : '')); return; }

  const logFile = root + 'posted.json';
  const log = existsSync(logFile) ? JSON.parse(readFileSync(logFile, 'utf8')) : {};
  const done = log[date] || {};
  const platforms = (post.platforms || ['facebook', 'instagram']).filter((pl) => !done[pl]);
  if (!platforms.length) { console.log(`${date} already posted everywhere.`); return; }

  const images = post.slides.map((_, i) => `${IMG_BASE}/${date}-${i + 1}.jpg`);
  const video = post.format === 'reel' ? `${SITE}/v/${date}.mp4` : null;
  const problems = [];
  for (const url of video ? [video, images[0]] : images) {
    const h = await fetch(url, { method: 'HEAD' });
    if (!h.ok || !/(jpeg|mp4)/.test(h.headers.get('content-type') || '')) problems.push(`${url} (HTTP ${h.status})`);
  }
  console.log(`Posting "${post.series}" for ${date} (${video ? 'Reel video' : images.length + ' image' + (images.length > 1 ? 's' : '')}) to: ${platforms.join(', ')}`);
  if (flag('--dry-run')) { console.log(problems.length ? 'Images NOT live: ' + problems.join(', ') : 'Images OK'); for (const pl of platforms) console.log(`\n[${pl}]\n${captionFor(post, pl)}`); return; }
  if (problems.length) throw new Error('Images not live yet: ' + problems.join(', '));
  if (!token) throw new Error('META_PAGE_TOKEN is not set.');

  const failures = [];
  for (const pl of platforms) {
    try {
      const id = await publishers[pl](post, images, video);
      done[pl] = id;
      log[date] = { ...done, series: post.series };
      writeFileSync(logFile, JSON.stringify(log, null, 2) + '\n');
      console.log(`✔ ${pl}: ${id}`);
    } catch (e) { failures.push(pl); console.error(`✘ ${pl}: ${e.message}`); }
  }
  if (failures.length) { console.error('\nSome platforms failed. Re-run the workflow to retry only those.'); process.exit(1); }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
