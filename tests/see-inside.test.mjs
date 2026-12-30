/* see-inside.mjs against pictures that this test makes itself: honest ones, and ones that lie. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync, deflateSync, crc32 } from 'node:zlib'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { look, openFile, plain, kindOf, SeeFault, LIMITS, BLIND } from '../site/v0.1.0/see-inside.mjs'

const u8 = x => typeof x === 'string' ? new TextEncoder().encode(x) : x, cat = (...x) => Buffer.concat(x.map(p => Buffer.from(u8(p)))), blob = (...x) => new Blob([cat(...x)]), fails = (p, code) => assert.rejects(p, e => e instanceof SeeFault && e.code === code)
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

test('a picture with nothing in it: nothing is found, and its size and hash are right', async () => {
    for (const [kind, p, w, h] of [['png', png(), 2, 3], ['jpeg', jpeg(), 7, 5], ['webp', webp(), 7, 5]]) { const s = await look(blob(p)); assert.deepEqual([s.kind, s.width, s.height, s.looked, s.end, s.after, s.notes, s.zip, s.size], [kind, w, h, 'all', p.length, null, [], null, p.length], kind); assert.equal(s.sha256, createHash('sha256').update(p).digest('hex')) }
})
test('a ZIP behind each kind, with places counted from the ZIP or from the file: the list, and each file as it was', async () => {
    for (const [name, p] of [['png', png()], ['jpeg', jpeg()], ['webp', webp()]]) for (const off of [0, p.length]) {
        const files = [{ name: 'read me.md', data: '# Olá\nline' }, { name: 'a/', how: 0 }, { name: 'a/b.txt', data: 'stored', how: 0 }, { name: 'c.bin', data: Uint8Array.of(0, 1, 2) }, { name: 'empty.txt', data: '', how: 0 }], b = blob(p, zip(files, { off, note: 'a comment' })), s = await look(b)
        assert.deepEqual([s.after.from, s.after.kind, s.zip.place, s.zip.from, s.zip.size, s.zip.folders, s.zip.whole, s.zip.more], [p.length, 'zip', 'after', p.length, b.size - p.length, 1, true, 0], `${name} ${off}`); assert.deepEqual(s.zip.files.map(f => [f.name, f.size, f.stuck]), [['read me.md', 11, ''], ['a/b.txt', 6, ''], ['c.bin', 3, ''], ['empty.txt', 0, '']])
        const got = []; for (const f of s.zip.files) { const o = await openFile(b, f); got.push([o.text, o.honest, o.cut, o.kind]) } assert.deepEqual(got, [['# Olá\nline', true, false, 'text'], ['stored', true, false, 'text'], [null, true, false, 'unknown'], ['', true, false, 'text']])
    }
})
test('a ZIP in a part of the PNG, before its end; a ZIP far from the end; a ZIP alone; a ZIP in a ZIP is the outer one', async () => {
    const z = zip([{ name: 'x.txt', data: 'x' }]); let s = await look(blob(png(chunk('ziPp', z)))); assert.deepEqual([s.zip.place, s.after, s.zip.files.length, s.notes[0].kind, s.notes[0].name], ['inside', null, 1, 'part', 'ziPp'])
    s = await look(blob(png(), z, Buffer.alloc(200000, 1))); assert.equal(s.zip.place, 'after'); assert.equal((await openFile(blob(png(), z, Buffer.alloc(200000, 1)), s.zip.files[0])).text, 'x'); s = await look(blob(z)); assert.deepEqual([s.kind, s.looked, s.zip.place, s.after], ['zip', 'zip', 'whole', null])
    s = await look(blob(png(), z, Buffer.concat(Array(500).fill(cat('PK\x05\x06', Buffer.alloc(18, 9)))))); assert.equal(s.zip.files.length, 1, 'false ends of a ZIP do not hide the true one')
    s = await look(blob(png(), zip([{ name: 'in.zip', data: z, how: 0 }]))); assert.deepEqual(s.zip.files.map(f => f.name), ['in.zip'])
})
test('more than one ZIP: the last with files is shown, and the others are counted; a ZIP that is a file of it is no other', async () => {
    const real = zip([{ name: 'real.txt', data: 'r' }]), decoy = zip([{ name: 'decoy.txt', data: 'd' }]), empty = zip([]), names = s => s.zip.files.map(f => f.name), z64 = cat('PK\x06\x07', Buffer.alloc(16), 'PK\x05\x06', Buffer.alloc(4), Buffer.alloc(12, 255), '\0\0')
    let s = await look(blob(png(), real, decoy)); assert.deepEqual([names(s), s.zip.others], [['decoy.txt'], 1]); s = await look(blob(png(chunk('ziPp', real)), decoy)); assert.deepEqual([names(s), s.zip.others], [['decoy.txt'], 1]); assert.equal((await look(blob(png(), real))).zip.others, 0)
    s = await look(blob(png(), real, empty)); assert.deepEqual([names(s), s.zip.others], [['real.txt'], 0], 'an empty one hides nothing'); s = await look(blob(png(), empty)); assert.deepEqual([names(s), s.zip.from, s.zip.place], [[], png().length, 'after']); s = await look(blob(png(), real, z64)); assert.deepEqual([names(s), s.zip.others, s.zip.state], [['real.txt'], 1, 'read']); s = await look(blob(png(), z64)); assert.deepEqual([s.zip.state, s.zip.others], ['zip64', 0])
    const inner = [{ name: 'a.zip', data: real, how: 0 }, { name: 'b.zip', data: decoy, how: 0 }, { name: 'c' }]; s = await look(blob(png(), zip(inner))); assert.deepEqual([names(s), s.zip.others], [['a.zip', 'b.zip', 'c'], 0]); s = await look(blob(png(), real, zip(inner))); assert.equal(s.zip.others, 1)
    const p = cat(png(), real), over = zip([{ name: 'x', data: '', how: 0 }], { off: p.length }); s = await look(blob(p, over.subarray(0, 31), decoy, over.subarray(31))); assert.equal(s.zip.others, 2, 'moved places do not hide one'); s = await look(blob(png(), ...Array(300).fill(real))); assert.equal(s.zip.others, 100)
})
test('the notes of a PNG: plain, packed, in another language, and the parts that are not text or not known', async () => {
    const s = await look(blob(png(chunk('tEXt', 'Comment\0caf\u00e9'), chunk('tEXt', Buffer.from('Old\0caf\xe9', 'latin1')), chunk('zTXt', cat('Z\0\0', deflateSync('packed'))), chunk('iTXt', cat('I\0\x01\0pt\0t\0', deflateSync('São'))), chunk('iTXt', 'XML:com.adobe.xmp\0\0\0\0\0<x/>'), chunk('eXIf', 'II*\0'), chunk('caBX', 'j'), chunk('tIME', Uint8Array.of(7, 234, 12, 30, 1, 2, 3)), chunk('heLo', 'who is here'), chunk('zTXt', 'bad\0\0nonsense'))))
    assert.deepEqual(s.notes.map(n => [n.kind, n.where, n.name, n.text]), [['text', 'tEXt', 'Comment', 'café'], ['text', 'tEXt', 'Old', 'café'], ['text', 'zTXt', 'Z', 'packed'], ['text', 'iTXt', 'I', 'São'], ['xmp', 'iTXt', 'XML:com.adobe.xmp', '<x/>'], ['exif', 'eXIf', '', null], ['origin', 'caBX', '', null], ['time', 'tIME', '', '2026-12-30 01:02:03'], ['part', '', 'heLo', 'who is here'], ['text', 'zTXt', 'bad', null]])
})
test('the notes of a JPEG and of a WebP; and a second picture behind a JPEG, as phones write it', async () => {
    let s = await look(blob(jpeg(seg(0xe1, 'Exif\0\0II*\0'), seg(0xe1, 'http://ns.adobe.com/xap/1.0/\0<x/>'), seg(0xed, 'Photoshop 3.0\0'), seg(0xeb, 'JP\0\0'), seg(0xfe, 'hello'), seg(0xe2, 'ICC_PROFILE\0'), seg(0xe9, 'my own part')), jpeg())); assert.deepEqual(s.notes.map(n => [n.kind, n.where || n.name, n.text]), [['exif', 'APP1', null], ['xmp', 'APP1', '<x/>'], ['iptc', 'APP13', null], ['origin', 'APP11', null], ['text', 'COM', 'hello'], ['part', 'APP9', 'my own part']]); assert.equal(s.after.kind, 'jpeg')
    s = await look(blob(webp(riff('EXIF', 'II*\0'), riff('XMP ', '<x/>'), riff('oddy', 'abc')), 'the rest')); assert.deepEqual(s.notes.map(n => [n.kind, n.text]), [['exif', null], ['xmp', '<x/>'], ['part', 'abc']]); assert.deepEqual([s.after.kind, s.after.text], ['text', 'the rest'])
})
test('bytes after the end: text is shown, zeros are empty, and a picture that is cut says so', async () => {
    let s = await look(blob(png(), 'psst: \u202eabc')); assert.deepEqual([s.after.kind, s.after.text, s.after.hidden, s.zip], ['text', 'psst: \ufffdabc', 1, null]); s = await look(blob(png(), Buffer.alloc(100))); assert.equal(s.after.kind, 'empty')
    for (const p of [png(), jpeg(), webp()]) { s = await look(blob(p.subarray(0, p.length - 3))); assert.deepEqual([s.looked, s.end, s.after], ['all', null, null]) }
})
test('signs that nobody sees, or that turn a text round, become a mark; letters of every language stay', async () => {
    const b = blob(png(), zip([{ name: 'photo\u202egpj.exe\u200b', data: 'do\u{e0061}\u{e0062} it\u0007' }])), s = await look(b), f = s.zip.files[0]; assert.deepEqual([f.name, f.hidden], ['photo\ufffdgpj.exe\ufffd', 2]); const o = await openFile(b, f); assert.deepEqual([o.text, o.hidden], ['do\ufffd\ufffd it\ufffd', 3])
    for (const t of ['São João 🐦 👩‍👧 ❤️', 'مرحبا שלום 你好 नमस्ते', 'a\tb\nc']) assert.deepEqual(plain(t), { text: t, hidden: 0, joiners: plain(t).joiners }); assert.deepEqual(['👩‍👧 ❤️‍🔥', 'می‌خواهم', 'x' + '\u200c\u200d'.repeat(8) + 'y'].map(t => plain(t).joiners), [2, 1, 16]); assert.deepEqual(plain('a\u2800\u034f'), { text: 'a\ufffd\ufffd', hidden: 2, joiners: 0 }); assert.equal([...(await look(blob(zip([{ name: 'n'.repeat(5000) }])))).zip.files[0].name].length, LIMITS.name)
})
test('a ZIP that lies: about sizes, the check, the name, the place and the number of files', async () => {
    const one = async f => { const b = blob(png(), zip([f])), s = await look(b); return openFile(b, s.zip.files[0]) }
    assert.equal((await one({ name: 'a', data: 'long text', size: 2 })).honest, false); assert.equal((await one({ name: 'a', data: 'x', size: 4e9 })).honest, false); assert.equal((await one({ name: 'a', data: 'x', crc: 5 })).honest, false)
    for (const inner of ['b.exe', 'a.txt.exe']) await fails(one({ name: 'a.txt', inner, data: 'x' }), 'names'); await fails(one({ name: 'a', data: 'x', at: 4e9 }), 'damaged'); await fails(one({ name: 'a', data: 'x', flags: 1 }), 'password'); await fails(one({ name: 'a', data: 'x', how: 12 }), 'method')
    const s = await look(blob(png(), zip([{ name: 'a' }], { count: 9000 }))); assert.deepEqual([s.zip.files.length, s.zip.whole], [1, false]); await fails(openFile(blob(png()), { entry: 3 }), 'damaged')
})
test('a small ZIP that becomes huge stops at the limit, and so does a note; and many files are counted and not listed', async () => {
    const big = Buffer.alloc(200 * 1024 * 1024), b = blob(png(chunk('zTXt', cat('z\0\0', deflateSync(Buffer.alloc(50 * 1024 * 1024, 65))))), zip([{ name: 'bomb.txt', data: big, size: 10 }])), t = Date.now(), before = process.memoryUsage().rss, s = await look(b), o = await openFile(b, s.zip.files[0])
    assert.deepEqual([o.size, o.cut, o.honest], [LIMITS.open, true, null]); assert.deepEqual([s.notes[0].text.length, s.notes[0].cut], [LIMITS.text, true]); assert.ok(Date.now() - t < 3000); assert.ok(process.memoryUsage().rss - before < 150e6)
    const m = await look(blob(png(), zip(Array.from({ length: 60000 }, (_, i) => ({ name: `f${i}`, how: 0 }))))); assert.deepEqual([m.zip.files.length, m.zip.more, m.zip.whole], [LIMITS.files, 60000 - LIMITS.files, true])
})
test('files made to be slow: millions of tiny parts, or of false ends of a ZIP, take seconds at the most', async () => {
    const tiny = chunk('heLo'), many = Buffer.alloc(tiny.length * 4e6, tiny), ends = Buffer.alloc(22 * 2e6, cat('PK\x05\x06', Buffer.alloc(18))); for (const p of [cat(SIG, many), cat(png(), ends), cat(Uint8Array.of(255, 216), Buffer.alloc(48e6, seg(0xfe, 'x')))]) { const t = Date.now(); await look(blob(p)); assert.ok(Date.now() - t < 6000, `${Date.now() - t} ms`) }
})
test('too large is refused before it is read; what is no picture is only looked at for a ZIP', async () => {
    await fails(look({ size: LIMITS.file + 1, arrayBuffer() { assert.fail('read') } }), 'large'); await fails(look({ size: 1, arrayBuffer: async () => { throw new Error('gone') } }), 'read'); for (const x of ['', 'a', 'hello', 'GIF89a']) { const s = await look(blob(x)); assert.deepEqual([s.looked, s.zip, s.end], ['zip', null, null]) }
    assert.deepEqual([['%PDF-1'], ['MZ'], ['Rar!'], ['\0\0\0\x18ftypheic'], ['\0\0\0\x18ftypisom']].map(([x]) => kindOf(u8(x))), ['pdf', 'program', 'rar', 'heic', 'mp4']); assert.ok(BLIND.length)
})
test('any file, cut and changed anywhere: an answer or a SeeFault, never another error', async () => {
    let r = 7; const rnd = n => (r = r * 1103515245 + 12345 & 0x7fffffff) % n, z = zip([{ name: 'a.txt', data: 'hello hello' }, { name: 'b', data: 'x', how: 0 }])
    for (const p of [cat(png(chunk('iTXt', 'k\0\0\0\0\0v'), chunk('zTXt', cat('z\0\0', deflateSync('abc')))), z), cat(jpeg(seg(0xfe, 'hi')), z), cat(webp(riff('XMP ', 'x')), z)]) for (let i = 0; i < 700; i++) {
        const b = Buffer.from(p.subarray(0, i % 2 ? p.length : rnd(p.length))); for (let k = 0; k < 1 + rnd(4); k++) if (b.length) b[rnd(b.length)] = rnd(256)
        const s = await look(new Blob([b])); for (const f of s.zip?.files ?? []) try { await openFile(new Blob([b]), f) } catch (e) { assert.ok(e instanceof SeeFault, e.stack) }
    }
})
test('the module touches no page, no storage, no log and no address; and files.json is true', () => {
    const at = new URL('../site/v0.1.0/', import.meta.url), code = readFileSync(new URL('see-inside.mjs', at), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/\s\/\/ .*$/gm, ''); assert.doesNotMatch(code, /\b(document|window|localStorage|sessionStorage|indexedDB|console|postMessage|fetch|eval|import|innerHTML)\b/); assert.deepEqual(code.match(/https?:[^'"\s]+/g), ['http://ns.adobe.com/xap/1.0/'])
    const { sha256 } = JSON.parse(readFileSync(new URL('files.json', at))); assert.deepEqual(Object.keys(sha256).sort(), readdirSync(at).filter(f => f !== 'files.json').sort()); for (const [f, h] of Object.entries(sha256)) assert.equal(createHash('sha256').update(readFileSync(new URL(f, at))).digest('hex'), h, f)
})
