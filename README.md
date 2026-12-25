# Handcast

Cast live effects with hand signs. Open your palm to the camera and it catches fire.

Everything runs in the browser: video never leaves your device.

**Status:** first version. One effect, triggered by a hand-written rule. Next: a trained model, then a pipeline that releases new models to 10% of sessions and rolls them back automatically.

## Run it

Needs Node 24 or newer.

```sh
cd apps/web
npm install
npm run dev
```

The first start downloads the hand tracking model (8 MB) and checks its checksum.

## Test it

```sh
npm run lint && npm run typecheck && npm test
npx playwright install chromium
npm run build && npm run test:e2e
```

The browser tests run the production build with a fake webcam. One hand in the picture points up and one points down, and only the first may catch fire.

## Record training data

Open `/record.html` ([live](https://younes-abbes.github.io/handcast/record.html) once deployed). It guides one person through eight signs and five minutes of normal movement, in about 15 minutes.

- Files hold hand points, timing, lighting and a random ID. No video, sound or names, and nothing is uploaded: you download the file at the end.
- Every take is saved in the browser as it finishes, so a session can be continued after a crash.
- Someone recording twice must enter their ID again. Training and test data are split by person, so one person with two IDs would inflate the score.
- Takes where the hand was lost are repeated, but kept and marked `usable: false`, so tracking problems stay visible.
- Add `?practice` for a two-minute trial. Its files are marked as practice.

Keep the files in `data/`, which git ignores. To delete someone's data, remove every file with their ID in its name.

## Run the backend

`services/api` tells each new session which model to load. Nothing calls it yet: the site works without it, and always will.

You need Docker, [k3d](https://k3d.io), kubectl and [Helm](https://helm.sh). On Windows, use Git Bash.

```sh
deploy/local.sh        # a local cluster at http://localhost:8080/docs
deploy/smoke.sh        # try a 50% rollout and a revoked model on it
deploy/local.sh down   # delete it
```

To work on the service itself, you need [uv](https://docs.astral.sh/uv/) and Docker, which runs a real Postgres for the tests:

```sh
cd services/api
uv run pytest
```

## AWS

`infra/` describes one server running k3s in Stockholm. There is no SSH port: admin access goes through AWS Session Manager.

You need Terraform, the AWS CLI, and for a shell on the server the [Session Manager plugin](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html).

```sh
# Once per AWS account: the bucket for Terraform's state
terraform -chdir=infra/bootstrap init && terraform -chdir=infra/bootstrap apply

infra/tf.sh plan
infra/tf.sh apply

infra/server.sh start    # or stop, status, shell
```

On its first boot the server installs Argo CD, which then follows `deploy/argocd` on `main`. After each merge that touches the backend, GitHub Actions tests, scans and publishes the `api` image and commits its digest to `deploy/charts/handcast/values-aws.yaml`. Argo CD sees the commit within a few minutes and rolls it out. To roll back, revert that commit.

The database is copied to a private S3 bucket once a day, or at the next start if the server was off. To restore one, in `infra/server.sh shell`:

```sh
aws s3 cp s3://handcast-backups-<account>/<file>.dump /tmp/restore.dump
sudo k3s kubectl -n handcast exec -i postgres-0 -- \
  pg_restore -U handcast -d handcast --clean --if-exists --exit-on-error < /tmp/restore.dump
```

It costs about $0.11 an hour while running and about $6 a month while stopped (prices from December 2026). It stops by itself at 01:00 Tunis time. Set `nightly_stop = false` to keep it up.

The known weakness: one server is one point of failure. The site keeps working without it.

## Train the model

`ml/` trains the network that will replace the palm rule. Results and limits are in [ml/README.md](ml/README.md). The site does not use it yet.

## How a frame becomes fire

1. `src/tracking` finds 21 points per hand with MediaPipe, in a web worker.
2. `src/signs/openPalm.ts` checks the pose: hand up, fingers straight and spread, thumb out.
3. `src/signs/holdGate.ts` waits until the sign is held for 180 ms, which stops accidental casts.
4. `src/effects/flame.ts` draws the fire with a WebGL shader.

## How good is the rule?

Measured on [HaGRID](https://github.com/ai-forever/hagrid) hand points: 1,500 open palms and 2,031 relaxed hands. HaGRID doesn't include the photo shape needed to undo distortion, so each figure is a range over portrait (3:4) and landscape (4:3).

| Single frame, before the hold | Fires |
| --- | --- |
| Open palm (should fire) | 95 to 99% |
| Relaxed hand (should not) | 3.5 to 6.6% |
| "OK" sign (should not) | 1.5 to 25% |

The thresholds were tuned on this same sample, so treat these as optimistic. This is the score the trained model has to beat.
