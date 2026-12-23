/** A 2D hand point. Both axes must share one unit (pixels), or angles distort. */
export interface Point {
  x: number
  y: number
}

export const LANDMARK_COUNT = 21

const WRIST = 0
const THUMB_JOINT = 2
const THUMB_TIP = 4
const MIDDLE_KNUCKLE = 9
const PINKY_KNUCKLE = 17
/** [knuckle, middle joint, tip] for index, middle, ring and pinky. */
const FINGERS = [
  [5, 6, 8],
  [9, 10, 12],
  [13, 14, 16],
  [17, 18, 20],
] as const

/** How far the tip reaches past the middle joint, relative to the wrist. */
const FINGER_REACH = 1.12
/** How straight a finger is: tip-to-knuckle distance over its folded length. */
const FINGER_STRAIGHTNESS = 0.9
/** Resting hands mostly point down or sideways, so a cast must point up (0.7 is about 45 degrees). */
const MIN_UPRIGHT = 0.7
/** Gap between index and pinky tips over the gap between their knuckles. Resting fingers close up. */
const MIN_SPREAD = 1.3
/** A tucked thumb ends near the pinky side of the palm; an open one does not. */
const THUMB_REACH = 1.05

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function fingerExtended(hand: readonly Point[], [knuckle, joint, tip]: (typeof FINGERS)[number]) {
  const wrist = hand[WRIST]!
  const k = hand[knuckle]!
  const j = hand[joint]!
  const t = hand[tip]!
  const reaches = distance(wrist, t) > distance(wrist, j) * FINGER_REACH
  const straight = distance(k, t) > (distance(k, j) + distance(j, t)) * FINGER_STRAIGHTNESS
  return reaches && straight
}

function pointsUp(hand: readonly Point[]) {
  const wrist = hand[WRIST]!
  const knuckle = hand[MIDDLE_KNUCKLE]!
  // Image y grows downwards.
  return wrist.y - knuckle.y > distance(wrist, knuckle) * MIN_UPRIGHT
}

function fingersSpread(hand: readonly Point[]) {
  return distance(hand[8]!, hand[20]!) > distance(hand[5]!, hand[17]!) * MIN_SPREAD
}

/** Phase 0 rule: hand up, fingers straight and spread, thumb out. Replaced by a trained model later. */
export function isOpenPalm(hand: readonly Point[]): boolean {
  if (hand.length !== LANDMARK_COUNT) return false
  const pinkySide = hand[PINKY_KNUCKLE]!
  const thumbOut =
    distance(hand[THUMB_TIP]!, pinkySide) > distance(hand[THUMB_JOINT]!, pinkySide) * THUMB_REACH
  return thumbOut && pointsUp(hand) && fingersSpread(hand) && FINGERS.every((finger) => fingerExtended(hand, finger))
}

/** Centre of the palm and its size, used to place and scale effects. */
export function palmAnchor(hand: readonly Point[]): { center: Point; size: number } {
  const wrist = hand[WRIST]!
  const knuckle = hand[MIDDLE_KNUCKLE]!
  return {
    center: { x: (wrist.x + knuckle.x) / 2, y: (wrist.y + knuckle.y) / 2 },
    size: distance(wrist, knuckle),
  }
}
