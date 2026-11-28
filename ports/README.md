# Port plans for the progress dashboard

This folder feeds the published restoration dashboard. It holds plans only: no game
files, no extracted assets, no port output.

## Add a plan

1. Plan the port (the plan lives in the ReversePort workspace by default):

   ```bash
   reverseport plan ./Game --to rust --output ./ports/Game
   ```

2. Copy the plan next to this README:

   ```bash
   mkdir -p ports/<planId>
   cp ~/.reverseport/ports/<planId>/plan.json ports/<planId>/plan.json
   ```

   On Windows the workspace is `%USERPROFILE%\.reverseport\ports\<planId>`.

3. Commit `ports/<planId>/plan.json` and update it as the port progresses
   (`port_write` and `port_verify` rewrite it; copy it again after a session).

4. The Pages workflow regenerates the dashboard on every push that touches
   `ports/**` and publishes it at `site/dashboard/`.

## What is published

`--public` mode replaces the source path with its last segment. Unit paths are
already relative to the project. Review a plan before committing it: names, file
paths and log entries may still describe a private workspace.

Do not commit extracted game assets, decrypted data or anything you do not have the
right to publish. See [PRESERVATION.md](../PRESERVATION.md).

## Preview locally

```bash
node bin/reverseport.mjs dashboard --plans ports --out site/dashboard --public
node bin/reverseport.mjs dashboard --plans ports --out site/dashboard --serve
```
