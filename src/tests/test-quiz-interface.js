const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function createInterfaceContext() {
    const context = vm.createContext({
        document: { addEventListener() {} },
        window: { location: { href: 'https://example.com/quizzes/?other=1&quiz=old#section' } },
        URL
    });

    for (const file of [
        'quiz-points.js', 'quiz-axes.js', 'quiz-core.js', 'quiz-loader.js', 'quiz-list.js', 'quiz-game.js', 'quiz-result.js',
        'quiz-sharing.js', 'quiz-settings.js', 'quiz-app.js'
    ]) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
    }
    return context;
}

function createStatisticsContext() {
    function element(tag) {
        return {
            tag, children: [], textContent: '', attributes: {},
            set innerHTML(value) { this.html = value; this.children = []; },
            get innerHTML() { return this.html || ''; },
            appendChild(child) { this.children.push(child); },
            append(...children) { this.children.push(...children); },
            setAttribute(key, value) { this.attributes[key] = value; },
            contains() { return true; },
            querySelector() { return null; }
        };
    }
    const elements = {
        'scores-area': element('div'),
        'question-area': element('div'),
        'analysis-results': element('div'),
        'interactive-description': element('p')
    };
    const analysisElements = {
        '.progress-fill': { style: {} },
        '.progress-text': { textContent: '' },
        '.results-table tbody': element('tbody'),
        'h2': { textContent: '' }
    };
    elements['analysis-results'].querySelector = selector => analysisElements[selector];
    const alerts = [];
    const confirmations = [];
    const context = vm.createContext({
        document: {
            addEventListener() {},
            createElement: element,
            getElementById: id => elements[id]
        },
        window: {},
        alert: message => alerts.push(message),
        confirm: message => { confirmations.push(message); return false; },
        setTimeout,
        clearTimeout
    });
    for (const file of ['quiz-points.js', 'quiz-axes.js', 'quiz-core.js', 'quiz-analysis.js', 'quiz-loader.js', 'decision-tree.js']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
    }
    context.testQuiz = JSON.parse(fs.readFileSync(path.join(__dirname, '../../quizzes/quizEstiloAventura.json'), 'utf8'));
    vm.runInContext(`
        QuizCore.generateQuestionIds(testQuiz);
        quizState.currentQuiz = testQuiz;
        quizState.sourceQuiz = JSON.parse(JSON.stringify(testQuiz));
        quizState.activeQuiz = QuizCore.createQuiz(testQuiz);
        quizState.format = 'axes';
        showQuestion = () => {};
        showResult = () => {};
        statisticsViews.axes.initialize(testQuiz);
    `, context);
    return { context, elements, alerts, confirmations, analysisElements };
}

test('estatísticas de eixos mostram posição, última mudança e resultado parcial ao avançar e voltar', () => {
    const { context, elements } = createStatisticsContext();
    const text = () => elements['scores-area'].children.flatMap(child =>
        [child.textContent, ...child.children.map(nested => nested.textContent)]
    ).join(' ');
    assert.match(text(), /ritmo.*Valor: 0\.00 \(sem resposta\)/);

    context.selectAnswer(context.testQuiz, 0);
    assert.match(text(), /energia.*Valor: 0\.90 · alteração: \+0\.90/);
    assert.match(text(), /ritmo.*Valor: 0\.00 \(sem resposta\) · alteração: 0\.00/);
    assert.match(text(), /Explorador.*distância: 0\.64/);

    context.selectAnswer(context.testQuiz, 1);
    assert.match(text(), /energia.*Valor: 0\.60 · alteração: -0\.30/);
    assert.match(text(), /ritmo.*Valor: 0\.90 · alteração: \+0\.90/);
    assert.match(text(), /Companheiro de jornada.*distância: 0\.68/);

    context.previousQuestion(context.testQuiz);
    assert.match(text(), /energia.*Valor: 0\.90 · alteração: \+0\.90/);
    assert.match(text(), /ritmo.*Valor: 0\.00 \(sem resposta\)/);
    assert.match(text(), /Explorador.*distância: 0\.64/);
});

test('estatísticas por eixos descartam respostas de um caminho abandonado', () => {
    const { context } = createStatisticsContext();
    context.testQuiz.questions[0].answers[0].nextQuestion = 'q2';
    context.selectAnswer(context.testQuiz, 0);
    context.selectAnswer(context.testQuiz, 0);
    context.previousQuestion(context.testQuiz);
    context.previousQuestion(context.testQuiz);
    context.selectAnswer(context.testQuiz, 1);
    const profile = JSON.parse(vm.runInContext('JSON.stringify(quizState.result.profile)', context));
    assert.deepEqual(profile, { energia: -0.8, ritmo: 0, companhia: -0.3 });
    assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(quizState.questionHistory)', context)), [0]);
});

test('análise e rebalanceamento por eixos mostram distribuição sem alterar o quiz', () => {
    const { context, alerts, confirmations, analysisElements } = createStatisticsContext();
    const original = JSON.stringify(context.testQuiz);
    context.analyzeAllCombinations(context.testQuiz);
    assert.match(analysisElements['.progress-text'].textContent, /16 de 16 caminhos/);
    assert.match(analysisElements['.results-table tbody'].innerHTML, /Companheiro de jornada/);
    context.rebalanceCurrentQuiz();
    assert.equal(alerts.length, 0);
    assert.match(confirmations[0], /16 caminhos/);
    assert.match(confirmations[0], /Explorador.*4 \(25\.00%\) → 5 \(31\.25%\)/);
    assert.equal(JSON.stringify(context.testQuiz), original);
});

test('rebalanceamento preserva perguntas que originalmente não tinham ID, mesmo após reiniciar', () => {
    const { context } = createStatisticsContext();
    context.inputQuiz = JSON.parse(JSON.stringify(context.testQuiz));
    context.inputQuiz.questions.forEach(question => { delete question.id; });
    vm.runInContext(`
        statisticsViews.axes.initialize = () => {};
        switchTab = () => {};
        initializeQuiz(inputQuiz);
        resetQuiz();
    `, context);
    assert.ok(context.inputQuiz.questions.every(question => question.id));
    assert.ok(vm.runInContext('quizState.sourceQuiz.questions.every(question => !question.id)', context));
});

test('carregador compartilhado preserva validação de eixos e erros de rede', async () => {
    const context = createInterfaceContext();
    const loader = vm.runInContext('QuizLoader', context);
    const axes = JSON.parse(fs.readFileSync(path.join(__dirname, '../../quizzes/quizEstiloAventura.json'), 'utf8'));
    context.fetch = async file => ({
        ok: file !== 'erro.json',
        json: async () => file === 'axes.json' ? axes : { title: 'Tradicional' }
    });
    assert.equal((await loader.fetchQuiz('axes.json')).title, axes.title);
    assert.equal((await loader.fetchQuiz('points.json')).title, 'Tradicional');
    await assert.rejects(loader.fetchQuiz('erro.json'), /Network response was not ok/);
    delete axes.axes;
    await assert.rejects(loader.fetchQuiz('axes.json'), /Quiz por eixos inválido/);
});

test('a busca considera título e descrição sem diferenciar maiúsculas', () => {
    const context = createInterfaceContext();
    const quizzes = [
        { name: 'Café', description: 'Um quiz sobre prosa' },
        { name: 'Gatos', description: 'Animais de estimação' }
    ];

    assert.deepEqual(Array.from(context.filterQuizzes(quizzes, 'café')), [quizzes[0]]);
    assert.deepEqual(Array.from(context.filterQuizzes(quizzes, 'animais')), [quizzes[1]]);
    assert.equal(context.filterQuizzes(quizzes, 'inexistente').length, 0);
});

test('a paginação respeita o total de quizzes filtrados', () => {
    const context = createInterfaceContext();
    context.window.quizzes = Array.from({ length: 16 }, (_, index) => ({
        name: `Quiz ${index}`,
        description: index === 0 ? 'único' : ''
    }));
    vm.runInContext('displayQuizzes = () => {};', context);

    context.nextPage();
    assert.equal(vm.runInContext('currentPage', context), 2);
    context.nextPage();
    assert.equal(vm.runInContext('currentPage', context), 2);
    context.prevPage();
    vm.runInContext("currentQuizSearch = 'único';", context);
    context.nextPage();
    assert.equal(vm.runInContext('currentPage', context), 1);
});

test('ramificações e retorno consideram apenas as respostas do caminho atual', () => {
    const context = createInterfaceContext();
    context.testQuiz = {
        descriptions: { a: { title: 'A' }, b: { title: 'B' } },
        questions: [
            { id: 'inicio', answers: [
                { text: 'Pular', points: { a: 1 }, nextQuestion: 'terceira' },
                { text: 'Seguir', points: { b: 1 } }
            ] },
            { id: 'segunda', answers: [{ text: 'Segunda', points: { b: 2 } }] },
            { id: 'terceira', answers: [{ text: 'Terceira', points: { a: 4 } }] },
            { id: 'ultima', answers: [{ text: 'Última', points: { b: 3 } }] }
        ]
    };
    vm.runInContext(`
        quizData = testQuiz;
        activeQuiz = QuizCore.createQuiz(quizData);
        showQuestion = () => {};
        showSelectedAnswerEmojis = () => {};
        showResult = () => {};
    `, context);

    context.selectAnswer(0);
    assert.equal(vm.runInContext('currentQuestionIndex', context), 2);
    context.selectAnswer(0);
    context.previousQuestion();
    context.previousQuestion();
    assert.equal(vm.runInContext('currentQuestionIndex', context), 0);

    context.selectAnswer(1);
    assert.equal(vm.runInContext('currentQuestionIndex', context), 1);
    context.selectAnswer(0);
    context.selectAnswer(0);
    context.selectAnswer(0);
    assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(quizResult.scores)', context)), { a: 4, b: 6 });
    assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(questionHistory)', context)), [0, 1, 2, 3]);
});

test('quiz por eixos recalcula o perfil depois de voltar e mudar uma resposta', () => {
    const context = createInterfaceContext();
    context.testQuiz = JSON.parse(fs.readFileSync(path.join(__dirname, '../../quizzes/quizEstiloAventura.json'), 'utf8'));
    vm.runInContext(`
        quizData = testQuiz;
        activeQuiz = QuizCore.createQuiz(quizData);
        showQuestion = () => {};
        showSelectedAnswerEmojis = () => {};
        showResult = () => {};
    `, context);

    context.selectAnswer(0);
    context.selectAnswer(1);
    context.selectAnswer(0);
    context.previousQuestion();
    context.selectAnswer(1);
    context.selectAnswer(0);

    const profile = JSON.parse(vm.runInContext('JSON.stringify(quizResult.profile)', context));
    assert.ok(Math.abs(profile.energia - 0.35) < 1e-10);
    assert.ok(Math.abs(profile.ritmo - 0.8) < 1e-10);
    assert.ok(Math.abs(profile.companhia + 0.3) < 1e-10);
    assert.equal(vm.runInContext('quizResult.ranking.length', context), 3);
});

test('apresentadores preservam porcentagens de pontos e não atribuem porcentagens aos eixos', () => {
    const context = createInterfaceContext();
    assert.equal(vm.runInContext('quizResultPresenters.points.formatAlternative({ score: 0.5 }, { score: 2 })', context), ' (25%)');
    assert.equal(vm.runInContext('quizResultPresenters.points.formatAlternative({ score: -1 }, { score: 0 })', context), ' (0%)');
    assert.equal(vm.runInContext('quizResultPresenters.axes.formatAlternative()', context), '');
});

test('emoji explícito tem prioridade e o último emoji do texto é preservado', () => {
    const context = createInterfaceContext();
    assert.equal(context.getAnswerEmoji({ emoji: ' 🎯 ', text: 'Texto 🚀' }), '🎯');
    assert.equal(context.getAnswerEmoji({ text: 'Gato 🐈 e família 👨‍👩‍👧‍👦' }), '👨‍👩‍👧‍👦');
    assert.equal(context.getAnswerEmoji({ text: 'Sem emoji' }), '');
});

test('link compartilhado substitui o quiz e mantém outros parâmetros', () => {
    const context = createInterfaceContext();
    const url = new URL(context.generateShareLink('quizzes/novo quiz.json'));

    assert.equal(url.searchParams.get('quiz'), 'quizzes/novo quiz.json');
    assert.equal(url.searchParams.get('other'), '1');
    assert.equal(url.hash, '#section');
});

test('a preferência de animação é restaurada e salva ao alterar o controle', () => {
    const context = createInterfaceContext();
    const values = new Map([['animationEnabled', 'false']]);
    const toggle = {
        checked: true,
        addEventListener(event, handler) {
            assert.equal(event, 'change');
            this.onChange = handler;
        }
    };
    const classes = new Map();
    context.localStorage = {
        getItem: key => values.has(key) ? values.get(key) : null,
        setItem: (key, value) => values.set(key, String(value))
    };
    context.document.body = {
        classList: { toggle: (name, enabled) => classes.set(name, enabled) }
    };
    context.document.getElementById = id => {
        assert.equal(id, 'animation-toggle');
        return toggle;
    };

    context.loadAnimationPreference();
    assert.equal(toggle.checked, false);
    assert.equal(classes.get('animations-enabled'), false);

    toggle.checked = true;
    toggle.onChange();
    assert.equal(values.get('animationEnabled'), 'true');
    assert.equal(classes.get('animations-enabled'), true);
});
