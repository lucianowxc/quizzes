const quizResultPresenters = {
    points: {
        formatAlternative(item, best) {
            return ` (${best.score > 0 ? Math.round(item.score / best.score * 100) : 0}%)`;
        },
        renderDetails() {}
    },
    axes: {
        formatAlternative() {
            return '';
        },
        renderDetails(container, data, result, resultKey) {
            const title = data.descriptions[resultKey].title;
            const profile = document.createElement('details');
            profile.className = 'axis-profile';
            profile.open = true;
            const profileSummary = document.createElement('summary');
            const heading = document.createElement('h3');
            heading.textContent = 'Seu perfil';
            profileSummary.appendChild(heading);
            profile.appendChild(profileSummary);
            const explanation = document.createElement('p');
            explanation.textContent = 'A barra mostra sua posição; os pontos mostram as dos resultados. O centro representa equilíbrio.';
            profile.appendChild(explanation);

            const canCompare = alternativeResultsEnabled && result.ranking.length > 1;
            if (canCompare) profile.className += ' axis-profile-comparable';
            const layout = document.createElement('div');
            layout.className = 'axis-profile-layout';
            const rows = document.createElement('div');
            rows.className = 'axis-profile-rows';
            const axisRows = [];
            let observeComparisons = null;
            Object.entries(data.axes).forEach(([key, axis]) => {
                const row = document.createElement('div');
                row.className = 'axis-profile-row';
                const labels = document.createElement('div');
                labels.className = 'axis-profile-labels';
                const negative = document.createElement('span');
                const positive = document.createElement('span');
                negative.textContent = axis.negative;
                positive.textContent = axis.positive;
                labels.append(negative, positive);
                row.appendChild(labels);

                const value = result.profile[key];
                const resultValue = data.descriptions[resultKey].position[key];
                const scale = AxisProfile.createScale('Você', axis, value,
                    canCompare ? null : { label: title, value: resultValue });
                const values = document.createElement('div');
                values.className = 'axis-profile-values';
                const userValue = document.createElement('span');
                userValue.className = 'axis-profile-user-value';
                userValue.textContent = `Você: ${value.toFixed(2)}`;
                values.appendChild(userValue);
                const markers = new Map();
                if (canCompare) {
                    result.ranking.forEach(({ key: resultId }, index) => {
                        const item = data.descriptions[resultId];
                        const position = item.position[key];
                        const marker = AxisProfile.createMarker(axis, { label: item.title, value: position });
                        marker.className += ' axis-comparison-marker';
                        marker.textContent = String(index + 1);
                        marker.title = `${item.title}: ${position.toFixed(2)}`;
                        scale.appendChild(marker);
                        const targetValue = document.createElement('span');
                        targetValue.className = 'axis-profile-target-value';
                        targetValue.textContent = `${index + 1}. ${item.title}: ${position.toFixed(2)}`;
                        values.appendChild(targetValue);
                        markers.set(resultId, { marker, targetValue, position });
                    });
                } else {
                    const targetValue = document.createElement('span');
                    targetValue.className = 'axis-profile-target-value';
                    targetValue.textContent = `${title}: ${resultValue.toFixed(2)}`;
                    values.appendChild(targetValue);
                }
                row.append(scale, values);
                axisRows.push({ scale, markers });
                const description = AxisProfile.getDescription(axis, value);
                if (description !== null) {
                    const text = document.createElement('p');
                    text.className = 'axis-profile-description';
                    text.textContent = description;
                    row.appendChild(text);
                }
                rows.appendChild(row);
            });

            layout.appendChild(rows);
            if (canCompare) {
                const comparison = document.createElement('details');
                comparison.className = 'axis-comparison';
                const summary = document.createElement('summary');
                summary.textContent = 'Comparar outros resultados';
                const instructions = document.createElement('p');
                instructions.textContent = 'Marque os resultados que deseja ver. Em telas maiores, passe o mouse ou use o teclado para uma prévia.';
                const options = document.createElement('div');
                options.className = 'axis-comparison-options';
                const selected = new Set([resultKey]);
                let hoveredKey = null;
                let focusedKey = null;
                let lastPreviewSource = 'pointer';

                const showComparisons = () => {
                    const previewKey = lastPreviewSource === 'focus'
                        ? focusedKey || hoveredKey
                        : hoveredKey || focusedKey;
                    axisRows.forEach(({ scale, markers }) => {
                        const lanes = [];
                        const width = scale.clientWidth || 160;
                        markers.forEach(({ marker, targetValue, position }, key) => {
                            const visible = selected.has(key) || key === previewKey;
                            marker.hidden = !visible;
                            targetValue.hidden = !visible;
                            if (!visible) return;
                            const x = (position + 1) * width / 2;
                            let lane = lanes.findIndex(positions => positions.every(other => Math.abs(x - other) >= 22));
                            if (lane === -1) {
                                lane = lanes.length;
                                lanes.push([]);
                            }
                            lanes[lane].push(x);
                            marker.style.top = `${10 + lane * 22}px`;
                            marker.style.setProperty('--marker-stem', `${lane * 22}px`);
                        });
                        scale.style.height = `${20 + Math.max(0, lanes.length - 1) * 22}px`;
                    });
                };

                comparison.addEventListener('toggle', () => {
                    layout.classList.toggle('axis-comparison-open', comparison.open);
                    if (!comparison.open) {
                        hoveredKey = null;
                        focusedKey = null;
                        showComparisons();
                    }
                });
                result.ranking.forEach(({ key }, index) => {
                    const item = data.descriptions[key];
                    const label = document.createElement('label');
                    label.className = 'axis-comparison-option';
                    const checkbox = document.createElement('input');
                    checkbox.type = 'checkbox';
                    checkbox.checked = selected.has(key);
                    const number = document.createElement('span');
                    number.className = 'axis-comparison-number';
                    number.textContent = String(index + 1);
                    const text = document.createElement('span');
                    text.textContent = `${item.title} ${item.emoji}${key === resultKey ? ' (seu resultado)' : ''}`;
                    label.append(checkbox, number, text);
                    label.addEventListener('pointerenter', event => {
                        if (event.pointerType === 'touch' || !window.matchMedia('(min-width: 700px)').matches) return;
                        hoveredKey = key;
                        lastPreviewSource = 'pointer';
                        showComparisons();
                    });
                    label.addEventListener('pointerleave', event => {
                        if (event.pointerType === 'touch') return;
                        hoveredKey = null;
                        showComparisons();
                    });
                    checkbox.addEventListener('focus', () => {
                        if (!window.matchMedia('(min-width: 700px)').matches) return;
                        focusedKey = key;
                        lastPreviewSource = 'focus';
                        showComparisons();
                    });
                    checkbox.addEventListener('blur', () => {
                        focusedKey = null;
                        showComparisons();
                    });
                    checkbox.addEventListener('change', () => {
                        if (checkbox.checked) selected.add(key);
                        else selected.delete(key);
                        hoveredKey = null;
                        focusedKey = null;
                        showComparisons();
                    });
                    options.appendChild(label);
                });
                const viewAxes = document.createElement('button');
                viewAxes.type = 'button';
                viewAxes.className = 'axis-comparison-view';
                viewAxes.textContent = 'Ver eixos ↑';
                viewAxes.addEventListener('click', () => profile.scrollIntoView({ block: 'start' }));
                comparison.append(summary, instructions, options, viewAxes);
                layout.appendChild(comparison);

                observeComparisons = () => {
                    let lastWidth = null;
                    const observer = new ResizeObserver(entries => {
                        if (!profile.isConnected) {
                            observer.disconnect();
                            return;
                        }
                        if (entries[0].contentRect.width !== lastWidth) {
                            lastWidth = entries[0].contentRect.width;
                            showComparisons();
                        }
                    });
                    showComparisons();
                    observer.observe(rows);
                };
            }
            profile.appendChild(layout);
            const details = container.querySelector('#result-details');
            details.insertBefore(profile, details.querySelector('button'));
            if (observeComparisons) observeComparisons();
        }
    }
};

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

    const presenter = quizResultPresenters[quizResult.type];
    if (!presenter) throw new Error(`Apresentação de resultado não suportada: ${String(quizResult.type)}.`);
    const rankedResults = quizResult.ranking;
    const result = rankedResults[0].key;
    const { emoji, title, subtitle, text } = quizData.descriptions[result];
    const resultEmojis = [...selectedAnswerEmojis, emoji].filter(Boolean).slice(-12);
    const otherResults = rankedResults.slice(1, 3);
    const otherResultsMarkup = alternativeResultsEnabled && otherResults.length > 0 ? `
        <p class="nearby-results">Outras possibilidades: ${otherResults.map(item =>
            `${quizData.descriptions[item.key].title} ${quizData.descriptions[item.key].emoji || ''}${presenter.formatAlternative(item, rankedResults[0])}`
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

    presenter.renderDetails(resultContainer, quizData, quizResult, result);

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

