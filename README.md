# Agenthood

[![CI](https://github.com/fworks-tech/agenthood-site/actions/workflows/ci.yml/badge.svg)](https://github.com/fworks-tech/agenthood-site/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> A full AI engineering team that earns every merge.

Live at **[agenthood.flabs.tech](https://agenthood.flabs.tech)** · [Studio Playground](https://agenthood.flabs.tech/studio/playground) · [Docs](https://agenthood.flabs.tech/docs)

---

## What is Agenthood?

Agenthood is a 20-member AI society — planners, builders, reviewers, auditors, and more — each a portable Markdown skill file, plus a TypeScript runtime that runs them autonomously across your whole software lifecycle.

**Agenthood 4.6 is out.** Members and workflows are data now: register your own agents at runtime, declare a multi-step chain in `chains.yaml`, and every step keeps the traces, decisions, and provenance records the built-in Society already writes. Members carry no built-in provider preference: providers are tried in ascending configured `priority` (array order breaks ties), or the sole API key in your environment picks the provider when it identifies exactly one — a shared key such as `OPENCODE_API_KEY` (valid for both OpenCode and OpenCode Go) does not, and an ambiguous setup fails with guidance instead of silently picking one. MCP clients are supported via host-declared `mcpServers` (remote HTTP only on Vercel; stdio is explicitly unsupported in serverless).

Load them into **Claude Code, Copilot, Gemini CLI, Cursor, OpenCode**, or any runtime that supports skill files. Hand them a task, or let them run end to end.

No lock-in. No vendor-specific format. Setup in ~2 minutes. Every decision auditable.

---

## Features

- **20 specialized members** — architect, reviewer, tester, auditor, security, DevOps, and more
- **23 utility skills** — specialist capability files (docker, kubernetes, jira, postgres, and more) that activate on task match
- **Delegation chains** — chain agents together: tester → builder → reviewer → doorman
- **Composable workflows (4.0)** — register custom members and declare multi-step `chains.yaml` workflows
- **Skill contracts (4.0)** — `allowed-tools` and model/tool/dependency gating decide where a skill may run
- **Sandboxed scripts (4.0)** — bundled scripts run on pinned runtimes; scripts that require sandboxing run inside Docker or not at all
- **Autonomous runtime** — `npx agenthood run the-scribe "write a commit message"`
- **Multi-agent workspaces** — assemble a team, give one instruction, watch them collaborate; human checkpoints included
- **Decision intelligence** — tamper-evident audit trail with hash-chain provenance
- **Conventional commit enforcement** — zero tolerance for `fix stuff`
- **Agenthood Studio** — browser-based playground with multi-agent workspaces
- **7 LLM providers** — Anthropic, OpenAI, Groq, OpenRouter, Ollama, OpenCode, OpenCode Go
- **BYOK or zero-setup** — bring your own API key and your configured provider order decides, or use Studio with no key at all

---

## Quick Links

| Resource | URL |
|----------|-----|
| Live site | <https://agenthood.flabs.tech> |
| Studio Playground | <https://agenthood.flabs.tech/studio/playground> |
| Studio Workspaces | <https://agenthood.flabs.tech/studio/workspaces> |
| Documentation | <https://agenthood.flabs.tech/docs> |
| Academy | <https://agenthood.flabs.tech/academy> |
| ADRs | <https://agenthood.flabs.tech/adr> |
| Releases | <https://agenthood.flabs.tech/releases> |
| Upstream repo | <https://github.com/fworks-tech/agenthood> |

---

## Project Status

Agenthood is in **active development**. The skill file format is stable. The TypeScript runtime is the single supported runtime (see [ADR-008](docs/adr/ADR-008-typescript-runtime-over-python.md)).

See the [upstream releases](https://github.com/fworks-tech/agenthood/releases) for the latest changelog.

---

## Stack

| Layer | Tech |
|-------|------|
| Framework | Next.js (App Router) |
| Language | TypeScript |
| UI | Mantine UI + Tailwind CSS 4 |
| Deployment | Vercel |
| Test runner | Vitest + Playwright |
| LLM routing | agenthood runtime (`agenthood/dist/llm`) |

---

## Testing

```bash
npm test          # unit tests (Vitest)
npm run test:e2e  # end-to-end tests (Playwright)
```

| Suite | Runner | What it covers |
|-------|--------|----------------|
| Unit | Vitest | Error hierarchy, stream parsing, secret redaction, provider routing, tool schemas |
| E2E | Playwright | Config, conversations, playground, responsive layout, companion, error handling |

---

## Local development

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

The `predev` script runs `sync-docs.mjs`, `sync-news.mjs`, and `sync-skills.mjs` to fetch latest content from the agenthood repo. Requires network access to `raw.githubusercontent.com`.

---

## Staging environment

The `staging` branch maps to the staging deployment on Vercel:

1. Merge feature PRs to `main` as usual — production deploys from `main`.
2. To promote a change to staging without deploying to production, merge or cherry-pick it to `staging`. CI and E2E run on `staging` pushes, same as `main`.
3. In Vercel (Project Settings → Git → Production Branch), confirm `main` is production and add a branch alias so `staging` deploys get a stable URL (e.g. `staging.<domain>`).

Preview deployments are unchanged: every PR gets its own preview from Vercel.

## Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

Quick start:

1. Fork and clone this repo
2. `npm install`
3. `npm run dev` — runs sync scripts automatically
4. Create a branch: `type/issue-NUMBER-short-description`
5. Follow [Conventional Commits](https://www.conventionalcommits.org/)
6. Open a PR linked to an issue

> **Note:** Files under `content/` are auto-generated from the upstream `fworks-tech/agenthood` repo. Don't edit them directly — edit the upstream repo or the sync scripts.

---

## Architecture Decision Records

The full set lives in [`docs/adr/`](docs/adr/) — covering build-time docs sync, Studio architecture, provider routing, SSE telemetry, Turnstile gating, tool-execution replay, and more. Browse them rendered at [`/adr`](https://agenthood.flabs.tech/adr).

---

## Related repositories

| Repo | Purpose |
|------|---------|
| [fworks-tech/agenthood](https://github.com/fworks-tech/agenthood) | The Society — 20 member skill files, 23 utility skills, TypeScript runtime, CI workflows |
| [fworks-tech/flabs.tech](https://github.com/fworks-tech/flabs.tech) | Personal portfolio of the author |

---

## License

This project is licensed under the [MIT License](LICENSE).

---

*The Society is open to all who take the oath seriously. Membership is free. Standards are not.*
