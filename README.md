# HalloWin: Search History, The Last Login

An educational horror game that teaches Python. Solve small Python
problems to unlock a missing programmer's laptop and uncover what
happened to her.

Built for Kiroween 2026 (Costume Contest category) using Kiro.

The game is a static site built with plain HTML, CSS, and JavaScript. Python
runs in the browser through [Pyodide](https://pyodide.org/) inside a Web
Worker. There is no backend.

## How to run

Serve the repository root with any local static server, then open the printed
address in a desktop browser. For example:

```
npx serve
```

or

```
python -m http.server 8000
```

(then open http://localhost:8000).

The game uses ES modules and a Web Worker, and browsers block both on
`file://` pages. Opening `index.html` directly from disk will not run the
game.

Live demo: https://dhiyanajwa.github.io/hallowin/

## Tests

```
npm install
npm test
```

`npm test` runs `node --test` on the unit and property tests in `tests/`. The
tests need no browser, no Pyodide, and no DOM.

## Known Limitations

- Python's module cache (`sys.modules`) is shared across runs. Each run gets a
  clean namespace, so variables, functions, and imports from an earlier run
  are not visible by name. Modules imported in an earlier run stay cached in
  the interpreter, though.

## Credits

All images and sounds are original or royalty-free. No Microsoft logos, names,
or branding are used anywhere in the game.

### Sounds
- Success chime: synthesized in code with the Web Audio API. No audio file is
  used.

### Images
- HalloWin logo: self-made SVG.
- Mira's avatar: self-made SVG.

### Fonts
- The game uses system font stacks only, so no font files are bundled. If a
  font file is added to `assets/fonts`, list its name, author, and license
  here.

### Software
- [Pyodide](https://pyodide.org/) runs the player's Python in the browser
  (Mozilla Public License 2.0).
- [fast-check](https://github.com/dubzzz/fast-check) is used for property
  tests (MIT License).

## License

See [LICENSE](LICENSE).
