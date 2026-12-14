import { describe, expect, it } from "vitest"
import { issueLabelStyle } from "../gui/label-color"

describe("issueLabelStyle", () => {
  it("uses GitHub's label colour as the pill background", () => {
    expect(issueLabelStyle("#d73a4a")["background-color"]).toBe("#d73a4a")
    expect(issueLabelStyle("#D73A4A")["background-color"]).toBe("#d73a4a")
    expect(issueLabelStyle("#d73a4a")["border-color"]).toBe("#d73a4a")
  })

  it("picks dark text on light colours and light text on dark colours, like GitHub", () => {
    expect(issueLabelStyle("#fbca04").color).toBe("#0d1117") // GitHub "help wanted" yellow
    expect(issueLabelStyle("#ffffff").color).toBe("#0d1117")
    expect(issueLabelStyle("#0075ca").color).toBe("#ffffff") // GitHub "documentation" blue
    expect(issueLabelStyle("#000000").color).toBe("#ffffff")
    expect(issueLabelStyle("#6e7681").color).toBe("#ffffff")
  })

  it("falls back to GitHub's neutral gray for invalid colours", () => {
    for (const invalid of ["", "red", "#fff", "#12345g", "d73a4a", "#d73a4a; background: url(x)"]) {
      expect(issueLabelStyle(invalid)["background-color"]).toBe("#6e7681")
    }
  })
})
