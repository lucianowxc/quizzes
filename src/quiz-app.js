let quizData;
let activeQuiz = null;
let currentQuestionIndex = 0;
let quizResult = null;
let currentPage = 1;
const quizzesPerPage = 14;
let currentQuizSearch = '';
let currentQuizFile = ''; // Store the current quiz file name
let selectedAnswers = []; // Track selected answers
let questionHistory = [];
let animationEnabled = true; // Track if animation is enabled
let questionDirection = 'forward';
let alternativeResultsEnabled = true;

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('quiz-search').addEventListener('input', event => {
        currentQuizSearch = event.target.value.trim().toLocaleLowerCase('pt-BR');
        currentPage = 1;
        displayQuizzes();
    });

    const urlParams = new URLSearchParams(window.location.search);
    const quizFile = urlParams.get('quiz');
    if (quizFile) {
        loadQuizFromPost(quizFile);
    } else {
        loadQuizList();
        document.getElementById('quiz-title').textContent = 'Quiz de Personalidade';
        document.getElementById('quiz').innerHTML = '<p>Escolha um dos quizzes abaixo para descobrir mais sobre você!</p>';
    }
    loadDarkModePreference();
    loadAnimationPreference();
    loadAlternativeResultsPreference();
    updateDarkModeStatus(); // Update dark mode status on page load
});

function showLoadingIndicator() {
    const loadingIndicator = document.createElement('div');
    loadingIndicator.className = 'loading-indicator';
    loadingIndicator.innerHTML = '<div class="spinner"></div>';
    document.body.appendChild(loadingIndicator);
}

function hideLoadingIndicator() {
    const loadingIndicator = document.querySelector('.loading-indicator');
    if (loadingIndicator) {
        loadingIndicator.remove();
    }
}
