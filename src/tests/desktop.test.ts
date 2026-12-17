import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"
import { beforeAll, describe, expect, it, vi } from "vitest"
import { build } from "vite"
import pkg from "../../package.json"
import { PANEL_ID, PLUGIN_ID } from "../shared/ids"

// Exercise the actual CommonJS entry with only the two modules Desktop supplies.
let code: string
beforeAll(async () => {
  const result = await build({ logLevel: "silent", build: { write: false } })
  const output = Array.isArray(result) ? result[0] : result
  if (!output || !("output" in output)) throw new Error("Missing Desktop output")
  const entry = output.output[0]
  expect(entry.fileName).toBe("init.js")
  code = entry.code
})

const commit = {
  hash: "a".repeat(40), parents: [], subject: "First commit", author: "A", timestamp: 0,
}
const status = { branch: "main", head: commit.hash, clean: true, inProgress: null }

function desktop() {
  const responses: Record<string, unknown> = {
    history: { root: "/repo", commits: [commit] },
    branches: { branches: [] }, tags: { tags: [] }, status, remotes: { remotes: ["origin"] },
    branchesContaining: { branches: [] }, commitFiles: { files: [], truncated: false },
    commitPatch: { patch: "@@ -1 +1 @@\n-old\n+new\n" }, push: { ok: true }, reset: { ok: true },
  }
  const rpc = vi.fn(async (_id: string, method: string) => {
    if (!(method in responses)) throw new Error(`Unexpected call to ${method}`)
    return { ok: true, json: { output: responses[method] } }
  })
  const confirm = vi.fn(async () => false)
  const open = vi.fn()
  const services = {
    Server: { RpcAsync: rpc }, Servers: { Current: () => "local" }, Layout: { OpenPanel: open },
    Dialog: { ConfirmAsync: confirm, SelectAsync: async () => "hard" }, Toast: { Success: vi.fn() },
  }
  const controls = new Map<string, () => Promise<void>>()
  const ui = new Proxy({}, {
    get: (_, key) => (props: {
      text?: string; label?: string; onPress?: () => Promise<void>; renderRow?: (i: number) => void; count?: number
    } = {}) => {
      if (props.onPress) controls.set(props.text ?? props.label!, props.onPress)
      if (key === "virtualList" && props.count) props.renderRow!(0)
      return props
    },
  })
  const modules = { "@opencode/ui": ui, "@opencode/plugin": { defineWindow: (setup: unknown) => setup } }
  const tasks: Promise<void>[] = []
  const context = {
    module: { exports: vi.fn<(ctx: unknown) => void>() },
    require: (id: keyof typeof modules) => modules[id],
    task: { defer: (fn: () => Promise<void>) => tasks.push(fn()) },
  }
  runInNewContext(code, context)
  let command!: { run: () => void; bind: string }
  let panel!: { id: string; render: (view: unknown, props: unknown) => void; onClose: (props: unknown) => void }
  const signal = { Version: () => 0, Fire: vi.fn(), Connect: () => ({ Disconnect: vi.fn() }) }
  context.module.exports({
    GetService: (name: keyof typeof services) => services[name],
    CreateSignal: () => signal,
    CreateEditor: () => ({ Changed: signal, Submitted: signal, Version: () => 0, Text: () => "" }),
    AddPanel: (spec: typeof panel) => { panel = spec },
    AddCommand: (spec: typeof command) => { command = spec },
  })
  const props = { sessionId: "session", directory: "/repo", width: 480 }
  const view = { Memo: (_key: string, _version: string, fn: () => unknown) => fn() }
  async function render() {
    controls.clear()
    panel.render(view, props)
    await Promise.all(tasks)
    panel.render(view, props)
  }
  async function press(label: string) {
    await controls.get(label)!()
    await render()
  }
  return { render, press, controls, command, panel, open, rpc, confirm, props, responses }
}

describe("Desktop plugin", () => {
  it("exports a matching manifest and registers the native panel and shortcut", () => {
    const manifest = readFileSync(pkg.exports["./gui-experimental"], "utf8")
    expect(manifest).toContain(`id = "${PLUGIN_ID}"`)
    expect(manifest).toContain(`version = "${pkg.version}"`)
    expect(manifest).toContain('entry = "dist/init.js"')
    expect(manifest).toContain('capabilities = ["server-write"]')
    const host = desktop()
    expect(host.panel.id).toBe(PANEL_ID)
    expect(host.command.bind).toBe("mod+shift+g")
    host.command.run()
    expect(host.open).toHaveBeenCalledWith(PANEL_ID)
  })

  it("loads once per panel, scopes requests and opens the selected commit's patch", async () => {
    const host = desktop()
    await host.render()
    expect(host.rpc).toHaveBeenCalledWith(PLUGIN_ID, "history",
      { directory: "/repo", limit: 300, offset: 0, query: "", branch: null },
      expect.objectContaining({ directory: "/repo", server: "local" }))
    await host.press(commit.subject)
    await host.press("Full patch")
    expect(host.rpc).toHaveBeenCalledWith(PLUGIN_ID, "commitPatch",
      { directory: "/repo", hash: commit.hash }, expect.anything())
    expect(host.controls.has("← Files")).toBe(true)
    expect(host.rpc.mock.calls.filter(([, method]) => method === "history")).toHaveLength(1)
    host.panel.onClose(host.props)
    await host.render()
    expect(host.controls.has(commit.subject)).toBe(true)
  })

  it("never executes a cancelled hard reset", async () => {
    const host = desktop()
    await host.render()
    await host.press(commit.subject)
    await host.press("Reset…")
    expect(host.confirm).toHaveBeenCalledWith(expect.objectContaining({
      destructive: true, confirmLabel: "Reset hard", body: expect.stringContaining("cannot be undone"),
    }))
    expect(host.rpc.mock.calls.some(([, method]) => method === "reset")).toBe(false)
  })

  it("rechecks HEAD after confirmation and refuses a stale action", async () => {
    const host = desktop()
    await host.render()
    host.confirm.mockResolvedValue(true)
    host.responses.status = { ...status, head: "b".repeat(40) }
    await host.press("Push")
    expect(host.confirm).toHaveBeenCalledOnce()
    expect(host.rpc.mock.calls.some(([, method]) => method === "push")).toBe(false)
  })

  it("sends a confirmed action once to the chosen repository", async () => {
    const host = desktop()
    await host.render()
    host.confirm.mockResolvedValue(true)
    await host.press("Push")
    expect(host.rpc).toHaveBeenCalledWith(PLUGIN_ID, "push",
      { directory: "/repo", branch: "main", remote: "origin" }, expect.anything())
    expect(host.rpc.mock.calls.filter(([, method]) => method === "push")).toHaveLength(1)
  })
})
