document.addEventListener('DOMContentLoaded', () => {
    const homeScreen = document.querySelector('.home-hangout-button');
    const yesButton = document.querySelector('.btn-yes');
    const noButton = document.querySelector('.btn-no');
    const calendarContainer = document.querySelector('.calendar-container-modal');
    const saveCalendarDate = calendarContainer ? calendarContainer.querySelector('.btn-confirm') : null;
    const saveMemoButton = document.querySelector('.btn-save');
    const memoContainer = document.querySelector('.hangout-memo');

    // Hide optional containers if they exist
    if (calendarContainer) calendarContainer.style.display = 'none';
    if (memoContainer) memoContainer.style.display = 'none';

    // No button: move to random location on click
    if (noButton) {
        noButton.addEventListener('click', () => {
            const btnW = noButton.offsetWidth;
            const btnH = noButton.offsetHeight;
            const maxX = Math.max(0, window.innerWidth - btnW);
            const maxY = Math.max(0, window.innerHeight - btnH);
            const headerBottom = homeScreen ? homeScreen.getBoundingClientRect().bottom : 0;
            const minY = Math.ceil(headerBottom + 8); // prevent overlap with header
            const availableHeight = Math.max(1, maxY - minY);
            const randomY = minY + Math.floor(Math.random() * availableHeight);
            const randomX = Math.floor(Math.random() * (maxX + 1));
            noButton.style.position = 'absolute';
            noButton.style.left = `${randomX}px`;
            noButton.style.top = `${randomY}px`;
        });
    }

    // Yes button: show memo and hide home
    if (yesButton) {
        yesButton.addEventListener('click', () => {
            if (memoContainer) memoContainer.style.display = 'block';
            if (homeScreen) homeScreen.style.display = 'none';
        });
    }

    // Save memo: store and show calendar
    if (saveMemoButton) {
        saveMemoButton.addEventListener('click', () => {
            const memoTextEl = document.getElementById('hangout-memo');
            const memoText = memoTextEl ? memoTextEl.value : '';
            try {
                localStorage.setItem('hangoutMemo', memoText);
            } catch (e) {
                console.warn('Could not save memo to localStorage', e);
            }
            if (calendarContainer) calendarContainer.style.display = 'block';
            if (memoContainer) memoContainer.style.display = 'none';
        });
    }

    // Save calendar date: store and notify
    if (saveCalendarDate) {
        saveCalendarDate.addEventListener('click', () => {
            const dateEl = document.getElementById('hangout-date');
            const selectedDate = dateEl ? dateEl.value : '';
            try {
                localStorage.setItem('hangoutDate', selectedDate);
            } catch (e) {
                console.warn('Could not save date to localStorage', e);
            }
            if (selectedDate) {
                alert(`Hangout planned for ${selectedDate}!`);
            } else {
                alert('Please choose a date');
            }
        });
    }

    // Show saved summary if both memo and date exist
    const savedMemo = localStorage.getItem('hangoutMemo');
    const savedDate = localStorage.getItem('hangoutDate');
    if (savedMemo && savedDate) {
        const summaryText = `Hangout planned for ${savedDate}! Memo: ${savedMemo}`;
        const summaryElement = document.createElement('p');
        summaryElement.textContent = summaryText;
        summaryElement.style.cursor = 'pointer';
        document.body.appendChild(summaryElement);
        summaryElement.addEventListener('click', () => {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(summaryText).then(() => {
                    alert('Summary copied to clipboard!');
                }).catch(err => console.warn('Clipboard write failed', err));
            } else {
                // Fallback copy
                const ta = document.createElement('textarea');
                ta.value = summaryText;
                document.body.appendChild(ta);
                ta.select();
                try {
                    document.execCommand('copy');
                    alert('Summary copied to clipboard!');
                } catch (e) {
                    console.warn('Copy fallback failed', e);
                }
                document.body.removeChild(ta);
            }
        });
    }
});
