import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch

from handcast_ml.fixture import FIXTURES, fixture_model
from handcast_ml.model import SignModel, augment, export, normalise
from handcast_ml.signs import CLASSES


def hands(count: int = 8) -> torch.Tensor:
    return torch.rand((count, 21, 2), generator=torch.Generator().manual_seed(0)) * 400


def test_position_and_distance_do_not_matter() -> None:
    points = hands()
    torch.testing.assert_close(normalise(points), normalise(points * 0.3 + 70), atol=1e-4, rtol=0)


def test_a_collapsed_hand_gives_real_numbers() -> None:
    assert SignModel().eval()(torch.full((1, 21, 2), 5.0)).isfinite().all()


def test_hands_turned_far_from_upright_become_none() -> None:
    points = torch.zeros(4000, 21, 2)
    points[:, 9, 1] = -100  # straight up: y grows downwards
    points[:, 5:9] = points[:, 9:10]
    changed, label = augment(points, torch.zeros(4000, dtype=torch.long), torch.Generator())
    upright = -changed[:, 9, 1] / changed[:, 9].norm(dim=-1)
    none = label == CLASSES.index("none")
    assert 0.2 < none.float().mean() < 0.3
    assert upright[none].max() < 0.35
    assert upright[~none].min() > 0.85


def test_the_exported_model_matches(tmp_path: Path) -> None:
    model = SignModel()
    export(model, tmp_path / "model.onnx")
    session = ort.InferenceSession(tmp_path / "model.onnx")
    for count in (1, 2, 5):
        points = hands(count)
        (output,) = session.run(None, {"points": points.numpy()})
        np.testing.assert_allclose(output, model(points).detach().numpy(), atol=1e-5)


def test_the_shared_fixture_is_current() -> None:
    """If this fails after changing the model, run `python -m handcast_ml.fixture`."""
    shared = json.loads((FIXTURES / "expected.json").read_text())
    assert shared["classes"] == list(CLASSES)
    points = np.array([row["points"] for row in shared["hands"]], np.float32)
    expected = np.array([row["probabilities"] for row in shared["hands"]])
    (output,) = ort.InferenceSession(FIXTURES / "untrained.onnx").run(None, {"points": points})
    np.testing.assert_allclose(output, expected, atol=1e-4)
    with torch.inference_mode():
        now = fixture_model()(torch.from_numpy(points)).numpy()
    np.testing.assert_allclose(now, expected, atol=1e-4)
