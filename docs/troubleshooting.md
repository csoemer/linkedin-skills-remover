# Troubleshooting & Rate-Limit Recovery

## 1. `Circuit breaker tripped after 5 consecutive failures`
**Likely cause:** Temporary rate limiting, a sluggish network/session, or a LinkedIn UI change affecting modal buttons.

**What to do:**
1. Stop immediately—do not lower `MIN_PAUSE_MS` or re-run in a loop.
2. Hard-reload the page (`Cmd + Shift + R` / `Ctrl + Shift + R`) to check how many deletions persisted.
3. Wait **15–30 minutes** (or until your next session) before resuming.
4. Re-run with a smaller `MAX_PER_RUN` (e.g., `25`) and slightly higher `MIN_PAUSE_MS` / `MAX_PAUSE_MS`.

## 2. `timeout waiting for Delete skill button` or `Delete confirmation button`
**Likely cause:**
- LinkedIn is set to a **non-English language**, so the button labels don't match `/^delete skill$/i` or `/^delete$/i`.
- LinkedIn changed the modal markup or button copy.
- A slow connection exceeded `TIMEOUT`.

**What to do:**
- Confirm your LinkedIn interface language is English (or update the regexes in `btnByPattern`).
- Increase `TIMEOUT` to `20000` if your connection is slow.
- Test with `DRY_RUN = true` first to verify the edit links still match `a[href*="/details/skills/edit/forms/"]`.

## 3. Some skills were skipped
Skipped items are stored in `skippedHrefs` for the current run so one stubborn modal doesn't stall the rest of the batch. After finishing the run and doing a hard reload, simply re-run the script to retry the remaining skills.

## 4. Browser blocks pasting into Console
Modern Chromium-based browsers show a self-XSS warning before allowing paste. Type `allow pasting` and press **Enter**, then paste the audited script.

## 5. A skill was marked `[PROTECTED]` and kept
The script found endorsements on that skill, or couldn't check it. To delete endorsed skills too, set `ENDORSEMENT_PROTECTION = false`. Their endorsements will be permanently lost.

## 6. `Found endorsements that could not be matched to a skill`
LinkedIn may have changed its page layout, so the script stopped instead of risking an endorsed skill. Don't turn protection off to get past this if you have endorsements you want to keep.
