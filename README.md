# HandRail

A Chrome extension that gives unlabeled buttons, links and form fields a name, so screen readers can announce them. Everything runs on your computer.

![A demo shop page with icon buttons and an email box that have no names, next to the HandRail popup listing the names it added, such as Search, Favorite and Shopping cart.](docs/demo.png)

## Try it

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and pick the `extension` folder.
3. Open a page, click HandRail in the toolbar, and press **Name unlabeled controls**.

### Test it on the demo page

1. Run this, and leave it running:

   ```sh
   cd extension
   python3 -m http.server 8000
   ```

2. Open <http://localhost:8000/demo.html> and run HandRail with the Newsletter buttons on screen.

It should add 11 names and leave the squiggle button alone.

More in the [extension README](extension/README.md).

## How it works now

1. HandRail finds visible buttons, links and form fields that have no name. Form fields use rules only: the text beside them, or their type.
2. Rules look for clues: hidden text, tooltips, known sites, nearby buttons, slider position and words in the code.
3. If they find nothing, the **icon recognizer** (AI) takes over. Stage 1 reads the icon from the page's code.
4. If there is still no name, more rules check the link address and image file name.
5. Stage 2 of the icon recognizer looks at what is left on screen, however the icon was drawn.
6. With no clear answer, the control is left alone. Existing names are never changed.

The icon recognizer's answer is used only when it is at least 85% sure.

![HandRail finds buttons and links with no name, tries rules, icon recognizer stage 1, more rules, then icon recognizer stage 2. It adds the name it finds, or leaves the control alone.](docs/now.png)

## Status

Early version, not yet tested with screen reader users.

| Phase | Status |
| --- | --- |
| 0. [Quality pilot](pilot/README.md) | In progress |
| 1. Rules-only extension, plus the icon recognizer | Working; exporting findings is still to do |
| 2. Local text model | Planned |
| 3. Name what you will reach next first | Planned |
| 4. Desktop app | Planned |
| 5. Image descriptions and developer tools | First version of descriptions works, off by default ([setup](extension/README.md#describe-pictures-optional)) |
| 6. Testing with screen reader users, and release | Planned |

## Future work

Rules, the icon recognizer and saved names stay first. Harder cases would go to text and vision models in a desktop app on your computer. For now, the vision model is optional and needs Ollama.

![Rules, the icon recognizer, saved names and picture descriptions work now. Planned: naming what you will reach next first, a text model, and a desktop app that runs the models.](docs/future.png)

See the [design document](DESIGN.md) for the full plan. To edit the diagrams, open [handrail.drawio](docs/handrail.drawio) in draw.io.

## License

[MIT](LICENSE). Model weights are subject to their own licenses.
