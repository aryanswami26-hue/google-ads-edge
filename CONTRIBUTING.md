# Contributing

Thanks for helping. Issues and pull requests are welcome.

## Setup

```bash
npm ci
npm test                     # build + unit tests
npm install --no-save miniflare esbuild && node test/workerd-smoke.mjs  # run inside the Workers runtime
```

## Good first contributions

Look for issues labelled `good first issue`. Useful areas:

- Typed helpers for common reports (campaign, ad group and keyword performance)
- Examples for Deno, Bun and Vercel Edge
- `summaryRowSetting` support for `searchStream`
- Batch job and offline conversion upload endpoints

## Pull requests

- One change per pull request, with a test that fails without it.
- Run `npm run typecheck` and `npm test` before pushing.
- If you used AI tools, say so in the PR description and make sure you understand every line.

## Releases

Maintainers bump the version and CHANGELOG, then push a `vX.Y.Z` tag. The release workflow tests and publishes to npm with provenance.
