# Dependency RFC: Swagger UI

**Status:** Accepted

## Decision

Add the runtime dependency `swagger-ui-express` `^5.0.1` to serve an interactive
API reference from `docs/openapi.json`.

| Package | Version | Purpose |
| --- | --- | --- |
| `swagger-ui-express` | `^5.0.1` | Serve Swagger UI and its local static assets from Express. |

## Why a dependency instead of a custom page

- Swagger UI already implements OpenAPI navigation, request bodies, response
  schemas, and "Try it out". Reimplementing those behaviors in the React client
  would duplicate a large part of the contract renderer.
- `swagger-ui-express` serves the UI bundle from the installed package, so no
  CDN is required and the production Content-Security-Policy can keep
  `script-src 'self'`.
- The spec is loaded from the canonical `docs/openapi.json` file rather than a
  second hand-written endpoint description, so the UI cannot drift from the
  contract.

## Configuration

- `GET /api-docs` redirects to `/api-docs/`; the trailing slash keeps relative
  asset URLs under `/api-docs/`.
- `GET /api-docs/` renders Swagger UI with the title
  `Loan Management System API`.
- `GET /api-docs/openapi.json` serves the parsed contract.
- The router is mounted outside `/api`, so it is public and is not affected by
  `checkAuth`, `requirePasswordChanged`, or the API rate limiter. Protected
  operations are executed by the browser with its existing `access_token`
  cookie.
- `@scarf/scarf`, a transitive package with an install script, is explicitly
  denied in `pnpm-workspace.yaml`; Swagger UI does not need that script.

## CVE audit

`pnpm audit --json` was run after installation. The raw result is preserved in
[`pnpm-audit-2026-11-27-swagger-ui.json`](pnpm-audit-2026-11-27-swagger-ui.json).

The audit reported the same two pre-existing moderate advisories recorded in
[`2026-11-27-security-middleware.md`](2026-11-27-security-middleware.md):
`uuid@8.3.2` through `sequelize` and `minimatch@10.2.6` through `shadcn` and
`nodemon`. No advisory was reported for `swagger-ui-express` or its new
dependencies.
