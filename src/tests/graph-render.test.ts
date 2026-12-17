import { describe, expect, it } from "vitest"
import { edgeLines, MERGE_ARROW_GAP } from "../graph/render"

const edge = { fromX: 8, fromY: 25, toX: 22, toY: 125 }

describe("edge rendering", () => {
  it("draws a regular edge from the commit down to its parent", () => {
    const [bar] = edgeLines(edge, false)
    expect(bar!.h).toBeCloseTo(Math.hypot(14, 100))
    expect(bar!.pin.left + 1).toBe(15)
    expect(bar!.pin.top + bar!.h / 2).toBe(75)
    expect(bar!.rotate).toBeLessThan(0)
  })

  it("draws a merge edge from the second parent up to the merge commit", () => {
    const [, shaft, left, right] = edgeLines(edge, true)
    expect(shaft!.pin.top).toBe(edge.fromY + MERGE_ARROW_GAP)
    expect(left!.rotate).toBeGreaterThan(0)
    expect(right!.rotate).toBe(-left!.rotate)
  })

  it("stops the merge arrow below the merge node center", () => {
    const endY = edgeLines(edge, true)[1]!.pin.top

    expect(endY).toBeGreaterThan(edge.fromY)
    expect(endY).toBeLessThan(edge.toY)
  })
})
