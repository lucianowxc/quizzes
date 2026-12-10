const QuizCore = {
    parseQuizJson(contents) {
        const data = JSON.parse(contents);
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
        return data;
    },

    calculateScores(quizData, selectedAnswers, questionIndices = selectedAnswers.keys()) {
        const scores = Object.keys(quizData.descriptions).reduce((acc, key) => {
            acc[key] = 0;
            return acc;
        }, {});

        for (const questionIndex of questionIndices) {
            const answerIndex = selectedAnswers[questionIndex];
            if (answerIndex === undefined) continue;
            const points = quizData.questions[questionIndex].answers[answerIndex].points;
            for (const key in points) {
                scores[key] += points[key];
            }
        }
        return scores;
    }
};
