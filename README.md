# LinkedIn Skills Remover (Rate-Paced)

A lightweight, **skills-only** browser console script designed to remove skills from your own LinkedIn profile (`https://www.linkedin.com/in/{username}/details/skills/`) without firing rapid, uniform automation bursts.

> **Warning:** LinkedIn prohibits automation, so account restrictions are possible. Use at your own risk.

> **Endorsements:** Deleting a skill permanently deletes its endorsements, and adding the skill back later should not be expected to restore them. By default, `ENDORSEMENT_PROTECTION = true` keeps any skill that shows endorsements. Always run the preview and check that the skills you want to keep are marked `[PROTECTED]`.

> **Scope note:** This script **only** targets skill edit links under `/details/skills/`. It does **not** touch posts, comments, likes, or recommendations.

## Why Rate-Limit Safety Is the Focus

Running 100 rapid delete clicks in a tight loop creates a predictable request pattern that can trigger temporary action blocks, UI stalls, or security checkpoints. This script is built around conservative pacing:

- **Randomized jitter (`MIN_PAUSE_MS`–`MAX_PAUSE_MS`):** Breaks up fixed-interval timing between deletions.
- **Micro-batch cooldowns (`BATCH_COOLDOWN_EVERY` / `BATCH_COOLDOWN_MS`):** Pauses automatically every 20 deletions to relieve request pressure.
- **Increasing retry backoff:** Gives LinkedIn's UI and backend breathing room when a modal times out instead of hammering immediately.
- **Circuit breaker:** Stops the run after 5 consecutive failures so a throttled session doesn't keep retrying.
- **Hard cap (`MAX_PER_RUN = 100`):** Matches LinkedIn's 100-skill profile ceiling per run.

*Note: LinkedIn prohibits automation, and no client-side script can guarantee immunity from detection, throttling, or account restrictions. Conservative pacing reduces risk, and splitting large cleanups into smaller batches across sessions is generally safer.*

## How do I delete all my LinkedIn skills at once?

This free script removes skills from your own LinkedIn profile in bulk, up to 100 per run, instead of one at a time. Skills with endorsements are kept unless you turn that protection off. It runs in the browser console on your Skills page, with no extension to install. It starts in preview mode, so you can see what it would remove before deleting anything.

> **Status:** Preview, deletion and endorsement protection tested on LinkedIn in Brave (macOS), December 2026. LinkedIn may change its page at any time, so always run the preview first.

## Quick Start

1. Open your LinkedIn skills page:
   `https://www.linkedin.com/in/{username}/details/skills/`
   *(Or go to **Me** -> **View profile** -> scroll to **Skills** -> **Show all skills**.)*
2. Open your browser's JavaScript console:
   - **macOS:** `Cmd + Option + J`
   - **Windows/Linux:** `Ctrl + Shift + J`
3. If your browser blocks pasting, type `allow pasting` and press **Enter**.
4. **Preview first:** Copy `src/linkedin-skills-remover.js` as is (`DRY_RUN = true` by default), paste it into the console, press **Enter**, and verify that every `[DRY RUN]` skill is one you want to delete. Skills marked `[PROTECTED]` will be kept.
5. To delete for real, change `DRY_RUN` to `false`, paste the script again, and press **Enter**. Deletions can't be undone, so save a copy of any skills you want to keep.
6. When the console prints `RUN COMPLETE`, do a **hard reload** (`Cmd + Shift + R` / `Ctrl + Shift + R`) to verify persistence.

## Configuration

| Option | Default | Purpose |
| :--- | :--- | :--- |
| `MAX_PER_RUN` | `100` | Maximum skills processed in a single run. Lower to `25`–`50` for smaller sessions. |
| `MIN_PAUSE_MS` | `2500` | Minimum wait (ms) between deletions. |
| `MAX_PAUSE_MS` | `5000` | Maximum wait (ms) between deletions (adds random jitter). |
| `BATCH_COOLDOWN_EVERY` | `20` | Number of successful deletions before a cooldown pause. |
| `BATCH_COOLDOWN_MS` | `20000` | Duration (ms) of each micro-batch cooldown. |
| `MAX_RETRIES` | `3` | Retry attempts per skill before skipping it. |
| `TIMEOUT` | `15000` | Max wait (ms) for a modal button or DOM removal. |
| `DRY_RUN` | `true` | When `true`, logs target skills without clicking delete. |
| `ENDORSEMENT_PROTECTION` | `true` | When `true`, keeps skills that have endorsements, or whose endorsements can't be checked. Set to `false` to delete them too. |

## Security & Privacy

- **Audit before pasting:** Pasting code into DevTools gives it access to your active browser session. Review `src/linkedin-skills-remover.js` yourself before running.
- **No external network calls:** The script only interacts with the visible LinkedIn DOM (`querySelectorAll`, `click`, `scrollTo`, and `console.log`). It does not use `fetch`, `XMLHttpRequest`, `document.cookie`, or `localStorage`.
- **Single-tab rule:** Do not run the script in multiple tabs simultaneously.

## Troubleshooting

See [`docs/troubleshooting.md`](docs/troubleshooting.md) for how to handle circuit-breaker stops, skipped skills, or LinkedIn UI changes.

## License

MIT — see [`LICENSE`](LICENSE).
