# Spenles Repository Instructions

## Project overview

Spenles is a personal finance management web application.

The application allows users to:

- record income and expenses;
- manage personal transaction categories;
- monitor monthly cash flow;
- create category budgets;
- manage multiple accounts or wallets;
- generate financial reports;
- calculate split bills;

## Product defaults

- Product name: Spenles
- Intended application language: English (current copy is mixed)
- Default currency: IDR
- Default timezone: Asia/Jakarta
- Primary system color: Ink black with neutral paper surfaces
- Platform: Installable web PWA
- Design approach: Phone-width finance app through 600px; informational landing
  page with a mobile setup path at tablet and desktop widths

## Required documents

Before implementing a task, read:

1. `PRODUCT.md` for durable product context and current versus planned behavior
2. `DESIGN.md` for the shared visual system when working on UI
3. `docs/00-INDEX.md`
4. `docs/product/PRD.md`
5. `docs/product/SCOPE.md`
6. `docs/product/BUSINESS-RULES.md`
7. `docs/architecture/TECH-STACK.md`
8. `docs/architecture/SYSTEM-ARCHITECTURE.md`
9. `docs/database/DATABASE-SCHEMA.md`
10. `docs/quality/DEFINITION-OF-DONE.md`
11. The active phase document under `docs/planning/`

`PRODUCT.md` is a concise orientation record. The detailed product documents
under `docs/` remain the authority for approved requirements and rules. The
`docs/` directory is intentionally local and ignored by Git; do not assume it
is available in another checkout.

Do not implement features from another phase unless explicitly requested.

## Source-of-truth priority

When documentation conflicts, use this priority:

1. `docs/product/PRD.md`
2. `docs/product/BUSINESS-RULES.md`
3. `docs/product/SCOPE.md`
4. `docs/database/DATABASE-SCHEMA.md`
5. `docs/architecture/SYSTEM-ARCHITECTURE.md`
6. Active phase document
7. Existing implementation

Report unresolved conflicts before creating a new business rule.

## Technology rules

- Use Next.js App Router.
- Use TypeScript with strict mode.
- Use npm as the only package manager.
- Use Neon PostgreSQL.
- Use Drizzle ORM and Drizzle Kit.
- Use the Neon serverless driver.
- Use Neon Auth for authentication.
- Use Tailwind CSS.
- Use Zod for server-side validation.
- Current forms use React form actions and local state; add a form library only
  when a concrete form requires it and its dependency is approved.
- Use Recharts for charts.
- Do not introduce another ORM.
- Do not introduce another authentication provider.
- Do not introduce a new production dependency without a clear need.

## Architecture rules

- Use a modular monolith.
- Keep application routes under `src/app/`.
- Keep domain modules under `src/modules/`.
- Keep reusable UI under `src/components/`.
- Keep database access under `src/db/`.
- Keep server-only code outside client components.
- Do not query the database directly from client components.
- Use Server Actions for internal mutations when appropriate.
- Use Route Handlers for HTTP endpoints, exports, and external integrations.

## Authentication and authorization

- Obtain the user ID from the authenticated server session.
- Never trust a user ID submitted from the browser.
- Scope every user-owned database query by authenticated user ID.
- Verify ownership before update or delete operations.
- Never expose `DATABASE_URL` to the browser.
- Never place database credentials in a `NEXT_PUBLIC_` variable.

## Financial data rules

- Store IDR values as integer rupiah.
- Do not use floating-point storage for money.
- Perform authoritative financial calculations on the server.
- Transaction totals must be deterministic.
- Split-bill allocations must reconcile exactly with the final bill.
- Rounding differences must be handled explicitly.

## Database rules

- Define schema through Drizzle schema files.
- Generate a migration for every persistent schema change.
- Never modify a migration that has already been applied.
- Update `docs/database/DATABASE-SCHEMA.md` after schema changes.
- Add indexes for frequently filtered foreign keys and dates.
- Add seed data for default income and expense categories.

## Documentation rules

Use English for new user-facing app copy. Existing mixed-language strings are
known drift; do not copy them as the product language requirement. Keep current
behavior and planned features visibly distinct in product and planning docs.

Update the relevant documentation when:

- business rules change;
- database schema changes;
- environment variables change;
- routes or APIs change;
- features are added or removed;
- acceptance criteria change.

## Planning rules

For significant features, migrations, or refactors:

1. Read `.agent/PLANS.md`.
2. Create an execution plan under `docs/exec-plans/`.
3. Keep the execution plan updated during implementation.
4. Record decisions, test results, and unresolved issues.

## Required checks

After relevant changes, run:

- `npm run lint`
- `npm run typecheck`
- `npm run test`
- `npm run build`

Run end-to-end tests when the user flow changes and an E2E script is available.

Do not report work as complete when required checks fail.

## Completion response

After completing a task, report:

1. Summary of the implementation.
2. Files created, modified, or deleted.
3. Database migrations created.
4. Commands executed and their results.
5. Tests that passed or failed.
6. Documentation updated.
7. Remaining risks or limitations.
8. One suggested conventional commit message.

## Git rules

- Keep changes focused on the active task.
- Do not modify unrelated files.
- Do not commit secrets.
- Do not commit `.env.local`.
- Do not mix npm with another package manager.
- Do not commit generated build directories.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
