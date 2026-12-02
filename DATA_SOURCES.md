# Fontes e licenças dos dados

| Dado | Fonte | Licença | Arquivo |
|---|---|---|---|
| HSK 3.0 — padrão oficial GF0025-2021: vocabulário (11 092 linhas, níveis 1–6 e faixa 7–9), 汉字表 (3000), 手写字表 (1200) | PDF oficial do MOE, OCR pela Pleco, publicado em github.com/elkmovie/hsk30 (“OCR'ed but not extensively proofread”) | MIT | `data-src/curricula/hsk30-2021-*.txt` |
| HSK 3.0 — listas de vocabulário do exame (300/200/500/1000/1600/1800/5600 palavras, com classe gramatical) | PDFs MandarinBean enviados pela usuária | listas de vocabulário; as traduções inglesas da MandarinBean **não** são guardadas | `data-src/curricula/mb-new.json` (gerado por `scripts/ingest/extract_mandarinbean.py`) |
| Dicionário Whitlam & Davies, *Dicionário Prático Chinês-Português/Português-Chinês* (Elsevier, ISBN 978-85-352-4315-4) | PDF enviado pelo usuário | © Elsevier, todos os direitos reservados | **restrito**: `scripts/ingest/extract_ptdict.py` gera `restricted/ptdict-whitlam-davies.json` (fora do git); o app só o lê após importação manual no navegador |
| Frequência aproximada de palavras e rede caractere → palavras | `dict.txt.big` do jieba (github.com/fxsjy/jieba) | MIT | `data-src/jieba-dict.txt.big` → `fq` em words/chars, `public/data/productivity.json` (só formas simplificadas, não nomes próprios, atestadas no CC-CEDICT) |
| The Oxford Chinese Dictionary (parte chinês–inglês) | cópia digitalizada pessoal da usuária (OCR ABBYY) | © Oxford University Press | **restrito**: `scripts/ingest/extract_oxford.py` → `restricted/oxford-zh-en.json`; só verbetes cujo título bate com o léxico; texto OCR não verificado |
| Vocabulário HSK 1–6 (2012, sistema de seis níveis): palavra simplificada, tradicional, pinyin, definição | Listas oficiais Hanban/CLEC 2012, na versão “HSK Official With Definitions 2012” publicada por hskhsk.com (github.com/glxxyz/hskhsk.com) | As listas são material oficial de referência; as definições em inglês derivam do CC-CEDICT (CC BY-SA) | `data-src/hsk2012_L1..6.txt` |
| Decomposição (IDS), radical, etimologia (semântico/fonético), pinyin, definição curta do caractere, mapeamento traço→componente | Make Me a Hanzi (github.com/skishore/makemeahanzi) | Arphic Public License (dados gráficos) / LGPL (dicionário) | `data-src/dictionary.txt` |
| Traçados e ordem dos traços | hanzi-writer-data 2.x (derivado do Make Me a Hanzi) | Arphic Public License (`node_modules/hanzi-writer-data/ARPHICPL.TXT`) | `public/strokes/*.json` |
| Leituras alternativas, formas tradicionais, definições em inglês, pinyin de palavras para textos importados | CC-CEDICT (cópia em github.com/cschiller/zhongwen) | CC BY-SA 4.0 | `data-src/cedict_ts.u8` → `public/data/cedict-lite.json` |
| Animação da ordem dos traços | Hanzi Writer (biblioteca) | MIT | `node_modules/hanzi-writer` |
| Glosas em português (2663 caracteres) | Redigidas para este projeto a partir das definições acima e do uso nas palavras HSK | parte do projeto | `content/pt/*.json` |
| 24 textos originais (HSK 3–5) com pinyin e tradução | Redigidos para este projeto | parte do projeto | `content/texts.json` |
| 700 frases com palavra-alvo, pinyin e tradução | Redigidas para este projeto | parte do projeto | `content/sentences-a.json`, `content/sentences-b.json` |
| Notas sobre radicais (nome tradicional e campo semântico) | Redigidas para este projeto | parte do projeto | `content/radicals.json` |
| Grupos de caracteres semelhantes e explicações das diferenças | Redigidos para este projeto | parte do projeto | `content/confusables.json` |

## Regras do léxico unificado

- **Linha de origem → entrada lexical → forma escrita** são contadas separadamente (`reports/data-validation.json`).
- Entrada lexical = forma + leitura normalizada (NFC, minúsculas, sem espaços/hífens, breve → caron). Diferenças apenas de notação (tom neutro escrito ou não, sandhi de 一/不) são fundidas; homógrafos com leituras distintas (好 hǎo/hào) ficam separados. Linhas com a mesma forma e leitura mas anotação diferente (白（形）/白（副）) viram uma entrada com a anotação preservada em `note`.
- IDs estáveis: `forma|pinyin-normalizado` para palavras; o próprio caractere Unicode para caracteres.
- Proveniência por campo em `flags`: `py:cedict` (pinyin do CC-CEDICT porque a lista de 2021 não traz pinyin), `py:composed` (composto das leituras de caracteres de leitura única), `py:missing`, `en:cedict`, `en:cedict-approx`.
- Caracteres guardam a pertença por currículo separadamente: `w` (derivado do vocabulário), `c` (汉字表 oficial), `h` (手写字表: 3 = elementar, 6 = intermediário, 7 = avançado). No modo HSK 3.0, o nível exibido é o do 汉字表.

## Como os dados derivados são calculados

- **Caracteres únicos**: todos os caracteres de todas as palavras das seis listas, sem duplicatas, com o **nível mínimo** em que aparecem. Resultado: 1685 caracteres no HSK 1–5 (174 / 173 / 270 / 447 / 621 novos por nível) e 978 adicionais no HSK 6. A associação caractere ↔ palavras ↔ níveis é preservada (`chars.json → w`).
- **Famílias fonéticas**: caracteres cujo campo `etymology.phonetic` do Make Me a Hanzi aponta para o mesmo componente (ou cuja nota diz explicitamente que o componente “provides the pronunciation”). A relação de pronúncia (igual, só o tom, rima, divergente) é calculada comparando as leituras atuais.
- **Estrutura gráfica**: operador IDS de primeiro nível (⿰ esquerda-direita, ⿱ superior-inferior, ⿴ envolvente, ⿵–⿺ semienvolvente, ⿲ ⿳ ⿻ complexas; sem decomposição = independente).
- **Cores dos componentes**: cada traço é atribuído ao componente pelo campo `matches` do Make Me a Hanzi; disponível para 2638 dos 2663 caracteres.
- **Semelhantes automáticos**: pares com a mesma estrutura e os mesmos componentes, exceto um componente trocado por outro visualmente parecido (lista em `content/confusables.json → componentPairs`).
- Nada é inventado para preencher lacunas: quando a fonte não informa decomposição, função ou etimologia, o campo fica vazio.
