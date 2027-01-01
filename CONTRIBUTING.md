# Contributing to ShareSafe

For a bug report, include the browser version, steps, a small fictional input, and expected and actual output. Never post real logs or credentials. Follow the [security policy](SECURITY.md) for sensitive reports.

## Test a change

1. Open `index.html` locally. No build step is required.
2. Run `node tests/check.js` with Node.js 22 or later and `unzip`. Expect a PASS line. Add regression cases for rule changes, including near misses and overlapping matches.
3. In the 502 demo, check that the upstream host matches across tabs and ports 8080 and 8000 remain visible.
4. Paste `Example Team at admin@example.org`. Hide `Example Team`, undo it, then export. Check that the archive contains only `file-01.txt` and that the email is replaced. Clear the batch and check that export is disabled.

Keep processing local. Preserve plain-text rendering, cross-file consistency and generic export names. Submit a focused pull request with your test results and any new false positives or limitations. Update both README files for user-facing changes.

Run `node tests/ui.js` and `node tests/ui.js --mobile` from the repository root. The runner uses a temporary browser profile and a loopback server. Set `BROWSER_BIN` to an existing Firefox or Chrome executable if needed. The default is Firefox on macOS and Google Chrome on Linux. Tests intercept clipboard writes and ZIP downloads. Check native permissions and actual downloads separately.

## Adding a utility regression

Use fictional inputs only. In [incidents.js](tests/fixtures/incidents.js), give each case a family and a unique ID. Each annotation specifies the field, its unique literal within that file and the expected replacement. The helper computes UTF-16 offsets. Keep the demo fixture in sync with app.js. The browser test checks this.

For gateway cases, list facts absent from the source separately from facts deliberately lost after a manual replacement. A missing required fact produces `missing`, a removed required fact produces `lost`. Both can be expected outcomes. Run `node tests/check.js` offline and check the per-format totals. A changed span, exposed field, wrong alias, unexpected loss or different archive entry must fail. Inspect the case locally by ID. Keep original values out of failure messages.

Run `node tests/ui.js --offline --mobile` to open a temporary local HTML copy. Only the test runner sends a completion signal to loopback. Keep ports.js and ranking.js in the offline package and Pages manifest. The [study kit](study/README.md) is separate from the website. Never commit participant data.

Run `node study/experiment.js benchmark` for the deterministic synthetic comparison. The [protocol](study/ranking.ru.md) covers training ratings and a separate recipient study. Keep study/corpus.js and study/experiment.js out of the website. Only pass redacted copies to lineRanking.top in the app.

Run `node study/experiment.js coverage` for the v0.7.0 controls. Keep the legacy top-three selector unchanged. Use `node tests/ui.js --perf` for five timed searches and jumps on a 2 MB synthetic input after warm-up. Compare on the same machine and browser. Treat these timings as descriptive.

Keep context.js in both the offline archive and the Pages manifest. Run `node study/experiment.js metrics --json` to reproduce the labeled controls. Add request cases in study/context-cases.js and keep study data out of Pages. Check name rules on fictional samples only.

Run `node study/experiment.js context-study --simulate` for SS-42. Keep training, regression and reader families separate. The [SS-43 protocol](study/protocol.ru.md) describes replay and withdrawal. Test fixtures must be synthetic. Never include a facilitator directory or filled ratings in a release.

## Release checks

Run `node tests/release.js` for the [SS-45 report](docs/release-1.0.ru.md). Preserve the frozen fixtures. If a batch fails, retain it as a regression and reserve fresh cases for the next evaluation. Run `node tests/ui.js --offline --perf` for long lines and repeated rows. Compare timings on the same machine. Check both downloaded archives against the tagged files before announcing a release.

Run `node study/decisions.js` and `node study/ablation.js` for the [v1.1.0 comparisons](docs/release-1.1.ru.md). Keep related cases in one split. Never replace frozen answers with observed output. Use `node tests/ui.js --offline --dense` for the isolated rendering benchmark. Its worker is for synthetic inputs only. Keep the production CSP unchanged.

Run `node study/utility.js` for [SS-51–54](docs/release-1.2.ru.md). Annotate secrets separately from facts to preserve. Exercise all three exports. A masked field at the expected line number cannot count as evidence. Keep combinatorial experiments out of the website.

Run `node study/experiment.js design` for the [SS-55–57 rehearsal](docs/release-1.3.ru.md). Preserve legacy schedules and do not rewrite active assignments. Check position, family and transition counts, including withdrawal. Keep raw forms, adjudications, pilot justifications and session files outside the repository. Publish synthetic controls separately from any future approved aggregates.

## Deployment

Pull requests run the JavaScript checks. Successful checks on main also publish the static files to GitHub Pages. To restore a previous version, revert the affected change on main and verify the new deployment and demo.

For [SS-58–59](docs/release-1.4.ru.md), freeze new external families, labels and the paired endpoint before evaluation. Keep related variants together. Run `node study/report.js --markdown` and review every regression before updating the snapshot. Keep variable browser timings with their environment separate from reproducible tables. Never include participant records or input logs in the report.

For [SS-60–63](docs/release-1.5.ru.md), run `node tests/sources.js` and compare the generated Markdown with docs/comparison-1.5.ru.md. Keep the SS-46 inputs and frozen control unchanged. Check that the parser never receives the ground truth and that a change of evidence clears consent. In both languages use Tab and the arrow keys to select each answer. Verify that only explicit confirmation enables a comparison.

For [SS-64–66](docs/release-1.6.ru.md), run `node tests/fuzzy.js`. Freeze budgets and perturbations before evaluating. Count every visible coordinate including hostname. Keep answer keys out of selection. Check both independent corners and admissible linked states. Review `node study/report.js --markdown` against docs/comparison-1.6.ru.md.
