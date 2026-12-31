# Contributing to ShareSafe

For a bug report, include the browser version, steps, a small fictional input, and expected and actual output. Never post real logs or credentials. Follow the [security policy](SECURITY.md) for sensitive reports.

## Test a change

1. Open `index.html` locally. No build step is required.
2. Run `node tests/check.js` with Node.js 22 or later and `unzip`. Expect a PASS line. Add regression cases for rule changes, including near misses and overlapping matches.
3. In the 502 demo, check that the upstream host matches across tabs and ports 8080 and 8000 remain visible.
4. Paste `Example Team at admin@example.org`. Hide `Example Team`, undo it, then export. Check that the archive contains only `file-01.txt` and that the email is replaced. Clear the batch and check that export is disabled.

Keep processing local. Preserve plain-text rendering, cross-file consistency and generic export names. Submit a focused pull request with your test results and any new false positives or limitations. Update both README files for user-facing changes.

Run `node tests/ui.js` and `node tests/ui.js --mobile` from the repository root. The runner uses a temporary browser profile and a loopback server. Set `BROWSER_BIN` to an existing Firefox or Chrome executable if needed. The default is Firefox on macOS and Google Chrome on Linux. Tests intercept clipboard writes and ZIP downloads. Check native permissions and actual downloads separately.

## Deployment

Pull requests run the JavaScript checks. Successful checks on main also publish the static files to GitHub Pages. To restore a previous version, revert the affected change on main and verify the new deployment and demo.
