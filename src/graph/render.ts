/** Vertical gap between a merge node center and the tip of its incoming arrow. */
export const MERGE_ARROW_GAP = 10

export interface EdgeEndpoints {
  /** Horizontal position of the commit at the top of the edge. */
  readonly fromX: number
  /** Vertical position of the commit at the top of the edge. */
  readonly fromY: number
  /** Horizontal position of the parent at the bottom of the edge. */
  readonly toX: number
  /** Vertical position of the parent at the bottom of the edge. */
  readonly toY: number
}

/** A native two-point-wide bar rotated about its center to join the two points. */
export function line({ fromX, fromY, toX, toY }: EdgeEndpoints) {
  const dx = toX - fromX
  const dy = toY - fromY
  const h = Math.sqrt(dx * dx + dy * dy)
  return {
    w: 2, h,
    pin: { left: (fromX + toX) / 2 - 1, top: (fromY + toY - h) / 2 },
    rotate: -Math.atan2(dx, dy) * 180 / Math.PI,
  }
}

/** History runs downward; a merge arrow points back up into the merge commit. */
export function edgeLines(edge: EdgeEndpoints, merge: boolean) {
  if (!merge) return [line(edge)]
  const tip = edge.fromY + MERGE_ARROW_GAP
  return [
    line({ ...edge, fromY: tip + 5 }),
    line({ ...edge, fromY: tip, toY: tip + 6, toX: edge.fromX }),
    ...[-4, 4].map(dx => line({ ...edge, fromY: tip, toY: tip + 5, toX: edge.fromX + dx })),
  ]
}
