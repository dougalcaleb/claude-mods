# claude-mods

Personal Claude Code mods, published as one plugin marketplace. Each mod lives in
its own folder and is listed in `.claude-plugin/marketplace.json`.

| Mod | What it does |
| --- | --- |
| [`usage`](usage/) | A band above the prompt with SVG bars for session (5-hour) and weekly plan usage, the percentage used, and when each window resets. Falls back to a text bar in the terminal. |

## Install

At the prompt of a terminal session:

```
/plugin install usage --marketplace dougalcaleb/claude-mods
```

From a shell:

```
claude plugin install usage --marketplace dougalcaleb/claude-mods
```

Answer `y` to add the marketplace, then pick a scope. This repository is private,
so the device needs GitHub access (for example `gh auth login`).

## Update

After pushing a change: `claude plugin update usage`, then `/reload-plugins`.

## Adding a mod

Put it in its own folder, add an entry to `.claude-plugin/marketplace.json`, push,
and install it with the same command, using the new mod's name.
