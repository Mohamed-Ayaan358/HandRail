# HandRail extension

Names visible buttons and links that have no name, shows where each name came from, and can undo it.

- Runs only when you click it. **Always run** (off by default) covers every site and asks Chrome for permission first.
- Nothing leaves your computer.
- Names last until the page reloads.
- Not covered yet: form fields, standalone images, and icons drawn with CSS or icon fonts.
- Action names such as "Close" work in English, Spanish, French, German, Portuguese and Italian.

To try the demo page, run this here and open `http://localhost:8000/demo.html`:

```sh
python3 -m http.server 8000
```

The rules are in `handrail.js`. The icon model is `icons.js` and `icons.bin`.
