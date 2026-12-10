const QuizAnalysis = (() => {
    const core = typeof module !== 'undefined' && module.exports ? require('./quiz-core.js') : QuizCore;
    const MAX_PATHS = 20000;

    function enumeratePaths(data) {
        core.createQuiz(data).validate();
        const paths = [];
        const stack = [{ index: 0, answers: [], indices: [], visited: new Set() }];
        while (stack.length) {
            const state = stack.pop();
            if (state.index >= data.questions.length) {
                paths.push({ answers: state.answers, indices: state.indices });
                if (paths.length > MAX_PATHS) {
                    throw new Error(`A análise excede o limite de ${MAX_PATHS} caminhos.`);
                }
                continue;
            }
            if (state.visited.has(state.index)) {
                throw new Error('Não é possível analisar um quiz com ciclos nas perguntas.');
            }
            const question = data.questions[state.index];
            const visited = new Set(state.visited);
            visited.add(state.index);
            for (let answerIndex = question.answers.length - 1; answerIndex >= 0; answerIndex--) {
                const answer = question.answers[answerIndex];
                const target = answer.nextQuestion
                    ? data.questions.findIndex((q, index) => (q.id || `q${index}`) === answer.nextQuestion)
                    : -1;
                const answers = state.answers.slice();
                answers[state.index] = answerIndex;
                stack.push({
                    index: target === -1 ? state.index + 1 : target,
                    answers,
                    indices: [...state.indices, state.index],
                    visited
                });
            }
        }
        if (!paths.length) throw new Error('O quiz não possui caminhos finais.');
        return paths;
    }

    function evaluatePath(quiz, path) {
        return quiz.calculate(path.answers).ranking[0].key;
    }

    function analyze(data, paths = enumeratePaths(data)) {
        const quiz = core.createQuiz(data);
        const counts = Object.fromEntries(Object.keys(data.descriptions).map(key => [key, 0]));
        const examples = {};
        for (const path of paths) {
            const key = evaluatePath(quiz, path);
            counts[key]++;
            if (!Object.hasOwn(examples, key)) examples[key] = path;
        }
        const missing = Object.keys(counts).filter(key => counts[key] === 0);
        const resultCount = Object.keys(counts).length;
        const imbalance = Object.values(counts).reduce((sum, count) =>
            sum + (count * resultCount - paths.length) ** 2, 0);
        return { total: paths.length, counts, examples, missing, imbalance };
    }

    function rescaleAxes(data) {
        const copy = JSON.parse(JSON.stringify(data));
        for (const axis of Object.keys(copy.axes)) {
            let maxAbsolute = 0;
            for (const question of copy.questions) {
                for (const answer of question.answers) {
                    if (Object.hasOwn(answer.axes || {}, axis)) {
                        maxAbsolute = Math.max(maxAbsolute, Math.abs(answer.axes[axis]));
                    }
                }
            }
            for (const result of Object.values(copy.descriptions)) {
                maxAbsolute = Math.max(maxAbsolute, Math.abs(result.position[axis]));
            }
            if (!maxAbsolute) continue;
            const factor = 1 / maxAbsolute;
            for (const question of copy.questions) {
                for (const answer of question.answers) {
                    if (Object.hasOwn(answer.axes || {}, axis)) {
                        answer.axes[axis] = Number((answer.axes[axis] * factor).toFixed(4));
                    }
                }
            }
            for (const result of Object.values(copy.descriptions)) {
                result.position[axis] = Number((result.position[axis] * factor).toFixed(4));
            }
        }
        return copy;
    }

    function rebalance(data, options = {}) {
        core.createQuiz(data).validate();
        const paths = enumeratePaths(data);
        if (paths.length < Object.keys(data.descriptions).length) {
            throw new Error('Há menos caminhos finais que resultados; não é possível alcançar todos.');
        }
        const copy = JSON.parse(JSON.stringify(data));
        const before = analyze(copy, paths);
        let current = before;
        const type = core.getQuizType(copy);
        const variables = [];
        for (const question of copy.questions) {
            for (const answer of question.answers) {
                const values = type === 'axes' ? answer.axes : answer.points;
                if (!values) continue;
                const keys = type === 'axes' ? Object.keys(values) : Object.keys(copy.descriptions);
                for (const key of keys) {
                    const exists = Object.hasOwn(values, key);
                    variables.push({ values, key, exists, original: exists ? values[key] : 0 });
                }
            }
        }
        const maxEvaluations = Math.min(300, Math.max(1, Math.floor(2000000 / paths.length)));
        let evaluations = 0;
        let improved = true;
        while (improved && evaluations < maxEvaluations) {
            improved = false;
            for (const variable of variables) {
                for (const adjustment of [-0.1, 0.1, -0.2, 0.2]) {
                    const { values, key, original, exists } = variable;
                    const currentValue = Object.hasOwn(values, key) ? values[key] : 0;
                    const candidate = Number((currentValue + adjustment).toFixed(4));
                    if (Math.abs(candidate - original) > 0.2000000001 ||
                        (original > 0 && candidate < 0) || (original < 0 && candidate > 0) ||
                        (type === 'points' && original >= 0 && candidate < 0) ||
                        (type === 'axes' && (candidate < -1 || candidate > 1))) continue;
                    values[key] = candidate;
                    const next = analyze(copy, paths);
                    evaluations++;
                    if (next.missing.length < current.missing.length ||
                        (next.missing.length === current.missing.length && next.imbalance < current.imbalance)) {
                        current = next;
                        improved = true;
                    } else if (currentValue === 0 && !exists) {
                        delete values[key];
                    } else {
                        values[key] = currentValue;
                    }
                    if (evaluations >= maxEvaluations) break;
                }
                if (evaluations >= maxEvaluations) break;
            }
        }
        if (current.missing.length) {
            return { status: 'not_found', before, after: current, evaluations, maxEvaluations };
        }
        let finalCopy = copy;
        if (options.rescaleAxes) {
            finalCopy = rescaleAxes(copy);
            const afterRescale = analyze(finalCopy, paths);
            if (afterRescale.missing.length) {
                return { status: 'not_found', before, after: afterRescale, evaluations, maxEvaluations };
            }
        }
        core.createQuiz(finalCopy).validate();
        const changed = JSON.stringify(finalCopy) !== JSON.stringify(data);
        return {
            status: changed ? 'changed' : 'unchanged',
            quiz: changed ? finalCopy : undefined,
            before,
            after: options.rescaleAxes ? analyze(finalCopy, paths) : current,
            evaluations,
            maxEvaluations
        };
    }

    return { MAX_PATHS, enumeratePaths, evaluatePath, analyze, rescaleAxes, rebalance };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = QuizAnalysis;
