# HandRail

A Chrome extension that gives unlabeled buttons and links a name, so screen readers can announce them. Everything runs on your computer.

![A demo shop page with icon buttons that have no names, next to the HandRail popup listing the names it added, such as Search, Favorite and Shopping cart.](docs/demo.png)

## Try it

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and pick the `extension` folder.
3. Open a page, click HandRail in the toolbar, and press **Name unlabeled controls**.

More in the [extension README](extension/README.md).

## How it works now

1. HandRail finds visible buttons and links that have no name.
2. Rules look for clues: hidden text, tooltips, known sites, nearby buttons, slider position and words in the code.
3. If they find nothing, a small icon model (AI) looks at the icon's shape. Its answer is used only when it is at least 85% sure.
4. If there is still no name, more rules check the link address and image file name.
5. With no clear answer, the control is left alone. Existing names are never changed.

![HandRail finds buttons and links with no name, tries rules, then the icon model, then more rules. It adds the name it finds, or leaves the control alone.](docs/now.png)

## Status

Early version, not yet tested with screen reader users.

| Phase | Status |
| --- | --- |
| 0. [Quality pilot](pilot/README.md) | In progress |
| 1. Rules-only extension, plus the icon model | Working; exporting findings is still to do |
| 2. Local text model | Planned |
| 3. Name what you will reach next first | Planned |
| 4. Desktop app | Planned |
| 5. Image descriptions and developer tools | Planned |
| 6. Testing with screen reader users, and release | Planned |

## Future work

Rules and the icon model stay first. Harder cases would go to saved names, then to text and vision models in a desktop app on your computer.

![Rules and the icon model work now. Planned: saved names, naming what you will reach next first, and a desktop app with local text and vision models.](docs/future.png)

See the [design document](DESIGN.md) for the full plan. To edit the diagrams, open [handrail.drawio](docs/handrail.drawio) in draw.io.

## License

[MIT](LICENSE). Model weights are subject to their own licenses.
