### Roteiro para criação dos prompts que eu fiz para gerar um quiz do tema de sua preferência

# Passo 1: Contexto

O primeiro prompt deve especificar a tarefa e passar o contexto com os dados necessários para o quiz.

Texto:

Gostaria que você olhasse o conteúdo desse roteiro de instruções que vou te mandar:

```prompt
Vou dar uma sequência de instruções para você me ajudar a construir um quiz de personalidade. A primeira etapa está nesse prompt e darei mais instruções no próximo.

Roteiro para Criação de Quiz de Personalidade
Etapa 1: Análise do Template
Analise o template a seguir:


{
  "title": "Título do Quiz",
  "subtitle": "Subtítulo do Quiz",
  "questions": [
    {
      "question": "Pergunta 1",
      "answers": [
        { "text": "Resposta 1", "points": { "resultado1": 1, "resultado2": 0.5, "resultado3": 0.2, "resultado4": 0.8, "resultado5": 0.3, "resultado6": 0.7, "resultado7": 0.4, "resultado8": 0.6 } },
        { "text": "Resposta 2", "points": { "resultado1": 0.5, "resultado2": 1, "resultado3": 0.8, "resultado4": 0.2, "resultado5": 0.6, "resultado6": 0.4, "resultado7": 0.7, "resultado8": 0.3 } },
        { "text": "Resposta 3", "points": { "resultado1": 0.2, "resultado2": 0.8, "resultado3": 1, "resultado4": 0.5, "resultado5": 0.4, "resultado6": 0.6, "resultado7": 0.3, "resultado8": 0.7 } },
        { "text": "Resposta 4", "points": { "resultado1": 0.8, "resultado2": 0.2, "resultado3": 0.5, "resultado4": 1, "resultado5": 0.7, "resultado6": 0.3, "resultado7": 0.6, "resultado8": 0.4 } }
      ]
    },
    // Adicione mais perguntas conforme necessário
  ],
  "descriptions": {
    "resultado1": {
      "title": "Nome do Resultado 1",
      "emoji": "🔴",
      "subtitle": "Subtítulo do Resultado 1",
      "text": "Descrição do Resultado 1"
    },
    // Adicione mais resultados conforme necessário
  }
}
Etapa 2: Instrução de Definições
Dado um tema de quiz e algumas definições sobre tamanho do quiz (número de perguntas, número médio de alternativas, resultados diferentes), complexidade, aleatoriedade e "nível de atrevimento" (permitindo respostas que tirem sarro dos participantes), você gerará um quiz exatamente no template do primeiro.

Etapa 3: Fornecimento de Definições
Tema do Quiz: [Tema do Quiz]

Tamanho do Quiz:

Número de perguntas: [Número]
Número médio de alternativas por pergunta: [Número]
Número de Resultados Diferentes: [Número]
Complexidade: [Nível de Complexidade] (Simples, Médio, Complexo)

Aleatoriedade: [Sim/Não]

Nível de Atrevimento: [Nível de Atrevimento] (Baixo, Médio, Alto)

Temas Visuais: [Sim/Não]

Desafios: [Sim/Não]

Etapa 4: Criação de Resultados
Crie as descrições dos resultados com base no tema. Inclua título, emoji, subtítulo e descrição para cada resultado.
Valide o resultado e gere um arquivo JSON no template passado acima com o conteúdo parcial.

Etapa 5: Criação de Perguntas e Respostas
Crie as perguntas e respostas. Inclua referências e mantenha um estilo divertido e criativo.
Valide o resultado e gere as alterações necessárias no arquivo JSON (perguntas e respostas) no template passado acima com o conteúdo parcial.
Na geração do JSON com as perguntas, se atente ao número máximo de caracteres que cabe em cada resposta e envie as perguntas de três em três.
Nem todas as respostas precisam ter pontuação em todas as perguntas, faça de um jeito que fique bem divertido e diversificado.

Etapa 6: Verificação de Cobertura dos Resultados
Verifique se todos os personagens/resultados listados são alcançáveis com as respostas dadas. Mostre uma sequência de respostas que gera cada resultado.

Etapa 7: Criação da Entrada do Quiz
Crie a entrada para o quiz com base na estrutura fornecida:


{
  "name": "Qual Algoritmo Clássico da Ciência da Computação Você é?",
  "file": "quizzes/quizAlgoritmosClassicos.json",
  "description": "Descubra qual algoritmo clássico da Ciência da Computação mais se parece com você!"
}

Sugestões Adicionais
Validação de Pontos:
Certifique-se de que os pontos somem a 1 ou menos para cada resposta, garantindo que a pontuação esteja normalizada.
Consistência de Estilo:
Mantenha um tom de voz consistente ao longo do quiz, seja ele divertido, sério ou misto.
Referências Culturais:
Inclua referências culturais relevantes para tornar o quiz mais interessante.
Teste do Quiz:
Realize testes internos para garantir que todas as respostas e resultados estejam funcionando corretamente.
Documentação:
Documente todas as decisões tomadas durante a criação do quiz para facilitar a revisão e futuras modificações.
Exemplo de Uso
Definições
Tema do Quiz: Qual Personagem de Star Wars Você é?

Tamanho do Quiz:

Número de perguntas: 10
Número médio de alternativas por pergunta: 4
Número de Resultados Diferentes: 10
Complexidade: Médio

Aleatoriedade: Sim

Nível de Atrevimento: Médio

Temas Visuais: Sim

Desafios: Não

Resultados

{
  "descriptions": {
    "han_solo": {
      "title": "Han Solo",
      "emoji": "🚀",
      "subtitle": "Smuggler e Pistoleiro",
      "text": "Você é Han Solo! Um verdadeiro pistoleiro e habilidoso smuggler. Sempre pronto para uma aventura."
    },
    "leia_organa": {
      "title": "Leia Organa",
      "emoji": "👑",
      "subtitle": "Princesa Rebelde",
      "text": "Você é Leia Organa! Uma líder corajosa e inteligente, sempre lutando pelo que é certo."
    },
    // Adicione mais resultados conforme necessário
  }
}
Perguntas e Respostas

{
  "questions": [
    {
      "question": "Qual é a sua habilidade mais valiosa?",
      "answers": [
        { "text": "Pilotar uma nave espacial", "points": { "han_solo": 1, "luke_skywalker": 0.8 } },
        { "text": "Usar a Força", "points": { "luke_skywalker": 1, "yoda": 0.8 } },
        { "text": "Negociação e persuasão", "points": { "leia_organa": 1, "chewbacca": 0.6 } },
        { "text": "Consertar qualquer coisa", "points": { "c3po": 1, "r2d2": 0.8 } }
      ]
    },
    // Adicione mais perguntas conforme necessário
  ]
}
Verificação de Cobertura
Mostrar sequências de respostas que geram cada resultado:

Han Solo: Respostas 1, 3, 5, 7, 9
Leia Organa: Respostas 2, 4, 6, 8, 10
Listagem Completa e Revisão
Listar todos os prompts e resumos usados para criar o quiz.

Entrada do Quiz

{
  "name": "Qual Personagem de Star Wars Você é?",
  "file": "quizzes/quizStarWars.json",
  "description": "Descubra qual personagem de Star Wars mais se parece com você!"
}
```

# Passo 2: **Prompt com dados para o quiz**:

Para criar um novo quiz, siga os passos abaixo com os parâmetros desejados:

```prompt
Vamos seguir os passos para criar o quiz com os seguintes parâmetros:
Tema do quiz: Quem é você na festa da firma?
Tamanho do quiz: 10 perguntas, 4 alternativas, 8 resultados diferentes que são arquétipos do mercado de trabalho
Complexidade: média
Aleatoriedade: pode fazer perguntas muito abertas e existencialistas
Nível de atrevimento: altíssimo, pode fazer cutucadas pontuais nas alternativas
Temas visuais: Sim
```

Exemplo de outro quiz:

```prompt
Vamos seguir os passos para criar o quiz com os seguintes parâmetros:
Tema do quiz: Qual personagem de série você seria?
Tamanho do quiz: 12 perguntas, 4 alternativas, 6 resultados diferentes que são personagens de séries populares
Complexidade: alta
Aleatoriedade: não
Nível de atrevimento: médio, pode fazer algumas piadas leves
Temas visuais: Não
```

# Passo 3: **Execução do roteiro**:

O Copilot irá fazer a execução do roteiro passo-a-passo. Talvez exista uma limitação no tamanho de resposta, foi o passo que precisei repetir mais vezes para dar certo.

Para incluir o quiz na página web é possível testar se o arquivo json é válido usando a própria interface da página e após isso, basta um commit no repositório alterando o arquivo ```quizList.json``` com a entrada gerada pelo copilot e criando o arquivo json com o teste gerado pelo copilot na pasta ```quizzes```, validando o nome do arquivo gerado com a entrada na lista.

Aqui está o **Guia Oficial de Melhores Práticas para Criação de Quizzes**, incorporando todos os aprendizados deste projeto em um formato replicável:

---

### **📜 Roteiro Padrão para Criação de Quizzes (Versão 2.0)**
**Princípios Fundamentais:**  
1. **Diversão > Óbvio**  
2. **Surpresa Controlada**  
3. **Personalização Temática**  

---

### **🔧 Seção 1: Estrutura do JSON (Template Atualizado)**
```json
{
  "title": "Título Criativo",
  "subtitle": "Subtítulo Engajador",
  "questions": [
    {
      "question": "Texto da pergunta",
      "answers": [
        {
          "text": "🎲  Resposta 1",
          "points": {
            "resultado1": 0.7, // Pontos fracionados
            "resultado3": 0.3   // Múltiplas associações
          }
        }
      ]
    }
  ],
  "descriptions": {
    "resultado1": {
      "title": "Nome + Símbolo",
      "subtitle": "titulo chamativo resumido"
      "emoji": "🔮", // Emoji temático
      "text": "Descrição personalizada"
    }
  }
}
```

---

### **🎨 Seção 2: Diretrizes de Design**  

**1. Emojis das Respostas:**  
- **Diversificar categorias**: Usar 30% natureza (🌊), 30% objetos (🎪), 20% ações (🤹), 20% abstratos (🌀)  
- **Evitar literalismos**: Não usar 🔥 para "paixão" ou 💡 para "ideias" (prefira 🎯 ou 🌌)  
- **Quebrar padrões**: Mesmo elemento pode ter emojis diferentes em perguntas distintas  

**2. Pontuação:**  
- **Máximo 0.9** por resposta para evitar determinismo  
- **25% das respostas** devem ter pontos para múltiplos resultados  
- **Distribuição não linear**: Respostas aparentemente similares podem levar a resultados diferentes  

**3. Arquétipos:**  
- Organizar resultados em **ordem progressiva** (ex: elementos 1-7)  
- Atribuir características:  
  - Posições iniciais: **fundamentos**  
  - Posições intermediárias: **transição**  
  - Posições finais: **transformação**  

---

### **💡 Seção 3: Técnicas Avançadas**  

**1. Camuflagem de Padrões:**  
- Associar o mesmo emoji a resultados distintos em perguntas diferentes  
- Usar **pontos decimais variados** (0.3, 0.7, 0.5) em vez de inteiros  

**2. Perguntas Engajadoras:**  
- 40% situações cotidianas ("Num dia livre...")  
- 30% preferências pessoais ("Seu presente ideal...")  
- 20% existenciais ("Qual frase te define?")  
- 10% aleatoriedade controlada ("Se você fosse um animal...")  

**3. Resultados Memoráveis:**  
- Incluir **emoji único** por resultado  
- Subtítulo com **posição na sequência**  
- Descrição com:  
  - 1ª frase: **metáfora impactante**  
  - 2ª frase: **aplicação prática**  

---

### **📌 Exemplo Aplicado**  
**Tema:** "Qual Instrumento Musical Você Seria?"  

```json
{
  "question": "Como você reage a imprevistos?",
  "answers": [
    {
      "text": "🤸  Improviso soluções criativas",
      "points": {"violino": 0.7, "bateria": 0.3}
    },
    {
      "text": "🌊  Mantenho o ritmo natural",
      "points": {"violão": 0.9}
    }
  ]
}
```

---

### **✅ Checklist de Validação**  
1. [ ] Todos os resultados são alcançáveis  
2. [ ] Nenhum emoji se repete na mesma pergunta  
3. [ ] Pontuação máxima por resposta ≤ 0.9  
4. [ ] 20-30% das respostas associadas a múltiplos resultados  
5. [ ] Subtítulos indicam posição na sequência  

---

### **📂 Modelo de Entrada para quizList.json**  
```json
{
  "name": "Tema do Quiz",
  "file": "quizzes/nomeDoArquivo.json",
  "description": "Frasede chamada que menciona a diversidade de resultados!"
}
```

---

### **🌳 FASE 2: Quizzes com Branching Condicional**

#### O que é?
Quizzes onde a próxima pergunta depende da resposta anterior. Exemplo: escolher "praia" leva a perguntas sobre praia; escolher "montanha" leva a perguntas sobre montanha.

#### Schema Estendido
Cada pergunta pode ter `"id"` e cada resposta pode ter `"nextQuestion"`:

```json
{
  "title": "Qual é Seu Destino Ideal?",
  "questions": [
    {
      "id": "q1",
      "question": "O que você procura?",
      "answers": [
        {
          "text": "Natureza 🏔️",
          "points": { "natureza": 1, "cultura": 0 },
          "nextQuestion": "q2a"
        },
        {
          "text": "Cultura 🏛️",
          "points": { "natureza": 0, "cultura": 1 },
          "nextQuestion": "q2b"
        }
      ]
    },
    {
      "id": "q2a",
      "question": "Qual tipo de aventura?",
      "answers": [{"text": "Montanhismo", "points": { "natureza": 2 }}]
    },
    {
      "id": "q2b",
      "question": "Qual período histórico?",
      "answers": [{"text": "Antiguidade", "points": { "cultura": 2 }}]
    }
  ],
  "descriptions": { ... }
}
```

#### Regras Importantes
1. **IDs Únicos**: Cada pergunta deve ter um `"id"` único (ex: `q1`, `q2a`, `q2b`, etc.)
2. **Compatibilidade**: Quizzes sem IDs funcionam linearmente (sem branching)
3. **Scoring**: Todos os pontos são somados, independentemente do caminho
4. **nextQuestion Opcional**: Se ausente, passa para próxima pergunta

#### Análise de Combinações
- Analisa os caminhos finais reais, inclusive ramificações, até o limite documentado no README.

## Quizzes por eixos

O formato por eixos é uma alternativa ao modelo de pontuação descrito acima. Consulte [`quizzes/quizEstiloAventura.json`](quizzes/quizEstiloAventura.json) para um exemplo completo.

1. Defina `"type": "axes"` e os eixos em `axes`. Cada eixo tem um identificador e os rótulos `negative` e `positive`.
   Opcionalmente, inclua `descriptions` com três frases não vazias para interpretar o perfil da pessoa:
   ```json
   "energia": {
     "negative": "Calmo",
     "positive": "Intenso",
     "descriptions": {
       "negative": "Você prefere atividades tranquilas.",
       "neutral": "Você equilibra tranquilidade e intensidade.",
       "positive": "Você gosta de atividades intensas."
     }
   }
   ```
   A faixa `negative` é usada abaixo de −1/3, `positive` acima de 1/3 e `neutral` nos demais valores, incluindo os limites. Eixos sem esse campo continuam funcionando; se presente, ele deve conter as três frases.
2. Em cada resposta, `axes` é um objeto opcional com contribuições entre -1 e 1. Uma resposta pode contribuir para vários eixos; omitir um eixo não conta como resposta para ele, enquanto zero é uma contribuição neutra.
3. Em cada resultado de `descriptions`, defina `position` com um valor entre -1 e 1 para **todos** os eixos, além de `title`, `emoji`, `subtitle` e `text`.
4. Cada caminho possível deve contribuir pelo menos uma vez para cada eixo. Perguntas podem usar `id` e `nextQuestion`; IDs devem ser únicos, referências devem existir e ciclos não são permitidos.
5. O perfil é a média das contribuições de cada eixo. O resultado é o ponto com menor distância euclidiana ao perfil; em empate, vale a ordem de enumeração das chaves em `descriptions`. Os eixos têm o mesmo peso.
6. Valide o arquivo com `node tools/validate-quiz.js quizzes/nomeDoQuiz.json` e, para verificar se todos os resultados vencem em algum caminho, acrescente `--check-coverage`. A página de estatísticas também oferece análise e rebalanceamento para esse formato; no perfil parcial, eixos sem resposta são considerados zero. Consulte os limites e a interpretação dos resultados no README.

Quizzes existentes sem `type` continuam usando `points` e o cálculo de pontuação anterior.

---

### **🌳 FASE 2: Quizzes com Branching Condicional**

#### O que é?
Quizzes onde a próxima pergunta depende da resposta anterior. Exemplo: escolher "praia" leva a perguntas sobre praia; escolher "montanha" leva a perguntas sobre montanha.

#### Schema Estendido
Cada pergunta pode ter `"id"` e cada resposta pode ter `"nextQuestion"`:

```json
{
  "title": "Qual é Seu Destino Ideal?",
  "questions": [
    {
      "id": "q1",
      "question": "O que você procura?",
      "answers": [
        {
          "text": "Natureza 🏔️",
          "points": { "natureza": 1, "cultura": 0 },
          "nextQuestion": "q2a"
        },
        {
          "text": "Cultura 🏛️",
          "points": { "natureza": 0, "cultura": 1 },
          "nextQuestion": "q2b"
        }
      ]
    },
    {
      "id": "q2a",
      "question": "Qual tipo de aventura?",
      "answers": [{"text": "Montanhismo", "points": { "natureza": 2 }}]
    },
    {
      "id": "q2b",
      "question": "Qual período histórico?",
      "answers": [{"text": "Antiguidade", "points": { "cultura": 2 }}]
    }
  ],
  "descriptions": { ... }
}
```

#### Regras Importantes
1. **IDs Únicos**: Cada pergunta deve ter um `"id"` único (ex: `q1`, `q2a`, `q2b`, etc.)
2. **Compatibilidade**: Quizzes sem IDs funcionam linearmente (sem branching)
3. **Scoring**: Todos os pontos são somados, independentemente do caminho
4. **nextQuestion Opcional**: Se ausente, passa para próxima pergunta

#### Análise de Combinações
- Analisa os caminhos finais reais, inclusive ramificações, até o limite documentado no README.
