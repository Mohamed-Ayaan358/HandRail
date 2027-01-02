# HandRail extension

Names visible buttons, links and form fields that have no name, shows where each name came from, and can undo it.

- Runs only when you click it. **Always run** (off by default) covers every site and asks Chrome for permission first.
- Nothing leaves your computer.
- Open it with **Alt+Shift+H** (**Option+Shift+H** on a Mac). Change this at `chrome://extensions/shortcuts`.
- **Show** closes the popup and moves you to the control, so a screen reader reads it out.
- An optional setting adds "suggested by HandRail" after each name, so a guess doesn't sound like the site's own label.
- Under **Always run**, you can skip single sites.
- For each site it saves icon names from stage 2, picture descriptions, and names you undo, so they stay that way next time. They are kept on your computer for up to 30 days, never in private windows, and **Forget saved names** removes them. Everything else is worked out again on each visit.
- Form fields are named from the text beside them, or from their type. A few languages and layouts are not covered.
- Action names such as "Close" work in English, Spanish, French, German, Portuguese and Italian.

## Icon recognizer

It has two stages, and an answer is used only when it is at least 85% sure.

1. **Stage 1** reads the icon's SVG code. It covers the whole page.
2. **Stage 2** looks at a picture of the screen, so it also works for icon fonts, CSS and image files. It is used only for controls that still have no name, and only sees what is on screen. The picture stays in memory and is never saved or sent.

## Describe pictures (optional)

Off by default. A vision model, run by [Ollama](https://ollama.com) on your own computer, describes pictures that have no description. It works on English pages, for pictures that are on screen, and leaves out any that are marked as decoration or are inside links and buttons.

1. Install Ollama and run `ollama pull qwen3-vl:2b-instruct` (1.9 GB).
2. Start it so that it accepts browser extensions: `OLLAMA_ORIGINS='chrome-extension://*' ollama serve`. This lets any extension in your browser use your local models.
3. Tick **Describe pictures** in the popup, then press **Name unlabeled controls**. The demo page has a picture to try it on.

Descriptions can be wrong. In a first test, 25 of 27 were good and none were misleading, rated by an AI assistant, not by screen reader users.

## Files

- `handrail.js`: the rules
- `icons.js`: the icon recognizer (`icons-stage1.bin`, `icons-stage2.bin`)
- `background.js`: takes the picture for stage 2, and turns **Always run** on and off
- `memory.js`: reads and saves names for each site
- `auto.js`: runs on each page while **Always run** is on

To try the demo page, run this here and open `http://localhost:8000/demo.html`:

```sh
python3 -m http.server 8000
```
