const quizState = {
    currentQuestionIndex: 0,
    scores: {},
    selectedAnswers: [],
    questionHistory: [],
    currentQuiz: null,
    sourceQuiz: null,
    sourceFile: null,
    activeQuiz: null,
    format: null,
    result: null
};

let questionTransitionTimer = null;
let rebalanceProposal = null;
let rebalanceWorker = null;
let rebalanceTimer = null;

const statisticsViews = {
    points: {
        initialize(quizData) {
            quizState.scores = Object.fromEntries(Object.keys(quizData.descriptions).map(key => [key, 0]));
            displayScoreBars(quizData);
        },
        update(quizData) {
            quizState.scores = quizState.activeQuiz.calculate(quizState.selectedAnswers).scores;
            updateScoreBars();
        },
        showResult: showPointsResult
    },
    axes: {
        initialize(quizData) {
            this.update(quizData);
        },
        update(quizData) {
            quizState.result = quizState.activeQuiz.calculatePartial(quizState.selectedAnswers);
            displayAxisProfile(quizData);
        },
        showResult: showAxesResult
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const quizFile = urlParams.get('quiz');
    loadQuizList();
    if (quizFile) {
        loadQuiz(quizFile);
    }
    setupFileUpload(); // Setup file upload functionality
});

function setupFileUpload() {
    const fileInput = document.getElementById('file-input');
    fileInput.addEventListener('change', handleFileUpload);
}

function handleFileUpload(event) {
    const file = event.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(event) {
            try {
                const quizData = QuizCore.parseQuizJson(event.target.result);
                initializeQuiz(quizData);
            } catch (error) {
                alert(`Não foi possível carregar o quiz: ${error.message}`);
            }
        };
        reader.onerror = () => alert('Não foi possível ler o arquivo selecionado.');
        reader.readAsText(file);
    } else {
        alert('Por favor, selecione um arquivo JSON.');
    }
}

async function loadQuizList() {
    try {
        const data = await QuizLoader.fetchJson('quizList.json');
        populateQuizSelect(data.quizzes);
    } catch (error) {
        console.error('Erro ao carregar a lista de quizzes:', error);
        alert('Erro ao carregar a lista de quizzes. Por favor, tente novamente mais tarde.');
    }
}

function populateQuizSelect(quizzes) {
    const quizSelect = document.getElementById('quiz-select');
    quizzes.reverse().forEach(quiz => {
        const option = document.createElement('option');
        option.value = quiz.file;
        option.textContent = quiz.name;
        quizSelect.appendChild(option);
    });
}

function loadSelectedQuiz() {
    const quizSelect = document.getElementById('quiz-select');
    const selectedFile = quizSelect.value;
    if (selectedFile) {
        clearQuestionTransition();
        clearRebalanceResults();
        // Limpar todas as áreas do quiz
        const questionArea = document.getElementById('question-area');
        const scoresArea = document.getElementById('scores-area');
        const analysisResults = document.getElementById('analysis-results');
        
        if (questionArea) questionArea.innerHTML = '';
        if (scoresArea) scoresArea.innerHTML = '';
        if (analysisResults) analysisResults.innerHTML = '';

        // Resetar o estado
        quizState.currentQuestionIndex = 0;
        quizState.scores = {};
        quizState.selectedAnswers = [];
        quizState.questionHistory = [];
        quizState.currentQuiz = null;
        quizState.sourceQuiz = null;
        quizState.sourceFile = null;
        quizState.activeQuiz = null;
        quizState.format = null;
        quizState.result = null;

        // Carregar o novo quiz
        loadQuiz(selectedFile);
    }
}

async function loadQuiz(file) {
    try {
        const quizData = await QuizLoader.fetchQuiz(file);
        initializeQuiz(quizData, file);
    } catch (error) {
        console.error('Erro ao carregar o quiz:', error);
        alert(`Erro ao carregar o quiz: ${error.message}`);
    }
}

function initializeQuiz(quizData, sourceFile = quizState.currentQuiz === quizData ? quizState.sourceFile : null) {
    if (quizState.currentQuiz !== quizData) {
        quizState.sourceQuiz = JSON.parse(JSON.stringify(quizData));
    }
    quizState.sourceFile = sourceFile;
    QuizCore.generateQuestionIds(quizData);
    clearQuestionTransition();
    quizState.currentQuestionIndex = 0;
    quizState.selectedAnswers = [];
    quizState.questionHistory = [];
    quizState.currentQuiz = quizData;
    quizState.activeQuiz = QuizCore.createQuiz(quizData);
    quizState.format = QuizCore.getQuizType(quizData);
    quizState.result = null;
    quizState.scores = {};
    clearRebalanceResults();

    const axesQuiz = quizState.format === 'axes';
    document.getElementById('interactive-description').textContent = axesQuiz
        ? 'Responda ao quiz, acompanhe o perfil nos eixos e altere respostas anteriores.'
        : 'Responda ao quiz, veja a pontuação em tempo real e altere respostas anteriores.';
    document.getElementById('analysis-results').innerHTML = '';
    document.getElementById('question-area').innerHTML = '';
    document.getElementById('scores-area').innerHTML = '';
    showQuestion(quizData);
    statisticsViews[quizState.format].initialize(quizData);
    switchTab('interactive');
}

function displayScoreBars(quizData) {
    const scoreContainer = document.getElementById('scores-area');
    scoreContainer.innerHTML = ''; // Clear existing score bars
    scoreContainer.className = 'scores-area';

    Object.keys(quizData.descriptions).forEach(result => {
        const scoreBar = document.createElement('div');
        scoreBar.className = 'score-bar';
        scoreBar.id = `score-${result}`;
        scoreBar.innerHTML = `
            <span>${quizData.descriptions[result].title}</span>
            <div class="score-bar-container">
                <div class="score-bar-inner" style="width: 0%"></div>
                <span class="score-value">0%</span>
            </div>
        `;
        scoreContainer.appendChild(scoreBar);
    });
}

function showQuestion(quizData) {
    clearQuestionTransition();
    const questionArea = document.getElementById('question-area');
    const oldQuestionContainer = questionArea.querySelector('.question-container');
    const newQuestionContainer = document.createElement('div');
    newQuestionContainer.className = 'question-container';
    
    // Prepare new question content
    const progressText = QuizCore.getProgress(
        quizData, quizState.currentQuestionIndex, quizState.questionHistory
    ).text;

    newQuestionContainer.innerHTML = `
        <p class="progress-text">${progressText}</p>
        <h2>${quizData.questions[quizState.currentQuestionIndex].question}</h2>
        <div class="buttons-container">
            ${quizData.questions[quizState.currentQuestionIndex].answers.map((answer, index) => `
                <button class="option-button" onclick="selectAnswer(quizState.currentQuiz, ${index})">${answer.text}</button>
            `).join('')}
        </div>
        ${quizState.questionHistory.length > 0 ? `
            <div class="navigation-buttons">
                <button class="previous-button" onclick="previousQuestion(quizState.currentQuiz)">Anterior</button>
            </div>
        ` : ''}
    `;

    // Set initial state for transition
    newQuestionContainer.style.opacity = '0';
    newQuestionContainer.style.transform = 'translateX(20px)';
    
    if (oldQuestionContainer) {
        // Fade out old question
        oldQuestionContainer.style.opacity = '0';
        oldQuestionContainer.style.transform = 'translateX(-20px)';
        
        questionTransitionTimer = setTimeout(() => {
            questionTransitionTimer = null;
            oldQuestionContainer.remove();
            questionArea.appendChild(newQuestionContainer);
            
            // Trigger reflow
            newQuestionContainer.offsetHeight;
            
            // Fade in new question
            newQuestionContainer.style.transition = 'all 0.4s ease-out';
            newQuestionContainer.style.opacity = '1';
            newQuestionContainer.style.transform = 'translateX(0)';
        }, 300);
    } else {
        questionArea.appendChild(newQuestionContainer);
        
        // Trigger reflow
        newQuestionContainer.offsetHeight;
        
        // Fade in new question
        newQuestionContainer.style.transition = 'all 0.4s ease-out';
        newQuestionContainer.style.opacity = '1';
        newQuestionContainer.style.transform = 'translateX(0)';
    }
}

function clearQuestionTransition() {
    if (questionTransitionTimer !== null) {
        clearTimeout(questionTransitionTimer);
        questionTransitionTimer = null;
    }
}

function previousQuestion(quizData) {
    const previousIndex = QuizCore.previousQuestion(quizState.selectedAnswers, quizState.questionHistory);
    if (previousIndex !== null) {
        quizState.currentQuestionIndex = previousIndex;
        recalculateScores(quizData);
        const questionArea = document.getElementById('question-area');
        if (questionArea.querySelector('.result-container')) questionArea.innerHTML = '';
        showQuestion(quizData);
    }
}

function recalculateScores(quizData) {
    statisticsViews[quizState.format].update(quizData);
}

function selectAnswer(quizData, answerIndex) {
    const { nextQuestionIndex } = QuizCore.selectAnswer(
        quizData, quizState.currentQuestionIndex, answerIndex,
        quizState.selectedAnswers, quizState.questionHistory
    );
    recalculateScores(quizData);
    quizState.currentQuestionIndex = nextQuestionIndex;
    
    // Show next question or result
    if (quizState.currentQuestionIndex < quizData.questions.length) {
        showQuestion(quizData);
    } else {
        showResult(quizData);
    }
}

function updateScoreBars() {
    // Find the maximum score for percentage calculation
    const maxScore = Math.max(...Object.values(quizState.scores));
    
    // Update each score bar
    for (const key in quizState.scores) {
        const scoreBar = document.querySelector(`#score-${key}`);
        if (scoreBar) {
            const scoreBarInner = scoreBar.querySelector('.score-bar-inner');
            const scoreValue = scoreBar.querySelector('.score-value');
            const percentage = maxScore > 0 ? (quizState.scores[key] / maxScore) * 100 : 0;
            
            scoreBarInner.style.width = `${percentage}%`;
            scoreValue.textContent = `${Math.round(percentage)}%`;
        }
    }
}

function displayAxisProfile(quizData, isFinal = false) {
    const container = document.getElementById('scores-area');
    container.innerHTML = '';
    const heading = document.createElement('h3');
    heading.textContent = 'Perfil nos eixos';
    container.appendChild(heading);
    const explanation = document.createElement('p');
    explanation.textContent = 'A barra mostra seu perfil; o ponto mostra o resultado mais próximo. Eixos sem resposta são considerados 0 no perfil parcial.';
    container.appendChild(explanation);

    const closest = quizState.result.ranking[0];
    const description = quizData.descriptions[closest.key];
    const history = quizState.questionHistory;
    const previous = history.length
        ? quizState.activeQuiz.calculatePartial(quizState.selectedAnswers, history.slice(0, -1).sort((a, b) => a - b))
        : null;
    if (previous) {
        const lastQuestion = document.createElement('p');
        lastQuestion.textContent = `Última resposta: ${quizData.questions[history[history.length - 1]].question}`;
        container.appendChild(lastQuestion);
    }

    Object.entries(quizData.axes).forEach(([key, axis]) => {
        const row = document.createElement('div');
        row.className = 'axis-profile-row';
        const name = document.createElement('strong');
        name.textContent = key;
        const labels = document.createElement('div');
        labels.className = 'axis-profile-labels';
        const negative = document.createElement('span');
        negative.textContent = axis.negative;
        const positive = document.createElement('span');
        positive.textContent = axis.positive;
        labels.append(negative, positive);

        const value = quizState.result.profile[key];
        const text = document.createElement('p');
        const difference = previous ? value - previous.profile[key] : null;
        const roundedDifference = difference === null ? null : Number(difference.toFixed(2));
        const change = roundedDifference === null ? '' :
            ` · alteração: ${roundedDifference > 0 ? '+' : ''}${roundedDifference.toFixed(2)}`;
        text.textContent = `Valor: ${value.toFixed(2)}${quizState.result.counts[key] ? '' : ' (sem resposta)'}${change}`;
        const scale = AxisProfile.createScale(key, axis, value, {
            label: description.title,
            value: description.position[key]
        });
        row.append(name, labels, text, scale);
        if (quizState.result.counts[key]) {
            const axisDescription = AxisProfile.getDescription(axis, value);
            if (axisDescription !== null) {
                const detail = document.createElement('p');
                detail.className = 'axis-profile-description';
                detail.textContent = axisDescription;
                row.appendChild(detail);
            }
        }
        container.appendChild(row);
    });

    const resultHeading = document.createElement('h3');
    resultHeading.textContent = isFinal ? 'Resultado mais próximo' : 'Resultado parcial mais próximo';
    const nearest = document.createElement('p');
    nearest.textContent = `${description.title} ${description.emoji || ''} · distância: ${closest.distance.toFixed(2)}`;
    container.append(resultHeading, nearest);
}

function showResult(quizData) {
    clearQuestionTransition();
    statisticsViews[quizState.format].showResult(quizData);
}

function showAxesResult(quizData) {
    quizState.result = quizState.activeQuiz.calculate(quizState.selectedAnswers);
    const questionArea = document.getElementById('question-area');
    questionArea.innerHTML = '';
    const resultKey = quizState.result.ranking[0].key;
    const { emoji, title, subtitle, text } = quizData.descriptions[resultKey];
    const container = document.createElement('div');
    container.className = 'result-container show';
    const heading = document.createElement('h2');
    heading.textContent = `Você é ${title} ${emoji}`;
    const details = document.createElement('h3');
    details.textContent = subtitle;
    const description = document.createElement('p');
    description.textContent = text;
    const buttons = document.createElement('div');
    buttons.className = 'result-buttons';
    const previous = document.createElement('button');
    previous.className = 'previous-button';
    previous.textContent = 'Anterior';
    previous.onclick = () => previousQuestion(quizData);
    const restart = document.createElement('button');
    restart.textContent = 'Recomeçar';
    restart.onclick = resetQuiz;
    buttons.append(previous, restart);
    container.append(heading, details, description, buttons);
    questionArea.appendChild(container);
    displayAxisProfile(quizData, true);
}

function showPointsResult(quizData) {
    const questionArea = document.getElementById('question-area');
    const scoresArea = document.getElementById('scores-area');
    
    // Limpar áreas existentes
    questionArea.innerHTML = '';
    scoresArea.innerHTML = '';

    // Encontrar o resultado com maior pontuação
    const result = quizState.activeQuiz.calculate(quizState.selectedAnswers).ranking[0].key;
    const { emoji, title, subtitle, text } = quizData.descriptions[result];

    // Calcular porcentagens finais
    const maxScore = Math.max(...Object.values(quizState.scores));
    const finalScores = Object.entries(quizState.scores).map(([key, value]) => ({
        title: quizData.descriptions[key].title,
        emoji: quizData.descriptions[key].emoji,
        percentage: maxScore > 0 ? (value / maxScore * 100).toFixed(2) : 0
    })).sort((a, b) => b.percentage - a.percentage);

    const resultContainer = document.createElement('div');
    resultContainer.className = 'result-container';
    resultContainer.innerHTML = `
        <h2 id="result-title">Você é <span id="result-subtitle" class="bold">${title} ${emoji}</span></h2>
        <div id="result-details">
            <h3>${subtitle}</h3>
            <p>${text}</p>
            
            <div class="final-scores">
                <h3>Pontuações Finais:</h3>
                <div class="score-list">
                    ${finalScores.map(score => `
                        <div class="score-item">
                            <span>${score.title} ${score.emoji}</span>
                            <div class="score-bar-container">
                                <div class="score-bar-inner" style="width: ${score.percentage}%"></div>
                                <span class="score-value">${score.percentage}%</span>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>

            <div class="result-buttons">
                <button onclick="resetQuiz()">Recomeçar</button>
                <button class="analysis-button" onclick="switchTab('analysis')">Ver Análise Estatística</button>
            </div>
        </div>
    `;

    questionArea.appendChild(resultContainer);

    // Adicionar animação se estiver habilitada
    if (window.animationEnabled) {
        resultContainer.style.opacity = '0';
        setTimeout(() => {
            resultContainer.style.opacity = '1';
            resultContainer.classList.add('show');
            const resultSubtitle = document.getElementById('result-subtitle');
            resultSubtitle.classList.add('highlight');
        }, 100);
    } else {
        resultContainer.classList.add('show');
    }
}

// Nova função para resetar o quiz
function resetQuiz() {
    if (quizState.currentQuiz) {
        initializeQuiz(quizState.currentQuiz);
    }
}

function returnToQuizSelection() {
    clearQuestionTransition();
    // Limpar todas as áreas do quiz
    const questionArea = document.getElementById('question-area');
    const scoresArea = document.getElementById('scores-area');
    const analysisResults = document.getElementById('analysis-results');
    
    if (questionArea) questionArea.innerHTML = '';
    if (scoresArea) scoresArea.innerHTML = '';
    if (analysisResults) analysisResults.innerHTML = '';

    // Resetar o estado
    quizState.currentQuestionIndex = 0;
    quizState.scores = {};
    quizState.selectedAnswers = [];
    quizState.questionHistory = [];
    quizState.currentQuiz = null;
    quizState.sourceQuiz = null;
    quizState.activeQuiz = null;
    quizState.format = null;
    quizState.result = null;

    // Limpar cache de análise
    analysisCache.clear();

    // Redirecionar para a página inicial
    window.location.href = 'index.html';
}

function createNode(text) {
    const node = document.createElement('div');
    node.className = 'tree-node';
    node.textContent = text;
    return node;
}

// Modificar a estrutura do cache para remover dados desnecessários
const analysisCache = new Map();

function analyzeAllCombinations(quizData) {
    if (!quizData) return;
    const analysisResults = document.getElementById('analysis-results');
    const quizId = JSON.stringify(quizData);
    if (analysisCache.has(quizId)) {
        displayCachedAnalysis(quizData, analysisCache.get(quizId));
        return;
    }

    let paths, sampled;
    try {
        ({ paths, sampled } = QuizAnalysis.preparePaths(quizData, true));
    } catch (error) {
        analysisResults.textContent = `Não foi possível analisar o quiz: ${error.message}`;
        return;
    }

    const cacheData = {
        resultCounts: Object.fromEntries(Object.keys(quizData.descriptions).map(key => [key, 0])),
        totalCombinations: paths.length,
        sampled,
        examples: {},
        timestamp: Date.now()
    };

    analysisResults.innerHTML = `
        <div class="analysis-container">
            <h2>Analisando Combinações...</h2>
            <p>${analysisNotice(cacheData)}</p>
            <div class="analysis-progress">
                <div class="progress-bar">
                    <div class="progress-fill"></div>
                </div>
                <p class="progress-text">0 de ${paths.length} caminhos analisados (0%)</p>
            </div>
            <table class="results-table">
                <thead>
                    <tr>
                        <th>Resultado</th>
                        <th>Ocorrências</th>
                        <th>Porcentagem</th>
                        <th>Exemplo de Caminho</th>
                    </tr>
                </thead>
                <tbody></tbody>
            </table>
            <button onclick="closeAnalysis()" class="close-button">Voltar ao Quiz</button>
        </div>
    `;

    const progressFill = analysisResults.querySelector('.progress-fill');
    const progressText = analysisResults.querySelector('.progress-text');
    const tableBody = analysisResults.querySelector('.results-table tbody');

    const quiz = QuizCore.createQuiz(quizData);
    const chunkSize = 500;
    let processed = 0;

    function processChunk() {
        if (quizState.currentQuiz !== quizData || !analysisResults.contains(progressText)) return;
        const chunk = paths.slice(processed, processed + chunkSize);
        chunk.forEach(path => {
            const result = QuizAnalysis.evaluatePath(quiz, path);
            cacheData.resultCounts[result]++;
            if (!Object.hasOwn(cacheData.examples, result)) cacheData.examples[result] = path;
        });

        processed += chunk.length;
        const progress = (processed / paths.length) * 100;
        progressFill.style.width = `${progress}%`;
        progressText.textContent = `${processed} de ${paths.length} caminhos analisados (${Math.round(progress)}%)`;

        updateResultsTable(quizData, cacheData.resultCounts, processed, tableBody, cacheData.examples, sampled);

        if (processed < paths.length) {
            setTimeout(processChunk, 0);
        } else {
            analysisResults.querySelector('h2').textContent = 'Análise do Quiz';
            analysisCache.set(quizId, cacheData);
        }
    }

    processChunk();
}

function analysisNotice(cacheData) {
    return cacheData.sampled
        ? `Estimativa baseada em ${cacheData.totalCombinations} caminhos amostrados com reposição. Resultados ausentes da amostra não são necessariamente impossíveis; a cobertura completa não foi comprovada. As porcentagens não são probabilidades de respostas reais.`
        : `Análise baseada em ${cacheData.totalCombinations} caminhos finais, igualmente considerados; não são probabilidades de respostas reais.`;
}

// Função modificada para exibir análise em cache
function displayCachedAnalysis(quizData, cacheData) {
    const analysisResults = document.getElementById('analysis-results');
    
    analysisResults.innerHTML = `
        <div class="analysis-container">
            <h2>Análise do Quiz (Cache Otimizado)</h2>
            <p>${analysisNotice(cacheData)}</p>
            <p>Cache atualizado em: ${new Date(cacheData.timestamp).toLocaleString()}</p>
            <table class="results-table">
                <thead>
                    <tr>
                        <th>Resultado</th>
                        <th>Ocorrências</th>
                        <th>Porcentagem</th>
                        <th>Exemplo de Caminho</th>
                    </tr>
                </thead>
                <tbody></tbody>
            </table>
            <button onclick="closeAnalysis()" class="close-button">Voltar ao Quiz</button>
        </div>
    `;

    const tableBody = analysisResults.querySelector('.results-table tbody');
    updateResultsTable(quizData, cacheData.resultCounts, cacheData.totalCombinations, tableBody, cacheData.examples, cacheData.sampled);
}

function updateResultsTable(quizData, resultCounts, totalProcessed, tableBody, examples, sampled) {
    // Criar array de resultados com suas contagens para ordenação
    const sortedResults = Object.keys(resultCounts)
        .map(result => {
            // Encontrar o primeiro caminho que leva a este resultado
            const path = examples[result];
            const pathDescription = path ? formatPath(path, quizData) : sampled ? "Não observado na amostra" : "Caminho não encontrado";
            
            return {
                result,
                count: resultCounts[result],
                percentage: (resultCounts[result] / totalProcessed * 100).toFixed(2),
                title: quizData.descriptions[result].title,
                emoji: quizData.descriptions[result].emoji,
                path: pathDescription
            };
        })
        .sort((a, b) => b.count - a.count); // Ordenar por contagem decrescente

    // Atualizar a tabela com os resultados ordenados
    tableBody.innerHTML = sortedResults
        .map(({ result, count, percentage, title, emoji, path }) => `
            <tr>
                <td>${title} ${emoji}</td>
                <td>${count}</td>
                <td>${percentage}%</td>
                <td class="path-column"><small>${path.split(' → ').join('<br>')}</small></td>
            </tr>
        `)
        .join('');
}

// Função auxiliar para formatar o caminho de forma legível
function formatPath(path, quizData) {
    return path.indices
        .map(questionIndex => {
            const answerIndex = path.answers[questionIndex];
            const answer = quizData.questions[questionIndex].answers[answerIndex];
            // Extrair emoji se existir (assumindo que está no início do texto)
            const emojiMatch = answer.text.match(/^([\u{1F300}-\u{1F9FF}]|[\u{2700}-\u{27BF}])/u);
            return `Q${questionIndex + 1}: ${emojiMatch ? emojiMatch[0] : answerIndex + 1}`;
        })
        .join(' → ');
}

// Add this new function
function closeAnalysis() {
    if (quizState.currentQuiz) {
        switchTab('interactive');
    }
}

function switchTab(tabName) {
    for (const name of ['interactive', 'analysis', 'rebalance']) {
        const active = name === tabName;
        document.getElementById(`${name}-tab`).classList.toggle('active', active);
        document.getElementById(`${name}-section`).classList.toggle('hidden', !active);
        document.getElementById(`${name}-explanation`).classList.toggle('hidden', !active);
    }

    // Gerenciar estado do quiz
    if (tabName === 'interactive') {
        if (quizState.currentQuiz) {
            // Apenas atualizar a visualização se houver um quiz carregado
            const questionArea = document.getElementById('question-area');
            if (!questionArea.hasChildNodes()) {
                if (quizState.currentQuestionIndex < quizState.currentQuiz.questions.length) {
                    showQuestion(quizState.currentQuiz);
                    statisticsViews[quizState.format].initialize(quizState.currentQuiz);
                    statisticsViews[quizState.format].update(quizState.currentQuiz);
                } else {
                    showResult(quizState.currentQuiz);
                }
            }
        }
    } else if (tabName === 'analysis') {
        // Limpar resultados anteriores da análise
        document.getElementById('analysis-results').innerHTML = '';
    }
}

// Add this new function
function toggleQuizSelection() {
    const collapsible = document.querySelector('.collapsible');
    const content = document.querySelector('.quiz-selection .content');
    if (content.style.display === "block") {
        content.style.display = "none";
        collapsible.classList.remove('active');
    } else {
        content.style.display = "block";
        collapsible.classList.add('active');
    }
}

function clearRebalanceResults() {
    if (rebalanceTimer !== null) {
        clearTimeout(rebalanceTimer);
        rebalanceTimer = null;
    }
    if (rebalanceWorker) {
        rebalanceWorker.terminate();
        rebalanceWorker = null;
    }
    rebalanceProposal = null;
    document.getElementById('rebalance-button').disabled = false;
    document.getElementById('rebalance-progress').classList.add('hidden');
    document.getElementById('rebalance-progress-bar').removeAttribute('value');
    document.getElementById('rebalance-progress-text').textContent = 'Preparando análise dos caminhos...';
    document.getElementById('rebalance-message').textContent = 'Selecione um quiz e inicie o rebalanceamento.';
    document.getElementById('rebalance-comparison').classList.add('hidden');
    document.getElementById('rebalance-actions').classList.add('hidden');
    document.getElementById('rebalance-results').innerHTML = '';
}

function rebalanceCurrentQuiz() {
    clearRebalanceResults();
    const message = document.getElementById('rebalance-message');
    if (!quizState.currentQuiz) {
        message.textContent = 'Nenhum quiz carregado. Selecione ou carregue um quiz antes de rebalancear.';
        return;
    }

    const seconds = Number(document.getElementById('rebalance-time-limit').value);
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > 300) {
        message.textContent = 'Informe um tempo inteiro entre 1 e 300 segundos.';
        return;
    }
    let worker;
    try {
        worker = new Worker('src/rebalance-worker.js');
    } catch (error) {
        message.textContent = `Não foi possível rebalancear: ${error.message}`;
        return;
    }
    rebalanceWorker = worker;
    document.getElementById('rebalance-button').disabled = true;
    document.getElementById('rebalance-progress').classList.remove('hidden');
    message.textContent = 'Buscando uma proposta de rebalanceamento...';
    const quizData = quizState.sourceQuiz;
    const finish = () => {
        if (rebalanceTimer !== null) {
            clearTimeout(rebalanceTimer);
            rebalanceTimer = null;
        }
        worker.terminate();
        rebalanceWorker = null;
        document.getElementById('rebalance-button').disabled = false;
        document.getElementById('rebalance-progress').classList.add('hidden');
    };
    worker.onmessage = event => {
        if (rebalanceWorker !== worker) return;
        const data = event.data;
        if (data.type === 'progress') {
            const progress = document.getElementById('rebalance-progress-bar');
            progress.max = data.maxEvaluations;
            progress.value = data.evaluations;
            document.getElementById('rebalance-progress-text').textContent =
                `${data.evaluations} de até ${data.maxEvaluations} avaliações. A busca pode terminar antes do limite.`;
        } else if (data.type === 'result') {
            finish();
            displayRebalanceResults(quizData, data.result);
        } else if (data.type === 'error') {
            finish();
            message.textContent = `Não foi possível rebalancear: ${data.message}`;
        }
    };
    worker.onerror = event => {
        if (rebalanceWorker !== worker) return;
        finish();
        message.textContent = `Não foi possível rebalancear: ${event.message || 'erro ao executar a busca.'}`;
    };
    rebalanceTimer = setTimeout(() => {
        if (rebalanceWorker !== worker) return;
        finish();
        message.textContent = 'Tempo máximo atingido antes de concluir uma proposta. Tente aumentar o limite.';
    }, seconds * 1000);
    try {
        worker.postMessage({ quiz: quizData, timeLimitMs: seconds * 1000 });
    } catch (error) {
        finish();
        message.textContent = `Não foi possível iniciar o rebalanceamento: ${error.message}`;
    }
}

function displayRebalanceResults(quizData, result) {
    const message = document.getElementById('rebalance-message');
    if (result.status === 'not_found') {
        message.textContent = result.sampled
            ? 'Nenhuma proposta completa encontrada. Alguns resultados não apareceram na amostra; isso não prova que sejam inalcançáveis. A tentativa não pode ser baixada.'
            : 'Nenhuma proposta completa encontrada. A tabela mostra a melhor tentativa, que não pode ser baixada porque nem todos os resultados são alcançáveis.';
    } else if (result.status === 'unchanged') {
        message.textContent = 'Nenhuma melhoria encontrada. O quiz já está tão equilibrado quanto a busca conseguiu encontrar.';
    } else {
        message.textContent = 'Proposta pronta para revisão. O quiz aberto não foi alterado.';
        rebalanceProposal = result.quiz;
        const issueUrl = 'https://github.com/lucianowxc/quizzes/issues/new?template=rebalancear-quiz.yml';
        const quizReference = quizState.sourceFile || quizData.title;
        const analysisType = result.sampled ? 'Amostragem: cobertura completa não comprovada' : 'Análise exata dos caminhos';
        document.getElementById('rebalance-issue').href = `${issueUrl}&title=${encodeURIComponent(`[Rebalanceamento] ${quizData.title}`)}&quiz=${encodeURIComponent(quizReference)}&analise=${encodeURIComponent(analysisType)}`;
        document.getElementById('rebalance-actions').classList.remove('hidden');
    }

    document.getElementById('rebalance-notice').textContent = result.sampled
        ? 'Estimativa baseada em amostra aleatória de caminhos finais, com reposição. A cobertura completa dos resultados não foi comprovada.' +
            (result.after.missing.length ? ' Alguns resultados não apareceram na amostra.' : '')
        : 'Análise exata dos caminhos finais.';
    document.getElementById('rebalance-summary').textContent =
        `${result.before.total} ${result.sampled ? 'caminhos amostrados' : 'caminhos'}. Busca: ${result.evaluations}/${result.maxEvaluations} avaliações.` +
        (result.timedOut ? ' Busca encerrada ao se aproximar do limite de tempo.' : result.evaluations === result.maxEvaluations ? ' Limite de avaliações atingido.' : '');
    const tableBody = document.getElementById('rebalance-results');
    const formatCount = (count, total) => `${count} (${(count / total * 100).toFixed(2)}%)`;
    for (const key of Object.keys(quizData.descriptions)) {
        const row = document.createElement('tr');
        for (const value of [
            `${quizData.descriptions[key].title} ${quizData.descriptions[key].emoji || ''}`.trim(),
            formatCount(result.before.counts[key], result.before.total),
            formatCount(result.after.counts[key], result.after.total)
        ]) {
            const cell = document.createElement('td');
            cell.textContent = value;
            row.appendChild(cell);
        }
        tableBody.appendChild(row);
    }
    document.getElementById('rebalance-comparison').classList.remove('hidden');
}

function downloadRebalanceProposal() {
    if (!rebalanceProposal) {
        document.getElementById('rebalance-message').textContent = 'Nenhuma proposta disponível para download.';
        return;
    }

    const blob = new Blob([JSON.stringify(rebalanceProposal, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${quizState.sourceQuiz.title.replace(/\s+/g, '_')}_rebalanceado.json`;
    a.click();
    URL.revokeObjectURL(url);

    document.getElementById('rebalance-message').textContent =
        'Proposta baixada para revisão. O quiz aberto não foi alterado.';
}

async function copyRebalanceProposal() {
    const message = document.getElementById('rebalance-message');
    if (!rebalanceProposal) {
        message.textContent = 'Nenhuma proposta disponível para copiar.';
        return;
    }
    try {
        await navigator.clipboard.writeText(JSON.stringify(rebalanceProposal, null, 2));
        message.textContent = 'JSON copiado. Abra a issue e cole a proposta no formulário.';
    } catch (error) {
        message.textContent = `Não foi possível copiar a proposta: ${error.message}. Baixe o arquivo e copie o JSON manualmente.`;
    }
}
