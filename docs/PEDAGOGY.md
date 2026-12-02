# Pedagogia: o que o Zìjiān faz e por quê

Zìjiān **não foi avaliado empiricamente**. Este documento liga cada mecanismo à pesquisa que o motiva e diz o que é suposição.

## Referências e como cada uma foi traduzida em mecanismo

| Achado | Referência | Mecanismo no app | Limites |
|---|---|---|---|
| Recuperar da memória fortalece a retenção mais do que reestudar | Roediger & Karpicke (2006), *Psychological Science* 17(3) | Toda atividade de escrita é recuperação: o caractere fica oculto até “Revelar”; a resposta é escrita no papel antes | Autoavaliação depende da honestidade de quem estuda |
| Prática espaçada supera prática concentrada | Cepeda et al. (2006), *Psychological Bulletin* 132(3) | Agendamento SM-2 adaptado (`src/pedagogy/srs.ts`); “consolidado”/“dominado” exigem acertos em **dias distintos** | Parâmetros (ease, multiplicadores) são heurísticos, não ajustados com dados |
| Intercalar itens parecidos ajuda a discriminar | Kornell & Bjork (2008), *Psychological Science* 19(6) | Famílias fonéticas e grupos de semelhantes são estudados juntos; sessões alternam modos | Intercalação excessiva pode atrapalhar iniciantes; aqui o público é avançado |
| Escrever à mão sustenta a leitura e a representação ortográfica em chinês | Tan et al. (2005), *PNAS* 102(24); Guan et al. (2011), *Journal of Educational Psychology* 103(3) | Fluxo central em papel; o app nunca substitui a escrita por toque/desenho | — |
| “提笔忘字”: a dificuldade de recuperar a forma escrita varia com propriedades do caractere e da pessoa | Huang et al. (2021), “On the tip of the pen…”, *Quarterly Journal of Experimental Psychology* | Erros classificados por tipo (componente, traço, posição…), não só certo/errado; revisão prioriza componentes esquecidos | A taxonomia é do app, não validada |
| Consciência de radicais/componentes ajuda aprendizes de chinês como L2 | Shen & Ke (2007), *Modern Language Journal* 91(1) | Decomposição colorida (semântico/fonético), laboratório de componentes, reconstrução por componentes | A decomposição do Make Me a Hanzi é pedagógica, nem sempre histórica |
| Componentes fonéticos são pistas parciais da pronúncia moderna | (consenso descritivo; ver p. ex. DeFrancis, *The Chinese Language: Fact and Fantasy*, 1984) | Cada membro de família indica: mesma leitura / só o tom / rima / divergente | Calculado com as leituras atuais, não com a fonologia histórica |

## Decisões de desenho

- **Reconhecer ≠ escrever.** O diagnóstico agenda, mas não conta como domínio. No vocabulário, seis competências são independentes (ler, ouvir, sentido, uso, recuperar, escrever). A evidência só se propaga onde se justifica: recuperar ativamente implica reconhecer, mas não implica escrever.
- **Com pista ≠ sem pista.** Pistas usadas ficam registradas; recuperação assistida rende intervalos menores e não alcança o estado “uso sozinha”.
- **Erro lexical ≠ erro de escrita.** Escolher a palavra errada é registrado separado de escrever mal um caractere. Em 环境, cada caractere recebe sua própria evidência de escrita.
- **Sobreposição de uso é registrada, não negada.** No 词语辨析, quem estuda pode marcar outras palavras como “também aceitável”.
- **Nada de porcentagens inventadas.** Estados são qualitativos. Frequências são do dicionário do jieba e rotuladas como aproximadas.

## O que ainda não está implementado ou validado

Calibração do agendador com dados reais, avaliação de transferência para redação livre e análise automática de fotos (não há reconhecimento de escrita; a classificação é sempre de quem estuda).
