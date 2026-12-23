/** What each person is asked to do, in order. */
export interface Step {
  /** Class name in the dataset. Held signs use HaGRID's names. */
  sign: string
  title: string
  how: string
  /** Hands that must be visible for a take to count. */
  hands: 0 | 1 | 2
  durationMs: number
  /** One entry per take. Variety here is what makes the model work for other people. */
  cues: string[]
}

const repeat = (count: number, cue: string) => Array.from({ length: count }, () => cue)

const oneHandCues = [
  ...repeat(5, 'Right hand'),
  ...repeat(5, 'Left hand'),
  ...repeat(2, 'Right hand, faster'),
  ...repeat(2, 'Left hand, slower'),
  'Either hand, lean back',
]

const heldCues = ['Right hand', 'Left hand', 'Either hand, lean back']
const MOVE_MS = 2000
const HOLD_MS = 1500
const NORMAL_MS = 60_000

export const SCRIPT: Step[] = [
  {
    sign: 'push',
    title: 'Push',
    how: 'Start with an open palm near your shoulder. Push it towards the camera once.',
    hands: 1,
    durationMs: MOVE_MS,
    cues: oneHandCues,
  },
  {
    sign: 'circle',
    title: 'Circle',
    how: 'Point one finger up and draw one full circle in the air.',
    hands: 1,
    durationMs: MOVE_MS,
    cues: oneHandCues,
  },
  {
    sign: 'pull_apart',
    title: 'Pull apart',
    how: 'Hold both open hands side by side, close but not touching. Pull them apart once.',
    hands: 2,
    durationMs: MOVE_MS,
    cues: [
      ...repeat(7, 'Normal speed'),
      ...repeat(3, 'Faster'),
      ...repeat(3, 'Slower'),
      ...repeat(2, 'Lean back'),
    ],
  },
  {
    sign: 'fist',
    title: 'Fist',
    how: 'Hold a closed fist up, fingers facing the camera.',
    hands: 1,
    durationMs: HOLD_MS,
    cues: heldCues,
  },
  {
    sign: 'palm',
    title: 'Open palm',
    how: 'Hold an open palm up with your fingers spread.',
    hands: 1,
    durationMs: HOLD_MS,
    cues: heldCues,
  },
  {
    sign: 'rock',
    title: 'Rock',
    how: 'Raise your index finger and pinky. Fold the other fingers.',
    hands: 1,
    durationMs: HOLD_MS,
    cues: heldCues,
  },
  {
    sign: 'call',
    title: 'Call me',
    how: 'Stretch out your thumb and pinky. Fold the other fingers.',
    hands: 1,
    durationMs: HOLD_MS,
    cues: heldCues,
  },
  {
    sign: 'three_gun',
    title: 'Three',
    how: 'Stretch out your thumb, index and middle finger. Fold the other two.',
    hands: 1,
    durationMs: HOLD_MS,
    cues: heldCues,
  },
  {
    sign: 'none',
    title: 'Normal movement',
    how: 'No signs now. Just move the way the screen suggests, for one minute at a time.',
    hands: 0,
    durationMs: NORMAL_MS,
    cues: [
      'Talk and use your hands, as if telling a story',
      'Touch your face, hair, glasses or clothes',
      'Take a drink, check your phone, pick things up',
      'Type, write, scratch, stretch',
      'Wave, clap, point at things around you',
    ],
  },
]

/** A two-minute run through every sign, for trying the tool. Marked as practice in the file. */
export const PRACTICE_SCRIPT: Step[] = SCRIPT.map((step) => ({
  ...step,
  durationMs: Math.min(step.durationMs, 2000),
  cues: step.cues.slice(0, 1),
}))
