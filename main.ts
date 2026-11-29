import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

// Fastest Top-10 Word Counter.
// Reads the single /input/<id>.in, writes top 10 (word count) to /output/<id>.out.
// Words: maximal runs of ASCII letters; case-insensitive; ties by word ascending.
// Single pass over the file bytes; open-addressing table keyed by a rolling
// FNV-1a hash of the lower-cased bytes, so a repeated word costs no string
// allocation at all — only its first occurrence builds a string.

const files = readdirSync('/input');
let inName = '';
for (let i = 0; i < files.length; i++) {
  if (files[i].endsWith('.in')) { inName = files[i]; break; }
}
if (inName === '') process.exit(0);
const id = inName.slice(0, -3);
const buf = readFileSync('/input/' + inName);
const n = buf.length;

// --- counting table (open addressing, linear probing) ---
let cap = 65536;
let mask = cap - 1;
let hashes = new Uint32Array(cap);
let lens = new Int32Array(cap);
let counts = new Int32Array(cap);
let words = new Array(cap);
let wbytes = new Array(cap);
let distinct = 0;
const used = [];

function bytesEqual(idx, s, len) {
  const wb = wbytes[idx];
  for (let j = 0; j < len; j++) {
    if (wb[j] !== (buf[s + j] | 32)) return false;
  }
  return true;
}

function grow() {
  const ncap = cap * 2;
  const nmask = ncap - 1;
  const nh = new Uint32Array(ncap);
  const nl = new Int32Array(ncap);
  const nc = new Int32Array(ncap);
  const nw = new Array(ncap);
  const nb = new Array(ncap);
  const nu = [];
  for (let i = 0; i < cap; i++) {
    if (words[i] !== undefined) {
      let idx = hashes[i] & nmask;
      while (nw[idx] !== undefined) idx = (idx + 1) & nmask;
      nh[idx] = hashes[i];
      nl[idx] = lens[i];
      nc[idx] = counts[i];
      nw[idx] = words[i];
      nb[idx] = wbytes[i];
      nu.push(idx);
    }
  }
  used.length = 0;
  for (let k = 0; k < nu.length; k++) used.push(nu[k]);
  cap = ncap;
  mask = nmask;
  hashes = nh;
  lens = nl;
  counts = nc;
  words = nw;
  wbytes = nb;
}

function addWord(s, e, hash) {
  const len = e - s;
  let idx = hash & mask;
  while (true) {
    if (words[idx] === undefined) {
      const w = buf.toString('latin1', s, e).toLowerCase();
      words[idx] = w;
      wbytes[idx] = Buffer.from(w, 'latin1');
      hashes[idx] = hash;
      lens[idx] = len;
      counts[idx] = 1;
      distinct++;
      used.push(idx);
      if (distinct * 2 > cap) grow();
      return;
    }
    if (hashes[idx] === hash && lens[idx] === len && bytesEqual(idx, s, len)) {
      counts[idx]++;
      return;
    }
    idx = (idx + 1) & mask;
  }
}

// --- single scan pass ---
let start = -1;
let h = 0;
for (let i = 0; i < n; i++) {
  const c = buf[i];
  if ((((c | 32) - 97) >>> 0) < 26) {
    if (start < 0) { start = i; h = 2166136261; }
    h = ((h ^ (c | 32)) * 16777619) >>> 0;
  } else if (start >= 0) {
    addWord(start, i, h);
    start = -1;
  }
}
if (start >= 0) addWord(start, n, h);

// --- top 10: linear scan keeping a sorted 10-slot array ---
// top holds table indices, sorted best-first by (count desc, word asc).
const top = [];
for (let u = 0; u < used.length; u++) {
  const i = used[u];
  const c = counts[i];
  const w = words[i];
  if (top.length < 10) {
    let p = top.length;
    while (p > 0) {
      const j = top[p - 1];
      if (counts[j] > c || (counts[j] === c && words[j] < w)) break;
      p--;
    }
    top.splice(p, 0, i);
  } else {
    const worst = top[9];
    if (c < counts[worst] || (c === counts[worst] && w >= words[worst])) continue;
    let p = 9;
    while (p > 0) {
      const j = top[p - 1];
      if (counts[j] > c || (counts[j] === c && words[j] < w)) break;
      p--;
    }
    top.splice(p, 0, i);
    top.length = 10;
  }
}

let out = '';
for (let i = 0; i < top.length; i++) {
  out += words[top[i]] + ' ' + counts[top[i]] + '\n';
}
mkdirSync('/output', { recursive: true });
writeFileSync('/output/' + id + '.out', out);
