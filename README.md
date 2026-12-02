# 笔忆 Bǐyì

Plataforma de treino de **escrita manual de memória** e de vocabulário chinês. Inclui currículos lado a lado (HSK 2.0 de 2012; HSK 3.0 em duas versões: o padrão oficial de 2021 com a lista de escrita obrigatória, e as listas de vocabulário do exame), um modo sem restrição, uma camada de conhecimento pessoal (我的词库, 快速添加, 疑问本, 词语辨析, 语法, 例句库) e um arquivo fotográfico da sua escrita.

Documentação: [auditoria](docs/AUDIT.md) · [plano e status](docs/ROADMAP.md) · [fontes e licenças](DATA_SOURCES.md) · [pedagogia](docs/PEDAGOGY.md) · [privacidade](docs/PRIVACY.md) · [relatório de dados](reports/data-validation.json)

O site não é um aplicativo de caligrafia digital: ele apresenta o estímulo (significado, pinyin, áudio, palavra ou frase com lacuna), você escreve **no papel**, revela a resposta, compara, classifica o próprio erro e o sistema agenda a próxima revisão.

## Executar

Requisitos: Node.js 18+ (testado com Node 22).

```bash
npm install
```

```bash
npm run dev
```

Abra o endereço exibido (normalmente http://localhost:5173).

Versão de produção (site estático, funciona em qualquer servidor de arquivos ou abrindo `dist/` num servidor local):

```bash
npm run build
```

```bash
npm run preview
```

Os dados linguísticos já gerados estão em `public/data` e `public/strokes`. Para regenerá-los a partir das fontes (depois de extrair as listas MandarinBean com `scripts/ingest/extract_mandarinbean.py`, se forem atualizadas):

```bash
npm run build:data
```

```bash
npm run validate
```

Testes da lógica pedagógica (repetição espaçada, estágios de domínio):

```bash
npm test
```

## Publicação (GitHub Pages)

O workflow `.github/workflows/pages.yml` testa, gera e publica o site a cada push em `main`. Configuração única: **Settings → Pages → Source: GitHub Actions**. O site é estático: o progresso fica no navegador de cada aparelho (use backup/ZIP para levar de um para outro) e os dicionários restritos nunca entram no build — importe-os no navegador.

## Dicionário português–chinês privado (opcional)

O dicionário Whitlam & Davies tem direitos reservados e **não** faz parte do repositório nem do site. Para usá-lo no seu computador:

```bash
pip install pdfplumber
```

```bash
python3 -I scripts/ingest/extract_ptdict.py caminho/do/dicionario.pdf restricted/
```

Para o Oxford (cópia pessoal): `python3 -I scripts/ingest/extract_oxford.py oxford.pdf public/data/words.json restricted/`.

Depois, em **词典 → Português → chinês → Importar pacote**, escolha `restricted/ptdict-whitlam-davies.json`. O pacote fica só no IndexedDB daquele navegador. A extração é retomável (checkpoints por página em `restricted/work/`) e correções pontuais vão em `restricted/ptdict-corrections.json`.

## O que há na aplicação

| Seção | Função |
|---|---|
| 课程对比 | Modo de currículo (HSK 2.0, HSK 3.0 de 2021, MB, combinado, sem restrição), comparação de vocabulário e caracteres, transição 2.0 → 3.0, relatório de validação |
| 词典 | Dicionário unificado (12 345 entradas): chinês com contém/prefixo/sufixo/exato, pinyin com ou sem tons, inglês; português → chinês com o pacote privado |
| 今日学习 | Revisões do dia + caracteres novos (agrupados por família fonética), sessão retomável, atalhos para erros e confusões |
| 写字诊断 | Diagnóstico de escrita por nível, em lotes, com 6 níveis de autoavaliação; o caractere fica oculto até ser revelado |
| 汉字库 | 3151 caracteres (HSK 2.0 ∪ HSK 3.0); 1685 no HSK 2.0 1–5. Busca por caractere, pinyin (`qing`, `qīng`, `qing1`), significado PT/EN, palavra, radical, componente, família e nível |
| 声旁家族 | 629 famílias fonéticas: comparação colorida (semântico/fonético), estudo individual, diferenciação, ditado, reconstrução, revisão de confundidos; cada membro indica se a pronúncia coincide, muda o tom, mantém a rima ou divergiu |
| 部首与部件 | Radicais, componentes (diretos e aninhados), funções (radical × componente gráfico × semântico × fonético), estruturas gráficas |
| 易混字 | 60 grupos curados + grupos automáticos + suas confusões registradas; comparação lado a lado com destaque do que difere, identificação, escrita e uso em palavras |
| 听写 | Ditado em lote numerado (velocidade, repetição, avanço automático, conferência por caractere) e ditado item a item com classificação de erros |
| 默写实验室 | 24 textos originais (HSK 3–5) com 11 modalidades, da leitura ao 默写 integral e à produção própria; lacunas ajustáveis; importação de textos próprios |
| 错字本 | Erros agrupados por caractere, radical, componente, família, tipo, frequência, nível e data; padrões (estrutura × erro de componente, radicais trocados, pares confundidos) |
| 学习统计 | Estatísticas calculadas somente a partir das sessões registradas |
| 打印练习 | 米字格/田字格, folhas de recuperação, ditado numerado, pinyin, famílias, textos com lacunas, reprodução integral, gabarito em página separada |
| 设置 | Metas, níveis, intensidade, famílias prioritárias, voz e velocidade, idioma (PT/EN), tema claro/escuro, backup, importação de listas |

### Exercícios (executor de sessões)

Recuperação por significado, por pinyin (com aviso de homófonos), ditado, completar palavra, completar frase, reconstrução por componentes, memorização visual com intervalo crescente entre exposição e escrita, frase completa de memória e revisão de erros. Antes de revelar, o caractere-alvo nunca aparece no enunciado (as glosas têm os caracteres chineses removidos).

Depois de revelar, você marca um ou mais dos 13 tipos de erro, pode registrar o que escreveu no lugar, com que caractere confundiu e uma observação, e marcar outros caracteres da mesma resposta que errou. Um erro grave reaparece na mesma sessão.

### Repetição espaçada

`src/pedagogy/srs.ts` — família SM-2 adaptada à escrita:

- a nota vem do tipo de erro (esquecer ou trocar componentes = lapso; erro de um traço ou de posição = reduz o intervalo pela metade, sem zerar);
- exercícios com pista (completar palavra, exposição visual) aumentam menos o intervalo e não contam como recuperação livre; frases e textos aumentam um pouco mais;
- lapsos acumulados e confusões recentes reduzem o crescimento (dificuldade individual);
- revisões atrasadas, mas corretas, usam o tempo realmente decorrido;
- **reconhecimento ≠ escrita**: o diagnóstico só agenda; “consolidado” exige acerto sem pista em 3 dias distintos, e “dominado na escrita” exige 5 dias distintos, intervalo ≥ 21 dias e pelo menos um acerto em frase ou texto.

## Arquitetura

```
data-src/          fontes brutas (listas HSK 2012, Make Me a Hanzi, CC-CEDICT)
content/           conteúdo autoral (textos, frases, glosas PT, notas de radicais e confusões)
scripts/           build-data.mjs (gera public/data e public/strokes), validate.mjs, fetch-sources.sh
public/data/       JSON estruturado: chars, words, families, components, similar, sentences, texts, cedict-lite
public/strokes/    traçados por caractere (ordem dos traços)
src/data/          camada de dados linguísticos (carregamento, índices, busca, segmentação)
src/pedagogy/      lógica pedagógica (SRS, taxonomia de erros, montagem de sessões)
src/progress/      modelo e persistência do progresso (IndexedDB), contexto React
src/audio/         áudio em mandarim (Web Speech API, local)
src/views/         telas
tests/             testes da lógica pedagógica
```

Tudo roda localmente no navegador, sem servidor e sem APIs pagas. O progresso fica no IndexedDB do navegador; use **设置 → Exportar backup** para guardar ou transferir.

## Áudio

O áudio usa as vozes de síntese do próprio sistema (Web Speech API). Se nenhuma voz chinesa aparecer, instale a voz “Chinês (China)/zh-CN” nas configurações de idioma do sistema (Windows, macOS, Android, iOS) ou use o Chrome/Edge. Sem voz, os ditados mostram um aviso e as demais atividades funcionam normalmente.

## Limitações conhecidas

- **Explicações em chinês (中文释义)** não estão incluídas: não encontrei uma fonte com licença livre; o app mostra definições do CC-CEDICT (inglês) e glosas em português.
- As **glosas em português** foram redigidas a partir das definições em inglês e do uso nas palavras HSK; podem precisar de revisão pontual.
- **Frases contextualizadas**: 700 frases autorais cobrem 700 palavras-alvo; para os demais caracteres, a ficha mostra as frases e textos em que aparecem, e os exercícios usam a palavra com glosa como contexto.
- A **decomposição e a função dos componentes** vêm do Make Me a Hanzi; quando os dados não identificam um componente (`?`) ou a função, o app não preenche a lacuna. Exemplo: o 静 contém 青, mas os dados (e o 说文) registram 争 como fonético; por isso aparece como “contém graficamente” na família 青.
- O pinyin de **textos importados** é automático (segmentação por dicionário) e pode errar em caracteres polifônicos.
- A lista de referência é o **HSK 2.0 (2012)** de seis níveis, conforme pedido; o HSK 3.0 não foi usado.
