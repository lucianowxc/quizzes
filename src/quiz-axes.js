class QuizPorEixos {
    constructor(data) {
        this.data = data;
    }

    validate() {
        const data = this.data;
        const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
        const inRange = value => Number.isFinite(value) && value >= -1 && value <= 1;
        const invalid = message => { throw new Error(`Quiz por eixos inválido: ${message}`); };

        if (typeof data.title !== 'string' || !data.title.trim() ||
            !isObject(data.axes) || !Object.keys(data.axes).length) {
            invalid('informe o título e pelo menos um eixo.');
        }
        const axes = Object.keys(data.axes);
        for (const [key, axis] of Object.entries(data.axes)) {
            if (!isObject(axis) || typeof axis.negative !== 'string' || !axis.negative.trim() ||
                typeof axis.positive !== 'string' || !axis.positive.trim()) {
                invalid(`o eixo "${key}" precisa dos rótulos negative e positive.`);
            }
            if (axis.descriptions !== undefined &&
                (!isObject(axis.descriptions) ||
                    Object.keys(axis.descriptions).some(band => !['negative', 'neutral', 'positive'].includes(band)) ||
                    ['negative', 'neutral', 'positive'].some(band =>
                        typeof axis.descriptions[band] !== 'string' || !axis.descriptions[band].trim()))) {
                invalid(`as descrições do eixo "${key}" precisam de textos negative, neutral e positive.`);
            }
        }
        if (!isObject(data.descriptions) || !Object.keys(data.descriptions).length) {
            invalid('informe pelo menos um resultado.');
        }
        for (const [key, result] of Object.entries(data.descriptions)) {
            if (!isObject(result) ||
                ['title', 'emoji', 'subtitle', 'text'].some(field =>
                    typeof result[field] !== 'string' || !result[field].trim()) ||
                !isObject(result.position) ||
                Object.keys(result.position).length !== axes.length ||
                axes.some(axis => !Object.hasOwn(result.position, axis) || !inRange(result.position[axis]))) {
                invalid(`o resultado "${key}" precisa de título, emoji, subtítulo, texto e uma posição entre -1 e 1 para cada eixo.`);
            }
        }
        if (!Array.isArray(data.questions) || !data.questions.length) {
            invalid('informe pelo menos uma pergunta.');
        }

        const ids = data.questions.map((question, index) => {
            if (!isObject(question) || typeof question.question !== 'string' || !question.question.trim() ||
                !Array.isArray(question.answers) || !question.answers.length ||
                (question.id !== undefined && (typeof question.id !== 'string' || !question.id))) {
                invalid(`a pergunta ${index + 1} está incompleta.`);
            }
            return question.id || `q${index}`;
        });
        if (new Set(ids).size !== ids.length) invalid('os IDs das perguntas devem ser únicos.');
        const indexById = new Map(ids.map((id, index) => [id, index]));
        const nextIndices = data.questions.map((question, questionIndex) =>
            question.answers.map((answer, answerIndex) => {
                if (!isObject(answer) || typeof answer.text !== 'string' || !answer.text.trim() ||
                    (answer.axes !== undefined && !isObject(answer.axes))) {
                    invalid(`a resposta ${answerIndex + 1} da pergunta ${questionIndex + 1} está incompleta.`);
                }
                for (const [key, value] of Object.entries(answer.axes || {})) {
                    if (!Object.hasOwn(data.axes, key) || !inRange(value)) {
                        invalid(`a resposta ${answerIndex + 1} da pergunta ${questionIndex + 1} tem eixo ou valor inválido: "${key}".`);
                    }
                }
                if (answer.nextQuestion !== undefined) {
                    if (typeof answer.nextQuestion !== 'string' || !indexById.has(answer.nextQuestion)) {
                        invalid(`a resposta ${answerIndex + 1} da pergunta ${questionIndex + 1} aponta para uma pergunta inexistente.`);
                    }
                    return indexById.get(answer.nextQuestion);
                }
                return questionIndex + 1;
            })
        );

        const state = Array(ids.length).fill(0);
        const visit = index => {
            if (index >= ids.length || state[index] === 2) return;
            if (state[index] === 1) invalid('as perguntas não podem formar ciclos.');
            state[index] = 1;
            nextIndices[index].forEach(visit);
            state[index] = 2;
        };
        ids.forEach((_, index) => visit(index));

        for (const axis of axes) {
            const memo = new Map();
            const coveredOnEveryPath = index => {
                if (index >= ids.length) return false;
                if (!memo.has(index)) {
                    memo.set(index, data.questions[index].answers.every((answer, answerIndex) =>
                        Object.hasOwn(answer.axes || {}, axis) ||
                        coveredOnEveryPath(nextIndices[index][answerIndex])
                    ));
                }
                return memo.get(index);
            };
            if (!coveredOnEveryPath(0)) invalid(`o eixo "${axis}" não é respondido em todos os caminhos.`);
        }
    }

    calculate(selectedAnswers, questionIndices = selectedAnswers.keys()) {
        const result = this.calculatePartial(selectedAnswers, questionIndices);
        for (const [key, count] of Object.entries(result.counts)) {
            if (!count) throw new Error(`Não há respostas para o eixo "${key}".`);
        }
        return result;
    }

    calculatePartial(selectedAnswers, questionIndices = selectedAnswers.keys()) {
        const quizData = this.data;
        const sums = Object.fromEntries(Object.keys(quizData.axes).map(key => [key, 0]));
        const counts = Object.fromEntries(Object.keys(quizData.axes).map(key => [key, 0]));
        for (const questionIndex of questionIndices) {
            const answerIndex = selectedAnswers[questionIndex];
            if (answerIndex === undefined) continue;
            const answer = quizData.questions[questionIndex].answers[answerIndex];
            for (const [key, value] of Object.entries(answer.axes || {})) {
                sums[key] += value;
                counts[key]++;
            }
        }
        const profile = Object.fromEntries(Object.keys(quizData.axes).map(key =>
            [key, counts[key] ? sums[key] / counts[key] : 0]
        ));
        const ranking = Object.entries(quizData.descriptions).map(([key, result]) => ({
            key,
            distance: Math.sqrt(Object.keys(profile).reduce((sum, axis) =>
                sum + (profile[axis] - result.position[axis]) ** 2, 0))
        })).sort((a, b) => a.distance - b.distance);
        return { type: 'axes', profile, counts, ranking };
    }
}

if (typeof module !== 'undefined' && module.exports) module.exports = QuizPorEixos;
