"""Trains the held-sign model, scores it on people it has never seen, and exports it.

uv run python -m handcast_ml.train
"""

import hashlib
import json
import time
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort
import torch
from numpy.typing import NDArray
from torch.nn import functional

from handcast_ml import hagrid
from handcast_ml.hagrid import Hands
from handcast_ml.model import SignModel, augment, export
from handcast_ml.signs import CLASSES, NONE, SIGNS

MODELS = Path(__file__).parents[3] / "data" / "models"
SEED = 0
EPOCHS = 30
BATCH = 1024
# The threshold is set so at most this share of hands that are not a sign would fire.
MAX_FALSE_FIRES = 0.005
# The true picture shape is unknown, so every score is reported for each likely one.
SHAPES = {"9:16": 9 / 16, "3:4": 3 / 4, "1:1": 1.0, "4:3": 4 / 3, "16:9": 16 / 9}
NONE_INDEX = CLASSES.index(NONE)

Array = NDArray[Any]


def stretched(points: Array, ratio: float) -> Array:
    return points * np.array([ratio, 1], np.float32)


def predict(model: SignModel, points: Array) -> Array:
    model.eval()
    with torch.inference_mode():
        return np.asarray(model(torch.from_numpy(points)).numpy())


def fired(probabilities: Array, threshold: float) -> Array:
    """The sign each hand would cast, or none."""
    best = probabilities[:, :NONE_INDEX].argmax(1)
    sure = probabilities[:, :NONE_INDEX].max(1) >= threshold
    return np.where(sure, best, NONE_INDEX)


def pick_threshold(probabilities: Array, label: Array) -> float:
    others = probabilities[label == NONE_INDEX, :NONE_INDEX].max(1)
    # Never below a half: a sign should at least be more likely than everything else together.
    return max(0.5, float(np.quantile(others, 1 - MAX_FALSE_FIRES)))


def scores(predicted: Array, label: Array) -> dict[str, Any]:
    per_class = {}
    for index, name in enumerate(CLASSES):
        hits = int(((predicted == index) & (label == index)).sum())
        precision = hits / max(1, int((predicted == index).sum()))
        recall = hits / max(1, int((label == index).sum()))
        f1 = 2 * precision * recall / max(1e-9, precision + recall)
        per_class[name] = {"precision": precision, "recall": recall, "f1": f1}
    return {
        "macro_f1": sum(c["f1"] for c in per_class.values()) / len(CLASSES),
        "false_fires": float((predicted[label == NONE_INDEX] != NONE_INDEX).mean()),
        "per_class": per_class,
    }


def fit(train: Hands, val: Hands) -> SignModel:
    torch.manual_seed(SEED)
    generator = torch.Generator().manual_seed(SEED)
    model = SignModel()
    points, label = torch.from_numpy(train.points), torch.from_numpy(train.label)
    steps = len(train) // BATCH
    optimiser = torch.optim.AdamW(model.parameters(), lr=3e-3, weight_decay=1e-4)
    schedule = torch.optim.lr_scheduler.OneCycleLR(optimiser, 3e-3, total_steps=steps * EPOCHS)
    for epoch in range(EPOCHS):
        model.train()
        order = torch.randperm(len(train), generator=generator)
        total = 0.0
        for step in range(steps):
            batch = order[step * BATCH : (step + 1) * BATCH]
            seen, wanted = augment(points[batch], label[batch], generator)
            loss = functional.cross_entropy(model.logits(seen), wanted)
            optimiser.zero_grad()
            loss.backward()  # type: ignore[no-untyped-call]
            optimiser.step()
            schedule.step()
            total += loss.item()
        if epoch % 5 == 4:
            result = scores(predict(model, val.points).argmax(1), val.label)
            print(f"epoch {epoch + 1}: loss {total / steps:.4f}, val F1 {result['macro_f1']:.4f}")
    return model


def false_fires_by_gesture(predicted: Array, hands: Hands) -> dict[str, dict[str, Any]]:
    """Which other gestures set off a sign, worst first."""
    rows: dict[str, dict[str, Any]] = {}
    for gesture in np.unique(hands.source[hands.label == NONE_INDEX]):
        wrong = predicted[hands.source == gesture]
        hits = wrong[wrong != NONE_INDEX]
        mostly = CLASSES[np.bincount(hits).argmax()] if len(hits) else None
        rows[str(gesture)] = {"rate": len(hits) / len(wrong), "hands": len(wrong), "as": mostly}
    return dict(sorted(rows.items(), key=lambda row: row[1]["rate"], reverse=True))


def turned(points: Array, degrees: float) -> Array:
    angle = np.radians(degrees)
    matrix = [[np.cos(angle), np.sin(angle)], [-np.sin(angle), np.cos(angle)]]
    return points @ np.array(matrix, np.float32)


def when_turned(model: SignModel, hands: Hands, threshold: float) -> dict[str, dict[str, float]]:
    """Up to about 30 degrees a sign should still work. Beyond 75 nothing should fire."""
    none = hands.label == NONE_INDEX
    rows = {}
    for degrees in (0, 15, 30, 45, 60, 75, 90, 135, 180):
        # Both ways, because the two sides are not alike.
        predicted = np.concatenate(
            [fired(predict(model, turned(hands.points, d)), threshold) for d in (degrees, -degrees)]
        )
        label, other = np.tile(hands.label, 2), np.tile(none, 2)
        right = predicted == label
        rows[str(degrees)] = {
            "sign_recognised": float(right[~other].mean()),
            "wrong_sign": float((~right & (predicted != NONE_INDEX))[~other].mean()),
            "false_fires": float((~right)[other].mean()),
        }
    return rows


def evaluate(model: SignModel, val: Hands, test: Hands) -> dict[str, Any]:
    # Chosen on validation people only. The test people are used once, to report.
    everyone = np.concatenate([predict(model, stretched(val.points, r)) for r in SHAPES.values()])
    threshold = round(pick_threshold(everyone, np.tile(val.label, len(SHAPES))), 3)
    shapes, predictions = {}, []
    for name, ratio in SHAPES.items():
        predicted = fired(predict(model, stretched(test.points, ratio)), threshold)
        predictions.append(predicted)
        shapes[name] = scores(predicted, test.label)
    square = predictions[list(SHAPES).index("1:1")]
    confusion = np.zeros((len(CLASSES), len(CLASSES)), int)
    np.add.at(confusion, (test.label, square), 1)
    return {
        "threshold": threshold,
        "test_people": len(set(test.person.tolist())),
        "test_hands": len(test),
        "by_picture_shape": shapes,
        "when_turned_1_1": when_turned(model, test, threshold),
        "confusion_1_1": confusion.tolist(),
        "false_fires_by_gesture_1_1": false_fires_by_gesture(square, test),
    }


def main() -> None:
    started = time.monotonic()
    train, val, test = (hagrid.load(split) for split in hagrid.SPLITS)
    hagrid.check_people(
        {
            split: set(hands.person.tolist())
            for split, hands in zip(hagrid.SPLITS, (train, val, test), strict=True)
        }
    )
    model = fit(train, val)
    report = evaluate(model, val, test)
    report["parameters"] = sum(p.numel() for p in model.parameters())
    report["training_seconds"] = round(time.monotonic() - started)

    MODELS.mkdir(parents=True, exist_ok=True)
    draft = MODELS / "draft.onnx"
    export(model, draft)
    session = ort.InferenceSession(draft)
    sample = test.points[:2000]
    (exported,) = session.run(None, {"points": sample})
    gap = float(np.abs(exported - predict(model, sample)).max())
    if gap > 1e-4:
        raise RuntimeError(f"the exported model differs from the trained one by {gap}")

    # Named after its content, so a version can never silently change.
    digest = hashlib.sha256(draft.read_bytes()).hexdigest()
    folder = MODELS / f"held-{digest[:12]}"
    folder.mkdir(exist_ok=True)
    draft.replace(folder / "model.onnx")
    report |= {"version": folder.name, "sha256": digest, "classes": CLASSES, "signs": SIGNS}
    (folder / "report.json").write_text(json.dumps(report, indent=2) + "\n")
    for name, row in report["by_picture_shape"].items():
        print(f"{name}: macro F1 {row['macro_f1']:.4f}, false fires {row['false_fires']:.2%}")
    for degrees, row in report["when_turned_1_1"].items():
        print(f"turned {degrees}: " + ", ".join(f"{k} {v:.2%}" for k, v in row.items()))
    print(f"saved {folder}, threshold {report['threshold']}, {report['training_seconds']} s")


if __name__ == "__main__":
    main()
