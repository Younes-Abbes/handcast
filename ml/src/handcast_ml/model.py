"""The held-sign model: one hand in, one probability per class out."""

import math
from pathlib import Path

import torch
from torch import Tensor, nn

from handcast_ml.signs import CLASSES, LANDMARKS, NONE

WRIST = 0
KNUCKLES = (5, 9, 13, 17)
TURNED_AWAY = 0.25  # share of training hands


def normalise(points: Tensor) -> Tensor:
    """Wrist at the origin, one hand size as the unit. Position and distance drop out.

    The size is the longest wrist-to-knuckle distance: no single one, because each shrinks
    when the hand turns away from the camera.
    """
    centred = points - points[:, WRIST : WRIST + 1]
    size = centred[:, KNUCKLES].square().sum(-1).amax(-1).sqrt()
    return (centred / size.clamp(min=1e-6)[:, None, None]).clamp(-5, 5)


class SignModel(nn.Module):
    """Takes raw points in pixels. Normalising here, inside the exported file, means the browser
    cannot prepare its input differently from training."""

    def __init__(self, width: int = 128) -> None:
        super().__init__()
        self.layers = nn.Sequential(
            nn.Linear(LANDMARKS * 2, width),
            nn.ReLU(),
            nn.Dropout(0.1),
            nn.Linear(width, width),
            nn.ReLU(),
            nn.Dropout(0.1),
            nn.Linear(width, len(CLASSES)),
        )

    def logits(self, points: Tensor) -> Tensor:
        logits: Tensor = self.layers(normalise(points).flatten(1))
        return logits

    def forward(self, points: Tensor) -> Tensor:
        probabilities: Tensor = self.logits(points).softmax(-1)
        return probabilities


def augment(points: Tensor, label: Tensor, generator: torch.Generator) -> tuple[Tensor, Tensor]:
    """Covers what differs between HaGRID's photos and a webcam."""
    count = len(points)

    def uniform(low: float, high: float) -> Tensor:
        return torch.rand(count, generator=generator) * (high - low) + low

    # HaGRID omits the picture size, so the true width-to-height ratio is unknown (9:16 to 16:9).
    stretch = uniform(math.log(9 / 16), math.log(16 / 9)).exp()
    # Either hand must work, and the tracker sometimes swaps left and right.
    mirror = torch.where(uniform(0, 1) < 0.5, -1.0, 1.0)
    x, y = points[..., 0] * (stretch * mirror)[:, None], points[..., 1]
    # Signs are made with the hand up. HaGRID has few hands on their side or upside down, and
    # without them the model guesses a sign, so some are turned that far and labelled "none".
    away = uniform(0, 1) < TURNED_AWAY
    side = torch.where(uniform(0, 1) < 0.5, -1.0, 1.0)
    degrees = torch.where(away, side * uniform(75, 180), uniform(-25, 25))
    label = torch.where(away, CLASSES.index(NONE), label)
    angle = torch.deg2rad(degrees)[:, None]
    turned = torch.stack(
        (x * angle.cos() - y * angle.sin(), x * angle.sin() + y * angle.cos()), dim=-1
    )
    # Tracked points shake from frame to frame by a few percent of the hand.
    size = (turned[:, 9] - turned[:, WRIST]).norm(dim=-1)[:, None, None]
    shaken = turned + torch.randn(turned.shape, generator=generator) * 0.02 * size
    return shaken, label


def export(model: SignModel, path: Path) -> None:
    model.eval()
    torch.onnx.export(
        model,
        (torch.rand(2, LANDMARKS, 2),),
        path,
        input_names=["points"],
        output_names=["probabilities"],
        dynamic_shapes=({0: "hands"},),
        external_data=False,
        verbose=False,
    )
