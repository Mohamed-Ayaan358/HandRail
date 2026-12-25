"""Recognize an icon from a screenshot of a control, whatever drew it: CSS, an icon font, an image or SVG.

icons_screen.onnx was trained on open-source icon libraries in their original styles.
"""
import json
from pathlib import Path

import cv2
import numpy as np
import onnxruntime

HERE = Path(__file__).parent
CLASSES = json.loads((HERE / 'icons.json').read_text())
_session = onnxruntime.InferenceSession(str(HERE / 'icons_screen.onnx'), providers=['CPUExecutionProvider'])


def mask(picture):
    """Foreground of the control: what differs from its main background colour and does not touch the edge."""
    im = picture.astype(np.int16)
    h, w = im.shape[:2]
    middle = im[h // 8:h - h // 8, w // 8:w - w // 8].reshape(-1, 3)
    colours, counts = np.unique(middle // 12, axis=0, return_counts=True)
    background = middle[(middle // 12 == colours[counts.argmax()]).all(1)].mean(0)
    distance = np.abs(im - background).max(2)
    top = np.percentile(distance[h // 8:h - h // 8, w // 8:w - w // 8], 99.5)
    if top < 25:
        return None
    a = np.clip(distance / top * 255, 0, 255).astype(np.uint8)
    n, areas, stats, _ = cv2.connectedComponentsWithStats((a > 60).astype(np.uint8), connectivity=8)
    for i in range(1, n):
        x, y, ww, hh, _ = stats[i]
        if x <= 1 or y <= 1 or x + ww >= w - 1 or y + hh >= h - 1:
            if ww > .9 * w or hh > .9 * h or min(ww, hh) <= 4 or (x <= 1 or x + ww >= w - 1) and (y <= 1 or y + hh >= h - 1):
                a[areas == i] = 0
    return a


def recognize(path):
    """Return [(name, confidence)] for the icon in a screenshot, or [] when it does not look like one icon."""
    picture = cv2.imread(str(path))
    if picture is None or max(picture.shape[:2]) > 400:
        return []
    a = mask(picture)
    if a is None:
        return []
    ys, xs = np.nonzero(a > 60)
    if len(ys) < 12:
        return []
    a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = a.shape
    if max(h, w) > 4 * min(h, w) and min(h, w) > 8 or max(h, w) < 10:
        return []  # a word or a dot, not an icon
    n = max(h, w)
    square = np.zeros((n, n), np.uint8)
    square[(n - h) // 2:(n - h) // 2 + h, (n - w) // 2:(n - w) // 2 + w] = a
    square = cv2.resize(square, (48, 48), interpolation=cv2.INTER_AREA if n > 48 else cv2.INTER_LINEAR)
    p = _session.run(None, {'x': (square[None, None] / 255).astype(np.float32)})[0][0]
    return [(CLASSES[int(p.argmax())], float(p.max()))]
