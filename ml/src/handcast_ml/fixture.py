"""Writes the file that Python and the browser are both tested against.

uv run python -m handcast_ml.fixture

The model in it is untrained: it only has to run the same way in both places.
"""

import json
from pathlib import Path

import torch

from handcast_ml.model import SignModel, export
from handcast_ml.signs import CLASSES, LANDMARKS

FIXTURES = Path(__file__).parents[2] / "fixtures"


def fixture_model() -> SignModel:
    torch.manual_seed(1)
    return SignModel(width=16).eval()


def sample_hands() -> torch.Tensor:
    """Hands of webcam size, plus the awkward ones."""
    generator = torch.Generator().manual_seed(2)
    hands = torch.rand((6, LANDMARKS, 2), generator=generator) * 200 + 300
    hands[3] *= 0.01  # tiny, far away
    hands[4] -= 500  # partly outside the picture
    hands[5] = 320  # every point in one place, which must not divide by zero
    return (hands * 10).round() / 10


def main() -> None:
    FIXTURES.mkdir(exist_ok=True)
    model, hands = fixture_model(), sample_hands()
    export(model, FIXTURES / "untrained.onnx")
    with torch.inference_mode():
        expected = model(hands)
    rows = [
        {
            "points": [[round(value, 1) for value in point] for point in hand],
            "probabilities": [round(value, 6) for value in output],
        }
        for hand, output in zip(hands.tolist(), expected.tolist(), strict=True)
    ]
    text = json.dumps({"classes": CLASSES, "hands": rows})
    (FIXTURES / "expected.json").write_text(text + "\n", newline="\n")


if __name__ == "__main__":
    main()
