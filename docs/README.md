# ODE Documentation Site

The ODE documentation site, built with [Docusaurus](https://docusaurus.io/) and published at [docs.opendataensemble.org](https://docs.opendataensemble.org/). The main ODE website at [opendataensemble.org](https://opendataensemble.org/) lives in its own repository, [`OpenDataEnsemble/website`](https://github.com/OpenDataEnsemble/website).

This site lives in the [`OpenDataEnsemble/ode`](https://github.com/OpenDataEnsemble/ode) monorepo under `docs/`. Like the other JavaScript projects in the monorepo, it uses **pnpm**. Run the commands below from this directory.

## Layout

| Path | Purpose |
|------|---------|
| `docs/docs/` | Documentation content (Markdown/MDX). One folder per section: `getting-started/`, `guides/`, `using/`, `reference/`, `community/`, … |
| `docs/static/` | Assets copied verbatim to the site root (`img/`, `fonts/`, `diagrams/`), plus `CNAME` and `.nojekyll` |
| `docusaurus.config.ts` | Site config: navbar, footer, routing, plugins |
| `sidebars.ts` | Sidebar structure, following the [Divio documentation system](https://docs.divio.com/documentation-system/): Tutorials, How-to guides, Reference and Explanation, plus Start here and Community |
| `redirects.ts` | Old URLs of merged or removed pages, served as redirects by `@docusaurus/plugin-client-redirects` |
| `plugins/` | Remark/rehype link fixups |
| `scripts/validate-docs.ts` | Fast validation run by `pnpm run test` |
| `src/` | Custom React components, theme overrides, and the `/downloads` page |

## Where a new page goes

Pick the section by what the reader is doing:

| Reader wants to | Section | Write it as |
|---|---|---|
| Learn by doing, as a beginner | Tutorials | One path with a guaranteed result. No options or theory. |
| Reach a specific goal | How-to guides | Numbered steps for someone who already knows what they want. |
| Look up exact facts | Reference | Complete and accurate, structured like the code. No steps. |
| Understand why | Explanation | Background and design choices. No steps. |

If you remove or merge a page, add its old URL to `redirects.ts`.

## Local development

```bash
pnpm install
pnpm start
```

Starts a dev server with hot reload. The site is served at `/`, documentation under `/docs`.

## Validation

Run these before opening a PR — the CI workflow runs the same commands.

```bash
pnpm run test      # fast: docId references, internal links, config paths
pnpm run build     # full: compiles every page, fails on broken links
pnpm run validate  # both of the above
```

`pnpm run build` is the real gate: the site is configured with `onBrokenLinks: 'throw'`, so a broken internal link fails the build rather than shipping.

## Deployment

[`docs.yml`](../.github/workflows/docs.yml) validates the documentation and publishes the site to GitHub Pages.

| Trigger | Result |
|---------|--------|
| Pull request targeting `main` or `dev` | Validate and build only |
| Push to `dev` | Validate and build only |
| Push to `main` | Validate, build, and deploy after successful validation |
| Manual (`workflow_dispatch`) | Validate and build only |

Pull requests and pushes trigger the workflow only when changes match `docs/**` or `.github/workflows/docs.yml`. Manual runs are not subject to these path filters.

The custom domain is `docs.opendataensemble.org` (`static/CNAME`, and **Settings → Pages → Custom domain** in this repository). The publishing branch is **`main`**: only a qualifying push to `main` can deploy the site after validation succeeds. A successful validation run on `dev`, a pull request, or a manual run does not publish the site. Deploys run with `actions/deploy-pages` and require no additional repository secrets.

:::note Versioning
Docusaurus versioning is currently **disabled** (`disableVersioning: true` in `docusaurus.config.ts`, and `versions.json` is empty). There is no version dropdown: every visitor sees the current docs.
:::
