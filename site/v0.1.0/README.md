# see-inside.mjs, v0.1.0

What a picture carries besides the drawing: the files of a ZIP, the notes in its data, and the bytes after its end. One file, with no page, no library, no address, no storage and no log. Apache 2.0. The first version is by cl-1.rm.evidence@dinis; this one is written anew after it.

Take the file into your own site, at this version, and hold it to its hash in `files.json`.

```js
import { look, openFile, LIMITS, BLIND, SeeFault } from './see-inside.mjs'
const seen = await look(file)                              // a File or a Blob
const one = await openFile(file, seen.zip.files[0])        // unpacked only now
```

## What `look` gives

| Field | What it is |
|---|---|
| `kind` | `png`, `jpeg`, `webp`, `gif`, `heic`, `zip`, `pdf`, `gzip`, `7z`, `rar`, `mp4`, `program`, `empty`, `text`, `unknown`: by the first bytes, not by the name |
| `size`, `sha256`, `width`, `height` | `width` and `height` are 0 when they are not known |
| `looked` | `all` for PNG, JPEG and WebP. `zip` for the rest: **only a ZIP is looked for, so the page has to say that it cannot look further** |
| `end` | where the picture ends. `null` with `looked: 'all'`: the picture is cut or damaged |
| `after` | `null`, or `{ from, size, kind, text, cut, hidden, joiners }`: the bytes after the end. `empty` is only zeros. A `jpeg` behind a JPEG is usual: phones write a second picture there |
| `notes` | `{ kind, where, name, size, text, cut, hidden, joiners }`. `kind`: `text`, `exif`, `xmp`, `iptc`, `origin` (Content Credentials), `time`, or `part`, which is one that this module does not know. `text: null`: it is there and is not shown here |
| `moreNotes` | how many are not in the list |
| `zip` | `null`, or `{ place, from, size, files, more, folders, whole, state, others }`. `place`: `after` the picture, `inside` it, or the `whole` file. `state: 'zip64'`: there is one, and it is not listed. `whole: false`: its list is not as it says. **`others` not 0: there is more than one ZIP in it**, this is the last with files in it, and another program may open another one |
| `zip.files` | `{ name, hidden, joiners, size, packed, stuck }`. `size` is what the ZIP says. `stuck`: `password`, `method` or empty |

`openFile` gives `{ bytes, size, cut, kind, text, hidden, joiners, honest }`. `honest: false`: its size or its check is not what the ZIP says. `text: null`: it is no text.

## What the page has to do

1. Show every name and text with `textContent`. Run nothing, and make no link of it
2. When `hidden` is not 0, say so: there were signs that one does not see, or that turn a text round. Each one is the mark U+FFFD now. Show the number: a U+FFFD can also have been there before
3. When `joiners` is more than 3, say so. They are signs that emoji and some languages need, one or two at a time, and a long row of them can carry a message. They stay in the text
4. When `zip.others` is not 0, or `honest` is false, say that too, in plain words
5. Show the text of a note only when somebody asks for it: 200 of them can be 13 MB
6. Say what it cannot find (`BLIND`): a message in the colours, a virus, and anything in the packed picture itself. And that a picture that was pasted or posted has usually lost what was behind it
7. Have a policy: `default-src 'none'`, `connect-src 'none'`, `require-trusted-types-for 'script'`
8. Give words to the faults. `look`: `large` (over 50 MB), `read`. `openFile`: `password`, `method`, `damaged`, `names` (the file has another name than in the list), `browser`

It does not read where a photo was taken: `exif` says only that such data is there. It does not know the pictures of SGit Send either: they look like any other PNG here.

## Limits

50 MB for a file, 2,000 files and 200 notes in the lists, 64 KB of each text, 2 MB of one unpacked file (`openFile(file, one, { most })` changes that), 200 letters of a name. They hold whatever the file says about itself.
