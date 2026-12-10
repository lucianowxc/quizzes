function showResult() {
    const questionContainer = document.getElementById('quiz');
    questionContainer.innerHTML = '';
    const selectedAnswerEmojis = questionHistory
        .map(questionIndex => {
            const answerIndex = selectedAnswers[questionIndex];
            return answerIndex === undefined
                ? ''
                : getAnswerEmoji(quizData.questions[questionIndex].answers[answerIndex]);
        })
        .filter(Boolean);

    const rankedResults = Object.entries(scores).sort(([, scoreA], [, scoreB]) => scoreB - scoreA);
    const result = rankedResults[0][0];
    const { emoji, title, subtitle, text } = quizData.descriptions[result];
    const resultEmojis = [...selectedAnswerEmojis, emoji].filter(Boolean).slice(-12);
    const maxScore = rankedResults[0][1];
    const otherResults = rankedResults.slice(1, 3);
    const otherResultsMarkup = alternativeResultsEnabled && otherResults.length > 0 ? `
        <p class="nearby-results">Outras possibilidades: ${otherResults.map(([key, score]) =>
            `${quizData.descriptions[key].title} ${quizData.descriptions[key].emoji || ''} (${maxScore > 0 ? Math.round(score / maxScore * 100) : 0}%)`
        ).join(' · ')}</p>
    ` : '';

    const resultContainer = document.createElement('div');
    resultContainer.className = 'result-container';
    resultContainer.innerHTML = `
        <h2 id="result-title">Você é <span id="result-subtitle" class="bold" style="opacity: 0;">${title} ${emoji}</span></h2>
        <div id="result-details" style="opacity: 0;">
            <h3>${subtitle}</h3>
            <p>${text}</p>
            ${otherResultsMarkup}
            <button onclick="restartQuiz()">Recomeçar</button>
            <button class="return-button" onclick="returnToQuizSelection()">Voltar à Seleção de Quiz</button>
            <button class="share-button" onclick="shareResult('${title}', '${emoji}')">🔗</button>
        </div>
    `;

    if (animationEnabled) {
        const celebration = document.createElement('div');
        celebration.className = 'result-celebration';
        celebration.setAttribute('aria-hidden', 'true');
        celebration.innerHTML = `
            <div class="result-balloons">
                ${Array.from({ length: 6 }, () => '<span class="result-balloon"></span>').join('')}
            </div>
            <div class="result-confetti">
                ${Array.from({ length: 14 }, () => '<span></span>').join('')}
            </div>
        `;
        if (resultEmojis.length > 0) {
            const answerEmojiLayer = document.createElement('div');
            answerEmojiLayer.className = 'result-answer-emojis';
            answerEmojiLayer.setAttribute('aria-hidden', 'true');

            resultEmojis.forEach((selectedEmoji, index) => {
                const particle = document.createElement('span');
                particle.className = 'result-answer-emoji';
                particle.textContent = selectedEmoji;
                particle.style.left = `${6 + Math.random() * 88}%`;
                particle.style.top = `${16 + Math.random() * 68}%`;
                particle.style.setProperty('--emoji-delay', `${index * 65}ms`);
                answerEmojiLayer.appendChild(particle);
            });

            celebration.appendChild(answerEmojiLayer);
        }
        questionContainer.appendChild(celebration);
    }

    questionContainer.appendChild(resultContainer);

    if (animationEnabled) {
        const resultSubtitle = resultContainer.querySelector('#result-subtitle');
        const resultDetails = resultContainer.querySelector('#result-details');
        const celebrationLayer = questionContainer.querySelector('.result-celebration');

        const finishResultReveal = event => {
            if (event.target !== resultDetails || event.propertyName !== 'opacity') return;
            celebrationLayer.classList.add('finished');
            resultContainer.classList.add('settled');
            resultDetails.removeEventListener('transitionend', finishResultReveal);
        };

        resultDetails.addEventListener('transitionend', finishResultReveal);

        // Trigger the transition effect
        setTimeout(() => {
            if (!resultContainer.isConnected) return;
            resultContainer.classList.add('show');
            setTimeout(() => {
                if (!resultContainer.isConnected) return;
                resultSubtitle.style.opacity = '1';
                resultSubtitle.classList.add('highlight');
                setTimeout(() => {
                    if (resultDetails.isConnected) resultDetails.style.opacity = '1';
                }, 1500);
            }, 1500);
        }, 100);
    } else {
        resultContainer.classList.add('show', 'settled');
        const resultSubtitle = document.getElementById('result-subtitle');
        resultSubtitle.style.opacity = '1';
        resultSubtitle.classList.add('highlight');
        document.getElementById('result-details').style.opacity = '1';
    }
    updateDarkModeStyles(); // Ensure dark mode styles are applied
}

