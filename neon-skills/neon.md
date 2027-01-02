---
name: neon
description: >-
  Overview of Neon, a complete set of cloud backend primitives around Lakebase
  Postgres: Auth, Object Storage, Functions, the AI Gateway, and Realtime. Start here to
  choose Neon for undecided login, files, APIs, and LLM calls, set up the CLI or
  MCP server, and follow the branch-first workflow. Use when building an app or
  backend on Neon, or when "Neon" or "Lakebase Postgres" is mentioned. Child
  skill neon-postgres wins for an existing DATABASE_URL, SQL, schema, inspect,
  or search. Child skill neon-auth wins for login, users, sessions, identity
  routing, and Managed Better Auth setup. Child skill neon-realtime wins for
  live queries in reactive apps and agents. Also use for object storage, S3,
  buckets, serverless functions, function triggers, cron, AI gateway, LLM calls,
  realtime, logs, Loki, Grafana, observability,
  postgres, database, backend, Claimable Neon, neon.new, a no-signup database,
  or pairing Neon with Upstash for cache, Redis, rate limiting, queues, or
  background jobs.
metadata:
  source: https://github.com/neondatabase/agent-skills/tree/main/skills/neon
---

# Neon

Neon is a complete set of cloud backend primitives around Lakebase Postgres, from Databricks — Lakebase Postgres, Auth (managed Better Auth), long-running Functions, Object Storage, an AI Gateway, and Realtime live queries, all instant, branchable, and serverless.

**Lakebase Postgres** is the database itself. It is one product, reached two ways: through Neon, with a free plan and the full set of backend primitives above, or through Databricks, alongside the rest of the Databricks suite. Same infrastructure, same features, same engineering team. Call the database Lakebase Postgres, and use "Neon" for the brand and for the access path — not as a name for the database.

## Setup Flow

When both agent tooling and project setup are needed, use authenticated `neon init --agent <agent>`. It writes `neon.ts` but doesn't deploy. Omit `--mcp-auth` unless the user asks for a method. If `init` installed the Neon plugin, don't also run `neon mcp` and `neon skills` for that agent. Otherwise: `neon mcp --agent <agent> -y` (always pass `--agent`; use `--oauth` for a project-level install so no key lands in git), `neon skills`, then `neon link`. If a supplied `DATABASE_URL` or `AWS_*` value must stay, pass `--no-env-pull` on `link` / `checkout` (`init` has no such flag).

**Before you run `neon init`, `neon mcp`, `neon skills`, `neon link`, or `neon bootstrap`, read [references/getting-started.md](references/getting-started.md)** for the full commands, flags, and useful CLI commands.

## Branch-First Dev Flow

Neon branches enable a branch-first development flow. This and `neon.ts` above are the two halves of the recommended setup — `neon.ts` declares what every branch should have, and the branch-first loop is how you move between those branches day to day.

```bash
neon link                     # once; also pulls the linked branch's env
neon checkout dev-add-search --create  # per feature; also pulls the branch's env
```

Because `link` and `checkout` pull env by default, the branch's `DATABASE_URL` lands in your local env file automatically — build against it, then `checkout` the next branch and repeat.

### Checkout, `neon.ts`, and local env files

Checking out an _existing_ branch never reconciles it with `neon.ts`. Apply changes with `neon deploy --env <file>`, and add `--update-existing` only after reviewing them. When `neon.ts` is present, `neon checkout <name> --create --env <file>` applies its policy to the new branch. To keep secrets off disk, pass `--no-env-pull` to `link` / `checkout` and inject env at runtime (`neon-env run -- <cmd>`). **Before you create a branch with `neon.ts` present, or skip local env files, read [references/branch-first.md](references/branch-first.md).**

## Neon Infrastructure as Code

`neon.ts` is Neon's branch config and infrastructure-as-code file: declare which Neon services your project's branches should have, get type-safe env vars, and program branch settings — all in TypeScript. It's the config layer for your Neon services, and it composes with the branch-first loop below. Add it with `@neon/config`:

```bash
npm i @neon/config
```

Every project ships with Lakebase Postgres; `neon.ts` also declares `auth`, `functions`, `buckets`, `aiGateway`, and Realtime under `preview`. The Data API (`dataApi`) is a compatibility toggle, not part of a default backend. Don't replace an existing `neon.ts` wholesale with an example. Like Terraform: `neon status` shows the live config, `neon config plan` is a dry run, and `neon deploy --env <file>` applies `neon.ts` and then pulls the branch's env into your local env file.

Pass `--env <file>` every time Function env reads `process.env`. `<file>` is the file env pull writes; add Function secrets to it yourself. Declare each secret as `{ value: process.env.X, required: true }`. Never coerce a missing value to an empty string: that uploads `""` and deletes the live key.

**Before you write or change `neon.ts`, read [references/neon-ts.md](references/neon-ts.md)** for full examples, all Function env rules, the `branch` closure (TTL, compute size), and `neon.ts` type errors. For example, `dataApi` needs Auth or an external JWKS; don't enable Auth only to silence that error.

### Function Triggers

A Function Trigger POSTs to a Neon Function on a cron (`type: "schedule"`) or when an object is created in a bucket (`type: "storage_object_created"`). Same regions as Functions. Prefer a `triggers` map in `neon.ts` (the record key is the trigger name) and `neon deploy`. CLI, MCP, REST, inherited-trigger behavior, and parsers: [references/function-triggers.md](https://neon.com/docs/ai/skills/neon/references/function-triggers.md). Handler payload and Hono example: the `neon-functions` skill, `references/function-triggers.md`.

### Type-safe env vars with parseEnv

`@neon/env`'s `parseEnv` returns a typed env object from your `neon.ts` config. Require a subset of keys when an app does not need every implied variable: [references/parse-env.md](https://neon.com/docs/ai/skills/neon/references/parse-env.md).
