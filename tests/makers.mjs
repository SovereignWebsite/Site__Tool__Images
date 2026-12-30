/* makers.mjs: pictures and ZIPs that the tests make themselves, honest ones and ones that lie. */
import { deflateRawSync, deflateSync, crc32 } from 'node:zlib'
const u8 = x => typeof x === 'string' ? new TextEncoder().encode(x) : x, cat = (...x) => Buffer.concat(x.map(p => Buffer.from(u8(p)))), blob = (...x) => new Blob([cat(...x)])
const chunk = (type, data = '') => { const d = Buffer.from(u8(data)), h = Buffer.alloc(8), c = Buffer.alloc(4); h.writeUInt32BE(d.length); h.write(type, 4, 'latin1'); c.writeUInt32BE(crc32(cat(h.subarray(4), d))); return cat(h, d, c) }
const SIG = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), HEAD = Buffer.from([0, 0, 0, 2, 0, 0, 0, 3, 8, 0, 0, 0, 0]), png = (...notes) => cat(SIG, chunk('IHDR', HEAD), ...notes, chunk('IDAT', deflateSync(Buffer.alloc(9))), chunk('IEND'))
/** A ZIP. Each file: { name, data, how, flags, size, crc, inner, at }: what is given in place of the truth is a lie. off: added to each place; count: another number of files; note: a comment. */
function zip(files, { off = 0, count = files.length, note = '' } = {}) {
    const parts = [], list = []; let at = 0
    for (const f of files) {
        const data = Buffer.from(u8(f.data ?? '')), how = f.how ?? 8, packed = how === 8 ? deflateRawSync(data) : data, name = Buffer.from(u8(f.name)), inner = Buffer.from(u8(f.inner ?? f.name)), crc = f.crc ?? crc32(data), size = f.size ?? data.length, h = Buffer.alloc(30), c = Buffer.alloc(46)
        h.writeUInt32LE(0x04034b50); h.writeUInt16LE(how, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(packed.length, 18); h.writeUInt32LE(size, 22); h.writeUInt16LE(inner.length, 26)
        c.writeUInt32LE(0x02014b50); c.writeUInt16LE(f.flags ?? 0, 8); c.writeUInt16LE(how, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(packed.length, 20); c.writeUInt32LE(size, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(f.at ?? at + off, 42); parts.push(h, inner, packed); list.push(c, name); at += 30 + inner.length + packed.length
    }
    const e = Buffer.alloc(22), l = Buffer.concat(list); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(count, 8); e.writeUInt16LE(count, 10); e.writeUInt32LE(l.length, 12); e.writeUInt32LE(at + off, 16); e.writeUInt16LE(note.length, 20); return cat(Buffer.concat(parts), l, e, note)
}
const seg = (m, data) => { const d = Buffer.from(u8(data)); return cat(Uint8Array.of(255, m, d.length + 2 >> 8, d.length + 2 & 255), d) }, SCAN = cat(seg(0xda, Uint8Array.of(1, 1, 0, 0, 63, 0)), Uint8Array.of(1, 2, 255, 0, 3, 255, 208, 4)), jpeg = (...segs) => cat(Uint8Array.of(255, 216), seg(0xe0, 'JFIF\0\x01\x01\0\0\x01\0\x01\0\0'), ...segs, seg(0xc0, Uint8Array.of(8, 0, 5, 0, 7, 1, 1, 17, 0)), SCAN, Uint8Array.of(255, 217))
const riff = (type, data) => { const d = Buffer.from(u8(data)), h = Buffer.alloc(8); h.write(type, 0, 'latin1'); h.writeUInt32LE(d.length, 4); return cat(h, d, d.length & 1 ? '\0' : '') }, webp = (...c) => { const body = cat('WEBP', riff('VP8L', Uint8Array.of(47, 6, 0, 1, 0, 9)), ...c), h = Buffer.alloc(8); h.write('RIFF'); h.writeUInt32LE(body.length, 4); return cat(h, body) }
export { u8, cat, blob, chunk, png, SIG, zip, seg, jpeg, riff, webp }
