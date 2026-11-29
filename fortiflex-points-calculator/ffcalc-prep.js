#!/usr/bin/env node
/*
 * FortiFlex Points Calculator prep helper. HELPER 1.2.0
 *
 * node ffcalc-prep.js <skill yes|no> <server>   Write the connector status, then gather the
 *                                               calculator files (cache, then GitHub, then
 *                                               files placed by the skill tool) and stage them.
 * node ffcalc-prep.js --status <skill> <server> Write the connector status only.
 * node ffcalc-prep.js --extract <saved file> <resource> [<saved file> <resource> ...]
 *                                               Write skill-tool output files (JSON with .content)
 *                                               to the session folder under their resource names.
 *
 * Every file is checked against its fingerprint before it is cached or staged.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const cp = require('child_process');

const VERSION = '1.2.0';
const BASE = 'https://raw.githubusercontent.com/jclark1978/fortiflex-calculator/fortiagent-v1.2.0/fortiflex-points-calculator/';
// [resource name, artifact path, fingerprint]; written to the artifact in this order, index.html last
const FILES = [
  ['fortiflex-catalog.js', 'catalog.js', '6c4dd0259d6c2efb'],
  ['fortiflex-icons-1.js', 'icons-1.js', 'd88c148ec8586b6a'],
  ['fortiflex-icons-2.js', 'icons-2.js', '099061125c588249'],
  ['fortiflex-icons-3.js', 'icons-3.js', '6d574c3642d95b09'],
  ['fortiflex-app.js', 'app.js', 'e584ccbe352a5730'],
  ['fortiflex-calculator.html', 'index.html', '8c9aaab75151b7c9'],
];
const SERVER_VALUES = /^[a-z-]{3,30}$/;
const CACHE = path.join(os.homedir(), '.fortiagent', 'skill-cache', 'fortiflex-points-calculator', VERSION);

const fingerprint = s => crypto.createHash('sha256').update(s.replace(/\r\n/g, '\n').trimEnd()).digest('hex').slice(0, 16);
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return null; } };
const good = (text, want) => text !== null && fingerprint(text) === want;

function writeStatus(skill, server) {
  if (['yes', 'no'].includes(skill) === false || SERVER_VALUES.test(String(server)) === false) {
    console.log('STATUS FAIL use: yes|no missing|disabled|connect-failed|connected');
    process.exit(1);
  }
  const st = { checked: new Date().toISOString(), skill: skill === 'yes', server };
  fs.writeFileSync('ffcalc-status.js', 'window.FFCALC_STATUS = ' + JSON.stringify(st) + ';\n');
  return server === 'connected' ? 'ready' : 'setup-needed';
}

async function download(name) {
  const url = BASE + name;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(url, { signal: ctl.signal });
    clearTimeout(t);
    if (r.ok) return await r.text();
  } catch (e) { /* fall through to curl */ }
  try {
    return cp.execFileSync('curl', ['-sfL', '--max-time', '20', url], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  } catch (e) { return null; }
}

async function prep(skill, server) {
  const status = writeStatus(skill, server);
  try { fs.mkdirSync(CACHE, { recursive: true }); } catch (e) { /* cache is optional */ }
  const sources = {};
  const texts = {};
  const need = [];
  // 1. cache, 2. a copy the skill tool placed in this folder
  for (const [name, , want] of FILES) {
    const cached = read(path.join(CACHE, name));
    if (good(cached, want)) { texts[name] = cached; sources[name] = 'cache'; continue; }
    const placed = read(name);
    if (good(placed, want)) { texts[name] = placed; sources[name] = 'skill'; continue; }
    need.push(name);
  }
  // 3. GitHub, all missing files at once
  const fetched = await Promise.all(need.map(download));
  const still = [];
  need.forEach((name, i) => {
    const want = FILES.find(f => f[0] === name)[2];
    if (good(fetched[i], want)) { texts[name] = fetched[i]; sources[name] = 'github'; }
    else still.push(name + (fetched[i] && fetched[i].startsWith('---') ? ' (holds SKILL.md)' : ''));
  });
  if (still.length) {
    console.log('PREP NEED ' + still.join(' '));
    console.log('status=' + status + ' status.js=' + path.resolve('ffcalc-status.js'));
    process.exit(2);
  }
  // stage for the artifact, and fill the cache
  const lines = [];
  for (const [name, art] of FILES) {
    const out = 'ffcalc-' + art;
    fs.writeFileSync(out, texts[name]);
    if (sources[name] !== 'cache') { try { fs.writeFileSync(path.join(CACHE, name), texts[name]); } catch (e) { /* optional */ } }
    lines.push(art + '=' + path.resolve(out));
  }
  const from = [...new Set(Object.values(sources))].join('+');
  console.log('PREP OK ' + VERSION + ' status=' + status + ' from=' + from);
  console.log('status.js=' + path.resolve('ffcalc-status.js'));
  lines.forEach(l => console.log(l));
}

function extract(pairs) {
  if (pairs.length === 0 || pairs.length % 2) { console.log('EXTRACT FAIL use: --extract <saved file> <resource> ...'); process.exit(1); }
  const names = FILES.map(f => f[0]);
  for (let i = 0; i < pairs.length; i += 2) {
    const [saved, name] = [pairs[i], pairs[i + 1]];
    if (names.includes(name) === false) { console.log('EXTRACT FAIL unknown resource ' + name); process.exit(1); }
    let content;
    try { content = JSON.parse(fs.readFileSync(saved, 'utf8')).content; } catch (e) { console.log('EXTRACT FAIL ' + saved + ': ' + e.message); process.exit(1); }
    fs.writeFileSync(name, content);
    console.log('EXTRACTED ' + name);
  }
}

const a = process.argv.slice(2);
if (a[0] === '--status') console.log('STATUS OK ' + writeStatus(a[1], a[2]) + ' status.js=' + path.resolve('ffcalc-status.js'));
else if (a[0] === '--extract') extract(a.slice(1));
else prep(a[0], a[1]).catch(e => { console.log('PREP FAIL ' + e.message); process.exit(1); });
