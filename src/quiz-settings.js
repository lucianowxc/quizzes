function toggleDarkMode() {
    document.body.classList.toggle('dark-mode');
    const isDarkMode = document.body.classList.contains('dark-mode');
    localStorage.setItem('darkMode', isDarkMode);
    updateDarkModeStyles();
    updateDarkModeStatus(); // Update dark mode status on toggle
}

function loadDarkModePreference() {
    const isDarkMode = localStorage.getItem('darkMode') === 'true';
    if (isDarkMode) {
        document.body.classList.add('dark-mode');
    }
    updateDarkModeStyles();
    updateDarkModeStatus(); // Update dark mode status on load
}

function updateDarkModeStyles() {
    const elements = document.querySelectorAll('.quiz-container, h2, h3, p, .quiz-post, input[type="file"], input[type="search"], select');
    elements.forEach(element => {
        if (document.body.classList.contains('dark-mode')) {
            element.classList.add('dark-mode');
        } else {
            element.classList.remove('dark-mode');
        }
    });
}

function toggleAnimation(enabled) {
    animationEnabled = enabled;
    localStorage.setItem('animationEnabled', animationEnabled);
    document.body.classList.toggle('animations-enabled', animationEnabled);
}

function loadAnimationPreference() {
    const storedPreference = localStorage.getItem('animationEnabled');
    if (storedPreference !== null) {
        animationEnabled = storedPreference === 'true';
    }

    const toggle = document.getElementById('animation-toggle');
    toggle.checked = animationEnabled;
    document.body.classList.toggle('animations-enabled', animationEnabled);
    toggle.addEventListener('change', () => toggleAnimation(toggle.checked));
}

function loadAlternativeResultsPreference() {
    const storedPreference = localStorage.getItem('alternativeResultsEnabled');
    if (storedPreference !== null) {
        alternativeResultsEnabled = storedPreference === 'true';
    }

    const toggle = document.getElementById('alternative-results-toggle');
    toggle.checked = alternativeResultsEnabled;
    toggle.addEventListener('change', () => {
        alternativeResultsEnabled = toggle.checked;
        localStorage.setItem('alternativeResultsEnabled', alternativeResultsEnabled);
    });
}

function updateDarkModeStatus() {
    const statusElement = document.getElementById('dark-mode-status');
    if (document.body.classList.contains('dark-mode')) {
        statusElement.textContent = '✅';
    } else {
        statusElement.textContent = '❌';
    }
}

