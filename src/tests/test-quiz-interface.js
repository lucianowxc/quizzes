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
        'quiz-points.js', 'quiz-axes.js', 'quiz-core.js', 'quiz-loader.js', 'quiz-list.js', 'quiz-game.js', 'axis-profile.js', 'quiz-result.js',
        'quiz-sharing.js', 'quiz-settings.js', 'quiz-app.js'
    ]) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
    }
    return context;
}

function createStatisticsContext() {
    function element(tag) {
        const classes = new Set();
        return {
            tag, children: [], textContent: '', attributes: {},
            classList: {
                add(name) { classes.add(name); },
                remove(name) { classes.delete(name); },
                toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); },
                contains(name) { return classes.has(name); }
            },
            style: { setProperty(key, value) { this[key] = value; } },
            events: {}, isConnected: true, clientWidth: 160,
            set innerHTML(value) { this.html = value; this.children = []; },
            get innerHTML() { return this.html || ''; },
            appendChild(child) { this.children.push(child); },
            append(...children) { this.children.push(...children); },
            insertBefore(child, reference) { this.children.splice(this.children.indexOf(reference), 0, child); },
            setAttribute(key, value) { this.attributes[key] = value; },
            removeAttribute(key) { delete this.attributes[key]; delete this[key]; },
            addEventListener(type, handler) { this.events[type] = handler; },
            dispatch(type, event = {}) { this.events[type](event); },
            contains() { return true; },
            querySelector(selector) {
                if (!selector.startsWith('.')) return null;
                return this.children.find(child => child.className === selector.slice(1)) || null;
            }
        };
    }
    const elements = {
        'scores-area': element('div'),
        'question-area': element('div'),
        'analysis-results': element('div'),
        'interactive-description': element('p'),
        ...Object.fromEntries([
            'rebalance-button', 'rebalance-progress', 'rebalance-progress-bar',
            'rebalance-progress-text', 'rebalance-message', 'rebalance-comparison',
            'rebalance-actions', 'rebalance-issue', 'rebalance-results', 'rebalance-summary',
            'rebalance-time-limit', 'rebalance-notice'
        ].map(id => [id, element('div')]))
    };
    elements['rebalance-time-limit'].value = '30';
    const analysisElements = {
        '.progress-fill': { style: {} },
        '.progress-text': { textContent: '' },
        '.results-table tbody': element('tbody'),
        'h2': { textContent: '' }
    };
    elements['analysis-results'].querySelector = selector => analysisElements[selector];
    const alerts = [];
    const confirmations = [];
    const workers = [];
    const context = vm.createContext({
        document: {
            addEventListener() {},
            createElement: element,
            getElementById: id => elements[id]
        },
        window: {},
        alert: message => alerts.push(message),
        confirm: message => { confirmations.push(message); return false; },
        Worker: class {
            constructor() { workers.push(this); }
            postMessage(data) { this.data = data; }
            terminate() { this.terminated = true; }
        },
        setTimeout,
        clearTimeout
    });
    context.ResizeObserver = class {
        observe() {}
        disconnect() {}
    };
    context.window.matchMedia = () => ({ matches: true });
    for (const file of ['quiz-points.js', 'quiz-axes.js', 'quiz-core.js', 'quiz-analysis.js', 'quiz-loader.js', 'axis-profile.js', 'decision-tree.js']) {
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
    return { context, elements, alerts, confirmations, analysisElements, workers };
}

function createQuizCreationContext() {
    const ids = ['creation-guide', 'guide-status', 'quiz-json', 'quiz-status', 'issue-status',
        'copy-guide', 'validate-quiz', 'copy-json', 'issue-form', 'quiz-description'];
    const elements = Object.fromEntries(ids.map(id => [id, {
        value: '', textContent: '', disabled: false, handlers: {},
        addEventListener(type, handler) { this.handlers[type] = handler; },
        focus() { this.focused = true; },
        select() { this.selected = true; }
    }]));
    let copied;
    const context = vm.createContext({
        document: { getElementById: id => elements[id] },
        navigator: { clipboard: { writeText: async text => { copied = text; } } },
        fetch: async () => ({ ok: true, text: async () => 'Roteiro completo' })
    });
    for (const file of ['quiz-points.js', 'quiz-axes.js', 'quiz-core.js', 'criar-quiz.js']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
    }
    return { context, elements, copied: () => copied };
}

test('criação de quiz valida o JSON antes de copiar ou abrir a issue', async () => {
    const { elements, copied } = createQuizCreationContext();
    elements['quiz-json'].value = '{ inválido';
    let prevented = false;
    elements['issue-form'].handlers.submit({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.match(elements['quiz-status'].textContent, /Não foi possível validar/);
    assert.equal(elements['quiz-json'].focused, true);

    const quiz = { title: 'Teste', questions: [{ question: 'Q', answers: [{ text: 'A', points: { a: 1 } }] }], descriptions: { a: { title: 'A' } } };
    elements['quiz-json'].value = JSON.stringify(quiz);
    elements['copy-json'].handlers.click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(copied(), JSON.stringify(quiz));
    assert.match(elements['issue-status'].textContent, /JSON copiado/);
    elements['quiz-description'].value = '   ';
    prevented = false;
    elements['issue-form'].handlers.submit({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.match(elements['issue-status'].textContent, /Informe uma descrição/);
    elements['quiz-description'].value = 'Descrição';
    prevented = false;
    elements['issue-form'].handlers.submit({ preventDefault() { prevented = true; } });
    assert.equal(prevented, false);
    elements['quiz-json'].handlers.input();
    assert.equal(elements['quiz-status'].textContent, '');
});

test('criação de quiz informa falha de cópia e permite copiar manualmente', async () => {
    const { context, elements } = createQuizCreationContext();
    context.navigator.clipboard.writeText = async () => { throw new Error('permissão negada'); };
    await vm.runInContext('copyText("roteiro", guide, guideStatus, "copiado")', context);
    assert.equal(elements['creation-guide'].selected, true);
    assert.match(elements['guide-status'].textContent, /permissão negada.*copie manualmente/);
});

test('comparação de eixos permite selecionar vários resultados e visualizar prévias', () => {
    const { context } = createStatisticsContext();
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../quiz-result.js'), 'utf8'), context);
    context.alternativeResultsEnabled = true;
    const details = context.document.createElement('div');
    const restart = context.document.createElement('button');
    details.appendChild(restart);
    details.querySelector = selector => selector === 'button' ? restart : null;
    context.container = { querySelector: () => details };
    vm.runInContext(`
        quizResultPresenters.axes.renderDetails(container, testQuiz, quizState.result, quizState.result.ranking[0].key);
    `, context);

    const profile = details.children[0];
    assert.equal(profile.tag, 'details');
    assert.equal(profile.open, true);
    assert.equal(profile.children[0].tag, 'summary');
    assert.equal(profile.children[0].children[0].textContent, 'Seu perfil');
    const layout = profile.children.find(child => child.className === 'axis-profile-layout');
    const row = layout.children[0].children.find(child => child.className === 'axis-profile-row');
    const scale = row.children.find(child => child.className === 'axis-profile-scale');
    const values = row.children.find(child => child.className === 'axis-profile-values');
    const comparison = layout.children.find(child => child.className === 'axis-comparison');
    comparison.open = true;
    comparison.dispatch('toggle');
    assert.equal(layout.classList.contains('axis-comparison-open'), true);
    const labels = comparison.children[2].children;
    const checkboxes = labels.map(label => label.children[0]);
    const markers = scale.children.slice(1);
    const ranking = JSON.parse(vm.runInContext('JSON.stringify(quizState.result.ranking)', context));
    const first = context.testQuiz.descriptions[ranking[0].key];
    const second = context.testQuiz.descriptions[ranking[1].key];
    const third = context.testQuiz.descriptions[ranking[2].key];
    assert.equal(checkboxes.length, ranking.length);
    assert.equal(checkboxes[0].checked, true);
    assert.deepEqual(markers.map(marker => marker.hidden), [false, true, true]);

    const assertShown = (index, result) => {
        assert.equal(markers[index].hidden, false);
        assert.equal(markers[index].attributes['aria-valuenow'], String(result.position.energia));
        assert.equal(markers[index].attributes['aria-label'], `${result.title}: Calmo a Intenso`);
        assert.match(values.children[index + 1].textContent, new RegExp(result.title));
        assert.equal(values.children[index + 1].hidden, false);
    };
    assertShown(0, first);
    labels[1].dispatch('pointerenter', { pointerType: 'mouse' });
    assertShown(0, first);
    assertShown(1, second);
    checkboxes[2].dispatch('focus');
    assert.equal(markers[1].hidden, true);
    assertShown(2, third);
    checkboxes[2].dispatch('blur');
    assertShown(1, second);
    assert.equal(markers[2].hidden, true);
    labels[1].dispatch('pointerleave', { pointerType: 'mouse' });
    assert.equal(markers[1].hidden, true);
    checkboxes[1].dispatch('focus');
    assertShown(1, second);
    checkboxes[1].checked = true;
    checkboxes[1].dispatch('change');
    checkboxes[1].dispatch('blur');
    assertShown(0, first);
    assertShown(1, second);
    labels[2].dispatch('pointerenter', { pointerType: 'touch' });
    assert.equal(markers[2].hidden, true);
    checkboxes[2].checked = true;
    checkboxes[2].dispatch('change');
    assertShown(2, third);
    checkboxes[0].checked = false;
    checkboxes[0].dispatch('change');
    assert.equal(markers[0].hidden, true);
    assertShown(1, second);
    assertShown(2, third);
    context.window.matchMedia = () => ({ matches: false });
    labels[0].dispatch('pointerenter', { pointerType: 'mouse' });
    checkboxes[0].dispatch('focus');
    assert.equal(markers[0].hidden, true);
    comparison.open = false;
    comparison.dispatch('toggle');
    assert.equal(layout.classList.contains('axis-comparison-open'), false);
    assertShown(1, second);
    assertShown(2, third);
});

test('comparação de eixos respeita a preferência de ocultar resultados alternativos', () => {
    const { context } = createStatisticsContext();
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../quiz-result.js'), 'utf8'), context);
    context.alternativeResultsEnabled = false;
    const details = context.document.createElement('div');
    const restart = context.document.createElement('button');
    details.appendChild(restart);
    details.querySelector = selector => selector === 'button' ? restart : null;
    context.container = { querySelector: () => details };
    vm.runInContext(`
        quizResultPresenters.axes.renderDetails(container, testQuiz, quizState.result, quizState.result.ranking[0].key);
    `, context);
    const layout = details.children[0].children.find(child => child.className === 'axis-profile-layout');
    assert.equal(layout.children.some(child => child.className === 'axis-comparison'), false);
});

test('pontos coincidentes são separados sem alterar suas posições no eixo', () => {
    const { context } = createStatisticsContext();
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../quiz-result.js'), 'utf8'), context);
    context.alternativeResultsEnabled = true;
    Object.values(context.testQuiz.descriptions).forEach(item => { item.position.energia = 0.2; });
    const details = context.document.createElement('div');
    const restart = context.document.createElement('button');
    details.appendChild(restart);
    details.querySelector = selector => selector === 'button' ? restart : null;
    context.container = { querySelector: () => details };
    vm.runInContext(`
        quizResultPresenters.axes.renderDetails(container, testQuiz, quizState.result, quizState.result.ranking[0].key);
    `, context);

    const layout = details.children[0].children.find(child => child.className === 'axis-profile-layout');
    const scale = layout.children[0].children[0].children.find(child => child.className === 'axis-profile-scale');
    const labels = layout.children[1].children[2].children;
    labels.slice(1).forEach(label => {
        label.children[0].checked = true;
        label.children[0].dispatch('change');
    });
    const markers = scale.children.slice(1);
    assert.ok(markers.every(marker => marker.style.left === '60%' && !marker.hidden));
    assert.equal(new Set(markers.map(marker => marker.style.top)).size, markers.length);
});

test('estatísticas de eixos mostram posição, última mudança e resultado parcial ao avançar e voltar', () => {
    const { context, elements } = createStatisticsContext();
    const text = () => elements['scores-area'].children.flatMap(child =>
        [child.textContent, ...child.children.map(nested => nested.textContent)]
    ).join(' ');
    assert.match(text(), /ritmo.*Valor: 0\.00 \(sem resposta\)/);
    const firstScale = elements['scores-area'].children
        .find(child => child.className === 'axis-profile-row').children
        .find(child => child.className === 'axis-profile-scale');
    assert.equal(firstScale.children[1].attributes['aria-valuenow'], '0.8');
    assert.match(firstScale.children[1].attributes['aria-label'], /Explorador/);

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

test('escala preenche desde o centro e mostra o resultado em marcador acessível', () => {
    const { context } = createStatisticsContext();
    for (const [value, left, width] of [[-1, '0%', '50%'], [0, '50%', '0%'], [1, '50%', '50%']]) {
        context.value = value;
        const scale = vm.runInContext(
            "AxisProfile.createScale('Você', testQuiz.axes.energia, value, {label: 'Explorador', value: 0.25})", context
        );
        const [fill, marker] = scale.children;
        assert.equal(fill.style.left, left);
        assert.equal(fill.style.width, width);
        assert.equal(fill.attributes.role, 'meter');
        assert.equal(fill.attributes['aria-valuenow'], String(value));
        assert.equal(fill.attributes['aria-label'], 'Você: Calmo a Intenso');
        assert.equal(marker.style.left, '62.5%');
        assert.equal(marker.attributes['aria-valuenow'], '0.25');
        assert.equal(marker.attributes['aria-label'], 'Explorador: Calmo a Intenso');
    }
});

test('frases opcionais de eixo usam faixas em terços e incluem os limites no centro', () => {
    const { context } = createStatisticsContext();
    context.axis = { descriptions: { negative: 'negativo', neutral: 'central', positive: 'positivo' } };
    for (const [value, expected] of [
        [-1, 'negativo'], [-1 / 3 - 0.001, 'negativo'], [-1 / 3, 'central'],
        [0, 'central'], [1 / 3, 'central'], [1 / 3 + 0.001, 'positivo'], [1, 'positivo']
    ]) {
        context.value = value;
        assert.equal(vm.runInContext('AxisProfile.getDescription(axis, value)', context), expected);
    }
    context.axis = {};
    assert.equal(vm.runInContext('AxisProfile.getDescription(axis, 0)', context), null);
});

test('estatísticas só mostram frases para eixos que já receberam resposta', () => {
    const { context, elements } = createStatisticsContext();
    const descriptions = () => elements['scores-area'].children.flatMap(row =>
        row.children.filter(child => child.className === 'axis-profile-description').map(child => child.textContent)
    );
    assert.deepEqual(descriptions(), []);
    context.selectAnswer(context.testQuiz, 0);
    assert.deepEqual(descriptions(), [
        context.testQuiz.axes.energia.descriptions.positive,
        context.testQuiz.axes.companhia.descriptions.neutral
    ]);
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
    const { context, elements, alerts, confirmations, analysisElements, workers } = createStatisticsContext();
    const original = JSON.stringify(context.testQuiz);
    context.analyzeAllCombinations(context.testQuiz);
    assert.match(analysisElements['.progress-text'].textContent, /16 de 16 caminhos/);
    assert.match(elements['analysis-results'].innerHTML, /baseada em 16 caminhos finais/);
    assert.match(analysisElements['.results-table tbody'].innerHTML, /Companheiro de jornada/);
    context.rebalanceCurrentQuiz();
    const worker = workers[0];
    assert.equal(elements['rebalance-button'].disabled, true);
    worker.onmessage({ data: { type: 'progress', evaluations: 10, maxEvaluations: 3000 } });
    assert.equal(elements['rebalance-progress-bar'].value, 10);
    assert.match(elements['rebalance-progress-text'].textContent, /10 de até 3000/);
    context.workerQuiz = worker.data.quiz;
    const result = vm.runInContext('QuizAnalysis.rebalance(workerQuiz)', context);
    worker.onmessage({ data: { type: 'result', result } });
    assert.equal(alerts.length, 0);
    assert.equal(confirmations.length, 0);
    assert.equal(worker.terminated, true);
    assert.equal(elements['rebalance-button'].disabled, false);
    assert.equal(elements['rebalance-progress'].classList.contains('hidden'), true);
    assert.match(elements['rebalance-summary'].textContent, /16 caminhos/);
    const row = elements['rebalance-results'].children.find(row => row.children[0].textContent.includes('Explorador'));
    assert.deepEqual(row.children.map(cell => cell.textContent), ['Explorador 🧭', '4 (25.00%)', '5 (31.25%)']);
    assert.equal(elements['rebalance-actions'].classList.contains('hidden'), false);
    assert.match(elements['rebalance-issue'].href, /template=rebalancear-quiz\.yml/);
    assert.equal(JSON.stringify(context.testQuiz), original);
});

test('análise de combinações usa a amostra do rebalanceamento e preserva o aviso no cache', () => {
    const { context, elements, analysisElements } = createStatisticsContext();
    context.testQuiz = {
        title: 'Ramos',
        descriptions: { a: { title: 'A' }, b: { title: 'B' }, c: { title: 'C' } },
        questions: Array.from({ length: 16 }, (_, index) => ({
            question: `Pergunta ${index}`,
            answers: index === 0
                ? [{ text: 'Atalho', points: { b: 1 }, nextQuestion: 'q15' }, { text: 'Segue', points: {} }]
                : [{ text: 'Um', points: {} }, { text: 'Dois', points: {} }]
        }))
    };
    vm.runInContext('quizState.currentQuiz = testQuiz', context);
    context.setTimeout = callback => callback();
    const expected = vm.runInContext('QuizAnalysis.analyzeCoverage(testQuiz, { allowSampling: true })', context);
    assert.equal(expected.sampled, true);
    assert.equal(expected.total, 2000);
    assert.ok(expected.counts.b <= 5);

    context.analyzeAllCombinations(context.testQuiz);
    assert.match(analysisElements['.progress-text'].textContent, /2000 de 2000 caminhos/);
    assert.match(elements['analysis-results'].innerHTML, /Estimativa baseada em 2000 caminhos amostrados/);
    assert.match(elements['analysis-results'].innerHTML, /cobertura completa não foi comprovada/);
    const table = analysisElements['.results-table tbody'].innerHTML;
    assert.match(table, new RegExp(`<td>${expected.counts.a}</td>`));
    assert.match(table, /Não observado na amostra/);

    context.analyzeAllCombinations(context.testQuiz);
    assert.match(elements['analysis-results'].innerHTML, /Estimativa baseada em 2000 caminhos amostrados/);
    assert.equal(analysisElements['.results-table tbody'].innerHTML, table);
});

test('análise amostrada informa ciclos mesmo após exceder o limite', () => {
    const { context, elements } = createStatisticsContext();
    context.testQuiz = {
        title: 'Ciclo',
        descriptions: { a: { title: 'A' } },
        questions: Array.from({ length: 16 }, () => ({
            question: 'Escolha',
            answers: [{ text: 'Um', points: {} }, { text: 'Dois', points: {} }]
        }))
    };
    context.testQuiz.questions[0].answers[1].nextQuestion = 'q0';
    vm.runInContext('quizState.currentQuiz = testQuiz', context);
    context.analyzeAllCombinations(context.testQuiz);
    assert.match(elements['analysis-results'].textContent, /ciclos/);
});

test('rebalanceamento descarta tentativas incompletas e respostas de buscas canceladas', () => {
    const { context, elements, workers } = createStatisticsContext();
    context.rebalanceCurrentQuiz();
    const oldWorker = workers[0];
    context.clearRebalanceResults();
    assert.equal(oldWorker.terminated, true);
    oldWorker.onmessage({ data: { type: 'error', message: 'resultado antigo' } });
    assert.doesNotMatch(elements['rebalance-message'].textContent, /resultado antigo/);

    context.rebalanceCurrentQuiz();
    workers[1].onmessage({ data: { type: 'result', result: {
        status: 'not_found',
        before: { total: 1, counts: { explorador: 1, companheiro: 0, contemplativo: 0 } },
        after: { total: 1, counts: { explorador: 1, companheiro: 0, contemplativo: 0 } },
        evaluations: 1, maxEvaluations: 10
    } } });
    assert.match(elements['rebalance-message'].textContent, /não pode ser baixada/);
    assert.equal(elements['rebalance-actions'].classList.contains('hidden'), true);
    assert.equal(elements['rebalance-comparison'].classList.contains('hidden'), false);
});

test('cópia da proposta para issue informa sucesso e falha', async () => {
    const { context, elements, workers } = createStatisticsContext();
    context.rebalanceCurrentQuiz();
    const quiz = context.testQuiz;
    workers[0].onmessage({ data: { type: 'result', result: {
        status: 'changed', quiz,
        before: { total: 1, counts: { explorador: 1, companheiro: 0, contemplativo: 0 } },
        after: { total: 1, counts: { explorador: 1, companheiro: 0, contemplativo: 0 } },
        evaluations: 1, maxEvaluations: 10
    } } });
    let copied;
    context.navigator = { clipboard: { writeText: async text => { copied = text; } } };
    await context.copyRebalanceProposal();
    assert.deepEqual(JSON.parse(copied), quiz);
    assert.match(elements['rebalance-message'].textContent, /JSON copiado/);
    context.navigator.clipboard.writeText = async () => { throw new Error('permissão negada'); };
    await context.copyRebalanceProposal();
    assert.match(elements['rebalance-message'].textContent, /permissão negada.*Baixe o arquivo/);
});

test('falhas do worker encerram a busca e não disponibilizam proposta', () => {
    const { context, elements, workers } = createStatisticsContext();
    context.rebalanceCurrentQuiz();
    workers[0].onmessage({ data: { type: 'error', message: 'quiz inválido' } });
    assert.match(elements['rebalance-message'].textContent, /quiz inválido/);
    assert.equal(elements['rebalance-button'].disabled, false);
    assert.equal(elements['rebalance-actions'].classList.contains('hidden'), true);
    assert.equal(workers[0].terminated, true);
});

test('proposta amostrada mantém aviso e identifica a issue como estimativa', () => {
    const { context, elements, workers } = createStatisticsContext();
    context.rebalanceCurrentQuiz();
    workers[0].onmessage({ data: { type: 'result', result: {
        status: 'changed', quiz: context.testQuiz, sampled: true, timedOut: true,
        before: { total: 2, counts: { explorador: 2, companheiro: 0, contemplativo: 0 } },
        after: { total: 2, counts: { explorador: 1, companheiro: 1, contemplativo: 0 }, missing: ['contemplativo'] },
        evaluations: 10, maxEvaluations: 100
    } } });
    assert.match(elements['rebalance-notice'].textContent, /cobertura completa.*não foi comprovada/);
    assert.match(elements['rebalance-notice'].textContent, /não apareceram na amostra/);
    assert.match(elements['rebalance-summary'].textContent, /caminhos amostrados.*limite de tempo/);
    assert.equal(elements['rebalance-actions'].classList.contains('hidden'), false);
    assert.match(decodeURIComponent(elements['rebalance-issue'].href), /Amostragem: cobertura completa não comprovada/);
});

test('tempo inválido é rejeitado e o limite encerra o worker sem proposta', () => {
    const { context, elements, workers } = createStatisticsContext();
    elements['rebalance-time-limit'].value = '0';
    context.rebalanceCurrentQuiz();
    assert.match(elements['rebalance-message'].textContent, /entre 1 e 300/);
    assert.equal(workers.length, 0);

    let timer;
    context.setTimeout = (callback, delay) => { timer = callback; assert.equal(delay, 1000); return 42; };
    context.clearTimeout = () => {};
    elements['rebalance-time-limit'].value = '1';
    context.rebalanceCurrentQuiz();
    assert.equal(workers[0].data.timeLimitMs, 1000);
    timer();
    assert.equal(workers[0].terminated, true);
    assert.match(elements['rebalance-message'].textContent, /Tempo máximo atingido/);
    assert.equal(elements['rebalance-actions'].classList.contains('hidden'), true);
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

test('a busca considera título e descrição sem diferenciar maiúsculas ou acentos', () => {
    const context = createInterfaceContext();
    const quizzes = [
        { name: 'Café', description: 'Um quiz sobre prosa' },
        { name: 'Gatos', description: 'Animais de estimação' }
    ];

    assert.deepEqual(Array.from(context.filterQuizzes(quizzes, 'CAFE')), [quizzes[0]]);
    assert.deepEqual(Array.from(context.filterQuizzes(quizzes, 'ANIMÁIS')), [quizzes[1]]);
    assert.deepEqual(Array.from(context.filterQuizzes(quizzes, 'estima\u0063\u0327a\u0303o')), [quizzes[1]]);
    assert.equal(context.filterQuizzes(quizzes, 'inexistente').length, 0);
});

test('voltar à seleção confirma a perda de respostas somente durante o quiz', () => {
    const context = createInterfaceContext();
    const elements = Object.fromEntries(['quiz-title', 'quiz', 'quiz-search-container', 'quiz-posts']
        .map(id => [id, { classList: { remove() {} } }]));
    context.document.getElementById = id => elements[id];
    context.document.title = 'Quiz em andamento';
    context.window.location.pathname = '/quizzes/';
    context.window.history = { replaceState() {} };
    let prompts = 0;
    let confirmed = false;
    context.confirm = () => { prompts++; return confirmed; };
    vm.runInContext('loadQuizList = () => {}; updateDarkModeStyles = () => {}; questionHistory = [0];', context);

    context.returnToQuizSelection();
    assert.equal(prompts, 1);
    assert.equal(context.document.title, 'Quiz em andamento');
    assert.deepEqual(Array.from(vm.runInContext('questionHistory', context)), [0]);

    confirmed = true;
    context.returnToQuizSelection();
    assert.equal(prompts, 2);
    assert.equal(context.document.title, 'Quiz de Personalidade');
    assert.equal(vm.runInContext('questionHistory.length', context), 0);

    confirmed = false;
    context.returnToQuizSelection();
    vm.runInContext('questionHistory = [0]; quizResult = {};', context);
    context.returnToQuizSelection();
    assert.equal(prompts, 2);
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

test('compartilhamento do catálogo copia o nome e o link do quiz selecionado', async () => {
    const context = createInterfaceContext();
    const posts = [];
    const container = { innerHTML: '', appendChild: child => posts.push(child) };
    context.document.getElementById = () => container;
    context.document.createElement = () => ({
        innerHTML: '',
        querySelector: () => ({ addEventListener: (event, handler) => { posts.share = handler; } })
    });
    context.window.quizzes = [{ file: 'quizzes/teste.json', name: "Quiz d'aventura", description: 'Teste' }];
    let copied;
    context.navigator = { clipboard: { writeText: async text => { copied = text; } } };
    context.alert = () => {};
    vm.runInContext('updateDarkModeStyles = () => {}', context);
    context.displayQuizzes();
    await posts.share();
    assert.equal(copied, "Quiz d'aventura\nhttps://example.com/quizzes/?other=1&quiz=quizzes%2Fteste.json#section");
});

test('compartilhamento do resultado inclui o título e mantém a mensagem original', async () => {
    const context = createInterfaceContext();
    let copied;
    context.navigator = { clipboard: { writeText: async text => { copied = text; } } };
    context.alert = () => {};
    vm.runInContext("quizData = { title: 'Quiz de aventura' }; currentQuizFile = 'quizzes/teste.json';", context);
    await context.shareResult('Explorador', '🧭');
    assert.equal(copied, 'Quiz de aventura\nEu fiz o quiz e sou Explorador 🧭! Faça o quiz também: https://example.com/quizzes/?other=1&quiz=quizzes%2Fteste.json#section');
});

test('falhas de cópia são informadas sem confirmar sucesso', async () => {
    const context = createInterfaceContext();
    const alerts = [];
    context.alert = message => alerts.push(message);
    context.console = { error() {} };
    context.navigator = {};
    await context.shareQuiz('quizzes/teste.json', 'Quiz de aventura');
    context.navigator.clipboard = { writeText: async () => { throw new Error('permissão negada'); } };
    await context.shareQuiz('quizzes/teste.json', 'Quiz de aventura');
    assert.equal(alerts.length, 2);
    assert.ok(alerts.every(message => message.startsWith('Não foi possível')));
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
