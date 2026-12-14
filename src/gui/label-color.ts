/** Fallback matching GitHub's neutral label gray. */
const FALLBACK_COLOR = "#6e7681"

export interface IssueLabelStyle {
  readonly "background-color": string
  readonly color: string
  readonly "border-color": string
}

function relativeLuminance(r: number, g: number, b: number): number {
  const channel = (value: number): number => {
    const scaled = value / 255
    return scaled <= 0.04045 ? scaled / 12.92 : Math.pow((scaled + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/**
 * Style for an issue label pill in GitHub's label colour, with black or
 * white text — whichever contrasts more against the colour, as GitHub
 * itself chooses. Anything that is not a `#rrggbb` colour (the server only
 * ever sends validated hex, but stay defensive) falls back to gray.
 */
export function issueLabelStyle(color: string): IssueLabelStyle {
  const match = /^#([0-9a-fA-F]{6})$/.exec(color.trim())
  const background = match ? `#${(match[1] ?? "").toLowerCase()}` : FALLBACK_COLOR
  const hex = background.slice(1)
  const luminance = relativeLuminance(
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  )
  // WCAG contrast ratios against black (L = 0) and white (L = 1) text.
  const contrastOnBlack = (luminance + 0.05) / 0.05
  const contrastOnWhite = 1.05 / (luminance + 0.05)
  return {
    "background-color": background,
    color: contrastOnBlack >= contrastOnWhite ? "#0d1117" : "#ffffff",
    "border-color": background,
  }
}
