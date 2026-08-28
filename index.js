/* =========================================================================
   Hangout Planner — main script
   Step-based flow: Invite -> Idea -> When -> Done
   ========================================================================= */

(function () {
    'use strict';

    // --- Storage keys -------------------------------------------------------
    const STORAGE_MEMO = 'hangoutMemo';
    const STORAGE_DATE = 'hangoutDate';
    const STORAGE_STEP = 'hangoutStep';

    // --- State --------------------------------------------------------------
    const state = {
        step: 1,           // 1..4
        memo: '',
        date: '',
        fleeing: false,    // has user started dodging the No button?
    };

    // --- DOM references -----------------------------------------------------
    const els = {};
    let noBtnRect = null; // last measured bounds of the "No" button container

    // --- Utilities ----------------------------------------------------------
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

    function safeGet(key) {
        try { return localStorage.getItem(key); } catch { return null; }
    }
    function safeSet(key, val) {
        try { localStorage.setItem(key, val); } catch { /* ignore */ }
    }
    function safeRemove(key) {
        try { localStorage.removeItem(key); } catch { /* ignore */ }
    }

    function formatDate(iso) {
        if (!iso) return '';
        const [y, m, d] = iso.split('-').map(Number);
        if (!y || !m || !d) return iso;
        const date = new Date(y, m - 1, d);
        return date.toLocaleDateString(undefined, {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        });
    }

    function isoFromDate(date) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function todayIso() { return isoFromDate(new Date()); }
    function addDays(n) {
        const d = new Date();
        d.setDate(d.getDate() + n);
        return d;
    }

    function showToast(message) {
        if (!els.toast) return;
        els.toast.textContent = message;
        els.toast.classList.add('is-visible');
        clearTimeout(showToast._t);
        showToast._t = setTimeout(() => {
            els.toast.classList.remove('is-visible');
        }, 1800);
    }

    // --- Step navigation ----------------------------------------------------
    function gotoStep(step) {
        step = Math.max(1, Math.min(4, step));
        state.step = step;

        $$('.panel').forEach((p) => {
            p.classList.toggle('is-active', Number(p.dataset.panel) === step);
        });

        $$('.step').forEach((s) => {
            const n = Number(s.dataset.step);
            s.classList.toggle('is-active', n === step);
            s.classList.toggle('is-done', n < step);
        });

        if (els.resetBtn) {
            els.resetBtn.hidden = step === 1;
        }

        safeSet(STORAGE_STEP, String(step));
    }

    // --- The dodging "No" button -------------------------------------------
    function measureNoBtn() {
        if (!els.btnNo) return;
        // Cache the rect of the actions container so the "No" button
        // dodges within a sensible region (around the home actions).
        const container = els.btnNo.closest('.actions') || els.btnNo.parentElement || document.body;
        noBtnRect = container.getBoundingClientRect();
    }

    function dodgeNoButton() {
        if (!els.btnNo) return;
        measureNoBtn();

        const w = els.btnNo.offsetWidth;
        const h = els.btnNo.offsetHeight;
        const bounds = noBtnRect || { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };

        // Bound a region that's ~1.5x the original action area, centered on it,
        // but clipped to the viewport with some padding.
        const cx = (bounds.left + bounds.right) / 2;
        const cy = (bounds.top + bounds.bottom) / 2;
        const spreadX = Math.max(bounds.width * 0.9, 140);
        const spreadY = Math.max(bounds.height * 1.6, 160);

        const minX = Math.max(8, cx - spreadX / 2);
        const maxX = Math.min(window.innerWidth - w - 8, cx + spreadX / 2 - w);
        const minY = Math.max(8, cy - spreadY / 2);
        const maxY = Math.min(window.innerHeight - h - 8, cy + spreadY / 2 - h);

        const x = minX + Math.random() * Math.max(1, maxX - minX);
        const y = minY + Math.random() * Math.max(1, maxY - minY);

        // First click: become absolute so it can move freely
        if (els.btnNo.style.position !== 'absolute') {
            const r = els.btnNo.getBoundingClientRect();
            els.btnNo.style.position = 'absolute';
            // Seed its current on-screen position so it doesn't jump
            els.btnNo.style.left = r.left + 'px';
            els.btnNo.style.top = r.top + 'px';
        }
        els.btnNo.classList.add('is-fleeing');
        els.btnNo.style.left = x + 'px';
        els.btnNo.style.top  = y + 'px';

        state.fleeing = true;
    }

    // --- Memo panel logic ---------------------------------------------------
    function updateMemoState() {
        const v = (els.memo?.value || '').trim();
        state.memo = v;
        if (els.memoCount) els.memoCount.textContent = String((els.memo?.value || '').length);
        if (els.btnSaveMemo) els.btnSaveMemo.disabled = v.length === 0;
    }

    function clearActiveChips(group) {
        $$('.chip', group).forEach((c) => c.classList.remove('is-active'));
    }

    // --- Date helpers -------------------------------------------------------
    function setDateValue(iso) {
        state.date = iso;
        if (els.date) els.date.value = iso;
        if (els.btnConfirmDate) els.btnConfirmDate.disabled = !iso;
    }

    function pickQuickDate(kind) {
        let target;
        switch (kind) {
            case 'today':     target = new Date(); break;
            case 'tomorrow':  target = addDays(1); break;
            case 'weekend': {
                target = new Date();
                const day = target.getDay(); // 0=Sun, 6=Sat
                const daysToSat = (6 - day + 7) % 7 || 7; // prefer upcoming Sat
                target = addDays(daysToSat);
                break;
            }
            case 'next-week': target = addDays(7); break;
            default: target = new Date();
        }
        setDateValue(isoFromDate(target));
    }

    // --- Copy to clipboard --------------------------------------------------
    async function copyInvite() {
        const text = `Hangout planned for ${formatDate(state.date)}! Plan: ${state.memo}`;
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
            } else {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                document.body.removeChild(ta);
            }
            if (els.copyLabel) els.copyLabel.textContent = 'Copied!';
            showToast('Invite copied to clipboard');
            setTimeout(() => {
                if (els.copyLabel) els.copyLabel.textContent = 'Copy invite';
            }, 1600);
        } catch (e) {
            console.warn('Copy failed', e);
            showToast('Could not copy — try again');
        }
    }

    // --- Reset --------------------------------------------------------------
    function resetAll() {
        state.memo = '';
        state.date = '';
        state.fleeing = false;
        if (els.memo) els.memo.value = '';
        if (els.date) els.date.value = '';
        if (els.btnNo) {
            els.btnNo.classList.remove('is-fleeing');
            els.btnNo.style.position = '';
            els.btnNo.style.left = '';
            els.btnNo.style.top = '';
        }
        $$('.chip.is-active').forEach((c) => c.classList.remove('is-active'));
        safeRemove(STORAGE_MEMO);
        safeRemove(STORAGE_DATE);
        safeRemove(STORAGE_STEP);
        updateMemoState();
        if (els.btnConfirmDate) els.btnConfirmDate.disabled = true;
        gotoStep(1);
    }

    // --- Build summary on final panel --------------------------------------
    function renderSummary() {
        if (els.summaryDate) els.summaryDate.textContent = formatDate(state.date);
        if (els.summaryMemo) els.summaryMemo.textContent = state.memo || '—';
        if (els.confirmationDate) {
            els.confirmationDate.textContent = `See you on ${formatDate(state.date)}.`;
        }
    }

    // --- Init / wire-up -----------------------------------------------------
    function init() {
        // Cache element references
        els.btnYes          = $('#btn-yes');
        els.btnNo           = $('#btn-no');
        els.btnSaveMemo     = $('#btn-save-memo');
        els.btnConfirmDate  = $('#btn-confirm-date');
        els.btnCopy         = $('#btn-copy');
        els.btnStartOver    = $('#btn-start-over');
        els.resetBtn        = $('#reset-btn');
        els.memo            = $('#hangout-memo');
        els.memoCount       = $('#memo-count');
        els.date            = $('#hangout-date');
        els.toast           = $('#toast');
        els.summaryDate     = $('#summary-date');
        els.summaryMemo     = $('#summary-memo');
        els.confirmationDate= $('#confirmation-date');
        els.copyLabel       = $('#copy-label');

        // Restore from storage
        const savedMemo = safeGet(STORAGE_MEMO);
        const savedDate = safeGet(STORAGE_DATE);
        const savedStep = Number(safeGet(STORAGE_STEP) || 0);

        if (savedMemo) {
            state.memo = savedMemo;
            if (els.memo) els.memo.value = savedMemo;
        }
        if (savedDate) {
            state.date = savedDate;
            if (els.date) els.date.value = savedDate;
        }
        updateMemoState();
        if (els.btnConfirmDate) els.btnConfirmDate.disabled = !state.date;

        // Decide starting step: continue only if user has a complete plan.
        let startStep = 1;
        if (savedMemo && savedDate && savedStep >= 4) {
            startStep = 4;
        } else if (savedMemo && savedDate) {
            // Resume at confirmation panel.
            startStep = 4;
        }
        gotoStep(startStep);

        // --- Events ---------------------------------------------------------
        // 1) Yes -> idea
        els.btnYes?.addEventListener('click', () => {
            els.btnYes.animate(
                [
                    { transform: 'scale(1)' },
                    { transform: 'scale(0.94)' },
                    { transform: 'scale(1)' },
                ],
                { duration: 220, easing: 'ease-out' }
            );
            gotoStep(2);
            setTimeout(() => els.memo?.focus(), 250);
        });

        // 2) No button: dodges on click and on pointer enter (mobile-friendly)
        els.btnNo?.addEventListener('click', (e) => {
            e.preventDefault();
            dodgeNoButton();
            // A bit of wiggle for fun
            els.btnNo.animate(
                [
                    { transform: 'rotate(0deg)' },
                    { transform: 'rotate(-6deg)' },
                    { transform: 'rotate(6deg)' },
                    { transform: 'rotate(0deg)' },
                ],
                { duration: 320, easing: 'ease-out' }
            );
        });
        els.btnNo?.addEventListener('pointerenter', () => {
            if (state.fleeing) dodgeNoButton();
        });

        // 3) Memo typing & suggestions
        els.memo?.addEventListener('input', updateMemoState);

        $$('.chip[data-suggestion]').forEach((chip) => {
            chip.addEventListener('click', () => {
                const text = chip.dataset.suggestion || chip.textContent.trim();
                if (els.memo) {
                    // Append if textarea has content, else replace
                    const cur = els.memo.value.trim();
                    els.memo.value = cur ? `${cur} — ${text}` : text;
                    els.memo.focus();
                    // Move caret to end
                    els.memo.setSelectionRange(els.memo.value.length, els.memo.value.length);
                    updateMemoState();
                }
            });
        });

        // 4) Save memo -> date panel
        els.btnSaveMemo?.addEventListener('click', () => {
            if (!state.memo) return;
            safeSet(STORAGE_MEMO, state.memo);
            gotoStep(3);
            // Default the date input to today if empty
            if (els.date && !els.date.value) {
                setDateValue(todayIso());
            }
        });

        // 5) Date input & quick picks
        els.date?.addEventListener('input', () => {
            const v = els.date.value;
            state.date = v;
            if (els.btnConfirmDate) els.btnConfirmDate.disabled = !v;
            // Clear active quick chip if user picked manually
            clearActiveChips($('.quick-dates'));
        });

        $$('.chip[data-quick]').forEach((chip) => {
            chip.addEventListener('click', () => {
                clearActiveChips($('.quick-dates'));
                chip.classList.add('is-active');
                pickQuickDate(chip.dataset.quick);
            });
        });

        // 6) Confirm date -> done panel
        els.btnConfirmDate?.addEventListener('click', () => {
            if (!state.date) {
                showToast('Pick a date first');
                els.date?.focus();
                return;
            }
            safeSet(STORAGE_DATE, state.date);
            renderSummary();
            gotoStep(4);
        });

        // 7) Generic back buttons
        $$('[data-action="back"]').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (state.step === 3) gotoStep(2);
                else if (state.step === 2) gotoStep(1);
            });
        });

        // 8) Copy invite
        els.btnCopy?.addEventListener('click', copyInvite);

        // 9) Start over
        els.btnStartOver?.addEventListener('click', resetAll);
        els.resetBtn?.addEventListener('click', resetAll);

        // 10) Keyboard: Enter on Yes / Save
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            const tag = (e.target && e.target.tagName) || '';
            if (tag === 'TEXTAREA') return; // allow newlines

            if (state.step === 1 && els.btnYes) {
                e.preventDefault();
                els.btnYes.click();
            } else if (state.step === 2 && !els.btnSaveMemo.disabled) {
                e.preventDefault();
                els.btnSaveMemo.click();
            } else if (state.step === 3 && !els.btnConfirmDate.disabled) {
                e.preventDefault();
                els.btnConfirmDate.click();
            } else if (state.step === 4) {
                e.preventDefault();
                els.btnCopy?.click();
            }
        });

        // Recompute dodge bounds on resize
        window.addEventListener('resize', () => {
            if (state.fleeing) measureNoBtn();
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
