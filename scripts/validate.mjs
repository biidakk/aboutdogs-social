// Checks weekly batch files before they are rendered or posted.
//   node scripts/validate.mjs posts/2026-12-14.json [more...]   (no args = every batch)
// Fails (exit 1) on anything that would break posting or the house rules.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const TYPES = ['cover', 'list', 'tips', 'app', 'quote', 'end'];
const STATUS = ['draft', 'approved', 'skip', 'posted'];
const BANNED = /\b(delve|furry friend|unleash|elevate|game-changer|look no further|tag a friend|tag someone)\b/i;
const OK_DOMAINS = /^(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(aboutdogs\.co\.uk|calmshops\.co\.uk)\b/i;

const all = readdirSync(root + 'posts').filter((f) => /^\d{4}-\d{2}-\d{2}.*\.json$/.test(f));
const files = process.argv.slice(2).length ? process.argv.slice(2) : all.map((f) => root + 'posts/' + f);
const places = new Set((await (await fetch('https://app.aboutdogs.co.uk/data/places.json')).json()).places.map((p) => p.id));

const seen = new Map();
for (const f of all) for (const p of JSON.parse(readFileSync(root + 'posts/' + f, 'utf8')).posts) seen.set(p.caption.trim(), (seen.get(p.caption.trim()) || []).concat(`${f}:${p.date}`));

const errors = [];
for (const file of files) {
  const name = file.split(/[\\/]/).pop();
  let batch;
  try { batch = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { errors.push(`${name}: not valid JSON (${e.message})`); continue; }
  if (!Array.isArray(batch.posts) || !batch.posts.length) { errors.push(`${name}: no posts`); continue; }
  const dates = new Set();
  for (const p of batch.posts) {
    const at = `${name} ${p.date}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) errors.push(`${at}: bad date`);
    if (dates.has(p.date)) errors.push(`${at}: two posts on one day`); dates.add(p.date);
    if (!STATUS.includes(p.status)) errors.push(`${at}: status must be one of ${STATUS.join(', ')}`);
    if (!p.series) errors.push(`${at}: missing series`);
    if (p.format && p.format !== 'reel') errors.push(`${at}: format must be "reel" or left out`);
    if (p.format === 'reel' && (p.slides?.length < 3 || p.slides?.length > 7)) errors.push(`${at}: a reel needs 3 to 7 slides (about 3.1 seconds each)`);
    if (!p.caption || p.caption.length > 2200) errors.push(`${at}: caption missing or over 2,200 characters`);
    const tags = (p.caption.match(/#[\p{L}\p{N}_]+/gu) || []);
    if (tags.length > 5) errors.push(`${at}: ${tags.length} hashtags (Instagram allows 5)`);
    if (BANNED.test(p.caption)) errors.push(`${at}: banned phrase "${p.caption.match(BANNED)[0]}"`);
    for (const u of (p.caption + ' ' + (p.facebookCaption || '')).match(/(https?:\/\/\S+|www\.\S+|\b[a-z0-9-]+\.(?:co\.uk|com|org|net)\S*)/gi) || []) {
      if (!OK_DOMAINS.test(u)) errors.push(`${at}: link to another site (${u})`);
    }
    if ((seen.get(p.caption.trim()) || []).length > 1) errors.push(`${at}: caption repeats ${seen.get(p.caption.trim()).join(', ')}`);
    if (!Array.isArray(p.slides) || p.slides.length < 1 || p.slides.length > 10) errors.push(`${at}: needs 1 to 10 slides`);
    for (const [i, s] of (p.slides || []).entries()) {
      if (!TYPES.includes(s.type)) errors.push(`${at} slide ${i + 1}: unknown type "${s.type}"`);
      if (s.type === 'app' && !s.url && !places.has(s.place)) errors.push(`${at} slide ${i + 1}: place id "${s.place}" is not in the app`);
      if (s.type === 'app' && s.url && !/^https:\/\/app\.aboutdogs\.co\.uk\//.test(s.url)) errors.push(`${at} slide ${i + 1}: app slide url must be on app.aboutdogs.co.uk`);
      if (['cover', 'list', 'tips', 'app'].includes(s.type) && !s.title) errors.push(`${at} slide ${i + 1}: missing title`);
      if (p.format === 'reel' && ['list', 'tips'].includes(s.type) && (s.items || []).length > 3) errors.push(`${at} slide ${i + 1}: reels allow at most 3 items per slide (people see it for a few seconds)`);
      if (s.type === 'quote' && !s.text) errors.push(`${at} slide ${i + 1}: missing text`);
    }
    if (!p.alt) errors.push(`${at}: missing alt (a one-sentence description of the images)`);
  }
}
if (errors.length) { console.error(errors.map((e) => '✘ ' + e).join('\n')); process.exit(1); }
console.log(`✔ ${files.length} batch file(s) OK`);
