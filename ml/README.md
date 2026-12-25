# The sign model

Recognises five held signs (fist, palm, rock, call, three_gun) from the 21 hand points the browser tracks, or answers "none". It is a small network of 22,790 parameters that looks at one frame. The three movement signs need recordings and a model that sees time, so they come later.

```sh
# Put HaGRID's annotation file (719 MB, no pictures) at data/hagrid/annotations.zip. Link in its README:
# https://github.com/hukenovs/hagrid
cd ml
uv run python -m handcast_ml.hagrid   # under a minute
uv run python -m handcast_ml.train    # about two minutes on a laptop, no GPU
uv run pytest
```

Each run writes `data/models/held-<checksum>/` with the ONNX file and a report. That folder is not in Git.

## Results

Version `held-ce9e0cdc8ce2`, on 201,131 hands from 4,107 people who are not in the training data:

| | |
|---|---|
| Macro F1 | 0.989 |
| Hands that are not a sign but fire one | 0.22% |
| Same, resting hands only | 0.05% |
| Signs recognised when tilted 30° / 45° / 60° | 98% / 81% / 24% |
| Time per frame in desktop Chromium (first version, same size) | about 0.1 ms |

**These are photos, not webcam video.** The number that matters, false casts per minute of normal movement, needs recordings and has not been measured.

## Choices worth knowing

- **Split by person.** The code refuses to train if a person is in two splits. About a thousand training hands have no person ID and are dropped. HaGRID uses two styles of ID, so it could hold the same person twice under different ones. We cannot check that.
- **28 other gestures are used as "none".** People make those shapes too.
- **Hands on their side count as "none".** The first version gave a wrong sign for 12% of signs turned 90°. Training on turned hands brought that to 0.03%. The weakness was found on the test people, so treat the scores for turned hands as slightly optimistic.
- **Picture shape is unknown.** HaGRID gives points as fractions of a picture whose size it omits. Training covers 9:16 to 16:9, and the report scores each: they differ by less than 0.001.
- **The model normalises its own input,** so the browser cannot do it differently. `fixtures/` holds an untrained model and its answers, and both Python and the browser code are tested against them.

## Licence

HaGRID's [licence](https://github.com/hukenovs/hagrid/blob/master/license/en_us.pdf) allows sharing adapted material with credit and under the same terms. Trained files are therefore not published here until that is settled. No HaGRID data is in this repository.
