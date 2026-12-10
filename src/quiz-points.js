class QuizPorPontos {
    constructor(data) {
        this.data = data;
    }

    validate() {
        const data = this.data;
        const descriptions = data?.descriptions;
        const resultKeys = new Set(
            descriptions && typeof descriptions === 'object' && !Array.isArray(descriptions)
                ? Object.keys(descriptions)
                : []
        );
        const validDescriptions = resultKeys.size > 0 && [...resultKeys].every(key =>
            descriptions[key] && typeof descriptions[key].title === 'string'
        );
        const validQuestions = Array.isArray(data?.questions) && data.questions.length > 0 &&
            data.questions.every(question =>
                question && typeof question.question === 'string' && Array.isArray(question.answers) &&
                question.answers.length > 0 && question.answers.every(answer =>
                    answer && typeof answer.text === 'string' && answer.points &&
                    typeof answer.points === 'object' && !Array.isArray(answer.points) &&
                    Object.entries(answer.points).every(([key, points]) =>
                        resultKeys.has(key) && Number.isFinite(points)
                    )
                )
            );

        if (!data || typeof data.title !== 'string' || !validDescriptions || !validQuestions) {
            throw new Error('O arquivo não tem a estrutura esperada de um quiz.');
        }
    }

    calculate(selectedAnswers, questionIndices = selectedAnswers.keys()) {
        const quizData = this.data;
        const scores = Object.keys(quizData.descriptions).reduce((acc, key) => {
            acc[key] = 0;
            return acc;
        }, {});

        this.addPoints(scores, selectedAnswers, questionIndices, false);
        const ranking = Object.entries(scores)
            .map(([key, score]) => ({ key, score }))
            .sort((a, b) => b.score - a.score);
        return { type: 'points', scores, ranking };
    }

    calculateForAnalysis(selectedAnswers) {
        // Analysis preserves the order of encountered keys for its existing tie-breaking rule.
        const indices = Array.from(selectedAnswers.keys()).slice(0, this.data.questions.length);
        const scores = {};
        this.addPoints(scores, selectedAnswers, indices, true);
        return scores;
    }

    addPoints(scores, selectedAnswers, questionIndices, initializeMissing) {
        for (const questionIndex of questionIndices) {
            const answerIndex = selectedAnswers[questionIndex];
            if (answerIndex === undefined) continue;
            const points = this.data.questions[questionIndex].answers[answerIndex].points;
            for (const key in points) {
                if (initializeMissing) {
                    scores[key] = (scores[key] || 0) + points[key];
                } else {
                    scores[key] += points[key];
                }
            }
        }
    }
}

if (typeof module !== 'undefined' && module.exports) module.exports = QuizPorPontos;
