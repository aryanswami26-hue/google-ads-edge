# Contributing

Thanks for helping. Issues and pull requests are welcome.

## Your first contribution in 10 minutes (no setup)

Docs, templates and config tasks can be done entirely in the browser:

1. Pick an open issue labelled [`good first issue`](https://github.com/ashray2002/google-ads-edge/labels/good%20first%20issue) and comment "I'll take this" so nobody else does it at the same time.
2. Open the file named in the issue on GitHub and click the pencil icon (or, for a new file, **Add file → Create new file**). GitHub makes a fork for you.
3. Make the change the issue describes. Read it back once: it should be correct, not just present.
4. Click **Commit changes → Propose changes**, then **Create pull request**. Put `Closes #<issue number>` in the description.
5. CI runs the tests. A maintainer reviews, may suggest a tweak, and merges.

Code and test tasks need the local setup below.

## Setup

`nvm use` picks the right Node version (from `.nvmrc`).

```bash
npm ci
npm test                     # build + unit tests
npm install --no-save miniflare esbuild && node test/workerd-smoke.mjs  # run inside the Workers runtime
```

## Good first contributions

Look for issues labelled `good first issue`. Useful areas:

- Typed helpers for common reports (campaign, ad group and keyword performance)
- Examples for more runtimes and frameworks (Hono, Supabase Edge Functions, Netlify Edge)
- `summaryRowSetting` support for `searchStream`
- Batch job and offline conversion upload endpoints

## Pull requests

- One change per pull request, with a test that fails without it.
- Run `npm run typecheck` and `npm test` before pushing.
- If you used AI tools, say so in the PR description and make sure you understand every line.

## Releases

Maintainers bump the version and CHANGELOG, then push a `vX.Y.Z` tag. The release workflow tests and publishes to npm with provenance.
