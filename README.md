# Quizzes

- Geração automatizada de quizzes de personalidade a partir do copilot

- Projeto pessoal, para diversão e exploração das possibilidades de engenharia de prompt com o copilot. Código-fonte do site e todos os quizzes foram gerados a partir de prompts no Microsoft Copilot e no GitHub Copilot.

- [Roteiro para criação de quiz](prompts.md)

- [Acesse aqui os quizzes!](https://lucianowxc.github.io/quizzes/)

## Organização do código

- `index.html` e `decision-tree.html` ficam na raiz para preservar os endereços do site; JavaScript e CSS ficam em `src/`.
- `src/quiz-core.js` reúne a validação dos quizzes enviados por arquivo e o cálculo de pontuação usado pelas interfaces.
- `src/quiz-app.js` inicializa a interface principal; `src/quiz-list.js`, `src/quiz-game.js`, `src/quiz-result.js`, `src/quiz-settings.js` e `src/quiz-sharing.js` organizam suas funcionalidades.
- `src/decision-tree.js` controla a interface de análise. As duas páginas carregam `src/quiz-core.js` antes dos scripts de interface; a interface principal carrega `src/quiz-app.js` por último.
- Ferramentas de desenvolvimento ficam em `tools/`; testes ficam em `src/tests/`.
- Para executar os testes: `node --test src/tests/test-quiz-*.js`.

## Quizzes por eixos

Além dos quizzes de pontuação, o site aceita quizzes com `"type": "axes"`. Veja o exemplo completo em [`quizzes/quizEstiloAventura.json`](quizzes/quizEstiloAventura.json) e as regras de criação em [`prompts.md`](prompts.md#quizzes-por-eixos).

A interface principal apresenta o perfil e o resultado mais próximo. A página de estatísticas e a verificação de cobertura do validador ainda não oferecem suporte a esse formato.

Feito por: Luciano Cejnog
Dezembro/2024
