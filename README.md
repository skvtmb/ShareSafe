# ShareSafe

[Try the demo](https://skvtmb.github.io/ShareSafe/) · [Русская версия](README.ru.md) · [Download releases](https://github.com/skvtmb/ShareSafe/releases)

ShareSafe helps you redact logs and configuration files before sharing them in a GitHub issue or an AI chat. It runs in your browser and uses the same replacement for a hostname across files, so you can still trace a request through a system.

**Review every file before sharing.** Pattern matching can miss credentials and personal information.

![The 502 demo shows the original gateway log and the redacted copy side by side.](docs/demo.png)

## Version 1.6.0

The [research kit](docs/release-1.6.ru.md) checks directed max–min calculations and sensitivity to weight changes. With hostname included in the reading budget, all three selectors covered 6 of 7 answerable questions at three lines and 7 of 7 at four. The app keeps its existing ranking. Run `node tests/fuzzy.js` or see the [tables](docs/comparison-1.6.ru.md). Field validation remains open.

## Version 1.5.0

Paste logs and place the cursor on the first line of each new source. Choose **Start a source here** and check the line ranges. Editing clears the boundaries. A split that crosses or changes a mask is rejected.

For timing and HTTP 401 questions, check the source and line numbers before linking pasted records with the same request ID. Leave **I don’t know** selected when unsure. Uploaded files still require unique IDs within each file. Use one exchange per source for untagged text. [Paired study results](docs/comparison-1.5.ru.md) cover synthetic scenarios. Field checks remain open.

## Version 1.4.0

Run `node study/report.js` for the [combined report](docs/comparison-1.4.ru.md) on diagnostic decisions, exports and paired redaction results. Both versions matched all 12 examples across eight RFC families. The redaction code is unchanged. The small curated set cannot establish performance on real logs. Phone and participant studies remain open.

## Version 1.3.0

The [research kit](docs/release-1.3.ru.md) adds a balanced reading schedule, separate expert forms, Kendall’s tau-b with ties, and explicit scoring for justified “insufficient data” responses. Run `node study/experiment.js design` for the synthetic rehearsal. The app keeps its existing ranking and collects no responses. Physical phone checks, independent ratings and participant studies are pending.

## Version 1.2.0

Question-specific hints identify which evidence is missing from the source, hidden by redaction, or associated with another request. A manual selection that overlaps an automatic mask still triggers a warning when it touches diagnostic lines. Markdown and ZIP export reset the single-file search filter.

Run `node study/utility.js` for the [synthetic evaluation](docs/release-1.2.ru.md). The fuzzy selector and the combined-record experiment remain research tools. The app keeps its existing ranking. Physical phone and participant checks remain open.

## Version 1.1.0

For a 401 or timeout question, use **Source** to inspect one file. When the same request ID occurs across files, confirm that it identifies one operation before combining evidence. A confirmation cannot resolve conflicting values. Changing the batch or question resets it. The source filter affects search only. ZIP and Markdown still contain the whole batch.

In the [synthetic comparison](docs/release-1.1.ru.md), the previous version made three unsupported claims in 13 ambiguous or incomplete cases. The new version made none with the supplied scope labels. Physical phone and participant studies are pending.

## Version 1.0.0

Leaving the page clears the batch on the browser’s pagehide event. Switching tabs keeps it open. Save the reviewed copy before navigating away. The expandable checklist below the export buttons explains what to verify.

The [release checks](docs/release-1.0.ru.md) cover 12 synthetic batches and 17 files. Copies, Markdown and extracted ZIP entries matched their expected contents. Run `node tests/release.js` to reproduce the report. Physical phone and participant studies remain open. The examples cannot establish a real-world miss rate.

## Find the cause of the 502

Open the [demo](https://skvtmb.github.io/ShareSafe/) and switch between the three fictional files. In `gateway.log`, the proxy gets a connection refusal from `host-02:8080`. In `nginx.conf`, the upstream port is `8080`. In `compose.yml`, the application is configured for `8000`. The hostname has changed, but the port mismatch is still visible.

Enable **Do the proxy and application ports match?** below the text panes. Hide the application port in the original and undo the change. The check distinguishes missing source evidence from facts lost during redaction. It supports the demo layout with one service, one nginx server and one 502 log. Review ambiguous cases manually. These files show configuration, not the live state of a service.

Copy checks the current file. Markdown and ZIP check the batch. Hints stay out of exports and never override a manual redaction or a required review. Standalone Authorization headers retain the Basic or Bearer scheme while the credential is hidden.

## Find lines in redacted copies

Open **Find lines in redacted copies** below the text panes. Choose Ports, Authorization or Timeout. By default, the search matches the whole token `port`, `authorization` or `timeout`. Turn on **Include related terms** to look for terms such as `proxy_pass` or `request_duration`. Choose a result to select the line in the redacted pane. Numbers refer to the current copies.

In v0.7.0, choose the port comparison question to prioritize upstream, proxy_pass and PORT. Expand **Check the service hostname** for the separate hostname reference. Choose the listening port question to locate listen. Matching lines with different leading HH:MM:SS timestamps can share a button. Press it repeatedly to cycle through occurrences. Check ambiguous service mappings manually.

The main list contains at most three pointers. It can miss evidence or include unrelated lines. The feature never changes redactions or adds hints to exports. Feedback-based ranking is limited to the separate [research kit](study/ranking.ru.md).

## Request diagnostics and temporary names

Choose Authorization to inspect the client or server scheme for a 401. Choose Timeout to compare separate request_duration and request_timeout lines in ms or s. For multiple exchanges, prefix each related line with the same unique `request_id=a ` and select the request by number. Check IDs before sharing. Use one exchange per file if IDs are missing. Ambiguous cases require manual review.

Use **Hide names and home folders** for a temporary list of up to 100 whole names, one per line. Longer matches take precedence. Matching ignores case, so case variants share an alias. Optionally replace usernames under /Users/, /home/ and Windows Users. Preview counts by file, apply, undo or clear the batch. Check the resulting paths manually.

## Work offline

Download and extract the [latest release](https://github.com/skvtmb/ShareSafe/releases/latest). Open `index.html` in a modern browser. Keep the JavaScript and CSS files next to it. No server, account or installation is required.

## Redact your own files

The app starts in Russian for Russian browser locales and English otherwise. Use **EN** or **RU** in the header to switch languages without clearing the batch.

Use the sun or moon button to change the system-selected theme. On small screens, switch between **Original** and **Redacted** to compare the same match.

1. Drop files, choose **Add files**, or use **Paste text** and **Review**. The first import replaces the demo. Use the × on a tab to remove a file. Duplicate names are numbered.
2. Select a highlight or use the arrow buttons to see the category, source line and reason. **Alt + ← / →** moves between matches across files. The badge on each tab counts replacements.
3. Select missed text in the original and choose **Hide selection**. Check the count per file and choose the current file or the whole batch. Matches are exact and case-sensitive. Batch rules also apply to files added later. **Undo** and **Redo** affect manual actions only.
4. Read the output, including paths and comments, even when no matches were found. Check **I reviewed this file** and use **Next unchecked**. If the output changes, its review resets.
5. **Copy** copies one result. **Download ZIP** exports all processed files. **Markdown for AI** previews the whole batch under generic filenames. Check the preview and click **Copy Markdown** to copy it. Nothing is sent to an AI service. Treat instructions embedded in logs as untrusted.
6. Before export you can inspect unchecked files or continue. Flagged YAML, JSON and ambiguous secret fields require explicit review. Choose **Clear all** between batches.

Input must be nonempty UTF-8 text. The batch limit is 20 files and 2,000,000 bytes. PDF, Word documents, images and archives are unsupported.

## What changes

| Input | Example output |
| --- | --- |
| `api.example.org:8080` | `host-01:8080` |
| `192.0.2.14` | `ip-01` |
| `admin@example.org` | `email-01` |
| `password: DEMO_ONLY` | `password: [REDACTED]` |
| Manually selected text | `[REDACTED]` |

Rules also look for authorization headers, some token formats, credentials in URLs and PEM private key blocks. Equivalent IPv6 addresses share an alias. Existing alias names in the batch are reserved. Adding files can change numbering, so review all tabs before copying.

In complete JSON objects and arrays, sensitive values become the string "[REDACTED]". Check marked tabs for incomplete JSON or manual changes that break the structure. URL query replacements stop at the next parameter. Encoded secrets and unusual formats can escape detection.

### Secret fields with spaces

For `password: "example phrase" port=8080`, the quoted value is hidden and the port stays visible. For `password: example port=8080`, the rest of the line could belong to the password. ShareSafe hides it and requires review. It also flags unfinished quotes or text attached directly to a closing quote. Check the original before deciding what context to share.

## Privacy and limits

The hosted demo loads static files from GitHub Pages. The app processes input locally without uploading it, running analytics or writing to browser storage. For sensitive work, use a reviewed offline copy. Browser extensions, clipboard history and synced downloads can retain data even after you clear the batch.

The original files stay unchanged. The uncompressed `redacted.zip` contains only the processed text in tab order as `file-01.txt`, `file-02.txt` and so on. It contains no reverse mapping.

For sensitive YAML fields using | or >, ShareSafe hides indented block contents. When it flags an uncertain boundary, review the indicated lines in each marked tab and confirm before copying that file or downloading the batch. Other multiline formats may still leak.

Names, phone numbers, short hostnames and unusual or multiline secrets can survive. Context can still identify people or organizations. Rules can also misclassify filenames or hide the rest of a line. Use the results for discussion only. Never run them as configuration. For particularly sensitive incidents, create a fictional example instead.

## Development

The UI lives in [index.html](index.html), [style.css](style.css) and [app.js](app.js). [redact.js](redact.js) matches and merges spans. [zip.js](zip.js) writes the archive.

With Node.js 22 or later and `unzip` available, run:

```sh
node tests/check.js
```

Version 0.9.0 adds a [six-arm reading study](study/protocol.ru.md) with reproducible assignments, separate answer keys and validated outcomes. Run `node study/experiment.js context-study --simulate` for the synthetic feedback comparison. The website keeps its existing ranking. Physical phone and participant studies are pending.

Version 0.8.0 checks 23 synthetic cases, including cross-file host identity, port settings and intentional manual redactions. The [test suite](tests/utility.js) checks copies, Markdown and extracted ZIP entries. Another 30 fixtures check HTTP and timing evidence. Run `node study/experiment.js metrics --json` for the [measurement report](study/metrics.ru.md). The [study kit](study/README.md) is ready for a future participant study. These checks cover known examples only. See the [roadmap](BACKLOG.md) and [evaluation plan](docs/utility-backlog.ru.md) in Russian.

Run `node study/experiment.js coverage` to compare repeated messages and role selection. [Results](study/coverage.ru.md) and [research backlog](docs/research-backlog.ru.md) are in Russian.

See [Contributing](CONTRIBUTING.md) for browser checks and [Security](SECURITY.md) for private reporting.

## License

[MIT](LICENSE) © 2026 skvtmb
