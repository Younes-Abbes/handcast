from handcast_api.db import Model, Rollout


def pick_model(rollout: Rollout | None, roll: float) -> Model | None:
    """Choose a new session's model. `roll` is a random number from 0 up to, not including, 1.

    None means the browser should use the model bundled with the site.
    """
    if rollout is None:
        return None
    challenger = rollout.challenger
    if challenger and not challenger.revoked and roll * 100 < rollout.challenger_percent:
        return challenger
    champion = rollout.champion
    return champion if champion and not champion.revoked else None
