# HandRail

A browser extension that names unlabeled buttons and links for screen readers. Everything runs on your computer.

## Try it

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and pick the `extension` folder.
3. Open a page, click HandRail in the toolbar, and press **Name unlabeled controls**.

More in the [extension README](extension/README.md).

## How it works

- Rules read the link, nearby buttons, code and file names.
- A small built-in model recognizes common icons.
- If neither gives a clear answer, the control is left alone.
- Names the page already has are never changed.

## Status

This is an early example and has not been tested with screen reader users.

- [ ] **0. Quality pilot:** in progress ([pilot](pilot/README.md))
- [ ] **1. Rules-only extension:** first version works; exporting findings is still to do
- [ ] **2. Local text model**
- [ ] **3. Scheduling**
- [ ] **4. Desktop app**
- [ ] **5. Image descriptions and developer tools**
- [ ] **6. Evaluation and release**

See the [design document](DESIGN.md) for the full plan.

## License

[MIT](LICENSE). Model weights are subject to their own licenses.
