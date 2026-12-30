/* page.js: the viewer on a page of its own. A site that takes the viewer writes this part itself. */
import { seeInside } from '../viewer.mjs'
import { words } from '../words.mjs'
import './menu.js'
const pt = new URLSearchParams(location.search).get('lang') === 'pt', w = pt ? words.pt : words.en, el = document.getElementById('see')
if (window.top !== window.self) { const p = document.createElement('p'), a = document.createElement('a'); a.href = location.origin + location.pathname; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Open it on its own'; p.append('This page does not work inside another page. ', a); document.body.replaceChildren(p) } else {
    el.lang = w.lang
    if (pt) { const [head, text] = document.querySelectorAll('.top > *'), b = document.createElement('b'); document.documentElement.lang = w.lang; document.title = head.textContent = 'Vê o que há dentro de uma imagem'; b.textContent = 'É lida no teu navegador, e não é enviada para lado nenhum.'; text.replaceChildren('Uma imagem pode levar ficheiros, notas e mais coisas atrás do que se vê. ', b) }
    seeInside(el, { words: w, examples: [{ name: 'a-walk.png', title: pt ? 'Um passeio no sábado' : 'A walk on Saturday', line: pt ? '3 ficheiros atrás dela' : '3 files behind it', thumb: './example.png', get: async () => { const r = await fetch('./example.png'); if (!r.ok) throw new Error(String(r.status)); return r.blob() } }] })
}
