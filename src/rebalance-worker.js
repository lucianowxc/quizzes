importScripts('quiz-points.js', 'quiz-axes.js', 'quiz-core.js', 'quiz-analysis.js');

self.onmessage = event => {
    try {
        const result = QuizAnalysis.rebalance(event.data, {
            onProgress: (evaluations, maxEvaluations) => {
                self.postMessage({ type: 'progress', evaluations, maxEvaluations });
            }
        });
        self.postMessage({ type: 'result', result });
    } catch (error) {
        self.postMessage({ type: 'error', message: error.message });
    }
};
