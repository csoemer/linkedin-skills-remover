(async function () {
    var POLL = 200;
    var TIMEOUT = 15000;
    var MIN_PAUSE_MS = 2500;       // base lower bound between deletions
    var MAX_PAUSE_MS = 5000;       // upper bound for jitter
    var BATCH_COOLDOWN_EVERY = 20; // take a breather every N deletions
    var BATCH_COOLDOWN_MS = 20000; // 20s cooldown between micro-batches
    var MAX_RETRIES = 3;
    var MAX_PER_RUN = 100;         // LinkedIn profile skills ceiling per run
    var MAX_SCROLL_PASSES = 60;
    var DRY_RUN = true;            // preview only; set false to actually delete
    var ENDORSEMENT_PROTECTION = true; // keep skills that have endorsements; set false to delete them too

    function visible(el) {
        return !!(el && el.offsetParent !== null);
    }

    function normText(el) {
        return (el && (el.innerText || el.textContent) || '').replace(/\s+/g, ' ').trim();
    }

    function randBetween(min, max) {
        return Math.floor(min + Math.random() * (max - min + 1));
    }

    function sleep(ms) {
        return new Promise(function (r) { setTimeout(r, ms); });
    }

    function btnByPattern(regex) {
        return Array.prototype.slice.call(document.querySelectorAll('button'))
            .find(function (b) {
                return visible(b) && !b.disabled && regex.test(normText(b));
            });
    }

    function skillEditLinks() {
        return Array.prototype.slice.call(
            document.querySelectorAll('a[href*="/details/skills/edit/forms/"]')
        ).filter(function (a) {
            var label = (a.getAttribute('aria-label') || '').trim();
            return visible(a) && /^edit .+ skill$/i.test(label);
        });
    }

    // Text of an element with spaces between its pieces, so "Go" + "0 endorsements" stays two words.
    function spacedText(el) {
        var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        var parts = [];
        while (walker.nextNode()) parts.push(walker.currentNode.nodeValue);
        return parts.join(' ').replace(/\s+/g, ' ').trim();
    }

    // True if text shows endorsements. Ignores "0 endorsements" and "Endorsement settings".
    function hasEndorsementText(text) {
        return /endors/i.test(text.replace(/endorsements? settings|\b(0|no) endorsements?( yet)?/gi, ' '));
    }

    // Largest block around an edit link that contains no other skill's edit link.
    function skillCard(link) {
        var href = link.getAttribute('href');
        var node = link;
        while (node.parentElement && !/^(MAIN|BODY)$/.test(node.parentElement.tagName)) {
            var others = Array.prototype.slice.call(
                node.parentElement.querySelectorAll('a[href*="/details/skills/edit/forms/"]')
            ).some(function (a) { return a.getAttribute('href') !== href; });
            if (others) break;
            node = node.parentElement;
        }
        return node;
    }

    // Returns 'endorsed', 'clear', or 'unknown'. Only 'clear' skills are deleted when protection is on.
    function endorsementStatus(link) {
        var card = skillCard(link);
        var text = spacedText(card);
        var labels = Array.prototype.slice.call(card.querySelectorAll('[aria-label]'))
            .map(function (e) { return e.getAttribute('aria-label'); }).join(' | ');
        if (hasEndorsementText(text) || hasEndorsementText(labels) || card.querySelector('a[href*="endors" i]')) {
            return 'endorsed';
        }
        var name = (link.getAttribute('aria-label') || '').trim().replace(/^edit /i, '').replace(/ skill$/i, '');
        return text.toLowerCase().indexOf(name.replace(/\s+/g, ' ').toLowerCase()) === -1 ? 'unknown' : 'clear';
    }

    // True if the page shows endorsements that can't be matched to a skill (e.g. LinkedIn changed its layout).
    function hasUnmatchedEndorsements() {
        var cards = skillEditLinks().map(skillCard);
        var root = document.querySelector('main') || document.body;
        var pattern = /[1-9][\d,.]*\+?\s*(\w+\s+)?endorse|endorsed by/i;
        return Array.prototype.slice.call(root.querySelectorAll('*')).some(function (el) {
            if (/^(SCRIPT|STYLE|CODE|TEMPLATE)$/.test(el.tagName) || !visible(el) || !pattern.test(el.textContent || '')) return false;
            if (Array.prototype.slice.call(el.children).some(function (c) { return pattern.test(c.textContent || ''); })) return false;
            return !cards.some(function (c) { return c.contains(el); });
        });
    }

    // Unskipped skills that may be deleted. Records protected skills as it finds them.
    function findCandidates() {
        return skillEditLinks().filter(function (a) {
            var href = a.getAttribute('href');
            if (skippedHrefs[href] || protectedHrefs[href]) return false;
            if (!ENDORSEMENT_PROTECTION) return true;
            var status = endorsementStatus(a);
            if (status === 'clear') return true;
            protectedHrefs[href] = true;
            console.log('🛡️ [PROTECTED] ' + (a.getAttribute('aria-label') || href).trim() +
                (status === 'endorsed' ? ' - has endorsements' : ' - could not check endorsements, keeping it'));
            return false;
        });
    }

    function closeUpsell() {
        var dialogs = document.querySelectorAll('[role="dialog"], .artdeco-modal');
        var closed = false;
        for (var i = 0; i < dialogs.length; i++) {
            var d = dialogs[i];
            if (!visible(d)) continue;
            if (!/premium|try it free|free trial|on a roll/i.test(normText(d))) continue;
            var x = d.querySelector('button[aria-label*="Dismiss" i], button[aria-label*="Close" i]');
            if (x && visible(x)) {
                x.click();
                closed = true;
                continue;
            }
            var nt = Array.prototype.slice.call(d.querySelectorAll('button'))
                .find(function (b) {
                    return visible(b) && /^(no thanks|not now|maybe later|skip|dismiss|close)$/i.test(normText(b));
                });
            if (nt) {
                nt.click();
                closed = true;
            }
        }
        return closed;
    }

    function closeAllModals() {
        closeUpsell();
        document.querySelectorAll('[role="dialog"] button[aria-label*="Close" i], [role="dialog"] button[aria-label*="Dismiss" i]')
            .forEach(function (b) {
                if (visible(b)) b.click();
            });
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    }

    function waitFor(getter, label) {
        return new Promise(function (resolve, reject) {
            var start = Date.now();
            (function poll() {
                closeUpsell();
                var el;
                try { el = getter(); } catch (e) {}
                if (el) return resolve(el);
                if (Date.now() - start > TIMEOUT) return reject(new Error('timeout waiting for ' + label));
                setTimeout(poll, POLL);
            })();
        });
    }

    async function loadAllSkills() {
        console.log('📜 Scrolling to load skills...');
        var prevTotal = -1;
        var stablePasses = 0;
        for (var i = 0; i < MAX_SCROLL_PASSES; i++) {
            window.scrollTo(0, document.body.scrollHeight);
            await sleep(randBetween(750, 1200));
            closeUpsell();
            var current = skillEditLinks().length;
            if (current === prevTotal && current > 0) {
                stablePasses++;
                if (stablePasses >= 2) break;
            } else {
                stablePasses = 0;
            }
            prevTotal = current;
        }
        window.scrollTo(0, 0);
        await sleep(700);
        console.log('✅ Visible skill edit links: ' + skillEditLinks().length);
    }

    var deleted = 0;
    var consecutiveFailures = 0;
    var skippedHrefs = {};
    var protectedHrefs = {};

    console.log('🚀 RATE-PACED SKILLS PURGE STARTED (cap: ' + MAX_PER_RUN + ', jitter: ' + MIN_PAUSE_MS + '-' + MAX_PAUSE_MS + 'ms, dryRun: ' + DRY_RUN + ', endorsementProtection: ' + ENDORSEMENT_PROTECTION + ')');

    try {
        await loadAllSkills();

        while (deleted < MAX_PER_RUN) {
            if (ENDORSEMENT_PROTECTION && hasUnmatchedEndorsements()) {
                console.log('🛑 Found endorsements that could not be matched to a skill. Stopping so nothing endorsed is deleted.');
                break;
            }

            var candidates = findCandidates();

            if (candidates.length === 0) {
                await loadAllSkills();
                if (findCandidates().length === 0) {
                    console.log('🎉 No remaining skills to delete in this run.');
                    break;
                }
                continue; // re-check newly loaded skills from the top
            }

            var target = candidates[0];
            var currentHref = target.getAttribute('href');
            var currentLabel = (target.getAttribute('aria-label') || currentHref).trim();

            if (DRY_RUN) {
                console.log('[DRY RUN] #' + (deleted + 1) + ': ' + currentLabel + ' (' + currentHref + ')');
                skippedHrefs[currentHref] = true;
                deleted++;
                continue;
            }

            console.log('🗑️ Deleting #' + (deleted + 1) + '/' + MAX_PER_RUN + ' | Remaining visible: ' + candidates.length);

            var success = false;
            var endorsedLate = false;

            for (var attempt = 1; attempt <= MAX_RETRIES; attempt++) {
                try {
                    if (ENDORSEMENT_PROTECTION && target.isConnected && endorsementStatus(target) !== 'clear') {
                        endorsedLate = true;
                        break;
                    }
                    target.scrollIntoView({ behavior: 'instant', block: 'center' });
                    await sleep(randBetween(250, 500));
                    target.click();

                    var deleteSkillBtn = await waitFor(function () {
                        return btnByPattern(/^delete skill$/i);
                    }, 'Delete skill button');
                    await sleep(randBetween(150, 350));
                    deleteSkillBtn.click();

                    var confirmBtn = await waitFor(function () {
                        return btnByPattern(/^delete$/i);
                    }, 'Delete confirmation button');
                    await sleep(randBetween(150, 350));
                    confirmBtn.click();

                    await waitFor(function () {
                        return !target.isConnected;
                    }, 'skill removal');

                    success = true;
                    break;
                } catch (e) {
                    console.log('⚠️ Attempt ' + attempt + ' failed (' + e.message + '). Backing off...');
                    closeAllModals();
                    await sleep(randBetween(2000, 3500) * attempt);
                }
            }

            if (endorsedLate) continue; // findCandidates() will log and protect it

            if (success) {
                deleted++;
                consecutiveFailures = 0;
                console.log('✅ Deleted #' + deleted + ' (' + currentHref + ')');

                if (deleted < MAX_PER_RUN && deleted % BATCH_COOLDOWN_EVERY === 0) {
                    console.log('⏸️ Batch cooldown (' + (BATCH_COOLDOWN_MS / 1000) + 's) to reduce rate-limit pressure...');
                    await sleep(BATCH_COOLDOWN_MS);
                }
            } else {
                skippedHrefs[currentHref] = true;
                consecutiveFailures++;
                console.log('❌ Skipped skill after ' + MAX_RETRIES + ' attempts (' + consecutiveFailures + ' consecutive failures).');
                closeAllModals();
                await sleep(randBetween(4000, 7000));
                if (consecutiveFailures >= 5) {
                    console.log('🛑 Circuit breaker tripped after 5 consecutive failures — stop and resume later.');
                    break;
                }
            }

            var pauseMs = randBetween(MIN_PAUSE_MS, MAX_PAUSE_MS);
            console.log('⏳ Waiting ' + pauseMs + 'ms before next deletion...');
            await sleep(pauseMs);
        }
    } finally {
        closeAllModals();
    }

    console.log('🏁 RUN COMPLETE — Counted: ' + deleted + ' | Protected: ' + Object.keys(protectedHrefs).length + ' | Skipped this run: ' + Object.keys(skippedHrefs).length);
})();
