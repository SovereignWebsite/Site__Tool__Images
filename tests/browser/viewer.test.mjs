/* viewer.test.mjs: the viewer in a real browser, with files that the test makes itself.
 *   [VERSION=v0.2.1] [LIVE=https://images.tool.sovereignweb.site] [AXE=<axe.min.js>] node --test tests/browser/viewer.test.mjs */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile, mkdtemp } from 'node:fs/promises'
import { deflateSync } from 'node:zlib'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { serve } from './serve.mjs'
import { cat, chunk, zip, jpeg, seg, webp } from '../makers.mjs'

const VERSION = process.env.VERSION ?? 'v0.2.1', ROOT = path.resolve(import.meta.dirname, '../../site'); let browser, server, base, dir
before(async () => {
    const { chromium } = await import('playwright').catch(() => import(path.join(execFileSync('npm', ['root', '-g']).toString().trim(), 'playwright/index.mjs')))
    if (process.env.LIVE) base = `${process.env.LIVE.replace(/\/$/, '')}/${VERSION}/`; else { server = await serve(ROOT); base = `http://localhost:${server.address().port}/${VERSION}/` }
    dir = await mkdtemp(path.join(tmpdir(), 'si-')); browser = await chromium.launch()
})
after(async () => { await browser.close(); server?.close() })
const real = (...notes) => { const w = 40, h = 30, head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 2], 8); return cat(Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', head), ...notes, chunk('IDAT', deflateSync(Buffer.alloc((w * 3 + 1) * h, 90))), chunk('IEND')) }
const visit = async (o = {}, at = '') => {
    const context = await browser.newContext({ acceptDownloads: true, ...o }), page = await context.newPage(), seen = { out: [], faults: [] }; await context.addInitScript(() => { window.breaks = []; document.addEventListener('securitypolicyviolation', e => breaks.push(`${e.violatedDirective} ${e.blockedURI}`)) })
    page.on('request', r => { if (!/^(blob|data):/.test(r.url())) seen.out.push(r.url()) }); page.on('pageerror', e => seen.faults.push(e.message)); page.on('console', m => m.type() === 'error' && seen.faults.push(m.text())); await page.goto(base + at); await page.waitForSelector('.si-start')
    return { context, page, seen, give: async (name, buffer) => { await page.setInputFiles('.si input[type=file]', { name, mimeType: 'application/octet-stream', buffer: Buffer.from(buffer) }); await page.waitForSelector('.si-panel') }, end: async () => { assert.deepEqual(await page.evaluate(() => breaks), []); assert.deepEqual(seen.faults, []); await context.close() } }
}
const text = (page, s = '.si-panel') => page.locator(s).innerText(), open = async (page, i) => { await page.click(`[data-i="${i}"]`); await page.waitForSelector('.si-reader') }

test('files behind a picture: the list, one after the other, back to the same row, and each saved as it was', async () => {
    const { page, give, seen, end } = await visit(), md = '# Head\n\n- one\n- **two**\n\n| a | b |\n|---|---|\n| 1 | 2 |', inner = real(), before = seen.out.length; await give('trip.png', cat(real(), zip([{ name: 'a/plan.md', data: md }, { name: 'pic.png', data: inner }, { name: 'x.bin', data: Uint8Array.of(0, 9, 0) }])))
    assert.match(await text(page), /^3\s+files stand behind this picture/); assert.equal(await page.evaluate(() => document.activeElement.textContent), 'files stand behind this picture'); await open(page, 0); await page.waitForSelector('.si-md'); assert.deepEqual(await page.evaluate(() => ['h3', 'li', 'strong', 'td'].map(t => document.querySelectorAll(`.si-md ${t}`).length)), [1, 2, 1, 2])
    await page.click('text=As it was written'); await page.waitForSelector('pre.si-text'); assert.equal(await page.textContent('pre.si-text'), md); await page.click('text=Next'); await page.waitForSelector('.si-picture'); assert.equal(await page.evaluate(async () => { const i = document.querySelector('.si-picture'); await i.decode(); return i.naturalWidth }), 40)
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('text=Save this file')]); assert.equal(d.suggestedFilename(), 'pic.png'); assert.deepEqual(await readFile(await d.path()), inner); await page.click('text=Next'); await page.waitForFunction(() => /No text, so it is not shown/.test(document.querySelector('.si-panel').innerText)); await page.click('text=All of it'); assert.equal(await page.evaluate(() => document.activeElement.dataset.i), '2')
    const [z] = await Promise.all([page.waitForEvent('download'), page.click('text=Save all of them')]), to = path.join(dir, 'all.zip'); await z.saveAs(to); assert.equal(z.suggestedFilename(), 'trip.zip'); assert.deepEqual(JSON.parse(execFileSync('python3', ['-I', '-c', 'import zipfile,sys,json;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(json.dumps(z.namelist()))', to]).toString()), ['a/plan.md', 'pic.png', 'x.bin']); assert.equal(seen.out.length, before, 'nothing is asked of any address'); await end()
})
test('each case has its own words', async () => {
    const { page, give, end } = await visit(), png = real(), z = zip([{ name: 'a.txt', data: 'x' }]), exif = seg(0xe1, 'Exif\0\0II*\0')
    for (const [name, file, ...want] of [['plain.png', png, /^0\s+things found/, /No files behind it/, /No notes/, /a virus/], ['cut.png', png.subarray(0, -9), /^\?\s+This picture is cut off/, /Not known/, /What we cannot say/], ['cut.jpg', cat(exif && jpeg(exif)).subarray(0, 60), /^\?\s+This picture is cut off/, /The note of a camera/], ['photo.jpg', jpeg(exif), /^1\s+thing is in this picture/, /The note of a camera/, /No files behind it/], ['a.zip', z, /^1\s+file is in this ZIP/, /only a ZIP was looked for/], ['a.gif', cat('GIF89a', Buffer.alloc(20)), /^0\s+files found in it/, /only a ZIP was looked for/, /a virus/],
        ['two.png', cat(png, z, z), /one more ZIP/], ['empty.png', cat(png, z, zip([])), /as empty/], ['less.png', cat(png, zip([{ name: 'a' }], { count: 7 })), /not as it says/], ['tail.webp', cat(webp(), 'hello there'), /11 bytes after the end/, /Text/], ['half.png', cat(png, z.subarray(0, -30)), /^\?\s+What looks like the start of a ZIP/, /cut off or damaged/, /^(?![^]*No files behind it)/], ['zeros.png', cat(png, Buffer.alloc(50)), /Only zeros/], ['big.bin', { length: 0 }]]) if (want.length) { await give(name, file); const t = await text(page); for (const w of want) assert.match(t, w, name) }
    await page.evaluate(() => { const d = new DataTransfer(); d.items.add(new File([new Uint8Array(51 * 1024 * 1024)], 'large.png')); dispatchEvent(new DragEvent('drop', { dataTransfer: d, cancelable: true })) }); await page.waitForFunction(() => /too large/.test(document.querySelector('.si-panel').innerText)); await end()
})
test('something odd is said in words at the row and above the text: hidden signs, a password, two names, a size that is not true', async () => {
    const { page, give, end } = await visit(); await give('odd.png', cat(real(), zip([{ name: 'photo\u202egpj.exe', data: 'x' }, { name: 'locked', data: 'x', flags: 1 }, { name: 'a.txt', inner: 'b.txt', data: 'x' }, { name: 'lie.txt', data: 'much more', size: 2 }, { name: 'bits.txt', data: 'a' + '\u200c\u200d'.repeat(9) }]))); const t = await text(page)
    assert.match(t, /photo\ufffdgpj\.exe/); assert.match(t, /has a sign that one does not see/); assert.match(t, /Closed with a password/); for (const [i, w] of [[1, /password/], [2, /another name inside.*another program may show/], [3, /not what the ZIP says/], [4, /18 signs in a row/]]) { await open(page, i); await page.waitForFunction(() => document.querySelector('.si-warn')); assert.match(await text(page, '.si-warn'), w); await page.click('text=All of it') } await end()
})
test('markup and addresses in names, notes and texts stay words; nothing is a link, and nothing runs', async () => {
    const bad = '<img src=x onerror="hit=1"><script>hit=1</script>', { page, give, end } = await visit(), md = `${bad}\n\n[click](javascript:hit=1) ![p](https://example.com/x.png) [https://good.example](https://bad.example)`; await give(`${bad}.png`, cat(real(chunk('tEXt', `${bad}\0${bad}`)), zip([{ name: `${bad}.md`, data: md }, { name: 'p.svg', data: '<svg xmlns="http://www.w3.org/2000/svg" onload="hit=1"/>' }, { name: '__proto__', data: 'x' }])))
    for (const i of [0, 1, 2, 3]) { await open(page, i); await page.waitForSelector('.si-text'); assert.deepEqual(await page.evaluate(() => [window.hit, document.querySelectorAll('.si a, .si script, .si svg, .si .si-text img').length]), [undefined, 0]); if (!i) assert.match(await text(page, '.si-text'), /click \(javascript:hit=1\).*bad\.example/s); await page.click('text=All of it') } await end()
})
test('a picture in a picture can be looked into; a picture with far too many dots is not drawn', async () => {
    const { page, give, end } = await visit(), inner = cat(real(), zip([{ name: 'deep.txt', data: 'deep' }])), head = Buffer.alloc(13); head.writeUInt32BE(60000); head.writeUInt32BE(60000, 4); head.set([1, 0], 8); const huge = cat(Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.alloc(9))), chunk('IEND'))
    await give('outer.png', cat(real(), zip([{ name: 'in.png', data: inner }, { name: 'huge.png', data: huge }]))); await open(page, 1); await page.waitForFunction(() => /not shown/.test(document.querySelector('.si-panel').innerText)); assert.equal(await page.locator('.si-picture').count(), 0); await page.click('text=Before'); await page.click('text=Look into this one'); await page.waitForFunction(() => /deep\.txt/.test(document.querySelector('.si-panel').innerText)); await give('huge.png', huge); assert.match(await text(page, '.si-fan'), /cannot be shown/); const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'); await give('one.gif', gif); assert.equal(await page.locator('.si-fan > img').count(), 1); const wide = Buffer.from(gif); wide.fill(255, 6, 10); await give('wide.gif', wide); assert.match(await text(page, '.si-fan'), /cannot be shown/); await end()
})
test('the example, paste, and what the site is told', async () => {
    const { page, seen, end } = await visit(); await page.click('.si-examples button'); await page.waitForSelector('.si-list'); assert.match(await text(page), /^3\s+files stand/); assert.deepEqual([...new Set(seen.out.map(u => new URL(u).origin))], [new URL(base).origin])
    const got = await page.evaluate(async bytes => {
        const { seeInside } = await import('./viewer.mjs'), { words } = await import('./words.mjs'), el = document.createElement('div'), told = [], line = document.createElement('p'); line.textContent = 'A line'; document.querySelector('main').replaceChildren(el); const v = seeInside(el, { words: words.pt, line, about: { 'a.txt': 'What it is' }, examples: [{ name: 'e.png', title: 't', line: 'l', get: async () => new Blob([Uint8Array.from(bytes)]) }], above: async () => Object.assign(document.createElement('p'), { textContent: 'From the site' }), on: r => told.push(r) })
        await v.look(new Blob([Uint8Array.from(bytes)]), { name: 'p.png', open: 0 }); const first = el.querySelector('.si-reader h2').textContent; await v.example(0); const about = el.querySelector('.si-name small').textContent, above = el.innerText.includes('From the site'), pt = /ficheiro está atrás/.test(el.innerText)
        const d = new DataTransfer(); d.items.add(new File(['x'], 'image.png')); dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, cancelable: true })); await new Promise(ok => setTimeout(ok, 300)); v.reset(); v.end(); return { first, about, above, pt, told, left: el.childNodes.length }
    }, [...cat(real(), zip([{ name: 'a.txt', data: 'hey' }]))])
    assert.deepEqual({ ...got, told: got.told.map(r => r && [r.from, r.name, r.files, r.fault]) }, { first: 'a.txt', about: 'What it is', above: true, pt: true, left: 0, told: [['page', 'p.png', [{ name: 'a.txt', size: 3 }], null], ['example', 'e.png', [{ name: 'a.txt', size: 3 }], null], ['paste', 'image.png', [], null], null] }); await end()
})
test('the button for a photo: at the notes of a camera, of a program and of an agency, in the list and at the note, with the name of the file; at no other note', async () => {
    const { page, end } = await visit(), xap = 'http://ns.adobe.com/xap/1.0/\0', files = { exif: jpeg(seg(0xe1, 'Exif\0\0II*\0')), xmp: jpeg(seg(0xe1, `${xap}<x:xmpmeta/>`)), iptc: jpeg(seg(0xed, 'Photoshop 3.0\0')), text: jpeg(seg(0xfe, 'hello')), none: jpeg() }
    const got = await page.evaluate(async files => {
        const { seeInside } = await import('./viewer.mjs'), { words } = await import('./words.mjs'), el = document.createElement('div'), told = [], out = {}; document.querySelector('main').replaceChildren(el); const v = seeInside(el, { words: words.en, photo: (blob, name) => told.push([blob.size, name]), photoWords: 'To the photo tool' })
        const press = () => { const all = [...el.querySelectorAll('button')].filter(b => b.textContent === 'To the photo tool'); all.forEach(b => b.click()); return all.length }
        for (const [k, bytes] of Object.entries(files)) { told.length = 0; await v.look(new Blob([Uint8Array.from(bytes)]), { name: `${k}.jpg` }); const list = press(); if (k !== 'none') { el.querySelector('[data-i="0"]').click(); await new Promise(ok => setTimeout(ok, 50)) } out[k] = [list, k === 'none' ? 0 : press(), told.every(([n, name]) => n === bytes.length && name === `${k}.jpg`)] }
        v.end(); return out
    }, Object.fromEntries(Object.entries(files).map(([k, b]) => [k, [...b]]))); assert.deepEqual(got, { exif: [1, 1, true], xmp: [1, 1, true], iptc: [1, 1, true], text: [0, 0, true], none: [0, 0, true] }); await end()
})
test('a list keeps its numbers and its dots on a site whose own style takes them away', async () => {
    const { page, give, end } = await visit(); await page.evaluate(() => { const s = new CSSStyleSheet(); s.replaceSync('ul, ol { list-style: none }'); document.adoptedStyleSheets = [s] }); await give('l.png', cat(real(), zip([{ name: 'l.md', data: '1. one\n2. two\n\n- three' }]))); await open(page, 0); await page.waitForSelector('.si-md')
    assert.deepEqual(await page.evaluate(() => ['.si-md ol', '.si-md ul'].map(q => getComputedStyle(document.querySelector(q)).listStyleType)), ['decimal', 'disc']); await end()
})
test('Markdown: lists in lists, code, quotes; and texts made to be slow are not', async () => {
    const { page, end } = await visit(), r = await page.evaluate(async () => {
        const { markdown } = await import('./markdown.mjs'), html = t => { const d = document.createElement('div'); d.append(markdown(t)); return d.innerHTML }, slow = []; for (const t of ['*'.repeat(65000), '['.repeat(65000), '`'.repeat(65000), '**a '.repeat(16000), '> '.repeat(32000), '|-'.repeat(32000) + '\n' + '|-'.repeat(1000), '- a\n'.repeat(16000), '#'.repeat(65000), ('# ' + ' #'.repeat(32000)), '_ '.repeat(32000), '](x'.repeat(20000), ...['[', '`', '*a', '~~a ', '![a'].map(x => x.repeat(1e6 / x.length))]) { const s = performance.now(); markdown(t); slow.push(Math.round(performance.now() - s)) }
        return { a: html('- a\n  - b\n- c\n\n3. x\n\n```js\n<b>*x*\n```\n> q\n> r\n\na_b_c `*k*` ~~d~~ **x*y** 2*3*4'), slow }
    })
    assert.equal(r.a, '<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ol start="3"><li>x</li></ol><pre><code>&lt;b&gt;*x*</code></pre><blockquote><p>q r</p></blockquote><p>a_b_c <code>*k*</code> <del>d</del> <strong>x*y</strong> 2<em>3</em>4</p>'); assert.ok(Math.max(...r.slow) < 1500, String(r.slow)); await end()
})
test('320 to 1280 pixels, light and dark, both languages: nothing runs out at the side, buttons are large enough, and axe finds nothing', async () => {
    const axe = process.env.AXE && await readFile(process.env.AXE, 'utf8'), file = cat(real(chunk('tEXt', 'Comment\0a note')), zip([{ name: 'a-very-long-name-without-a-space-in-it-at-all-'.repeat(3) + '.md', data: '# T\n\n||b|\n|-|-|\n|1|2|\n\n' + 'x'.repeat(300) }, { name: 'b\u202e.txt', data: 'b' }]))
    for (const [width, colorScheme, at] of [[320, 'light', '?lang=pt'], [390, 'dark', ''], [1280, 'light', ''], [1280, 'dark', '?lang=pt']]) {
        const { page, give, end } = await visit({ viewport: { width, height: 800 }, colorScheme }, at), check = async name => { assert.deepEqual(await page.evaluate(() => ({ side: document.documentElement.scrollWidth > innerWidth, small: [...document.querySelectorAll('.si button, .si summary')].filter(b => b.offsetParent && (b.offsetHeight < 44 || b.offsetWidth < 44)).map(b => b.textContent) })), { side: false, small: [] }, `${name} ${width}`); if (axe) { await page.evaluate(axe); assert.deepEqual((await page.evaluate(() => window.axe.run())).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' ')}`), [], `${name} ${width} ${colorScheme}`) } }
        await check('start'); if (at) assert.match(await text(page, 'body'), /Vê o que há dentro.*Larga aqui/s); await give('p.png', file); await check('list'); await open(page, 0); await page.waitForSelector('.si-md'); await check('text'); await end()
    }
})
