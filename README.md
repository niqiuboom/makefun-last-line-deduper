[![make.fun · u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)
[![make.fun · rank](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/niqiuboom/makefun-last-line-deduper/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)
[![make.fun · reward](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/niqiuboom/makefun-last-line-deduper/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)

Built for the [make.fun bounty](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133).

# Last-Line Deduper

## Problem

The input is UTF-8 text where every line ends with a single LF (including
the last line), with no empty lines and no CR. Output each distinct line
exactly once, keeping its **last** occurrence: lines are emitted in the
order of their last appearance, each as its original bytes plus LF.

Line comparison is byte-exact: case, trailing spaces/tabs, and different
Unicode compositions of the same character all make lines distinct. A BOM
is preserved, and U+2028 / U+2029 / U+0085 are not line terminators.

## Algorithm

Everything works on raw bytes — no string decoding, no per-line
allocation:

1. Read the whole input into one `Buffer`.
2. Scan backwards from the end of the file. While walking a line's bytes
   in reverse to find its start, feed them into an FNV-1a hash with a
   strong finalizer mix, so each byte is touched exactly once.
3. Look the line up in an open-addressing hash table that stores only
   `(offset, length, hash)` in typed arrays. A hash match is never
   trusted alone — candidate lines are compared byte by byte, so 32-bit
   hash collisions cannot merge distinct lines. The table grows (rehash)
   at 70% load.
4. A line is kept only if no later occurrence was seen. Kept lines are
   compacted in place in original order, coalescing consecutive kept
   lines into single `copyWithin` runs; if there are no duplicates the
   original buffer is written unchanged.

## Running

Node 22, built-in modules only:

```sh
node main.ts
```

With no arguments it reads the single `<id>.in` file in `/input` and
writes the answer to `/output/<id>.out`. For local testing, if `/input`
does not exist it reads the file named by the first argument and writes
to stdout:

```sh
node main.ts input.txt
```

## Example

Input:

```text
apple
banana
apple
cherry
banana
date
apple
```

Output:

```text
cherry
banana
date
apple
```
