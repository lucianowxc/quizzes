# Quizzes

- Geração automatizada de quizzes de personalidade a partir do copilot

- Projeto pessoal, para diversão e exploração das possibilidades de engenharia de prompt com o copilot. Código-fonte do site e todos os quizzes foram gerados a partir de prompts no Microsoft Copilot e no GitHub Copilot.

- [Roteiro para criação de quiz](prompts.md)

- [Acesse aqui os quizzes!](https://lucianowxc.github.io/quizzes/)

Os botões de compartilhamento copiam o título junto com o link. A prévia automática de aplicativos pode continuar exibindo o título genérico do site.

## Organização do código

- `index.html` e `decision-tree.html` ficam na raiz para preservar os endereços do site; JavaScript e CSS ficam em `src/`.
- `src/quiz-core.js` seleciona a classe de quiz por meio de `QuizCore.createQuiz(data)`. `src/quiz-points.js` e `src/quiz-axes.js` implementam `validate()` e `calculate(respostas, indicesOpcionais)`; o resultado contém `type`, um `ranking` ordenado e `scores` para pontos ou `profile` para eixos.
- A navegação, o progresso e o histórico de respostas são compartilhados por ambas as interfaces em `src/quiz-core.js`. `src/quiz-analysis.js` compartilha a análise de caminhos e o rebalanceamento entre a página e as ferramentas Node.
- `src/quiz-loader.js` compartilha o carregamento do catálogo e dos quizzes entre as duas páginas.
- A validação é explícita: chame `validate()` após criar a instância quando necessário. Em quizzes por eixos, `calculate()` exige contribuição para cada eixo; `calculatePartial()` usa zero para eixos sem resposta e informa as contagens em `counts`.
- `src/quiz-app.js` inicializa a interface principal; `src/quiz-list.js`, `src/quiz-game.js`, `src/quiz-result.js`, `src/quiz-settings.js` e `src/quiz-sharing.js` organizam suas funcionalidades.
- `src/quiz-result.js` mantém a apresentação compartilhada e delega detalhes específicos aos apresentadores de cada formato.
- `src/axis-profile.js` compartilha as escalas de eixos acessíveis entre o resultado do quiz e a página de estatísticas.
- `src/decision-tree.js` controla a interface de análise. As duas páginas carregam os arquivos dos formatos antes de `src/quiz-core.js` e dos scripts de interface; a interface principal carrega `src/quiz-app.js` por último.
- Ferramentas de desenvolvimento ficam em `tools/`; testes ficam em `src/tests/`.
- Para executar os testes: `node --test src/tests/test-quiz-*.js`.

## Quizzes por eixos

Além dos quizzes de pontuação, o site aceita quizzes com `"type": "axes"`. Veja o exemplo completo em [`quizzes/quizEstiloAventura.json`](quizzes/quizEstiloAventura.json) e as regras de criação em [`prompts.md`](prompts.md#quizzes-por-eixos).

A interface principal apresenta o perfil e o resultado mais próximo em uma seção recolhível: a barra mostra a posição da pessoa a partir do centro, e o ponto indica a posição do resultado. Cada eixo pode ter frases opcionais para as faixas negativa, central e positiva, conforme documentado em `prompts.md`. Na página de estatísticas, o quiz interativo mostra o perfil parcial, a variação da última resposta e a posição do resultado mais próximo; eixos sem resposta são tratados como zero e ainda não exibem frase.

Quando a exibição de resultados alternativos está ativada, a legenda **Comparar outros resultados** permite escolher vários resultados para mostrar nos eixos. Os números identificam os pontos e, quando estão próximos, eles aparecem em níveis diferentes. Em telas maiores, passe o mouse ou use o foco do teclado para uma prévia. No celular, a legenda fica abaixo dos eixos e oferece um botão para voltar a eles.

## Análise e rebalanceamento

A página de estatísticas analisa quizzes por pontos e por eixos, incluindo ramificações. Ela conta caminhos finais, considerando cada caminho igualmente; as porcentagens **não** são previsões de respostas reais. O cálculo e o desempate são os mesmos da interface principal (em empate, a ordem das chaves de `descriptions`). A análise de combinações é exata até 20.000 caminhos; acima disso, usa a mesma amostra determinística de 2.000 caminhos do rebalanceamento. As porcentagens são estimativas e resultados ausentes da amostra não são necessariamente impossíveis. Ciclos são informados como erro.

Na aba de rebalanceamento, a busca roda em segundo plano, com tempo máximo configurável (30 segundos por padrão), e mostra o progresso das avaliações em relação ao limite; ela pode terminar antes de chegar ao limite. Até 20.000 caminhos finais são analisados exatamente. Para quizzes maiores, a página usa uma amostra determinística de 2.000 caminhos finais, sorteados uniformemente com reposição, inclusive em quizzes com ramificações. As distribuições são estimativas e não comprovam a cobertura completa; um resultado ausente da amostra não é necessariamente impossível. Ao atingir o tempo limite, a página apresenta uma proposta parcial se uma análise completa da amostra e uma melhoria já estiverem disponíveis; caso contrário, informa que não foi possível concluir.

A tabela compara a distribuição antes e depois, e uma proposta pode ser baixada ou copiada para envio por issue, sem alterar o quiz carregado. Propostas por amostragem exigem revisão adicional e podem não refletir a distribuição real. Para enviá-la, copie o JSON, abra **Criar issue para rebalancear** e cole-o no formulário; a revisão é manual e não altera automaticamente o quiz publicado. A ferramenta de linha de comando exige análise exata por padrão, limitada a 20.000 caminhos.

A busca usa uma seed fixa e é limitada a até 3.000 avaliações, com limite menor para quizzes com muitos caminhos. Com tempo limitado, o resultado também pode depender da velocidade do dispositivo. Ela prioriza resultados alcançáveis e depois a proximidade entre as contagens; as contribuições das respostas não variam mais que 0,2 em relação ao valor original. Não inverte o sinal de contribuições existentes nem altera eixos omitidos. Em quizzes por pontos, pode acrescentar uma contribuição a um resultado; combina ajustes por coordenadas com recozimento simulado e preserva a melhor distribuição encontrada. Por eixos, mantém valores entre -1 e 1. É uma heurística: não garante a melhor solução nem que a falta de uma proposta prove impossibilidade. Em análise exata, nenhuma proposta é oferecida se não alcançar todos os resultados; com amostragem, uma melhoria pode ser oferecida mesmo que alguns resultados não apareçam na amostra.

No terminal, `node tools/rebalance-quiz.js quizzes/nome.json` apresenta uma prévia; acrescente `--write` para gravar a proposta no arquivo, preservando a formatação fora dos objetos de contribuições alterados. Para quizzes por eixos, use `--rescale` para ampliar linearmente cada eixo pelo maior valor absoluto encontrado nas respostas e posições, mantendo sinais e relações dentro do intervalo `[-1, 1]`. O rescaling é aplicado depois do rebalanceamento e a cobertura é verificada novamente. Nos quizzes por eixos, o rebalanceamento usa uma busca híbrida determinística: inicializa os resultados em centróides dos perfis possíveis, melhora as posições e contribuições por coordenadas e depois usa recozimento simulado para escapar de mínimos locais. O workflow **Rebalancear quiz** é acionado manualmente pelo GitHub Actions, recebe um caminho `quizzes/nome.json` já versionado, valida o quiz e publica um commit em uma branch `rebalance/...` apenas se houver uma proposta válida. Revise as mudanças antes de integrá-las; o workflow não altera `main` diretamente.

A descrição técnica completa do algoritmo está em [`docs/algoritmo-rebalanceamento.md`](docs/algoritmo-rebalanceamento.md).

## Envio de quiz por issue

Na página **Quero criar meu próprio quiz** (`criar-quiz.html`), copie o roteiro para a IA de sua preferência, cole o JSON gerado e valide sua estrutura básica. Informe o nome do arquivo e a descrição, copie o JSON e abra o formulário do GitHub para colá-lo e enviar a issue. O envio exige uma conta no GitHub e não é automático.

Abra uma issue usando o template **Enviar novo quiz** em `.github/ISSUE_TEMPLATE/novo-quiz.yml`. Informe o nome do arquivo, uma descrição curta e cole o objeto JSON completo.

A Action:

1. importa o JSON da issue;
2. valida o quiz e verifica a cobertura dos resultados;
3. adiciona uma entrada em `quizList.json`;
4. cria uma branch e uma pull request para revisão;
5. comenta o resultado na issue.

A cobertura é exata até 20.000 caminhos finais. Acima desse limite, a Action analisa uma amostra determinística de 2.000 caminhos: resultados não observados são inconclusivos, não necessariamente inalcançáveis, e exigem revisão manual. A issue e a pull request informam o método e a quantidade de resultados não observados; os logs identificam esses resultados. As demais validações continuam obrigatórias. Para usar essa mesma opção na linha de comando, acrescente `--allow-sampling` a `--check-coverage`; sem ela, o limite da análise exata permanece.

Feito por: Luciano Cejnog
Dezembro/2024
