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
        'quiz-core.js', 'quiz-list.js', 'quiz-game.js', 'quiz-result.js',
        'quiz-sharing.js', 'quiz-settings.js', 'quiz-app.js'
    ]) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
    }
    return context;
}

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
    assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(scores)', context)), { a: 4, b: 6 });
    assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(questionHistory)', context)), [0, 1, 2, 3]);
});

test('quiz por eixos recalcula o perfil depois de voltar e mudar uma resposta', () => {
    const context = createInterfaceContext();
    context.testQuiz = JSON.parse(fs.readFileSync(path.join(__dirname, '../../quizzes/quizEstiloAventura.json'), 'utf8'));
    vm.runInContext(`
        quizData = testQuiz;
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

    const profile = JSON.parse(vm.runInContext('JSON.stringify(axisResult.profile)', context));
    assert.ok(Math.abs(profile.energia - 0.35) < 1e-10);
    assert.ok(Math.abs(profile.ritmo - 0.8) < 1e-10);
    assert.ok(Math.abs(profile.companhia + 0.3) < 1e-10);
    assert.equal(vm.runInContext('axisResult.ranking.length', context), 3);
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
