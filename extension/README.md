# HandRail extension

Names visible buttons and links that have no name, shows where each name came from, and can undo it.

- Runs only when you click it. **Always run** (off by default) covers every site and asks Chrome for permission first.
- Nothing leaves your computer.
- Open it with **Alt+Shift+H** (**Option+Shift+H** on a Mac). Change this at `chrome://extensions/shortcuts`.
- **Show** closes the popup and moves you to the control, so a screen reader reads it out.
- An optional setting adds "suggested by HandRail" after each name, so a guess doesn't sound like the site's own label.
- Names last until the page reloads.
- Not covered yet: form fields and standalone images.
- Action names such as "Close" work in English, Spanish, French, German, Portuguese and Italian.

## Icon recognizer

It has two stages, and an answer is used only when it is at least 85% sure.

1. **Stage 1** reads the icon's SVG code. It covers the whole page.
2. **Stage 2** looks at a picture of the screen, so it also works for icon fonts, CSS and image files. It is used only for controls that still have no name, and only sees what is on screen. The picture stays in memory and is never saved or sent.

## Files

- `handrail.js`: the rules
- `icons.js`: the icon recognizer (`icons-stage1.bin`, `icons-stage2.bin`)
- `background.js`: takes the picture for stage 2, and turns **Always run** on and off
- `auto.js`: runs on each page while **Always run** is on

To try the demo page, run this here and open `http://localhost:8000/demo.html`:

```sh
python3 -m http.server 8000
```
