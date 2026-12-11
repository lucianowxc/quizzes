const QuizAnalysis = (() => {
    const core = typeof module !== 'undefined' && module.exports ? require('./quiz-core.js') : QuizCore;
    const MAX_PATHS = 20000;
    const SAMPLE_SIZE = 2000;

    class PathLimitError extends Error {}

    function enumeratePaths(data) {
        core.createQuiz(data).validate();
        const paths = [];
        const stack = [{ index: 0, answers: [], indices: [], visited: new Set() }];
        while (stack.length) {
            const state = stack.pop();
            if (state.index >= data.questions.length) {
                paths.push({ answers: state.answers, indices: state.indices });
                if (paths.length > MAX_PATHS) {
                    throw new PathLimitError(`A análise excede o limite de ${MAX_PATHS} caminhos.`);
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
        let copy = JSON.parse(JSON.stringify(data));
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

    function createSeededRandom(seed) {
        return () => {
            seed |= 0;
            seed = seed + 0x6d2b79f5 | 0;
            let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
            value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
            return ((value ^ value >>> 14) >>> 0) / 4294967296;
        };
    }

    function samplePaths(data, shouldStop) {
        const questions = data.questions;
        const counts = new Map();
        const visiting = new Set();
        const targets = questions.map((question, index) => question.answers.map(answer => {
            const target = answer.nextQuestion
                ? questions.findIndex((q, i) => (q.id || `q${i}`) === answer.nextQuestion)
                : -1;
            return target === -1 ? index + 1 : target;
        }));
        function countPaths(index) {
            if (shouldStop()) throw new Error('Tempo esgotado durante a preparação da amostra.');
            if (index >= questions.length) return 1n;
            if (visiting.has(index)) throw new Error('Não é possível analisar um quiz com ciclos nas perguntas.');
            if (counts.has(index)) return counts.get(index);
            visiting.add(index);
            const count = targets[index].reduce((sum, target) => sum + countPaths(target), 0n);
            visiting.delete(index);
            counts.set(index, count);
            return count;
        }
        countPaths(0);
        const random = createSeededRandom(0x5ad30c1);
        function randomBelow(limit) {
            if (limit === 1n) return 0n;
            const bits = (limit - 1n).toString(2).length;
            const mask = (1n << BigInt(bits)) - 1n;
            let value;
            do {
                if (shouldStop()) throw new Error('Tempo esgotado durante a preparação da amostra.');
                value = 0n;
                for (let i = 0; i < bits; i += 32) {
                    value = (value << 32n) | BigInt(Math.floor(random() * 0x100000000));
                }
                value &= mask;
            } while (value >= limit);
            return value;
        }
        const paths = [];
        for (let i = 0; i < SAMPLE_SIZE; i++) {
            if (shouldStop()) throw new Error('Tempo esgotado durante a preparação da amostra.');
            const answers = [];
            const indices = [];
            let index = 0;
            while (index < questions.length) {
                let choice = randomBelow(counts.get(index));
                let answerIndex = 0;
                for (; answerIndex < targets[index].length; answerIndex++) {
                    const target = targets[index][answerIndex];
                    const count = target >= questions.length ? 1n : counts.get(target);
                    if (choice < count) break;
                    choice -= count;
                }
                answers[index] = answerIndex;
                indices.push(index);
                index = targets[index][answerIndex];
            }
            paths.push({ answers, indices });
        }
        return paths;
    }

    function preparePaths(data, allowSampling, shouldStop = () => false) {
        try {
            return { paths: enumeratePaths(data), sampled: false };
        } catch (error) {
            if (!(error instanceof PathLimitError) || !allowSampling) throw error;
            return { paths: samplePaths(data, shouldStop), sampled: true };
        }
    }

    function analyzeCoverage(data, options = {}) {
        const { paths, sampled } = preparePaths(data, options.allowSampling, () => false);
        return { ...analyze(data, paths), sampled };
    }

    function rebalanceAxesHybrid(data, paths, before, onProgress, shouldStop) {
        let copy = JSON.parse(JSON.stringify(data));
        const maxEvaluations = Math.min(3000, Math.max(1, Math.floor(2000000 / paths.length)));
        const resultKeys = Object.keys(copy.descriptions);
        const ideal = paths.length / resultKeys.length;
        let evaluations = 0;
        let current = before;

        const objective = analysis => {
            const missingPenalty = analysis.missing.length * 1000000;
            const imbalance = resultKeys.reduce((sum, key) =>
                sum + ((analysis.counts[key] - ideal) / ideal) ** 2, 0);
            return missingPenalty + imbalance;
        };

        let score = objective(current);
        const answerVariables = [];
        for (const question of copy.questions) {
            for (const answer of question.answers) {
                if (!answer.axes) continue;
                for (const [axis, value] of Object.entries(answer.axes)) {
                    answerVariables.push({
                        values: answer.axes,
                        key: axis,
                        original: value
                    });
                }
            }
        }
        const positionVariables = [];
        for (const result of Object.values(copy.descriptions)) {
            for (const [axis, value] of Object.entries(result.position)) {
                positionVariables.push({
                    values: result.position,
                    key: axis,
                    original: value
                });
            }
        }
        const variables = [...answerVariables, ...positionVariables];

        const axes = Object.keys(copy.axes);
        const profiles = [];
        for (const path of paths) {
            if (shouldStop()) return { quiz: data, analysis: before, evaluations, maxEvaluations, timedOut: true };
            const sums = Object.fromEntries(axes.map(axis => [axis, 0]));
            const counts = Object.fromEntries(axes.map(axis => [axis, 0]));
            for (let questionIndex = 0; questionIndex < copy.questions.length; questionIndex++) {
                const answerIndex = path.answers[questionIndex];
                if (answerIndex === undefined) continue;
                for (const [axis, value] of Object.entries(copy.questions[questionIndex].answers[answerIndex].axes || {})) {
                    sums[axis] += value;
                    counts[axis]++;
                }
            }
            profiles.push(Object.fromEntries(axes.map(axis =>
                [axis, counts[axis] ? sums[axis] / counts[axis] : 0])));
        }

        const distance = (profile, position) =>
            axes.reduce((sum, axis) => sum + (profile[axis] - position[axis]) ** 2, 0);

        const centroids = [Object.fromEntries(axes.map(axis => [axis, profiles[0][axis]]))];
        while (centroids.length < resultKeys.length) {
            if (shouldStop()) return { quiz: data, analysis: before, evaluations, maxEvaluations, timedOut: true };
            let farthestProfile = profiles[0];
            let farthestDistance = -1;
            for (const profile of profiles) {
                const nearest = Math.min(...centroids.map(centroid => distance(profile, centroid)));
                if (nearest > farthestDistance) {
                    farthestDistance = nearest;
                    farthestProfile = profile;
                }
            }
            centroids.push(Object.fromEntries(axes.map(axis => [axis, farthestProfile[axis]])));
        }

        for (let iteration = 0; iteration < 12; iteration++) {
            if (shouldStop()) return { quiz: data, analysis: before, evaluations, maxEvaluations, timedOut: true };
            const groups = centroids.map(() => []);
            for (const profile of profiles) {
                let nearestIndex = 0;
                let nearestDistance = Infinity;
                centroids.forEach((centroid, index) => {
                    const candidateDistance = distance(profile, centroid);
                    if (candidateDistance < nearestDistance) {
                        nearestDistance = candidateDistance;
                        nearestIndex = index;
                    }
                });
                groups[nearestIndex].push(profile);
            }
            const nextCentroids = centroids.map((centroid, index) => {
                if (!groups[index].length) return centroid;
                return Object.fromEntries(axes.map(axis => [
                    axis,
                    Math.max(-1, Math.min(1,
                        groups[index].reduce((sum, profile) => sum + profile[axis], 0) /
                        groups[index].length))
                ]));
            });
            if (nextCentroids.every((centroid, index) =>
                axes.every(axis => Math.abs(centroid[axis] - centroids[index][axis]) < 1e-8))) break;
            nextCentroids.forEach((centroid, index) => centroids[index] = centroid);
        }

        Object.values(copy.descriptions).forEach((result, index) => {
            for (const axis of axes) {
                result.position[axis] = Number(centroids[index][axis].toFixed(4));
            }
        });
        current = analyze(copy, paths);
        score = objective(current);

        for (let pass = 0; pass < 3 && evaluations < maxEvaluations && !shouldStop(); pass++) {
            for (const variable of variables) {
                if (shouldStop()) break;
                const old = variable.values[variable.key];
                let bestCandidate = old;
                let bestScore = score;
                let bestAnalysis = current;
                for (const adjustment of [-0.2, -0.1, -0.05, 0.05, 0.1, 0.2]) {
                    if (evaluations >= maxEvaluations || shouldStop()) break;
                    const candidate = Number((old + adjustment).toFixed(4));
                    if (candidate < -1 || candidate > 1 ||
                        (answerVariables.includes(variable) &&
                            Math.abs(candidate - variable.original) > 0.2000000001 ||
                            ((variable.original > 0 && candidate < 0) ||
                             (variable.original < 0 && candidate > 0)))) continue;
                    variable.values[variable.key] = candidate;
                    evaluations++;
                    const next = analyze(copy, paths);
                    if (onProgress && (evaluations === 1 || evaluations % 10 === 0)) onProgress(evaluations, maxEvaluations);
                    const nextScore = objective(next);
                    if (nextScore < bestScore) {
                        bestCandidate = candidate;
                        bestScore = nextScore;
                        bestAnalysis = next;
                    }
                }
                variable.values[variable.key] = bestCandidate;
                if (bestCandidate !== old) {
                    score = bestScore;
                    current = bestAnalysis;
                }
            }
        }

        const random = createSeededRandom(0x5ad30c1);

        let annealingEvaluations = 0;
        while (evaluations < maxEvaluations && !shouldStop()) {
            const variable = variables[Math.floor(random() * variables.length)];
            const old = variable.values[variable.key];
            const adjustment = (random() < 0.5 ? -1 : 1) *
                (0.05 + random() * 0.15);
            const candidate = Number((old + adjustment).toFixed(4));
            if (candidate < -1 || candidate > 1 ||
                (answerVariables.includes(variable) &&
                    Math.abs(candidate - variable.original) > 0.2000000001 ||
                    ((variable.original > 0 && candidate < 0) ||
                     (variable.original < 0 && candidate > 0)))) continue;

            variable.values[variable.key] = candidate;
            evaluations++;
            annealingEvaluations++;
            const next = analyze(copy, paths);
            if (onProgress && (evaluations === 1 || evaluations % 10 === 0)) onProgress(evaluations, maxEvaluations);
            const nextScore = objective(next);
            const progress = annealingEvaluations / Math.max(1, maxEvaluations);
            const temperature = 12 * (1 - progress) + 0.5;
            if (nextScore < score ||
                (nextScore > score && random() < Math.exp((score - nextScore) / temperature))) {
                score = nextScore;
                current = next;
            } else {
                variable.values[variable.key] = old;
            }
        }

        core.createQuiz(copy).validate();
        return { quiz: copy, analysis: current, evaluations, maxEvaluations, timedOut: shouldStop() };
    }

    function rebalancePointsHybrid(data, paths, before, onProgress, shouldStop) {
        const copy = JSON.parse(JSON.stringify(data));
        const maxEvaluations = Math.min(3000, Math.max(1, Math.floor(2000000 / paths.length)));
        const resultKeys = Object.keys(copy.descriptions);
        const variables = [];
        for (const question of copy.questions) {
            for (const answer of question.answers) {
                for (const key of resultKeys) {
                    const exists = Object.hasOwn(answer.points, key);
                    const original = exists ? answer.points[key] : 0;
                    variables.push({ values: answer.points, key, exists, original });
                }
            }
        }

        const objective = analysis =>
            analysis.missing.length * (resultKeys.length * (resultKeys.length - 1) + 1) +
            analysis.imbalance / (paths.length ** 2);
        const setValue = (variable, value) => {
            if (!variable.exists && value === 0) delete variable.values[variable.key];
            else variable.values[variable.key] = value;
        };
        const valid = (variable, value) =>
            Math.abs(value - variable.original) <= 0.2000000001 &&
            (variable.original < 0 ? value <= 0 : value >= 0);

        let score = objective(before);
        let best = before;
        let bestScore = score;
        let bestQuiz = JSON.parse(JSON.stringify(copy));
        let evaluations = 0;
        const evaluate = () => {
            const next = analyze(copy, paths);
            evaluations++;
            if (onProgress && (evaluations === 1 || evaluations % 10 === 0)) {
                onProgress(evaluations, maxEvaluations);
            }
            const nextScore = objective(next);
            if (nextScore < bestScore) {
                best = next;
                bestScore = nextScore;
                bestQuiz = JSON.parse(JSON.stringify(copy));
            }
            return nextScore;
        };

        const coordinateLimit = Math.ceil(maxEvaluations / 2);
        let improved = true;
        while (improved && evaluations < coordinateLimit && bestScore > 0 && !shouldStop()) {
            improved = false;
            for (const variable of variables) {
                for (const adjustment of [-0.1, 0.1, -0.2, 0.2]) {
                    if (shouldStop()) break;
                    const old = variable.values[variable.key] ?? 0;
                    const candidate = Number((old + adjustment).toFixed(4));
                    if (!valid(variable, candidate)) continue;
                    setValue(variable, candidate);
                    const nextScore = evaluate();
                    if (nextScore < score) {
                        score = nextScore;
                        improved = true;
                    } else {
                        setValue(variable, old);
                    }
                    if (evaluations >= coordinateLimit || bestScore === 0 || shouldStop()) break;
                }
                if (evaluations >= coordinateLimit || bestScore === 0) break;
            }
        }

        const random = createSeededRandom(0x5ad30c1);
        const annealingStart = evaluations;
        while (evaluations < maxEvaluations && bestScore > 0 && !shouldStop()) {
            const variable = variables[Math.floor(random() * variables.length)];
            const old = variable.values[variable.key] ?? 0;
            const lower = variable.original < 0 ? variable.original - 0.2 : Math.max(0, variable.original - 0.2);
            const upper = variable.original < 0 ? Math.min(0, variable.original + 0.2) : variable.original + 0.2;
            const adjustment = (random() < 0.5 ? -1 : 1) * (0.01 + random() * 0.19);
            let candidate = Number(Math.max(lower, Math.min(upper, old + adjustment)).toFixed(4));
            if (!valid(variable, candidate)) candidate = old;
            setValue(variable, candidate);
            const nextScore = evaluate();
            const progress = (evaluations - annealingStart) / Math.max(1, maxEvaluations - annealingStart);
            const temperature = 0.3 * (1 - progress) + 0.001;
            if (nextScore <= score || random() < Math.exp((score - nextScore) / temperature)) {
                score = nextScore;
            } else {
                setValue(variable, old);
            }
        }
        return { quiz: bestQuiz, analysis: best, evaluations, maxEvaluations, timedOut: shouldStop() };
    }

    function rebalance(data, options = {}) {
        core.createQuiz(data).validate();
        const shouldStop = options.shouldStop || (() => false);
        const { paths, sampled } = preparePaths(data, options.allowSampling, shouldStop);
        if (shouldStop()) throw new Error('Tempo esgotado antes da análise inicial.');
        if (!sampled && paths.length < Object.keys(data.descriptions).length) {
            throw new Error('Há menos caminhos finais que resultados; não é possível alcançar todos.');
        }
        let copy = JSON.parse(JSON.stringify(data));
        const before = analyze(copy, paths);
        let current = before;
        const type = core.getQuizType(copy);
        let evaluations = 0;
        let maxEvaluations;
        let timedOut;

        if (type === 'axes') {
            const hybrid = rebalanceAxesHybrid(copy, paths, before, options.onProgress, shouldStop);
            current = hybrid.analysis;
            copy = hybrid.quiz;
            evaluations = hybrid.evaluations;
            maxEvaluations = hybrid.maxEvaluations;
            timedOut = hybrid.timedOut;
        } else {
            const hybrid = rebalancePointsHybrid(copy, paths, before, options.onProgress, shouldStop);
            current = hybrid.analysis;
            copy = hybrid.quiz;
            evaluations = hybrid.evaluations;
            maxEvaluations = hybrid.maxEvaluations;
            timedOut = hybrid.timedOut;
        }
        if (sampled && (current.missing.length > before.missing.length ||
            (current.missing.length === before.missing.length && current.imbalance >= before.imbalance))) {
            copy = JSON.parse(JSON.stringify(data));
            current = before;
        }
        if (current.missing.length && (!sampled || JSON.stringify(copy) === JSON.stringify(data))) {
            return { status: 'not_found', before, after: current, evaluations, maxEvaluations, sampled, timedOut };
        }
        let finalCopy = copy;
        if (options.rescaleAxes) {
            finalCopy = rescaleAxes(copy);
            const afterRescale = analyze(finalCopy, paths);
            if (afterRescale.missing.length) {
                return { status: 'not_found', before, after: afterRescale, evaluations, maxEvaluations, sampled, timedOut };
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
            maxEvaluations,
            sampled,
            timedOut
        };
    }

    return { MAX_PATHS, enumeratePaths, preparePaths, evaluatePath, analyze, analyzeCoverage, rescaleAxes, rebalance };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = QuizAnalysis;
