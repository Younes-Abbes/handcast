import numpy as np
import pytest

from handcast_ml.hagrid import check_people, hands_in, label_of
from handcast_ml.signs import CLASSES, NONE
from handcast_ml.train import NONE_INDEX, fired, pick_threshold, scores

POINTS = [[0.0, 0.0]] * 21


def test_unused_gestures_count_as_none() -> None:
    assert CLASSES[label_of("rock")] == "rock"
    assert CLASSES[label_of("peace")] == NONE
    assert CLASSES[label_of("no_gesture")] == NONE


def test_hands_without_all_points_are_skipped() -> None:
    record = {"user_id": "a", "labels": ["fist", "no_gesture"], "hand_landmarks": [[], POINTS]}
    assert hands_in(record) == [("no_gesture", POINTS)]
    assert hands_in({"user_id": "a", "labels": ["fist"], "hand_landmarks": None}) == []


def test_hands_without_a_person_are_skipped() -> None:
    record = {"user_id": None, "labels": ["fist"], "hand_landmarks": [POINTS]}
    assert hands_in(record) == []


def test_a_person_in_two_splits_is_refused() -> None:
    check_people({"train": {"a"}, "val": {"b"}, "test": {"c"}})
    with pytest.raises(ValueError, match="both train and test"):
        check_people({"train": {"a"}, "val": {"b"}, "test": {"a"}})


def test_unsure_hands_cast_nothing() -> None:
    probabilities = np.array([[0.9, 0, 0, 0, 0, 0.1], [0.4, 0.3, 0, 0, 0, 0.3]])
    assert fired(probabilities, 0.5).tolist() == [0, NONE_INDEX]


def test_the_threshold_limits_false_fires() -> None:
    probabilities = np.random.default_rng(0).dirichlet(np.ones(len(CLASSES)) * 0.2, 10_000)
    label = np.full(len(probabilities), NONE_INDEX)
    threshold = pick_threshold(probabilities, label)
    assert scores(fired(probabilities, threshold), label)["false_fires"] <= 0.0051


def test_scores() -> None:
    label = np.array([0, 0, 1, NONE_INDEX])
    result = scores(np.array([0, 1, 1, 0]), label)
    assert result["false_fires"] == 1
    assert result["per_class"]["fist"] == pytest.approx(
        {"precision": 0.5, "recall": 0.5, "f1": 0.5}
    )
