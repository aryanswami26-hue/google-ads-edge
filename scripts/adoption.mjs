#!/usr/bin/env node
// Measures real adoption of an npm package and its GitHub repo, keeping the
// author's own repositories apart from independent external ones.
//
//   node scripts/adoption.mjs --package google-ads-edge --repo ashray2002/google-ads-edge \
//        --owned ashray2002,my-org [--json]
//
// Sources: npm downloads API (last month), and GitHub's public "dependents"
// page (network/dependents), which lists public repositories whose manifests
// declare the package. Private repositories never appear there.

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1]?.startsWith("--") || all[i + 1] === undefined ? true : all[i + 1]]);
    return acc;
  }, []),
);
const pkg = args.package;
const repo = args.repo;
const owned = new Set(String(args.owned ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
if (!pkg || !repo) {
  console.error("usage: adoption.mjs --package <npm name> --repo <owner/name> [--owned owner1,owner2] [--json]");
  process.exit(2);
}
owned.add(repo.split("/")[0].toLowerCase());

async function npmMonthlyDownloads(name) {
  const res = await fetch(`https://api.npmjs.org/downloads/point/last-month/${encodeURIComponent(name)}`);
  if (res.status === 404) return 0;
  if (!res.ok) throw new Error(`npm downloads API: HTTP ${res.status}`);
  return (await res.json()).downloads ?? 0;
}

/** Walks GitHub's dependents pages for one type ("REPOSITORY" or "PACKAGE"). */
async function githubDependents(fullName, type) {
  const found = [];
  const totals = {};
  let url = `https://github.com/${fullName}/network/dependents?dependent_type=${type}`;
  for (let page = 0; url && page < 200; page++) {
    const res = await fetch(url, { headers: { "user-agent": "adoption-script" } });
    if (!res.ok) throw new Error(`GitHub dependents page: HTTP ${res.status}`);
    const html = await res.text();
    if (page === 0) {
      // GitHub's own headline totals, e.g. "473 Repositories" / "49 Packages"
      for (const m of html.matchAll(/([\d,]+)\s*(Repositories|Packages)/g)) totals[m[2]] ??= Number(m[1].replace(/,/g, ""));
    }
    for (const m of html.matchAll(/data-hovercard-type="repository"[^>]*href="\/([^/"]+)\/([^/"]+)"/g)) {
      found.push({ owner: m[1], name: m[2] });
    }
    const next = html.match(/href="([^"]*dependents_after=[^"]*)"[^>]*>\s*Next/);
    url = next ? new URL(next[1].replace(/&amp;/g, "&"), "https://github.com").toString() : null;
    await new Promise((r) => setTimeout(r, 500)); // be polite
  }
  // de-duplicate
  const seen = new Set();
  const list = found.filter((d) => {
    const k = `${d.owner}/${d.name}`.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  list.githubTotal = type === "REPOSITORY" ? totals.Repositories : totals.Packages;
  return list;
}

async function repoStats(fullName) {
  const res = await fetch(`https://api.github.com/repos/${fullName}`, {
    headers: { accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) },
  });
  if (!res.ok) return { stars: null, forks: null };
  const d = await res.json();
  return { stars: d.stargazers_count, forks: d.forks_count };
}

async function releases(name) {
  const res = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}`);
  if (!res.ok) return [];
  const d = await res.json();
  return Object.entries(d.time ?? {})
    .filter(([v]) => v !== "created" && v !== "modified")
    .map(([version, date]) => ({ version, date: date.slice(0, 10) }));
}

const warnings = [];
const soft = (label, fallback) => (e) => {
  warnings.push(`${label}: ${e.cause?.code || e.message}`);
  return fallback;
};
const [downloads, repos, packages, stats, history] = await Promise.all([
  npmMonthlyDownloads(pkg).catch(soft("npm downloads", null)),
  githubDependents(repo, "REPOSITORY").catch(soft("GitHub dependent repos", [])),
  githubDependents(repo, "PACKAGE").catch(soft("GitHub dependent packages", [])),
  repoStats(repo).catch(soft("GitHub repo stats", { stars: null, forks: null })),
  releases(pkg).catch(soft("npm releases", [])),
]);

const isOwned = (d) => owned.has(d.owner.toLowerCase());
const externalRepos = repos.filter((d) => !isOwned(d));
const externalPackages = packages.filter((d) => !isOwned(d));
const report = {
  checkedAt: new Date().toISOString().slice(0, 10),
  package: pkg,
  repo,
  monthlyDownloads: downloads,
  stars: stats.stars,
  forks: stats.forks,
  releases: history.length,
  latestRelease: history.at(-1) ?? null,
  dependentRepos: {
    githubReportedTotal: repos.githubTotal ?? null,
    total: repos.length,
    owned: repos.length - externalRepos.length,
    external: externalRepos.length,
    uniqueExternalOwners: new Set(externalRepos.map((d) => d.owner.toLowerCase())).size,
  },
  dependentPackages: { githubReportedTotal: packages.githubTotal ?? null, total: packages.length, external: externalPackages.length },
  thresholds: {
    // Only independent usage is counted toward these.
    "500+ dependent repos": externalRepos.length >= 500,
    "100+ dependent packages": externalPackages.length >= 100,
    "200,000+ monthly downloads": downloads === null ? null : downloads >= 200_000,
  },
  externalRepos: externalRepos.map((d) => `${d.owner}/${d.name}`),
  warnings,
};

if (args.json) console.log(JSON.stringify(report, null, 2));
else {
  console.log(`${pkg} (${repo}), checked ${report.checkedAt}`);
  console.log(`  monthly downloads: ${downloads === null ? "unavailable" : downloads.toLocaleString()}`);
  console.log(`  stars ${stats.stars ?? "?"}, forks ${stats.forks ?? "?"}, releases ${history.length}`);
  console.log(`  GitHub-reported totals: ${repos.githubTotal ?? "?"} repositories, ${packages.githubTotal ?? "?"} packages`);
  console.log(`  dependent repos: ${repos.length} total = ${report.dependentRepos.owned} owned + ${externalRepos.length} external (${report.dependentRepos.uniqueExternalOwners} unique external owners)`);
  console.log(`  dependent packages: ${packages.length} total, ${externalPackages.length} external`);
  for (const [k, v] of Object.entries(report.thresholds)) console.log(`  ${v === null ? "unknown" : v ? "MET    " : "not met"}  ${k} (independent usage only)`);
  for (const w of warnings) console.log(`  warning: ${w}`);
}
