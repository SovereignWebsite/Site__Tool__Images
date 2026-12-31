# Site__Tool__Images
images.tool.sovereignweb.site: Work with pictures in the browser: smaller, crop, turn, cover, words, another format, hidden data, files in a picture. One tool with one skill, published as fixed versions.

## Versions

- **[v0.2.1](https://images.tool.sovereignweb.site/v0.2.1/)**: the viewer again. The button for a photo stands at the notes of a program and of an agency too (XMP, IPTC), because a place can stand there; it hands on the name of the file; and a list keeps its numbers on a site whose own style takes them away. `see-inside.mjs`, `markdown.mjs` and `words.mjs` are the same as in v0.2.0
- **[v0.2.0](https://images.tool.sovereignweb.site/v0.2.0/)**: the viewer, `viewer.mjs`, for any site in its own look, and a page of our own around it. The drawing is by cl-1.send.design. `see-inside.mjs` also gives the ZIP by itself, and says when an empty one stands at the end.
- **[v0.1.0](https://images.tool.sovereignweb.site/v0.1.0/README.md)**: `see-inside.mjs` looks into a picture: a ZIP behind it, notes in its data, bytes after its end ([Issues__Send 977](https://github.com/SovereignWebsite/Issues__Send/issues/977)). A module, with no page.

`site/v<version>/` is never changed after its first commit: the build compares it with that commit and with its `files.json`. `node tools/files-json.mjs <version>` writes that list. The tests are `tests/see-inside.test.mjs`: they make their own pictures, honest ones and ones that lie. `tests/browser/viewer.test.mjs` tests the viewer in Chromium.
