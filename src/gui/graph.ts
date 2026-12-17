import type { GitCommit, GitTag } from "../git/reader"
import { layoutGraph } from "../graph/layout"
import type { BranchLabel } from "../shared/branches"
import { assignGraphColors, branchColorMap, edgeColorKey, laneColor } from "./colors"

export const ROW_HEIGHT = 50
interface Segment {
  from: number
  to: number
  start: number
  end: number
  merge: boolean
  ink: string
}

export function branchText(label: BranchLabel) {
  return [label.name, ...label.remotes].join(" · ")
}

/** Split lanes at row boundaries so Desktop can virtualize each row independently. */
export function graphRows(
  commits: readonly GitCommit[],
  branches: readonly BranchLabel[],
  tags: readonly GitTag[],
  head: string | null,
) {
  const rows = layoutGraph(commits)
  const lastLane = Math.max(0, ...rows.map(row => row.lane))
  const colors = branchColorMap(branches.map(branch => branch.name))
  const tips = new Map<string, string>()
  const refs = new Map<string, string[]>()
  function label(hash: string, text: string) {
    const labels = refs.get(hash) ?? []
    labels.push(text)
    refs.set(hash, labels)
  }
  if (head) label(head, "HEAD")
  for (const branch of branches) {
    label(branch.hash, branchText(branch))
    if (!tips.has(branch.hash) || branch.current) tips.set(branch.hash, colors.get(branch.name)!)
  }
  for (const tag of tags) label(tag.hash, `tag: ${tag.name}`)
  const paint = assignGraphColors(rows, tips, laneColor)
  const pending = new Map<number, string>()

  return rows.map((row, index) => {
    const color = paint.rows.get(row.hash)!
    const segments: Segment[] = []
    for (const [lane, ink] of pending) {
      const end = lane === row.lane ? ROW_HEIGHT / 2 : ROW_HEIGHT
      segments.push({ from: lane, to: lane, start: 0, end, merge: false, ink })
    }
    pending.delete(row.lane)
    for (const edge of row.edges) {
      const ink = paint.edges.get(edgeColorKey(row.hash, edge.parent))!
      segments.push({ from: row.lane, to: edge.toLane, start: ROW_HEIGHT / 2, end: ROW_HEIGHT, merge: edge.merge, ink })
      pending.set(edge.toLane, ink)
    }
    return {
      commit: commits[index]!, color, refs: refs.get(row.hash)?.join("  ·  ") ?? "",
      segments, lane: row.lane, lastLane, merge: row.merge, head: head === row.hash,
    }
  })
}
