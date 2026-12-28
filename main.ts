// Last-Line Deduper: keep each distinct line once, at its last occurrence.
// Byte-exact comparison; no string decoding anywhere.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

function solve(buf: Buffer): Buffer {
  const size = buf.length;
  if (size === 0) return buf;

  // Open-addressing hash table of lines already seen (scanning backwards,
  // "seen" means a later occurrence exists, so the current one is dropped).
  // Entries store offset+1 (0 = empty), length, and hash. A hash match is
  // never trusted on its own: candidate lines are compared byte by byte,
  // so 32-bit hash collisions cannot merge distinct lines.
  // Size the table from an estimated line count (sample the first 64 KiB)
  // so the common case never pays for a mid-scan rehash; growth below is
  // still there if the estimate is far off.
  const sampleEnd = Math.min(size, 65536);
  let sampleLines = 0;
  for (let i = 0; i < sampleEnd; i++) if (buf[i] === 0x0a) sampleLines++;
  const estLines = sampleLines > 0 ? (size * sampleLines) / sampleEnd : 1;
  let cap = 1024;
  while (cap < estLines * 1.43 && cap < 2097152) cap <<= 1;
  let mask = cap - 1;
  let offs = new Uint32Array(cap);
  let lens = new Int32Array(cap);
  let hashes = new Uint32Array(cap);
  let used = 0;

  const keptStarts: number[] = [];
  const keptLens: number[] = [];
  let keptBytes = 0;

  // Scan lines from the end of the file towards the start, hashing each
  // line's raw bytes on the same single pass (FNV-1a fed in reverse byte
  // order, then a strong finalizer mix; order does not matter as long as
  // it is deterministic, and equality is always confirmed byte by byte).
  // Every line is LF-terminated (including the last), so a line occupies
  // [start, end - 1) with buf[end - 1] === 0x0a.
  let end = size;
  while (end > 0) {
    let h = 0x811c9dc5;
    let j = end - 2;
    while (j >= 0 && buf[j] !== 0x0a) {
      h ^= buf[j];
      h = Math.imul(h, 0x01000193);
      j--;
    }
    const start = j + 1;
    const len = end - 1 - start;
    h ^= len;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    const hash = h >>> 0;

    let idx = hash & mask;
    let duplicate = false;
    for (;;) {
      const stored = offs[idx];
      if (stored === 0) break;
      if (hashes[idx] === hash && lens[idx] === len) {
        const other = stored - 1;
        let same = true;
        for (let i = 0; i < len; i++) {
          if (buf[other + i] !== buf[start + i]) {
            same = false;
            break;
          }
        }
        if (same) {
          duplicate = true;
          break;
        }
      }
      idx = (idx + 1) & mask;
    }

    if (!duplicate) {
      // Grow at 70% load to keep probe chains short.
      if ((used + 1) * 10 > cap * 7) {
        const oldOffs = offs;
        const oldLens = lens;
        const oldHashes = hashes;
        cap <<= 1;
        mask = cap - 1;
        offs = new Uint32Array(cap);
        lens = new Int32Array(cap);
        hashes = new Uint32Array(cap);
        for (let i = 0; i < oldOffs.length; i++) {
          if (oldOffs[i] === 0) continue;
          let j = oldHashes[i] & mask;
          while (offs[j] !== 0) j = (j + 1) & mask;
          offs[j] = oldOffs[i];
          lens[j] = oldLens[i];
          hashes[j] = oldHashes[i];
        }
        idx = hash & mask;
        while (offs[idx] !== 0) idx = (idx + 1) & mask;
      }
      offs[idx] = start + 1;
      lens[idx] = len;
      hashes[idx] = hash;
      used++;
      keptStarts.push(start);
      keptLens.push(len);
      keptBytes += len + 1;
    }

    end = start;
  }

  if (keptBytes === size) return buf; // no duplicates at all

  // Kept lines were collected last-to-first. Compact them in place in
  // original order: the write position never passes the source of the
  // run being copied (kept bytes before a line cannot exceed its start),
  // so forward copying cannot clobber lines not yet moved. Consecutive
  // kept lines are coalesced into one copyWithin run.
  let writePos = 0;
  let runStart = -1;
  let runEnd = -1;
  for (let k = keptStarts.length - 1; k >= 0; k--) {
    const s = keptStarts[k];
    const e = s + keptLens[k] + 1;
    if (s === runEnd) {
      runEnd = e;
      continue;
    }
    if (runStart >= 0) {
      if (writePos !== runStart) buf.copyWithin(writePos, runStart, runEnd);
      writePos += runEnd - runStart;
    }
    runStart = s;
    runEnd = e;
  }
  if (runStart >= 0) {
    if (writePos !== runStart) buf.copyWithin(writePos, runStart, runEnd);
    writePos += runEnd - runStart;
  }
  return buf.subarray(0, writePos);
}

if (existsSync("/input")) {
  const name = readdirSync("/input").find((n) => n.endsWith(".in")) as string;
  const id = name.slice(0, -3);
  const input = readFileSync(`/input/${name}`);
  writeFileSync(`/output/${id}.out`, solve(input));
} else if (process.argv[2]) {
  // Local-testing fallback: read argv[2], write to stdout.
  process.stdout.write(solve(readFileSync(process.argv[2])));
}
