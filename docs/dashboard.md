# Progress dashboard

`reverseport dashboard` turns port plans into a static site: a unit rail per plan, a
plan table with verification state, and a per-plan unit table with a filter that
keeps its state in the URL. No server, no dependency, no telemetry.

## Generate

```bash
reverseport dashboard --plans ~/.reverseport/ports --out ./dashboard
```

`--plans` defaults to the workspace ports folder. `--out` defaults to
`<plans>/_dashboard`. `--public` replaces each plan's source path with its last
segment, for a published site.

## Preview

```bash
reverseport dashboard --plans ./ports --out ./site/dashboard --serve
# http://127.0.0.1:4173/
```

`--serve` binds loopback only.

## Publish to GitHub Pages

The fork's `site.yml` builds the dashboard into `site/dashboard/` and publishes it
with the project site whenever `ports/**` changes (and once a day). Commit plan
files under `ports/<planId>/plan.json`; see [ports/README.md](../ports/README.md).

## What it reads

- `plan.json`: plan name, route, track, units (status, kind, action, risk, markers),
  last verification and the recent log.
- `PORT-PLAN.md` is the human plan and stays in the port output; the dashboard does
  not parse it.

## Limits

- Static: it shows the last recorded verification, not a live re-run. Run
  `port_verify` and regenerate for a fresh result.
- Numbers are only what the plans contain; nothing is estimated.
- A published site is public. Review plan paths and names first, and use `--public`.
