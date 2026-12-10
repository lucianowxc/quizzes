const quizState = {
    currentQuestionIndex: 0,
    scores: {},
    selectedAnswers: [],
    questionHistory: [],
    currentQuiz: null,
    activeQuiz: null,
    format: null,
    result: null
};

let questionTransitionTimer = null;

const statisticsViews = {
    points: {
        initialize(quizData) {
            quizState.scores = Object.fromEntries(Object.keys(quizData.descriptions).map(key => [key, 0]));
            displayScoreBars(quizData);
        },
        update(quizData) {
            quizState.scores = quizState.activeQuiz.calculate(quizState.selectedAnswers, quizState.questionHistory).scores;
            updateScoreBars();
        },
        showResult: showPointsResult
    },
    axes: {
        initialize(quizData) {
            this.update(quizData);
        },
        update(quizData) {
            quizState.result = quizState.activeQuiz.calculatePartial(quizState.selectedAnswers, quizState.questionHistory);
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
        initializeQuiz(quizData);
    } catch (error) {
        console.error('Erro ao carregar o quiz:', error);
        alert(`Erro ao carregar o quiz: ${error.message}`);
    }
}

function initializeQuiz(quizData) {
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

    const axesQuiz = quizState.format === 'axes';
    document.getElementById('analysis-tab').disabled = axesQuiz;
    document.getElementById('rebalance-button').disabled = axesQuiz;
    document.getElementById('axes-analysis-notice').classList.toggle('hidden', !axesQuiz);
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
    explanation.textContent = 'Eixos sem resposta são considerados 0 no resultado parcial.';
    container.appendChild(explanation);

    const history = quizState.questionHistory;
    const previous = history.length
        ? quizState.activeQuiz.calculatePartial(quizState.selectedAnswers, history.slice(0, -1))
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
        const meter = document.createElement('meter');
        meter.min = -1;
        meter.max = 1;
        meter.value = value;
        meter.setAttribute('aria-label', `${key}: ${axis.negative} a ${axis.positive}`);
        meter.className = 'statistics-axis-meter';
        row.append(name, labels, text, meter);
        container.appendChild(row);
    });

    const closest = quizState.result.ranking[0];
    const description = quizData.descriptions[closest.key];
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
    quizState.result = quizState.activeQuiz.calculate(quizState.selectedAnswers, quizState.questionHistory);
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
    const result = Object.keys(quizState.scores).reduce((a, b) => 
        quizState.scores[a] > quizState.scores[b] ? a : b
    );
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
    if (QuizCore.getQuizType(quizData) === 'axes') {
        alert('A análise de combinações ainda não está disponível para quizzes por eixos.');
        return;
    }

    if (quizData.questions.length > 10) {
        alert('A análise é complexa e pode demorar devido ao grande número de perguntas.');
    }
    
    const analysisResults = document.getElementById('analysis-results');
    
    // ✨ FASE 2: Calcular combinações reais (branching vs linear)
    const hasBranching = QuizCore.hasBranching(quizData);
    let totalCombinations;
    let combinationType = 'lineares';
    
    if (hasBranching) {
        // Para branching, estimamos o máximo (pode ser menor)
        totalCombinations = quizData.questions.reduce((acc, q) => acc * q.answers.length, 1);
        combinationType = 'possíveis (branching detectado)';
    } else {
        totalCombinations = quizData.questions.reduce((acc, q) => acc * q.answers.length, 1);
    }
    
    const quizId = quizData.title;
    if (analysisCache.has(quizId)) {
        const cachedData = analysisCache.get(quizId);
        if (shouldUseCache(cachedData, quizState.selectedAnswers)) {
            displayCachedAnalysis(quizData, cachedData);
            return;
        }
    }

    // Estrutura de cache simplificada
    const cacheData = {
        resultCounts: {},
        totalCombinations: 0,
        resultsByPath: new Map(),
        timestamp: Date.now(),
        hasBranching: hasBranching
    };

    analysisResults.innerHTML = `
        <div class="analysis-container">
            <h2>Analisando Combinações...</h2>
            <div class="analysis-progress">
                <div class="progress-bar">
                    <div class="progress-fill"></div>
                </div>
                <p class="progress-text">0 de ${totalCombinations} combinações ${combinationType} analisadas (0%)</p>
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

    const resultCounts = {};
    Object.keys(quizData.descriptions).forEach(key => {
        resultCounts[key] = 0;
    });

    const combinations = getCombinations(quizData);
    const quiz = QuizCore.createQuiz(quizData);
    const chunkSize = 500; // Aumentado devido à menor necessidade de memória
    let processed = 0;

    // ✨ FASE 2: Usar comprimento real de caminhos (não teórico)
    const actualTotalCombinations = combinations.length;
    cacheData.totalCombinations = actualTotalCombinations;

    function processChunk() {
        const chunk = combinations.slice(processed, processed + chunkSize);
        
        chunk.forEach(combination => {
            const combinationKey = combination.join(',');
            const scores = quiz.calculateForAnalysis(combination);
            const result = Object.keys(scores).reduce((a, b) => scores[a] > scores[b] ? a : b);
            
            resultCounts[result]++;
            cacheData.resultsByPath.set(combinationKey, result);
        });

        processed += chunk.length;
        
        const progress = (processed / actualTotalCombinations) * 100;
        progressFill.style.width = `${progress}%`;
        progressText.textContent = `${processed} de ${actualTotalCombinations} combinações ${combinationType} analisadas (${Math.round(progress)}%)`;

        updateResultsTable(quizData, resultCounts, processed, tableBody, cacheData.resultsByPath);

        if (processed < actualTotalCombinations) {
            setTimeout(processChunk, 0);
        } else {
            cacheData.resultCounts = { ...resultCounts };
            analysisCache.set(quizId, cacheData);
        }
    }

    processChunk();
}

// Nova função para verificar se devemos usar o cache
function shouldUseCache(cachedData, currentAnswers) {
    // Se não temos respostas selecionadas, sempre use o cache
    if (!currentAnswers || currentAnswers.length === 0) return true;
    
    // Verifica se temos um caminho parcial que corresponde às respostas atuais
    const partialPath = currentAnswers.join(',');
    return cachedData.resultsByPath.has(partialPath);
}

// Função modificada para exibir análise em cache
function displayCachedAnalysis(quizData, cacheData) {
    const analysisResults = document.getElementById('analysis-results');
    
    analysisResults.innerHTML = `
        <div class="analysis-container">
            <h2>Análise do Quiz (Cache Otimizado)</h2>
            <p>Análise baseada em ${cacheData.totalCombinations} combinações possíveis</p>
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
    updateResultsTable(quizData, cacheData.resultCounts, cacheData.totalCombinations, tableBody, cacheData.resultsByPath);
}

function updateResultsTable(quizData, resultCounts, totalProcessed, tableBody, resultsByPath) {
    // Criar array de resultados com suas contagens para ordenação
    const sortedResults = Object.keys(resultCounts)
        .map(result => {
            // Encontrar o primeiro caminho que leva a este resultado
            const path = findFirstPathToResult(result, quizData, resultsByPath);
            const pathDescription = path ? formatPath(path, quizData) : "Caminho não encontrado";
            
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

// Função auxiliar para encontrar o primeiro caminho que leva a um resultado
function findFirstPathToResult(targetResult, quizData, resultsByPath) {
    for (const [path, result] of resultsByPath) {
        if (result === targetResult) {
            return path.split(',').map(Number);
        }
    }
    return null;
}

// Função auxiliar para formatar o caminho de forma legível
function formatPath(path, quizData) {
    return path
        .map((answerIndex, questionIndex) => {
            const answer = quizData.questions[questionIndex].answers[answerIndex];
            // Extrair emoji se existir (assumindo que está no início do texto)
            const emojiMatch = answer.text.match(/^([\u{1F300}-\u{1F9FF}]|[\u{2700}-\u{27BF}])/u);
            return emojiMatch ? emojiMatch[0] : `${answerIndex + 1}`;
        })
        .join(' → ');
}

function getCombinations(quizData) {
    // ✨ FASE 2: Detectar se é branching
    const hasBranching = QuizCore.hasBranching(quizData);
    
    if (hasBranching) {
        // Para branching: explorar recursivamente todos os caminhos possíveis
        return getPathCombinations(quizData);
    }
    
    // Linear: usar combinações cartesianas
    const combinations = [];
    const totalQuestions = quizData.questions.length;
    const totalCombinations = quizData.questions.reduce((acc, q) => acc * q.answers.length, 1);

    for (let i = 0; i < totalCombinations; i++) {
        const combination = [];
        let temp = i;
        for (let q = 0; q < totalQuestions; q++) {
            const answerCount = quizData.questions[q].answers.length;
            combination.push(temp % answerCount);
            temp = Math.floor(temp / answerCount);
        }
        combinations.push(combination);
    }

    return combinations;
}

// ✨ FASE 2: Explorar caminhos em branching
function getPathCombinations(quizData) {
    const paths = [];
    
    function explorePath(questionIndex, answers) {
        if (questionIndex >= quizData.questions.length) {
            paths.push([...answers]);
            return;
        }
        
        const question = quizData.questions[questionIndex];
        question.answers.forEach((answer, answerIdx) => {
            answers[questionIndex] = answerIdx;
            
            // Se há nextQuestion, pula para ela
            if (answer.nextQuestion) {
                const nextIdx = QuizCore.getQuestionIndexById(quizData, answer.nextQuestion);
                if (nextIdx !== -1) {
                    explorePath(nextIdx, answers);
                } else {
                    explorePath(questionIndex + 1, answers);
                }
            } else {
                explorePath(questionIndex + 1, answers);
            }
        });
    }
    
    explorePath(0, []);
    return paths;
}

function displayAnalysis(quizData, results) {
    const container = document.getElementById('quiz-container');
    const totalCombinations = results.length;
    const resultCounts = {};
    const resultPercentages = {};

    // Count occurrences of each result
    results.forEach(r => {
        resultCounts[r.result] = (resultCounts[r.result] || 0) + 1;
    });

    // Calculate percentages
    Object.keys(resultCounts).forEach(result => {
        resultPercentages[result] = (resultCounts[result] / totalCombinations * 100).toFixed(2);
    });

    // Create analysis display
    const analysisHTML = `
        <div class="analysis-container">
            <h2>Análise do Quiz</h2>
            <p>Total de combinações possíveis: ${totalCombinations}</p>
            <table class="results-table">
                <thead>
                    <tr>
                        <th>Resultado</th>
                        <th>Ocorrências</th>
                        <th>Porcentagem</th>
                        <th>Exemplo de Caminho</th>
                    </tr>
                </thead>
                <tbody>
                    ${Object.keys(resultCounts).map(result => `
                        <tr>
                            <td>${quizData.descriptions[result].title} ${quizData.descriptions[result].emoji}</td>
                            <td>${resultCounts[result]}</td>
                            <td>${resultPercentages[result]}%</td>
                            <td class="path-column"><small>${findFirstPathToResult(result, quizData, resultsByPath)}</small></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <h3>Todas as Combinações</h3>
            <div class="combinations-list">
                ${results.map((r, index) => `
                    <div class="combination-item">
                        <strong>Combinação ${index + 1}:</strong>
                        ${r.combination.map((answer, qIndex) => `
                            Q${qIndex + 1}: ${quizData.questions[qIndex].answers[answer].text}
                        `).join(' → ')}
                        <br>
                        <strong>Resultado:</strong> ${quizData.descriptions[r.result].title} ${quizData.descriptions[r.result].emoji}
                    </div>
                `).join('')}
            </div>
            
            <button onclick="closeAnalysis()" class="close-button">Voltar ao Quiz</button>
        </div>
    `;

    // Store current quiz state
    const currentState = {
        question: quizState.currentQuestionIndex,
        scores: {...quizState.scores},
        answers: [...quizState.selectedAnswers]
    };

    container.innerHTML = analysisHTML;

    // Add event listener to close button
    const closeButton = container.querySelector('.close-button');
    closeButton.onclick = () => {
        // Restore quiz state
        quizState.currentQuestionIndex = currentState.question;
        quizState.scores = currentState.scores;
        quizState.selectedAnswers = currentState.answers;
        
        // Restore quiz display
        initializeQuiz(quizData);
        showQuestion(quizData);
        updateScoreBars();
    };
}

// Add this new function
function closeAnalysis() {
    if (quizState.currentQuiz) {
        switchTab('interactive');
    }
}

function switchTab(tabName) {
    if (tabName === 'analysis' && quizState.format === 'axes') {
        alert('A análise de combinações ainda não está disponível para quizzes por eixos.');
        return;
    }
    // Atualizar botões
    const buttons = document.querySelectorAll('.tab-button');
    buttons.forEach(button => {
        button.classList.remove('active');
        if (button.textContent.toLowerCase().includes(tabName)) {
            button.classList.add('active');
        }
    });

    // Atualizar seções e explicações
    document.getElementById('interactive-section').classList.add('hidden');
    document.getElementById('analysis-section').classList.add('hidden');
    document.getElementById('interactive-explanation').classList.add('hidden');
    document.getElementById('analysis-explanation').classList.add('hidden');

    if (tabName === 'interactive') {
        document.getElementById('interactive-section').classList.remove('hidden');
        document.getElementById('interactive-explanation').classList.remove('hidden');
    } else if (tabName === 'analysis') {
        document.getElementById('analysis-section').classList.remove('hidden');
        document.getElementById('analysis-explanation').classList.remove('hidden');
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

// Add this new function
function rebalanceCurrentQuiz() {
    if (!quizState.currentQuiz) {
        alert('Nenhum quiz carregado para rebalancear.');
        return;
    }

    const quizData = quizState.currentQuiz;
    if (QuizCore.getQuizType(quizData) === 'axes') {
        alert('O rebalanceamento ainda não está disponível para quizzes por eixos.');
        return;
    }

    // Função para calcular a média de pontos para cada linha
    function calculateAverages(quiz) {
        const averages = {};
        const count = quiz.questions.length;

        quiz.questions.forEach(question => {
            question.answers.forEach(answer => {
                Object.keys(answer.points).forEach(line => {
                    if (!averages[line]) {
                        averages[line] = 0;
                    }
                    averages[line] += answer.points[line];
                });
            });
        });

        Object.keys(averages).forEach(line => {
            averages[line] /= count;
        });

        return averages;
    }

    // Função para ajustar os pontos de cada resposta para equilibrar as médias
    function adjustPoints(quiz, targetAverage, tolerance = 0.01, maxIterations = 1000) {
        // Adicionar uma pequena quantidade de pontos a cada linha em todas as respostas
        const lines = Object.keys(quiz.descriptions);
        const smallBonus = 0.01; // Pequena quantidade de pontos a ser adicionada

        quiz.questions.forEach(question => {
            question.answers.forEach(answer => {
                lines.forEach(line => {
                    if (!answer.points[line]) {
                        answer.points[line] = smallBonus;
                    } else {
                        answer.points[line] += smallBonus;
                    }
                });
            });
        });

        for (let iteration = 0; iteration < maxIterations; iteration++) {
            const averages = calculateAverages(quiz);
            let allWithinTolerance = true;

            Object.keys(averages).forEach(line => {
                if (Math.abs(averages[line] - targetAverage) >= tolerance) {
                    allWithinTolerance = false;
                }
            });

            if (allWithinTolerance) {
                break;
            }

            quiz.questions.forEach(question => {
                question.answers.forEach(answer => {
                    const totalPoints = Object.values(answer.points).reduce((sum, points) => sum + points, 0);

                    Object.keys(answer.points).forEach(line => {
                        const currentAvg = averages[line];
                        const adjustmentFactor = currentAvg !== 0 ? targetAverage / currentAvg : 1;
                        let newPoints = answer.points[line] * adjustmentFactor;
                        // Normalizar os pontos para manter a soma constante
                        newPoints *= totalPoints / Object.values(answer.points).reduce((sum, points) => sum + points, 0);
                        answer.points[line] = parseFloat(newPoints.toFixed(4));
                    });
                });
            });
        }

        return quiz;
    }

    const numLines = Object.keys(quizData.descriptions).length;
    const targetAverage = 1.0 / numLines;

    const balancedQuiz = adjustPoints(quizData, targetAverage);

    // Permitir download do novo arquivo JSON
    const blob = new Blob([JSON.stringify(balancedQuiz, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${quizData.title.replace(/\s+/g, '_')}_rebalanceado.json`;
    a.click();
    URL.revokeObjectURL(url);

    alert('Quiz rebalanceado e pronto para download.');
}
