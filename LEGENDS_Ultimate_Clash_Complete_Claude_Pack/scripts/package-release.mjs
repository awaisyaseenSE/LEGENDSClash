#!/usr/bin/env node
// Package dist/crazygames into a flat ZIP (index.html at the archive root),
// verify its contents, and print a size report. No dependencies.
//   npm run build:crazygames && npm run package:crazygames
import { readdir, readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { deflateRawSync, inflateRawSync, gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'dist/crazygames');
const OUT_DIR = path.join(root, 'release');
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const OUT = path.join(OUT_DIR, `legends-clash-crazygames-basic-v${pkg.version}.zip`);
const FORBIDDEN = [/\.map$/i, /^references\//i, /^tests?\//i, /^src\//i, /node_modules/i, /\.env/i, /\.DS_Store$/i, /\.(psd|blend|fbx)$/i];
const LIMITS = { totalBytes: 50 * 1024 * 1024, mobileBytes: 20 * 1024 * 1024, files: 1500 };

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function walk(dir, base = dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p, base)));
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out.sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b)));
}

function dosTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  const { time, date } = dosTime(new Date());
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const comp = deflateRawSync(data, { level: 9 });
    const useStore = comp.length >= data.length;
    const body = useStore ? data : comp;
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // UTF-8 names
    lh.writeUInt16LE(useStore ? 0 : 8, 8);
    lh.writeUInt16LE(time, 10);
    lh.writeUInt16LE(date, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(body.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    locals.push(lh, nameBuf, body);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(useStore ? 0 : 8, 10);
    ch.writeUInt16LE(time, 12);
    ch.writeUInt16LE(date, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(body.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE((0o100644 * 0x10000) >>> 0, 38); // regular file, rw-r--r--
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);
    offset += 30 + nameBuf.length + body.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

/** Read back the archive and verify every entry decompresses with a matching CRC. */
function verifyZip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const names = [];
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28);
    const elen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const lho = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8');
    const lnlen = buf.readUInt16LE(lho + 26);
    const lelen = buf.readUInt16LE(lho + 28);
    const body = buf.subarray(lho + 30 + lnlen + lelen, lho + 30 + lnlen + lelen + csize);
    const data = method === 8 ? inflateRawSync(body) : body;
    if (crc32(data) !== crc) throw new Error(`CRC mismatch: ${name}`);
    names.push(name);
    p += 46 + nlen + elen + clen;
  }
  return names;
}

if (!existsSync(path.join(SRC, 'index.html'))) {
  console.error('dist/crazygames/index.html missing — run "npm run build:crazygames" first.');
  process.exit(1);
}
const files = await walk(SRC);
const bad = files.filter((f) => FORBIDDEN.some((r) => r.test(f)));
if (bad.length) {
  console.error('Refusing to package forbidden files:', bad);
  process.exit(1);
}
const entries = [];
let total = 0;
let gz = 0;
for (const f of files) {
  const data = await readFile(path.join(SRC, f));
  total += data.length;
  gz += gzipSync(data, { level: 9 }).length;
  entries.push({ name: f, data });
}
const html = entries.find((e) => e.name === 'index.html').data.toString('utf8');
const externalRefs = [...html.matchAll(/(?:src|href)=["'](https?:)?\/\/[^"']+/g)].map((m) => m[0]);
if (externalRefs.length) {
  console.error('index.html references external URLs:', externalRefs);
  process.exit(1);
}
if (/(?:src|href)=["']\//.test(html)) {
  console.error('index.html uses absolute paths; CrazyGames requires relative paths.');
  process.exit(1);
}
const zip = buildZip(entries);
await mkdir(OUT_DIR, { recursive: true });
await writeFile(OUT, zip);
const names = verifyZip(zip);
const ok = names[0] === 'index.html' && names.length === files.length && !names.some((n) => n.includes('/') && n.startsWith('dist'));
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const report = {
  archive: path.relative(root, OUT),
  archiveBytes: zip.length,
  files: names.length,
  uncompressedBytes: total,
  gzipTransferEstimateBytes: gz,
  indexAtRoot: names.includes('index.html') && !names.some((n) => n.endsWith('/index.html')),
  entries: names,
  limits: LIMITS,
  withinLimits: total <= LIMITS.mobileBytes && names.length <= LIMITS.files,
};
await writeFile(path.join(OUT_DIR, 'crazygames-package-report.json'), JSON.stringify(report, null, 2));
console.log(`Archive: ${report.archive} (${kb(zip.length)})`);
console.log(`Files: ${names.length} | uncompressed ${kb(total)} | gzip estimate ${kb(gz)}`);
console.log(`index.html at root: ${report.indexAtRoot} | CRC verified: ${ok}`);
console.log(`Within CrazyGames limits (<=20 MB mobile, <=1500 files): ${report.withinLimits}`);
for (const n of names) console.log('  ' + n);
process.exit(ok && report.indexAtRoot && report.withinLimits ? 0 : 1);
