import type { GitCommit } from "../git/reader"
import type { GitClient, Result } from "./client"

export interface Repository {
  status: Result<"status">
  branches: Result<"branches">["branches"]
  remotes: readonly string[]
}

export type Action = "fetchAll" | "checkoutBranch" | "push" | "pull" | "continue" | "abort"
  | "checkoutCommit" | "cherryPick" | "revert" | "reset"

interface Plan extends DialogConfirmSpec {
  execute: () => Promise<{ ok: boolean }>
}

const modes = [
  { value: "soft", label: "Soft", description: "Move HEAD only. Keep staged and working tree changes." },
  { value: "mixed", label: "Mixed", description: "Unstage changes and keep the working tree." },
  { value: "hard", label: "Hard", description: "Discard staged and unstaged changes to tracked files. This cannot be undone." },
] as const

/** Choosing a target only prepares a plan. The caller must confirm before execution. */
export async function planAction(
  action: Action,
  repo: Repository,
  git: GitClient,
  dialog: DialogService,
  commit?: GitCommit,
): Promise<Plan | null> {
  const { status, remotes } = repo
  const { branch, inProgress } = status
  const current = branch ?? "detached HEAD"
  const dirty = status.clean ? "" : "\nUncommitted changes may be affected. Commit or stash them first."
  switch (action) {
    case "fetchAll":
      return {
        title: "Fetch all remotes?",
        body: "Download objects and update remote-tracking branches without pruning.",
        execute: () => git("fetchAll", {}),
      }
    case "pull":
      return {
        title: `Pull into ${current}?`,
        body: "Fast-forward only. Git will stop if the branches have diverged.",
        execute: () => git("pull", {}),
      }
    case "push": {
      if (!branch) throw new Error("Check out a branch before pushing.")
      if (!remotes.length) throw new Error("No configured remote to push to.")
      const remote = remotes.length === 1 ? remotes[0] : await dialog.SelectAsync({
        title: "Push to remote",
        options: remotes.map(value => ({ value, label: value })),
      })
      if (!remote) return null
      return {
        title: `Push ${branch} to ${remote}?`,
        body: `Update ${remote}/${branch} without force.`,
        execute: () => git("push", { branch, remote }),
      }
    }
    case "checkoutBranch": {
      const options = repo.branches.filter(b => !b.remote && !b.current)
        .map(b => ({ value: b.name, label: b.name }))
      if (!options.length) throw new Error("No other local branch to check out.")
      const target = await dialog.SelectAsync({ title: "Checkout branch", options })
      if (!target) return null
      return {
        title: `Check out ${target}?`,
        body: `Switch from ${current} to ${target}.${dirty}`,
        destructive: !status.clean,
        execute: () => git("checkoutBranch", { branch: target }),
      }
    }
    case "continue":
    case "abort":
      if (inProgress !== "cherry-pick" && inProgress !== "revert") return null
      return {
        title: `${action === "abort" ? "Abort" : "Continue"} ${inProgress}?`,
        body: action === "abort"
          ? "Discard the partial result and any conflict resolutions."
          : "Resolve and stage all conflicts before continuing.",
        destructive: action === "abort",
        execute: () => git("controlOperation", { operation: inProgress, action }),
      }
  }
  if (!commit) return null
  const { hash, subject } = commit
  const target = `${hash.slice(0, 10)} · ${subject}`
  switch (action) {
    case "checkoutCommit":
      return {
        title: "Check out commit?",
        body: `${target}\nThis detaches HEAD. New commits will not belong to a branch.${dirty}`,
        destructive: true,
        execute: () => git("checkoutCommit", { hash }),
      }
    case "cherryPick":
      return {
        title: `Cherry-pick onto ${current}?`, body: target,
        execute: () => git("cherryPick", { hash }),
      }
    case "revert":
      return {
        title: `Revert on ${current}?`, body: `Create a commit reversing ${target}.`,
        execute: () => git("revert", { hash }),
      }
    case "reset": {
      const choice = await dialog.SelectAsync({ title: `Reset ${current}`, options: [...modes] })
      const mode = modes.find(item => item.value === choice)
      if (!mode) return null
      return {
        title: `Reset ${current} to ${hash.slice(0, 10)}?`,
        body: `${subject}\n${mode.label}: ${mode.description}`,
        confirmLabel: `Reset ${mode.value}`,
        destructive: mode.value === "hard",
        execute: () => git("reset", { hash, mode: mode.value }),
      }
    }
  }
}
