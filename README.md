# Site__Tool__Images
images.tool.sovereignweb.site: Work with pictures in the browser: smaller, crop, turn, cover, words, another format, hidden data, files in a picture. One tool with one skill, published as fixed versions.

## Versions

- **[v0.1.0](https://images.tool.sovereignweb.site/v0.1.0/README.md)**: `see-inside.mjs` looks into a picture: a ZIP behind it, notes in its data, bytes after its end ([Issues__Send 977](https://github.com/SovereignWebsite/Issues__Send/issues/977)). A module, with no page.

`site/v<version>/` is never changed after its first commit: the build compares it with that commit and with its `files.json`. `node tools/files-json.mjs <version>` writes that list. The tests are `tests/see-inside.test.mjs`: they make their own pictures, honest ones and ones that lie.
