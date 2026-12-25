"""Turns HaGRID's annotation file into arrays of hand points.

uv run python -m handcast_ml.hagrid

Every gesture we do not use becomes an example of "none". People make those shapes too,
and a model that has never seen them would have to guess one of ours.
"""

import json
import random
import zipfile
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray

from handcast_ml.signs import CLASSES, LANDMARKS, NONE, SIGNS

DATA = Path(__file__).parents[3] / "data" / "hagrid"
SPLITS = ("train", "val", "test")
# Hands kept per file. Only training is capped, to keep a run to a few minutes.
TRAIN_SIGN_CAP = 12_000
TRAIN_NONE_CAP = 3_000
# HaGRID's name for a hand that is resting or doing something else.
RESTING = "no_gesture"


@dataclass(frozen=True)
class Hands:
    """x and y are fractions of the picture's width and height. HaGRID omits the picture size."""

    points: NDArray[np.float32]  # hands, 21, 2
    label: NDArray[np.int64]  # index into CLASSES
    source: NDArray[np.str_]  # the gesture HaGRID says this is
    person: NDArray[np.str_]

    def __len__(self) -> int:
        return len(self.label)


def label_of(gesture: str) -> int:
    return CLASSES.index(gesture if gesture in SIGNS else NONE)


def hands_in(record: dict[str, Any]) -> list[tuple[str, list[list[float]]]]:
    """The hands of one picture that MediaPipe found completely.

    About a thousand training hands have no person ID. They are dropped, because nothing shows
    that the same people are not in the test set.
    """
    if not record["user_id"]:
        return []
    found = zip(record["labels"], record.get("hand_landmarks") or [], strict=False)
    return [(gesture, points) for gesture, points in found if len(points) == LANDMARKS]


def read_file(split: str, gesture: str) -> tuple[list[Any], list[str], list[str]]:
    with zipfile.ZipFile(DATA / "annotations.zip") as archive:
        records = json.loads(archive.read(f"annotations/{split}/{gesture}.json"))
    rows = [(p, g, r["user_id"]) for r in records.values() for g, p in hands_in(r)]
    if split == "train":
        random.Random(gesture).shuffle(rows)  # noqa: S311 - not for security
        cap = TRAIN_SIGN_CAP if gesture in SIGNS else TRAIN_NONE_CAP
        resting = [row for row in rows if row[1] == RESTING]
        rows = [row for row in rows if row[1] != RESTING][:cap] + resting[:TRAIN_NONE_CAP]
    return [r[0] for r in rows], [r[1] for r in rows], [r[2] for r in rows]


def gestures(split: str) -> list[str]:
    with zipfile.ZipFile(DATA / "annotations.zip") as archive:
        paths = [Path(name) for name in archive.namelist()]
    return sorted(p.stem for p in paths if p.suffix == ".json" and p.parent.name == split)


def load(split: str) -> Hands:
    with np.load(DATA / f"{split}.npz") as file:
        return Hands(**{name: file[name] for name in ("points", "label", "source", "person")})


def check_people(people: dict[str, set[str]]) -> None:
    """The same person in training and test would inflate every score."""
    for first, second in (("train", "val"), ("train", "test"), ("val", "test")):
        if shared := people[first] & people[second]:
            raise ValueError(f"{len(shared)} people are in both {first} and {second}")


def main() -> None:
    people = {}
    for split in SPLITS:
        names = gestures(split)
        # Three at a time: each file needs about a gigabyte while it is parsed.
        with ProcessPoolExecutor(3) as pool:
            parts = list(pool.map(read_file, [split] * len(names), names))
        source = np.array([g for part in parts for g in part[1]])
        person = np.array([p for part in parts for p in part[2]])
        points = np.concatenate([np.array(part[0], np.float32) for part in parts if part[0]])
        label = np.array([label_of(g) for g in source])
        people[split] = set(person.tolist())
        np.savez(DATA / f"{split}.npz", points=points, label=label, source=source, person=person)
        counts = dict(
            zip(CLASSES, np.bincount(label, minlength=len(CLASSES)).tolist(), strict=True)
        )
        print(f"{split}: {len(label)} hands, {len(people[split])} people, {counts}", flush=True)
    check_people(people)


if __name__ == "__main__":
    main()
