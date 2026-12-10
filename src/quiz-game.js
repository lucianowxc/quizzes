function initializeQuiz() {
    generateQuestionIds();
    
    document.getElementById('quiz-title').textContent = quizData.title;
    scores = Object.keys(quizData.descriptions).reduce((acc, key) => ({ ...acc, [key]: 0 }), {});
    axisResult = null;
    currentQuestionIndex = 0; // Reset question index
    selectedAnswers = []; // Reset selected answers
    questionHistory = [];
    showQuestion();
    document.getElementById('quiz-search-container').classList.add('hidden');
    document.getElementById('quiz-posts').classList.add('hidden'); // Hide quiz posts
}

function generateQuestionIds() {
    quizData.questions.forEach((q, idx) => {
        if (!q.id) {
            q.id = `q${idx}`;
        }
    });
}

function getQuestionIndexById(id) {
    return quizData.questions.findIndex(q => q.id === id);
}

function showQuestion() {
    const questionContainer = document.getElementById('quiz');
    questionContainer.innerHTML = '';
    questionContainer.classList.toggle('slide-reverse', questionDirection === 'backward');
    questionDirection = 'forward';

    const progressElement = document.createElement('p');
    progressElement.id = 'progress';
    progressElement.className = 'progress-text';
    questionContainer.appendChild(progressElement);
    const questionNumber = updateProgress();

    if (animationEnabled) {
        const burstCount = 1 + Math.floor(Math.random() * 3);
        const burstColors = ['#ffd84d', '#61c6ff', '#ff6b9a', '#8bd17c'];

        for (let index = 0; index < burstCount; index++) {
            const burst = document.createElement('span');
            const number = document.createElement('span');
            burst.className = 'quiz-burst';
            burst.setAttribute('aria-hidden', 'true');
            burst.style.left = `${8 + Math.random() * 72}%`;
            burst.style.top = `${10 + Math.random() * 60}%`;
            burst.style.width = `${72 + Math.random() * 40}px`;
            burst.style.setProperty('--burst-color', burstColors[Math.floor(Math.random() * burstColors.length)]);
            number.className = 'quiz-burst-number';
            number.textContent = String(questionNumber);
            burst.appendChild(number);
            questionContainer.appendChild(burst);
        }
    }

    const questionElement = document.createElement('h2');
    questionElement.textContent = quizData.questions[currentQuestionIndex].question;
    questionContainer.appendChild(questionElement);

    const answersContainer = document.createElement('div');
    answersContainer.className = 'answers-container';
    
    quizData.questions[currentQuestionIndex].answers.forEach((answer, index) => {
        const button = document.createElement('button');
        button.textContent = answer.text;
        button.className = 'option-button';
        button.onclick = () => selectAnswer(index);
        answersContainer.appendChild(button);
    });
    questionContainer.appendChild(answersContainer);

    const buttonContainer = document.createElement('div');
    buttonContainer.className = 'button-group';

    if (currentQuestionIndex > 0) {
        const previousButton = document.createElement('button');
        previousButton.textContent = '← Anterior';
        previousButton.className = 'previous-button';
        previousButton.onclick = () => previousQuestion();
        buttonContainer.appendChild(previousButton);
    }

    const backButton = document.createElement('button');
    backButton.textContent = '↺ Voltar ao Início';
    backButton.className = 'back-button';
    backButton.onclick = () => {
        document.title = 'Quiz de Personalidade'; // Revert page title
        returnToQuizSelection();
    };
    buttonContainer.appendChild(backButton);

    questionContainer.appendChild(buttonContainer);
    updateDarkModeStyles(); // Ensure dark mode styles are applied
}

function selectAnswer(answerIndex) {
    selectedAnswers[currentQuestionIndex] = answerIndex;
    
    questionHistory.push(currentQuestionIndex);
    const activePath = new Set(questionHistory);
    selectedAnswers.forEach((selectedAnswer, questionIndex) => {
        if (selectedAnswer !== undefined && !activePath.has(questionIndex)) {
            delete selectedAnswers[questionIndex];
        }
    });
    
    const answer = quizData.questions[currentQuestionIndex].answers[answerIndex];
    const answerEmoji = getAnswerEmoji(answer);
    if (answer.nextQuestion) {
        const nextIndex = getQuestionIndexById(answer.nextQuestion);
        if (nextIndex !== -1) {
            currentQuestionIndex = nextIndex;
        } else {
            currentQuestionIndex++;
        }
    } else {
        currentQuestionIndex++;
    }
    
    if (currentQuestionIndex < quizData.questions.length) {
        showQuestion();
        showSelectedAnswerEmojis(answerEmoji);
    } else {
        try {
            calculateScores();
        } catch (error) {
            console.error('Erro ao calcular o resultado:', error);
            alert(`Não foi possível calcular o resultado: ${error.message}`);
            previousQuestion();
            return;
        }
        showResult();
    }
}

function getAnswerEmoji(answer) {
    const explicitEmoji = typeof answer.emoji === 'string' ? answer.emoji.trim() : '';
    if (explicitEmoji) return explicitEmoji;

    const answerText = typeof answer.text === 'string' ? answer.text.trim() : '';
    if (!answerText) return '';

    const graphemes = typeof Intl.Segmenter === 'function'
        ? Array.from(
            new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(answerText),
            item => item.segment
        )
        : Array.from(answerText);
    const emojiPattern = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u;
    const foundEmojis = graphemes.filter(grapheme => emojiPattern.test(grapheme));

    return foundEmojis[foundEmojis.length - 1] || '';
}

function showSelectedAnswerEmojis(emoji) {
    if (!animationEnabled || !emoji) return;

    const emojiLayer = document.createElement('div');
    const particleCount = 4;
    let remainingParticles = particleCount;
    emojiLayer.className = 'answer-emoji-layer';
    emojiLayer.setAttribute('aria-hidden', 'true');

    for (let index = 0; index < particleCount; index++) {
        const particle = document.createElement('span');
        particle.className = 'answer-emoji-particle';
        particle.textContent = emoji;
        particle.style.left = `${15 + Math.random() * 70}%`;
        particle.style.top = `${22 + Math.random() * 58}%`;
        particle.style.setProperty('--emoji-drift', `${Math.round(Math.random() * 80 - 40)}px`);
        particle.style.setProperty('--emoji-delay', `${index * 55}ms`);
        particle.addEventListener('animationend', () => {
            remainingParticles--;
            if (remainingParticles === 0) emojiLayer.remove();
        }, { once: true });
        emojiLayer.appendChild(particle);
    }

    document.getElementById('quiz').appendChild(emojiLayer);
}

function previousQuestion() {
    if (questionHistory.length > 0) {
        currentQuestionIndex = questionHistory.pop();
        selectedAnswers[currentQuestionIndex] = undefined; // Limpar resposta anterior
        questionDirection = 'backward';
        showQuestion();
    }
}

function calculateScores() {
    if (QuizCore.getQuizType(quizData) === 'axes') {
        axisResult = QuizCore.calculateAxisResult(quizData, selectedAnswers);
    } else {
        scores = QuizCore.calculateScores(quizData, selectedAnswers);
    }
}

function restartQuiz() {
    currentQuestionIndex = 0;
    selectedAnswers = []; // Reset selected answers
    questionHistory = [];
    scores = Object.keys(quizData.descriptions).reduce((acc, key) => ({ ...acc, [key]: 0 }), {});
    axisResult = null;
    showQuestion();
}

function returnToQuizSelection() {
    document.getElementById('quiz-title').textContent = 'Quiz de Personalidade';
    document.getElementById('quiz').innerHTML = '<p>Escolha um dos quizzes abaixo para descobrir mais sobre você!</p>';
    currentQuizFile = ''; // Reset current quiz file
    currentPage = 1; // Reset current page
    questionHistory = [];
    loadQuizList(); // Reload quiz list
    document.getElementById('quiz-search-container').classList.remove('hidden');
    document.getElementById('quiz-posts').classList.remove('hidden'); // Show quiz posts
    window.history.replaceState({}, 'Quiz de Personalidade', window.location.pathname); // Clear URL parameters
    updateDarkModeStyles(); // Ensure dark mode styles are applied
}

function updateProgress() {
    const progress = document.getElementById('progress');
    const hasBranching = quizData.questions.some(question =>
        question.answers.some(answer => answer.nextQuestion)
    );
    const questionNumber = hasBranching ? questionHistory.length + 1 : currentQuestionIndex + 1;

    if (progress) {
        progress.textContent = hasBranching
            ? `Pergunta ${questionNumber} · ${questionHistory.length} respondidas`
            : `Pergunta ${questionNumber} de ${quizData.questions.length}`;
    }

    return questionNumber;
}

