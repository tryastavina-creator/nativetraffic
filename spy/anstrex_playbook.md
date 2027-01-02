# Anstrex Native playbook (v0.1, 2026-11-14)

## Acesso
- native.anstrex.com/listing (login em app.anstrex.com/login, credencial no cofre do bot, id omitido neste repo público).
- Cloudflare bloqueia o navegador da nuvem no login; a sessão atual foi aberta pelo usuário na minha tela. Sessão expira à noite: o chat principal reloga e roda a coleta.

## Entrega
- GitHub: tryastavina-creator/nativetraffic, branch spy-inbox (repo PÚBLICO). Canal do agente lido do branch padrão claude/cool-cori-tak1yt (não há main).

## Nichos (prioridade)
1. hearing: hearing loss, tinnitus, hearing aid, ringing ears | DE Hörverlust, Tinnitus, Hörgerät | FR perte auditive, acouphènes | ES pérdida auditiva, acúfenos | PT perda auditiva, zumbido | DA høretab | SV hörselnedsättning | NO hørselstap
2. neuropathy: neuropathy, nerve pain, tingling feet, numbness | DE Neuropathie, Nervenschmerzen | FR neuropathie | ES neuropatía | PT neuropatia | DA/SV/NO neuropati

## Interface (descoberto na 1a rodada)
- Não há caixa de palavra-chave na página: o botão "Search" da barra abre um diálogo com Basic search e Advanced search.
- Basic search: um termo por vez, com rádio: Creative Text, Translated Text, Landing Page URL, Landing Page Domain, Landing Page Text, Publisher Domain, Publisher Widget ID, Creative URL chains.
- Usar Translated Text com termos em inglês cobre anúncios em todos os idiomas.
- Advanced search: query builder com grupos AND/OR, linhas campo/operador/valor; tem "Save your search" / "Load your saved search". Montar 16 linhas na mão é lento e frágil (dropdown rola sozinho; digitar "Creative Title" seleciona "Creative Subtext").
- Sliders no topo: Days Running (0–562), Ad-Strength, Gravity; campo Date Range (vai só até ontem).
- Cards mostram rede, categoria, tecnologia, bandeira de geo e datas; gravidade e dias rodando não aparecem no card. Drawer do anúncio tem abas Synopsis, Statistics, Creatives, Landing Pages, Publishers, Ad Networks, Devices, Geo e "Open in New Tab".
- Se a busca/filtros sumirem: fechar o drawer e diminuir o zoom.
- Árvore de acessibilidade não expõe o diálogo de busca: clicar por coordenadas.

## Como buscar (atualizado em 2026-11-21)
- Escape e rolar até o topo da listagem antes de cada busca nova.
- Clicar **Reset All** primeiro: isso limpa o chip Search, o Date Range, o sort e os sliders.
- O botão azul **Search** ao lado de Reset All abre o diálogo central **BASIC SEARCH**. O chip vazio «Search ✕» **não** abre esse diálogo.
- No diálogo: rádio **Translated Text**, digitar o termo e Enter.
- O campo Date Range é só leitura: mudar as datas pelas setas do calendário, não digitando no input.
- Slider: clicar o número (elemento `.p-inplace-display`), digitar o valor, Enter. Um máximo acima do máximo atual do slider é ignorado — usar Reset All para alargar a faixa antes de subir o teto.
- Domínio da lander: no painel do criativo, na linha imediatamente abaixo de «Bounce Rate:».

## Regras
- Nunca filtrar por geo; geo é só pista. Gravidade julgada dentro de cada rede.
- Limites de escalando: Taboola/MGID/AdsKeeper ≥300, Outbrain ≥150, Revcontent ≥400.
- Nunca comprar, nunca enviar dados pessoais, nunca inventar números.

## Atualização 2026-11-14 (2a tentativa, funcionou)
- Basic search + Translated Text: o operador OR se comporta como AND (confirmado na coleta de neuropathy e na 2ª passagem de hearing). "tinnitus OR hearing" só trouxe anúncios com as duas palavras. Buscar um termo por vez e deduplicar por ad id.
- Gravidade = ícone de foguete no card; Ad-Strength = ícone de gráfico. Statistics tem só gráficos de impressões/rank; Landing Pages lista domínios.
- Dias rodando por anúncio não aparecem em lugar nenhum; só pelo slider Days Running (os limites do slider acompanham o resultado filtrado). Números do slider são editáveis (clicar, digitar, Enter), aplica sozinho.
- Date Range filtra por ÚLTIMA vez visto. Para "visto pela primeira vez nos últimos N dias": Sort = Date First Seen (desc) e cortar pela data do card.
- Sorts: Most Popular (Recent), Most Popular (Overall), Date First Seen asc/desc, Date Last Seen asc/desc, Shortest/Longest Running.
- Lista virtualizada com scroll infinito; Escape fecha o drawer.
- Nome do arquivo da thumbnail traz o site do publisher, não a lander.
- Visões montadas: A Most Popular (Recent); B Most Popular (Overall) + Date Range 30 dias; C sort first seen desc com corte de 7 dias; D Gravity 100–300; E Gravity 300+; F Gravity 0–60 + first seen desc com corte de 14 dias; G Days Running 30+.

## Análise (2026-11-14, nicho hearing)
- A raiz de pgsrc.com e de lphst.com devolve a mesma página branca com o texto "Hostname.one" e meta robots noindex,nofollow. O HTML é o mesmo (a diferença é só o beacon do Cloudflare): sinal de cloaking/white page quando o acesso não vem do clique do anúncio. Oferta, preço e checkout não foram legíveis nesses dois domínios.
- naturegrove24.com devolve 403 (Cloudflare + nginx) no acesso direto, inclusive em /en e /sk. A oferta não foi legível.
- pawer-growls-palps.rest abriu um advertorial completo em indonésio (produto Longvita, pedido COD no próprio domínio).
- adskeeper.co.uk redireciona para o site da rede AdsKeeper; candyai.gg redireciona para candy.ai (oferta não relacionada a audição). O campo lander_domain do Anstrex pode gravar tracker da rede ou uma captura errada — não tratar automaticamente como loja do anunciante.
- Thumbnails com a mesma headline podem ter phash bem diferente (o anunciante testa muitas imagens). Lateralização só com hamming ≤8 ou headline quase idêntica, e mesmo assim cruzar com o que a lander realmente é.
- Dias rodando por anúncio continuam ausentes; usar apenas dias_entre_primeira_e_ultima (last_seen - first_seen), nunca inventar "days running".

## IMPORTANTE (2026-11-14, neuropathy)
- O "OR" da Basic search se comporta como AND: "neuropathy" = 27, "nerve" = 26, "neuropathy OR nerve" = 0. A busca "tinnitus OR hearing" de hearing só pegou anúncios com as DUAS palavras.
- Fazer uma busca por termo e deduplicar por ad id. Termos base: hearing: tinnitus | hearing | "hearing loss" | "hearing aid" | ears; neuropathy: neuropathy | nerve | numbness | tingling | "burning feet".
- Busca, sort e sliders persistem entre buscas; os limites dos sliders voltam ao intervalo do novo resultado. Ajustar mín. e máx. de gravidade em passos separados e conferir.


## Análise (2026-11-14, hearing — 2ª passagem, 100 anúncios)
- A 1ª passagem (48 anúncios) ficou estreita por causa do OR=AND. Buscas soltas em "tinnitus" e "hearing" acrescentaram 52 anúncios, inclusive Revcontent, Taboola, Outbrain, AdsKeeper, AdNow e Popin.
- AdNow e Popin não tinham piso de "escalando" no briefing. Usei o mesmo da Taboola/MGID/AdsKeeper (≥300) e registrei isso nos arquivos.
- naturegrove24.com segue o mais forte na MGID (625 e 351). Na Revcontent, buyhears.com chegou a 40371 (produto Hears, tampões D2C, não aparelho auditivo). Na Taboola, audionovabrasil.com.br (marca AudioNova/Sonova) chegou a 5922. No AdNow, neotex.pro chegou a 4335 (página 522 nesta visita).
- Marcas/varejo (ainda concorrentes, salvo o usuário dizer o contrário): GAES/Amplifon, GEERS/Sonova, AudioNova, Vivason, Audibene, Philips, e bonne-audition.fr (landing da Audibene para o Signia Silk IX). hearclear.com é lead-gen da Marketing VF (MVF).
- wonderbanana.com e chudopolsko.info compartilham imagens (phash 0–2) e a mesma casca JS (`/build/bundle.min.js`); adskeeper.co.uk entra no mesmo cluster de imagem (hamming 6) como tracker.
- hearease.site abriu advertorial do travesseiro Derila Ergo (og:url em dailylifeinsider.com). seravia.info na raiz é um blog de Berlim, sem a oferta do anúncio. vária landers DR devolveram corpo vazio (Cloudflare) ou 403/522.

## Análise (2026-11-14, nicho neuropathy)
- 137 anúncios. Na MGID, a maior gravidade (5847) está gravada em adskeeper.co.uk com a headline alemã "Neuropathie (brennende Füße)? Machen Sie das sofort", a mesma de evidwell.com (1231); evidwell na raiz é um WordPress "Hello world!".
- Cluster de lateralização forte (phash 0) entre myvita.day, green-ri.click, beauty-ri.click, washbosswhale.beauty, solveclocktext.space, linfaflowstore.online e adskeeper.co.uk, mesmo com headlines diferentes (1/2 xícara, "leia antes que apaguem", 2 plantas). Vários desses domínios devolveram HTTP 200 com corpo vazio (cloaking).
- liyng.com escala na Outbrain (até 3487) com "Ständig taube Füße? Nervenschädigung bei Diabetes…", 18 variações desde 2026-11-10; a mesma headline está em wexiy.com (phash mínimo 14, acima de 8). TLS de liyng.com e wexiy.com falhou nesta visita.
- science-actualite.com volumando/escalando na Outbrain (498); a raiz mostrou artigo de pele/nutrientes (noindex) com links para biovancia.com, não a oferta de neuropatia.

## Coleta (2026-11-15)

- Sliders (Days Running, Gravity, Ad-Strength) e o sort persistem entre buscas. Ao trocar o termo, conferir de novo os limites — eles podem herdar o intervalo anterior ou resetar para o novo resultado.
- No painel do criativo, esperar o bloco "Site and Landing Page Information" carregar antes de anotar o domínio da lander (o drawer abre antes desse bloco).
- A busca por Landing Page Domain (visão R nesta coleta) devolve também anúncios de outras categorias no mesmo domínio. Excluir os que estão claramente fora do nicho (ex.: tênis e ar-portátil na AudioNova; próstata/articulação no pgsrc; sapatos na liyng; diabetes/emagrecimento no wellnessgaze; anúncios de farmácia fora do tema no healthweekly; "hold their nerve" em jornal de futebol; cálcio na Amazon). Não usar a gravidade desses anúncios como gravidade do nicho.
- Headlines nativas às vezes trocam letras latinas por cirílicas de aparência igual. Tratar como a mesma headline depois de normalizar.
- NewsMax apareceu no nicho neuropathy (1 anúncio, gravidade 7). Piso de escalando adotado: ≥300, igual Taboola/MGID/AdsKeeper/AdNow/Popin, até haver briefing específico.
- auditorey.co e auditorey.com redirecionam para o mesmo https://www2.auditorey.com.
- integratedsupplementlatam.fun e globallaunch.store devolveram a mesma página padrão da Hostinger (MD5 idêntico) nesta visita.

## Coleta (2026-11-16)
- A rotina da manhã gravou as listagens em pipe e morreu antes do processamento, sem abrir as gavetas (lander_domain em branco na primeira passagem). Mais tarde no mesmo dia o raw foi completado: hearing 86 anúncios com domínio; neuropathy 65 (os 36 iniciais + 29 dos termos nerve/numbness/tingling). Não inventar domínio a partir do publisher no thumbnail nem só por headline parecida — esperar a gaveta.
- O Date Range padrão do Anstrex é os últimos 30 dias, terminando ontem. Isso limita o sort por first-seen: criativos cuja primeira vista cai fora dessa janela não aparecem no topo de “mais novos”. Se a visão C precisar de lançamentos com first-seen mais antigo, alargar o Date Range antes de ordenar. Os sliders e o sort persistem entre buscas — conferir ao trocar o termo.
- Na visão C, a ausência de cartões com first-seen ≥ corte significa que **não houve lançamentos novos daquele termo na janela pedida**, não que a coleta tenha falhado. (Em 16/11, C e F de “hearing” e da primeira passagem de “neuropathy” ficaram vazias por isso; E de neuropathy teve 2 cartões.)
- Hearing: termos tinnitus e hearing (Translated Text). Tinnitus teve as sete visões (E com 3 cartões). B usou Date Range 2026-10-17 a 2026-11-15.
- Neuropathy: neuropathy +, nesta correção, nerve, numbness e tingling (Translated Text). G teve Days Running 30–534 e Gravity 0–520 na primeira passagem.
- NewsMax voltou com volume visível em wellnessgaze.com. Piso de escalando permanece ≥300 até haver briefing específico.

## Coleta (2026-11-17)
- Date Range desta coleta: **2026-10-18 a 2026-11-16** (últimos 30 dias, terminando ontem), aplicado a **todas** as visões. A gravidade e o Ad-Strength do Anstrex são calculados dentro dessa janela. Exemplo medido na hora: em “tinnitus”, o pico foi 277 com a janela e 3185 sem Date Range.
- Nas coletas de 14–16/11 o Date Range de 30 dias (terminando ontem) estava documentado sobretudo na **visão B** (Most Popular Overall). As outras visões (A, C–G) não tinham essa janela aplicada; nelas entraram gravidades bem mais altas (buyhears.com 40371, audionovabrasil.com.br 5922, adskeeper.co.uk em neuropathy 5847, liyng.com 3487). Por isso, variações de gravidade entre 16/11 e 17/11 **podem ser artefato de método**. Não mudar a classe de um player só porque a gravidade caiu nesta coleta. last_seen, first_seen e o aparecimento/retorno de anúncios continuam válidos.
- Padrão daqui para a frente (para a gravidade ser comparável dia a dia): usar **uma janela só, em todas as visões da rodada**. Janela escolhida: últimos 30 dias terminando ontem (Date Range = (hoje−30) .. ontem). Não misturar cartões com e sem range na mesma entrega. Se um dia a busca precisar ficar sem range (para achar um pico “all-time”), anotar isso no raw e **não** sobrescrever a gravidade histórica com o número da outra janela.
- Termos (Translated Text, um por vez): hearing = tinnitus, hearing; neuropathy = neuropathy, nerve, numbness, tingling. Visões A–G em tinnitus, hearing e neuropathy; A, C, D, E em nerve, numbness e tingling; até 15 cartões por visão.
- LockerDome apareceu (1 anúncio, gravidade 0). Piso de escalando adotado: ≥300, igual Taboola/MGID/AdsKeeper/AdNow/Popin/NewsMax, até haver briefing específico.
- Exclusões desta rodada (headline claramente fora do nicho): “Court hearing for man charged…” (wdrbwave.com); “Scientist Calls For Rescue After Hearing This From Inside The Glacier” (tips-and-tricks.co); “Nine-man United hold their nerve” (ballymenanow.co.uk); cálcio na Amazon. Headline genérica com domínio claramente do nicho (ex.: trymodernhearing.com, thenervehealthreport.com) permanece no master.

## Coleta (2026-11-18)
- Date Range desta coleta: **2026-10-19 a 2026-11-17** (últimos 30 dias, terminando ontem), aplicado a **todas** as visões. É o mesmo método da coleta de 17/11 (lá a janela foi 2026-10-18 a 2026-11-16), por isso a gravidade é comparável dia a dia. Exemplo de sanidade no mesmo anúncio: Forscher / gesund-vital-ratgeber.org 277 (17/11) → 258 (18/11) na Outbrain.
- As colunas de rede e geo desta coleta guardam só os badges e bandeiras visíveis no card. Os chips «+N» **não foram expandidos**. Na fusão com o master, redes e geos visíveis entram em união com o histórico; o campo `network` primário de um anúncio já conhecido não é trocado só porque o badge sumiu. Um badge em falta **não** significa que o anúncio saiu da rede ou do geo.
- Picos Outbrain desta coleta muito acima do pico comparável de 17/11 (277): testeauditivo24.pt 1410 e 705 (first_seen 17/11), geers.de 923 (first_seen 12/11), healthmatters24.com 510 (first_seen 17/11); em neuropathy, liyng.com 944 (o mesmo anúncio estava a 712 em 17/11). Estes valores foram registados como coletados e sinalizados como **possível artefato de captura**. Não usar sozinhos como prova de explosão de mercado, nem mudar classe só por eles se o restante da janela não confirmar.
- Rede nova vista nos cards: **Google** (3 anúncios de toprisparmio.com, gravidade 0). Piso de escalando provisório ≥300, como Taboola/MGID/AdsKeeper, até haver briefing em contrário. LockerDome permanece com piso ≥300.
- Fora do nicho excluído nesta passagem: thisiscm.com (vietnamita, hearing); voici.fr (Procès Depardieu / audience); shamanu.co.il (מס הכנסה, imposto); trending-hunt.com (sapatos de inverno «designed for nerve»); endokrino.com (L-Thyroxin e Schilddrüse). Headlines gregas de neuropatia com acento (Νευροπάθεια) passam a ser mantidas.
- 4 landers desta coleta vieram em branco (hearing 5078241225 e 5186932914; neuropathy 5528689380 e 3885389106) e ficaram em branco — não inventar domínio a partir da headline ou do publisher da thumbnail.
- Funis só de players **novos** e relevantes, em leitura: nunca comprar, nunca enviar o formulário.

## Coleta (2026-11-19)
- Date Range **2026-10-20 a 2026-11-18** em todas as visões (mesmo método de 17/11 e 18/11). Ao recarregar a página, o Date Range guardado recuou um dia: conferir e digitar de novo antes de cada visão.
- Slider de gravidade: o máximo acompanha o resultado da janela. Em tinnitus o máximo foi 262, então D (100–300) rodou como 100–262 e E (≥300) ficou vazio. E vazio por esse motivo não é falha de coleta. Usar «Reset All» antes de trocar de termo para não herdar o máximo do termo anterior.
- **A gravidade decai.** Entre 18/11 e 19/11, 79 anúncios se sobrepõem com gravidade ≥20. Desses, 36 caíram para cerca de metade (33 com ad_strength idêntico), 34 ficaram iguais e 9 mudaram de outro jeito. Os picos Outbrain sinalizados em 18/11 seguem esse padrão: testeauditivo24.pt 1410→705 (ad_strength 2820 igual), geers.de 923→476, healthmatters24.com 510→255, liyng.com 944→482. Os números de 18/11 não eram erro de leitura; eram um impulso de um dia que não se sustentou. Regra: um pico isolado só vira «escalando forte» se se repetir na coleta seguinte ou se o ad_strength crescer junto.
- Na conversão, entidades HTML das headlines e categorias (`&amp;`) são desescapadas. Um anúncio sem thumbnail no DOM fica com o campo vazio (hoje 5656277308, endokrino.com, excluído por tireoide).
- Exclusões desta rodada: endokrino.com (10 anúncios Schilddrüse/L-Thyroxin com «Kribbeln») e trending-hunt.com (sapatos). Headlines checas de formigamento/ardor nos pés («mravenčení nohou», «brnění a pálení nohou») passam a ser mantidas no nicho neuropathy.
- Ângulo novo **HEAR-A16 — recrutamento de testers** («Procura-se: 250 pessoas…», «250 Testers gezocht…», «Hansaton sucht 100 Tester…»). Ajustes de regra: «chirurgo/chirurgul» → A6; «סבסוד» (subsídio) → A14; «za 49 Kč» → A4 (preço simbólico); «Neurologen flehen» → NEURO-A11; «nicht Vitamin B» / «nicht an Vitamin» → NEURO-A10; «meia chávena» / «половин чаша» / «μισό φλιτζάνι» → NEURO-A3.
- Funis lidos só na raiz e só de players novos. grazianeidettagli.info tem a mesma casca /build/bundle.min.js de wonderbanana/chudopolsko. giornale-salute.it e deutscher-gesundheits-fachkreis.de têm a mesma casca de loja vazia de gesund-vital-ratgeber.org. digitalpages.co.il mostra uma página de produto italiana sem relação com o anúncio (fachada). Nada foi comprado nem enviado.

## Coleta (2026-11-20)
- Date Range desta coleta: **2026-10-21 a 2026-11-19** (últimos 30 dias, terminando ontem), em todas as visões. Método igual ao de 17–19/11; a gravidade é comparável.
- **Qualidade dos dados (visões copiadas):** o coletor admitiu, e a inspeção do raw confirmou, que vários blocos não são extrações reais dessa visão:
  - hearing E: 14 de 15 linhas iguais a A|hearing (a 15.ª só troca o id, mesma gravidade 352);
  - hearing C e F: sequência de payloads idêntica, nos termos tinnitus e hearing;
  - neuropathy A: prefixo igual a E|neuropathy + um subconjunto de D|neuropathy;
  - nerve A: exatamente E|nerve seguido de D|nerve; nerve E também copiada.
  Nessas linhas, **não usar a letra da visão** como evidência (lançando via C, volumando via D, escalando via E, novos via F). Gravidade, first_seen e last_seen do ad_id valem. Bloques de numbness/tingling e as demais visões (B, D, G, E|tinnitus, E|neuropathy, C/F neuropathy com 2 ids diferentes, etc.) não mostraram cópia fechada e foram mantidos.
- Hosts de rede/tracker (ex.: adskeeper.co.uk) **não contam como players novos**; ficam no mapa com o tipo `dominio_da_rede_ou_tracker`.
- evidwell.com 1173→587 (mesmo ad_strength 5410) confirma o padrão já visto em 19/11: pico de um dia que não se sustenta quando o strength não acompanha. Já gesund-vital 200→640 veio com subida de ad_strength (5383→7813) — mais credível do que os Outbrain de 18/11.
- Exclusões: superdin.co.il (שימוע = audiência trabalhista, não audição); endokrino.com (Schilddrüse/L-Thyroxin); drvitalex.com (estenose espinal em sueco, sem termo de neuropatia). «tinitom» (eslovaco) passa a ser mantido no nicho hearing.
- Funis só de players novos, em leitura: nunca comprar, nunca enviar o formulário.

## Coleta (2026-11-21)
- Date Range desta coleta: **2026-10-22 a 2026-11-20** (últimos 30 dias, terminando ontem), em todas as visões. Método igual ao de 17–20/11; a gravidade é comparável.
- **Todas as visões foram extrações reais** (não houve blocos copiados como em 20/11). As letras C/D/E/F voltam a contar como evidência. C e F quase iguais em anúncios novos a gravidade 0 (first_seen 11/20) é o esperado, não uma cópia: em hearing C e F tiveram a mesma sequência de 15 linhas a gravidade 0; em tinnitus C/F houve 14/15 de sobreposição, com 1 id exclusivo em cada lado (gravidades 205 e 45).
- numbness E = 0 anúncios (o máximo do slider de gravidade nesta busca ficou em 150, abaixo do piso 300 da visão E). E vazio por esse motivo não é falha de coleta.
- Passos de busca que funcionaram hoje (também em «Como buscar (atualizado em 2026-11-21)»): Escape e rolar ao topo; **Reset All** primeiro (limpa o chip Search, o Date Range, o sort e os sliders); o botão azul **Search** ao lado de Reset All abre o diálogo central BASIC SEARCH (o chip vazio «Search ✕» não abre); rádio Translated Text, termo + Enter. Date Range é só leitura — usar as setas do calendário. Slider: clicar o número (`.p-inplace-display`), digitar, Enter; um máximo acima do máximo atual do slider é ignorado, então Reset All para alargar. Domínio da lander: na linha imediatamente abaixo de «Bounce Rate:» no painel.
- Hosts de rede/tracker (ex.: adskeeper.co.uk) **não contam como players novos**. Domínios off-niche também não: superdin.co.il (שימוע trabalhista hebraico, não audiologia) e endokrino.com (tireoide). drvitalex.com segue fora (estenose espinal, sem termo de neuropatia).
- gesund-vital-ratgeber.org 250→3320 (ad_strength 872→19400, o mesmo valor em A+D+E+G) foi registado como coletado, mas é um outlier; não usar sozinho como prova de explosão. testeauditivo24.pt 660 (Outbrain, first_seen 11/20) entra no mesmo aviso dos picos de um dia.
- Funis só de players novos, em leitura: nunca comprar, nunca enviar o formulário.

## Coleta (2026-11-22)
- Date Range desta coleta: **2026-10-23 a 2026-11-21** (últimos 30 dias, terminando ontem), em todas as visões. Método igual ao de 17–21/11; a gravidade é comparável.
- **Todas as visões foram extrações reais.** Os blocos A e C de nerve, numbness e tingling estão no raw (15 anúncios em cada um; o coletor não tinha reportado essas contagens).
- **E incompleta em neuropathy/nerve:** E|neuropathy trouxe 5 cartões, mas A|neuropathy tem 7 ads com gravidade ≥300 (faltam 5398184405 a 374 e 5013132410 a 307). E|nerve trouxe 2 cartões, iguais aos 2 ads ≥300 de A|nerve neste ficheiro. Não usar a ausência em E como evidência contra «escalando via E»; classificar pela gravidade, first_seen e last_seen do ad_id. tingling E (4) bateu com os 4 ads ≥300 de A|tingling.
- numbness E = 0 anúncios (máximo do slider de gravidade nesta busca: 152, abaixo do piso 300). E vazio por esse motivo não é falha de coleta.
- A e E de hearing saíram com a mesma sequência de 15 anúncios, todos ≥369: sobreposição natural da visão 300+ com os mais populares recentes, não cópia. C e F de neuropathy idênticos a gravidade 0 e first_seen 11/21 é o esperado para anúncios novos.
- O Outbrain 3320 de gesund-vital-ratgeber.org (ad 5023457882, de 21/11) **não se repetiu**: o anúncio não está no pull de hoje (last_seen 11/20). O número permanece no histórico e não entra no top desta janela. testeauditivo24.pt apareceu com um pico de um dia a 1290 (first_seen 11/21) — registado como coletado, não prova sozinha de explosão.
- Hosts de rede/tracker (ex.: adskeeper.co.uk) **não contam como players novos**. Domínios off-niche também não: superdin.co.il (שימוע trabalhista) e endokrino.com (tireoide).
- Funis só de players novos, em leitura: nunca comprar, nunca enviar o formulário.

## Coleta (2026-11-23)
- Date Range desta coleta: **2026-10-24 a 2026-11-22** (últimos 30 dias, terminando ontem), em todas as visões. Método igual ao de 17–22/11; a gravidade é comparável.
- **Todas as visões foram extrações reais.** E bateu com os ads ≥300 de cada termo (tinnitus 6, neuropathy 4, tingling 3, nerve 1, numbness 1). E|hearing foi cortada em 15 de 20: faltaram 2 ads ≥300 que aparecem noutras visões (audibene.de 595 em G, pgsrc.com 314). A ausência em E não é evidência contra escalando. C e F idênticas em hearing (anúncios de 22/11 a gravidade 0) é o esperado.
- **Decaimento confirmado outra vez:** testeauditivo24.pt 1290→645 e 660→330, com ad_strength igual (2580/1320). geers.pl 586→298 (strength 30896→30906). Regra mantida: pico isolado não é escala sem repetição ou sem o strength crescer.
- Filtro de nicho alargado (o filtro antigo excluía anúncios reais): ET «kuulmist» (audição), RO «țiuit în urechi» / «Audiolog», HU «fülzúg» (zumbido). Com isto torvenqila.info (AdsKeeper 419, EE) entrou como player novo.
- Fora do nicho nesta rodada: drvitalex.com (estenose espinal; agora na lista de domínios off-niche), endokrino.com (8), zdraveikrasota.bg (adormecimento da cabeça), adskeeper.co.uk «1 cucchiaino… grasso» (emagrecimento), pgsrc.com «Sumea näkö» (visão), thisiscm.com (vietnamita).
- Thumbnails com prefixo `newsmax_` podem vir com o badge «Revcontent» no card. A rede primária continua a ser a do arquivo do thumbnail, como nas rodadas anteriores.
- medizinbericht.de: a raiz faz meta-refresh para /adv01/ (advertorial), que leva a /vsl01/ (VSL NervenGold em player converteai/vturb). O preço não está no HTML. Nada foi enviado.
- Funis só de players novos, em leitura: nunca comprar, nunca enviar o formulário.

## Coleta (2026-11-24)
- Date Range desta coleta: **2026-10-25 a 2026-11-23** (últimos 30 dias, terminando ontem), em todas as visões. Método igual ao de 17–23/11; a gravidade é comparável. Todas as visões foram extrações reais (hearing 203 linhas, neuropathy 245).
- E|tinnitus teve só 8 cartões (≥300). E|numbness teve 0 anúncios: o máximo do slider de gravidade era 196, logo nenhum ad ≥300 existia nesse termo. Contagens do dia: neuropathy E 11, nerve D 14, numbness D 4, tingling E 6. Alguns «+N countries» não foram expandidos (geo_hint incompleto). C e F de tinnitus saíram idênticas porque todos os cards novos têm gravidade 0–60.
- Uma headline veio truncada pelo coletor (hearing D, 5675290177, «…κερδίζο&u»); o texto completo aparece nos outros anúncios do mesmo domínio («…κερδίζουν την προσοχή»). Um anúncio (hearing B, 5224603393) veio com thumbnail vazia. Os 89 ids novos tiveram o domínio lido no painel do criativo (0 em branco).
- **Pico de 1.º dia e decaimento, de novo:** gesund-vital-ratgeber.org 3320→602 (strength 19400→20060), amplificadorauditivo.com 635→362, torvenqila.info 419→214 (strength +10). Anúncios de 1 dia vêm com strength = 2× a gravidade (caffeinecommons 642/1284, elreporte 305/610, medizinbericht 315/630); caffeinecommons.com ficou em lançando por ser pico de um dia.
- **Outbrain mexe de anúncio para anúncio:** no liyng.com um anúncio foi 2662→1040 e outro 167→1566 no mesmo dia, com strength subindo. Julgar o player (cluster de anúncios e strength), não o anúncio isolado.
- Snapshots master_2026-11-23/players_2026-11-23 foram copiados do master/players de 23/11 antes da mescla, como em 23/11 (master_2026-11-22/players_2026-11-22).
- Fora do nicho nesta rodada (nenhuma extensão de filtro necessária): pgsrc.com «Sumea näkö» (visão), superdin.co.il «שימוע» (audiência trabalhista), laleggepertutti.it «udienza» (audiência judicial), drvitalex.com (estenose espinal), zdraveikrasota.bg (adormecimento da cabeça), endokrino.com ×7 (tireoide).
- Funis só de players novos, em leitura: silentroomreview.com é página-vídeo com VSL converteai/vturb (produto e preço dentro do vídeo, não legíveis); caffeinecommons.com devolveu 500/corpo vazio. Nada foi enviado.
- Correção de processo: em 23/11 as «Tendências» e «Testes» dos movimentos.md/json saíram letra a letra (lista feita a partir de uma string). Em 24/11 são listas de bullets.

## Coleta (2026-11-25)
- Date Range desta coleta: **2026-10-26 a 2026-11-24** (últimos 30 dias, terminando ontem), em todas as visões. Método igual ao de 17–24/11; a gravidade é comparável. hearing_raw: 14 visões (199 linhas de dados); neuropathy_raw: 19 visões (230 linhas de dados). C = first_seen ≥ 11-18; F = first_seen ≥ 11-11. Os ids são ids de card (DOM), como nos dias anteriores.
- **Duas visões copiadas pelo coletor:** F|neuropathy foi copiada por shell de C|neuropathy (mesmos 15 ids, gravidade 0, first_seen 24/11) e E|nerve das 14 primeiras linhas de A|nerve; o coletor diz que as páginas ao vivo mostravam exatamente esses cartões. Regra aplicada (a mesma de 20/11): ingeri gravidade e datas de cada anúncio, mas **não** somei F (neuropathy) nem E (nerve) ao campo `views`, e as duas visões não contam como evidência de classe. Em hearing, todas as visões foram extrações reais; E|tinnitus teve só 4 cartões.
- E|numbness = 0 anúncios (máximo do slider de gravidade: 203, abaixo do piso 300). Alguns geos ficam incompletos onde o card mostra «+N». C|numbness 9 e D|numbness 2 cartões; os demais blocos de nerve/numbness/tingling A e C estão presentes.
- **Checagem de picos (regra: só conta se repetir e o strength seguir):** liyng 1670→835 (e 1566→783, 1249→625, 1091→546, 1069→535, 1040→520: todos exatamente metade, strength inalterado); solveclocktext 1000→500 (strength igual); caffeinecommons 642 repetiu com o mesmo 642 / strength 1284, última vista ainda 23/11 (não seguiu); testeauditivo24.pt 619 (Taboola 5650512297) e healthmatters24.com 640 (5542617745) não reapareceram no pull (última vista 23/11). healthmatters24 teve um novo pico de 1.º dia (Outbrain 1410, strength 2820 = 2×) que fica sem contar até repetir.
- Hosts de rede/tracker não contam como player: dois anúncios apontam para adskeeper.co.uk (5682659216 e 5683187345). Off-niche (não entram como player): superdin.co.il (שימוע trabalhista hebraico), onemove-shop.com (ciática/dor lombar hebraico), voici.fr («perd ses nerfs»), «10 lire con la spiga» (moedas), endokrino.com (tireoide) e drvitalex.com (estenose espinal).
- Filtro: acrescentei «peckanje u tabanu» e «Fußkribbeln» às palavras de neuropatia (formigamento na planta do pé); sem isso naturenewsdaily.com e medizin-report-aktuell.de seriam descartados.
- Lacuna conhecida: o anúncio hearing 5186932914 (Taboola PL, gravidade 501) está sem lander_domain no master desde 18/11; nada foi inferido a partir do thumbnail (publisher fronda_pl).
- Funis só de players novos, em leitura: naturenewsdaily.com é um blog WordPress genérico (raiz); medizin-report-aktuell.de é «Parked Domain» da Funnelish (404). Nada foi enviado.
- Snapshots master_2026-11-24/players_2026-11-24 foram copiados do master/players de 24/11 antes da mescla. Rotina de busca (Reset All → Search → Translated Text) segue a seção «Como buscar» acima.

## Coleta (2026-11-26)
- Date Range: **2026-10-27 a 2026-11-25** em todas as visões (30 dias terminando ontem), comparável a 17–25/11. C = first_seen ≥ 11-19, F = first_seen ≥ 11-12. Sessão expirada e refeita pelo usuário (sem código).
- **Todas as visões foram lidas na própria página; nenhuma cópia hoje.** tinnitus C=F, hearing A=E e neuropathy C=F saíram idênticas por causa das datas e dos pisos de gravidade, o que é legítimo. Por isso UNRELIABLE_BLOCKS ficou vazio e todas as letras entram em `views`.
- Em cada visão, os cartões vêm ordenados pela métrica do sort, mas no layout masonry a ordem de cartões empatados não é garantida. Não usar posição como sinal.
- hearing: 14 visões, 197 linhas de cartão no arquivo (o relato fala em 209; diferença não resolvida, listada como lacuna); E|tinnitus 2. neuropathy: 19 visões, 212 linhas; D e E de numbness 0 (máximo do slider 75; o UI ignorou min=100 e o coletor não registrou os cards não filtrados); E neuropathy 5, nerve 9, tingling 1; D nerve 9, tingling 13. Geos «+N» incompletos.
- **Lacuna de 25/11 fechada:** lander_5186932914.txt trouxe 5186932914|geers.pl (lido no painel). O master foi corrigido (LANDER_FIXES no analyze, só preenche se estiver em branco) e o anúncio entrou no player geers.pl.
- **Picos de 25/11 conferidos (só conta se repetir e o strength seguir):** healthmatters24 Outbrain 1410 e Taboola 756, e geers.pl 728 repetiram o mesmo número com strength idêntico (congelado), então não contam. myvita.day 939 e caffeinecommons 642 não apareceram no pull. Números que reaparecem iguais, com strength igual, são leitura parada do Anstrex, não confirmação.
- Novo número alto a conferir amanhã: bonne-audition.fr Outbrain 1417 (strength 9270).
- Host de rede não é player: 5683621873 → adskeeper.co.uk. Off-niche mantidos: superdin.co.il (שימוע), onemove-shop.com (ciática em hebraico), endokrino.com, drvitalex.com.
- Filtro de neuropatia ampliado: «nevropati», «douleurs nerveuses», «brûlures aux pieds», «necitlivost», «brnění». Sem isso, lifetechadviser.com, healthtribunenews.com e um anúncio de serenatura24.com ficavam de fora.
- Funis de players novos, só leitura: reportguide.site 403; nomads-notebook.com 500; zeyna.co.il loja hebraica (produto/preço não aparecem no HTML); medizin-blatt.de advertorial NeuroSchutz (79 € / 69 €/mês / 49 €/mês); vidacomritmo.site coming soon. Nada foi enviado.
- Snapshots master_2026-11-25 e players_2026-11-25 copiados antes da mescla.

## Coleta (2026-11-27)
- Date Range: **2026-10-28 a 2026-11-26** em todas as visões (30 dias terminando ontem). C = first_seen ≥ 11-20, F = first_seen ≥ 11-13. Classes: parado = última vista ≤ 23/11; lançando = first_seen ≥ 20/11.
- Contagem conferida com o status do coletor: hearing 194 linhas (tinnitus A15 B15 C15 D11 E3 F15 G15; hearing 7×15); neuropathy 205 linhas (D|numbness e E|numbness 0, slider máx. 48; E|nerve 0, máx. 209; E|tingling 1; E|neuropathy 11).
- C=F em tinnitus e em hearing porque todos os cartões tinham first_seen 26/11; extraídas separadamente, válidas. UNRELIABLE_BLOCKS vazio.
- Off-niche por id: 4994907358 (emagrecimento IT, lander adskeeper.co.uk), apontado pelo coletor; o analyze ganhou OFF_NICHE_IDS. Outros excluídos: pgsrc «Sumea näkö» (visão), tiemposur.com.ar, medizinmonitor.de (ciática), rebang360.com, tz.de, além dos de sempre (superdin.co.il, onemove-shop.com, endokrino.com).
- Hosts de rede (não player): 5684475093 e 5686869673 → adskeeper.co.uk.
- 5684463211 (thinkstreamed.com): headline truncada no próprio site; mantida como está.
- **Conferência dos picos de 26/11:** bonne-audition 1417→1308 (strength +1200) e healthmatters24 Taboola 756→858 (strength +960) confirmados. healthmatters24 Outbrain 1410→705 e geers.pl 728→364 caíram exatamente pela metade com strength igual (artefato). liyng caiu para ~¼ com strength igual e foi para parado. dailycarepro 731, audionovabrasil 610, naturegrove24 576 e pgsrc 507 não apareceram no pull. solveclocktext ficou em ~430–440 com strength subindo.
- Padrões do método observados: metade exata ou um quarto com strength congelado = leitura do Anstrex, não queda real; número novo com strength exatamente 2× = 1.º dia.
- Funil novo (só leitura): fitnessefrance.shop, advertorial «Charité», produto e preço não visíveis. Nada foi enviado.
- Snapshots master_2026-11-26 e players_2026-11-26 copiados antes da mescla.

## Coleta (2026-11-28)
- Date Range: **2026-10-29 a 2026-11-27** em todas as visões. C = first_seen ≥ 11-21, F = first_seen ≥ 11-14. Classes: parado = última vista ≤ 24/11; lançando = first_seen ≥ 21/11.
- Contagem: hearing com 14 visões e 204 linhas (E|tinnitus 9); neuropathy com 19 visões e 218 linhas (E|nerve 0, slider máx. 130; E|numbness 0, máx. 260; E|tingling 0, máx. 260; D|nerve 5 e D|numbness 5 só com o mínimo de 100; E|neuropathy 13). C=F em tinnitus/hearing (todos first_seen 27/11) e em neuropathy (todos ≤60), extraídas separadamente, válidas. UNRELIABLE_BLOCKS vazio. Uma linha placeholder de D|tingling foi corrigida pelo coletor.
- **Filtro de hearing ampliado com o norueguês:** «hørselstap», «øresus» (e «hörselnedsättning»). Sem isso, um criativo novo do lphst.com em NO era excluído por engano.
- Domínio de TLD de marca: apparecchiacustici.philips é o site da Philips (aparelhos auditivos, IT). Não é captura errada. Domínio fora do padrão não é motivo para descartar; conferir pela raiz.
- **Conferência dos números de 27/11:** drugie-ucho 2113→1315 (strength +518), não se manteve. healthmatters24 1627→1262 (strength +897), sustentado acima de 1000. naturegrove24 713 congelado (strength igual), não conta. healthmatters24 979, audionovabrasil 1187 e audionovaitalia 667 ausentes. Cluster Mgid neuropatia confirmado no 2.º dia (artstampsea 1346, green-ri 777, washbosswhale 712).
- Pico de 1.º dia (strength exatamente 2×): healthmatters24 Outbrain 1620/3240. Conferir amanhã. Número novo alto: geers.pl Taboola PL 1737 (primeira leitura do id).
- Headline com letras cirílicas no meio do espanhol (seravia.info, «Sufrеs dе tinnitus»): pode driblar busca por texto. Ao buscar por termo, esses anúncios podem não aparecer.
- Funis novos, só leitura: resultssuggestions.com (500), money-for-life.net (página padrão da hospedagem), vitalwegweiser.com (NeuroSchutz a partir de 49 €/mês, mesmo produto do medizin-blatt.de). Nada foi enviado.
- Snapshots master_2026-11-27 e players_2026-11-27 copiados antes da mescla.

## Coleta (2026-11-29)
- Date Range: **2026-10-30 a 2026-11-28** em todas as visões. C = first_seen ≥ 11-22, F = first_seen ≥ 11-15. Classes: parado = última vista ≤ 25/11; lançando = first_seen ≥ 22/11.
- Contagem: hearing com 14 visões e 210 linhas (15 por visão); neuropathy com 19 visões e 220 linhas (E|nerve 0, slider máx. 220; E|numbness 0 e E|tingling 0, máx. 299; D|nerve 10; D|numbness 8; C|numbness 7). C=F em tinnitus/hearing (todos first_seen 28/11) e A=E em hearing (top 15 todos ≥536), extraídas separadamente, válidas. UNRELIABLE_BLOCKS vazio. 68 landers lidos no painel (nenhum em branco).
- **Filtro de hearing ampliado com o holandês:** «gehoorverlies», «oorsuizen». Sem isso, 2 anúncios novos do herelnd.com em NL eram excluídos por engano.
- Rede nova vista num cartão: **MSN** (só num anúncio off-niche, lucido.jp). Piso provisório de escalando ≥300 se aparecer no nicho.
- **Conferência dos números de 28/11:** geers.pl 1737→1840 (strength +1944) confirmado; drugie-ucho 1315→1537 (strength +1760); naturegrove24 descongelou 713→986. healthmatters24 Outbrain 1620→2430 com strength 2× de novo, mas last_seen parado em 26/11: número subindo sem anúncio visto é leitura atrasada, não conta.
- Cluster Mgid neuropatia: os ids de ontem ficaram congelados (strength igual), mas outros ids do mesmo cluster subiram com strength (solveclocktext 684→1534, washbosswhale 751→1235, adskeeper CZ 888→1485). Conferir por id, não pelo domínio.
- Funis novos, só leitura: lds.xyz (204 vazio), tghealth.blog (sem resposta). Nada foi enviado.
- Snapshots master_2026-11-28 e players_2026-11-28 copiados antes da mescla.

## Coleta (2026-11-30)
- Date Range: **2026-10-31 a 2026-11-29** em todas as visões. C = first_seen ≥ 11-23, F = first_seen ≥ 11-16. Classes: parado = última vista ≤ 26/11; lançando = first_seen ≥ 23/11. Diff contra 29/11.
- Contagem conferida com o status do coletor: hearing 205 linhas (E|tinnitus 10, demais 15); neuropathy 214 linhas + 2 comentários «0 ads» (o relato dizia 215). E|nerve 0 (máx. 140), E|numbness 0 (máx. 201), D|nerve 4, D|numbness 6, E|tingling 1 (599). C=F em hearing/tinnitus (topo todo com first_seen 29/11), extraídas separadamente, válidas. 55 landers lidos, nenhum em branco.
- **Filtro de hearing ampliado:** «hörtest», «hoertest», «hörgerät», «hörakustik». Sem isso, «Kostenloser Hörtest» (resultssuggestions.com) era excluído por engano.
- Off-niche mantidos: superdin.co.il, buzzday.info («10 lire»), onemove-shop.com, endokrino.com, tz.de; novos fora do nicho: sobiologia.com.br (biologia escolar), lucido.jp (barbear).
- **Leituras abertas de 28–29/11:** geers.pl 1840→950 sem strength; geers 684, seravia 814, Philips IT 210, Kalmeda 225, artstampsea 1346, green-ri 777 e washbosswhale 5621320220 712 não apareceram (sem repetição). healthmatters24 Outbrain 2430→1215 (metade, strength igual): artefato. lphst 520→422 com strength: sustentado.
- Confirmados hoje: bonne-audition 1171→855, naturegrove24 986→618, washbosswhale RO 1235→1000, solveclocktext 1534→861, seniorwellnessdigest 665→487 (todos com strength subindo).
- Entrega de 29/11 estava incompleta no spy-inbox (só relatório hearing, playbook e hearing_minha_loja); as 44 entradas e o relatório neuropathy de 29/11 foram enviados junto com a entrega de 30/11; mapa/players foram substituídos pelos de 30/11.
- Funis novos (só leitura): healthcareeu.com (vazio), findmebuy.com (500), hoertester24.de («250 Tester gesucht», conteúdo por script), mulsh-blogs-ghee.shop (520), nativiacare.com (sem texto). Nada foi enviado.
- Snapshots master_2026-11-29 e players_2026-11-29 copiados antes da mescla.

## Coleta (2026-12-01)
- Date Range: **2026-11-01 a 2026-11-30** em todas as visões. Classes: parado = última vista ≤ 27/11; lançando = first_seen ≥ 24/11. Diff contra 30/11. Rodada feita manualmente (a sessão da rotina expirou).
- Contagem conferida com o status do coletor: hearing 203 linhas (E|tinnitus 8, máx. 478; demais 15); neuropathy 203 linhas + 3 comentários «0 ads» (o relato dizia 202). D/E|nerve 0 (máx. 98), E|numbness 0 (máx. 129), D|numbness 2, C|numbness 7, D|tingling 12, E|tingling 2. C=F em hearing/tinnitus (topo com first_seen 30/11), válidas. 50 landers lidos, nenhum em branco.
- **Filtro de neuropatia ampliado:** «drętwienie», «utrata czucia», «mrowienie» (PL). Sem isso, «Pieczenie, drętwienie kończyn…» era excluído.
- Off-niche mantidos: superdin.co.il, buzzday.info («10 lire»), onemove-shop.com, endokrino.com, tz.de, sobiologia.com.br, lucido.jp, medizinmonitor.de; novo: thisiscm.com (notícia vietnamita). naturmedizin-news.de (Mgid 602, headline «Gesundheit & Medizin») excluído por falta de termo; conferir.
- **Primeiras leituras de 30/11:** confirmados science-actualite 599→512 e vidacomritmo 438→349 (strength subindo). testeauditivo24 1031, lote healthmatters24 589/495/504, dailylifeinsider 405 e recuperabem AdsKeeper 532 não voltaram ao pull; naturegrove24 737→473 não confirmou; dailycarepro 398→199 (metade, strength igual): artefato.
- **Ausentes que voltaram:** seravia 814→415 (+1474), drugie-ucho 1537→1257 (+1772, confirmado), geers 684→1285 (+4478, nova alta), pgsrc 597→150 (strength igual, não conta). Philips IT, Kalmeda 225 e o cluster «duas plantas» (1346/777/712) seguem ausentes.
- Artefatos de 30/11 (healthmatters24 1215, hearclear 236, dailycarepro «zniknie» 50) não voltaram ao pull.
- Nenhum player novo; nenhum funil novo para ler.
- Snapshots master_2026-11-30 e players_2026-11-30 copiados antes da mescla.

## Coleta (2026-12-02)
- Date Range: **2026-11-02 a 2026-12-01** em todas as visões. Classes: parado = última vista ≤ 28/11; lançando = first_seen ≥ 25/11. Diff contra 01/12. Rodada feita manualmente (a sessão da rotina expirou).
- Contagem conferida com o status do coletor: hearing 201 linhas (E|tinnitus 6, máx. 620); neuropathy 202 linhas + 2 comentários «0 ads» (o relato dizia 203). E|neuropathy 10 (máx. 752), D|nerve 4, E|nerve 0 (máx. 121), C|numbness 8, D|numbness 1, E|numbness 0 (máx. 190), D|tingling 12, E|tingling 2. 51 landers lidos, nenhum em branco; pgsrc.com, lphst.com e adskeeper.co.uk são hosts de rastreio/redirect no painel.
- **Regra nova da visão F:** o filtro de gravidade 0–60 pode falhar em silêncio (o slider fica no máximo). Em toda coleta, conferir que **todos** os cartões de F têm gravidade ≤ 60; se algum passar de 60, refazer F antes de entregar. Auditoria de 20/11 a 02/12 nos raw: só **01/12 neuropathy F** teve cartão acima de 60 (wellnesshome.blog 5698215762, 112; 1 de 15) — F daquele dia ficou sem filtro. hearing/tinnitus F e os demais dias ficaram ≤ 60. Histórico não reescrito.
- **Outlier:** buyhears.com Revcontent 5187552178 com 15995 e strength 3.039.063 (painel conferido). Já esteve no master com 40371 (14/11) e 25181 (28/11). Leitura única: fora do top 3, rever amanhã.
- Off-niche novos: leinsterexpress.ie (tribunal, «hearing» judicial) e infoseek.co.jp (notícia). Mantidos: buzzday.info, endokrino.com, onemove-shop.com, medizinmonitor.de; naturmedizin-news.de (headline genérica) segue excluído, a conferir.
- Confirmados hoje: bonne-audition 1376 e 1286, geers.pl 1285→1060, seniorwellnessdigest 575→752. Não confirmaram: audionovaitalia 1089→645, testeauditivo24 1302 (ausente)/850→500. Artefatos: science-actualite 642→321, naturegrove24 Outbrain CZ 500→250 (metade, strength igual).
- Ausentes: Philips IT, Kalmeda 225, artstampsea 1346. Voltaram: green-ri 777→509 e washbosswhale 712→507 (strength subindo).
- Funis novos (só leitura): audibene.ch (home institucional), naturacomfort.com (403). Nada foi enviado.
- Snapshots master_2026-12-01 e players_2026-12-01 copiados antes da mescla.

## Coleta (2026-12-03)
- Date Range: **2026-11-03 a 2026-12-02** em todas as visões. Classes: parado = última vista ≤ 29/11; lançando = first_seen ≥ 26/11. Diff contra 02/12. Rodada feita manualmente (a sessão da rotina expirou).
- **Sliders passam de uma visão para a outra:** os filtros (gravidade, datas) ficam salvos ao trocar de visão. Clicar **Reset All antes de cada visão** e só então aplicar os filtros daquela visão.
- Contagem conferida com o status do coletor: hearing 198 linhas (E|tinnitus 3, máx. 550; máx. em hearing 1432); neuropathy 206 linhas + 1 comentário «E|nerve: 0 ads» (máx. 202). E|neuropathy 11 (máx. 1036), D|nerve 3, C|numbness 7, D|numbness 2, E|numbness 1, D|tingling 15, E|tingling 2 (máx. 629). 61 landers lidos, nenhum em branco.
- Visão F: hearing/tinnitus F máx. 0 e F|neuropathy máx. 40, dentro do filtro. Auditoria de 20/11 a 03/12 segue com só 01/12 neuropathy F sem filtro.
- Filtro de nicho: acrescentados os termos chineses 助聽器/助听器/補聴器/聽力 (best-sound.net TW tinha sido excluído por engano).
- **Outlier buyhears.com 5187552178:** 2.ª leitura 15338 / 3.067.488 (ontem 15995 / 3.039.063). Repetiu com strength subindo: confirmado como patamar real. Não aparece nas listas (só no painel), fica fora do top 3 e do master.
- Confirmados: testeauditivo24 1302→1432, lds.xyz 780→1207, hearclear 484→542, washbosswhale CZ 589→639. Não confirmaram: bonne-audition 1110→592, washbosswhale AdsKeeper BG 692→573 (ativo, patamar menor). Artefatos novos: geers.pl 1060→530 e seniorwellnessdigest 752→376 (metade, strength igual).
- Rever amanhã: artstampsea HR 1036, naturacomfort SK 629, science-actualite 510, testeauditivo24 1430/780, hearclear 626.
- Funis novos (só leitura): best-sound.net (anti-bot), suavidahoje.com (406). Nada foi enviado.
- Snapshots master_2026-12-02 e players_2026-12-02 copiados antes da mescla.

## Coleta (2026-12-04)
- Date Range: **2026-11-04 a 2026-12-03** em todas as visões. Classes: parado = última vista ≤ 30/11; lançando = first_seen ≥ 27/11. Diff contra 03/12.
- Contagem conferida com o status do coletor: hearing 205 linhas (E|tinnitus 10, máx. 1601; máx. em hearing 2417; C=F nos dois termos e hearing A=E, válidas); neuropathy 217 linhas + 1 comentário «E|nerve: 0 ads» (máx. 181). E|neuropathy 10 (máx. 800), D|nerve 2, D|numbness 1, E|numbness 3, E|tingling 6 (máx. 629). 74 landers pedidos, 73 lidos, 1 em branco (445550: painel não carregou, API 422).
- **Id suspeito:** 445550 (A|tinnitus) tem thumbnail, headline, gravidade, strength e datas idênticos a 3889376335 (wellnessgaze.com, D|tinnitus). Provável id lido errado do DOM; ficou no master como coletado (sem domínio). Ao ver id curto (< 10 dígitos), conferir no painel antes de pedir lander.
- Visão F: hearing/tinnitus F máx. 0 e F|neuropathy máx. 51, dentro do filtro.
- Notas do coletor: A|neuropathy reconstruída da 1.ª leitura limpa (uma releitura trocou 4288990865 por 5535537119; 4288990865 também está em E). Typo de thumbnail em C|tingling 5713621426 (o convert ficou com a URL certa de C|numbness).
- Excluídos: superdin.co.il e infoseek.co.jp (Nvidia) em hearing; nenhum em neuropathy.
- Rever de 03/12: artstampsea HR 1036, testeauditivo24 1430/780 e hearclear 626 **ausentes** (não confirmados); naturacomfort SK 629 repetiu idêntico (strength 54599 igual, não confirma); science-actualite 510→355 (não confirmou). buyhears não apareceu.
- Confirmados: lds.xyz 1207→2223, testeauditivo24 1432→1569, beauty-ri 541→800, washbosswhale AdsKeeper CZ 397→558. Artefatos novos (metade, strength igual): bonne-audition 813→407 e 592→296, kalmeda 4×250→125, green-ri 379→190, washbosswhale 388→194 e 234→117.
- Rever amanhã: geers.pl 5703047802 2417, healthmatters24 1601/1570, seravia 897, science-actualite 552/513, naturacomfort 5230043727 494.
- Funis novos/alterados (só leitura): hiddenhearing.co.uk (→ audika.co.uk), bacanomart.com (verificação de navegador, 403), portalsaudenews.com (advertorial BR → spray Neutrazon), yournaturalharmony.com (buyer’s guide neutro). Nada foi enviado.
- Snapshots master_2026-12-03 e players_2026-12-03 copiados antes da mescla.
- Entrega: o create_or_update_file do conector GitHub desescapa entidades HTML (&quot;, &amp;) no conteúdo; push_files preserva os bytes. Arquivos com entidades (movimentos.html, playbook) vão por push_files; push_files aceita no máx. 4 arquivos via $file por chamada.

## Coleta (2026-12-05)
- Date Range: **2026-11-05 a 2026-12-04** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 01/12; lançando = first_seen ≥ 28/11. Diff contra 04/12 (a rodada de 04/12 foi feita pela própria rotina; esta, à mão sobre os scripts `_04`).
- Contagem conferida com o status do coletor: hearing 200 linhas (E|tinnitus 5; E|hearing = A|hearing e F|hearing = C|hearing, mesmos ids, válidas); neuropathy 242 linhas, nenhuma visão com 0 anúncios (D|nerve 4, E|nerve 1 com máx. do slider 315, D|numbness 11, E|numbness 7, E|tingling 9: curtos, não é limite de slider). 82 landers lidos, nenhum em branco.
- Visão F: gravidade ≤ 60 verificada (tinnitus máx. 10, hearing 0, neuropathy 42). Auditoria de 20/11 a 05/12 segue com só 01/12 neuropathy F sem filtro.
- **Outlier buyhears.com 5187552178 (painel):** 02/12 15995 / 3.039.063; 03/12 15338 / 3.067.488; 05/12 29920 / 3.126.220. Repetiu com strength subindo: confirmado como patamar; o salto da gravidade (~1,95×) é leitura única, rever. A leitura do painel não entra no master (o player aparece como parado, última vista 01/12). Fora do top 3.
- Confirmados: healthmatters24 Taboola SK 1601→1334 e 1570→1261, science-actualite 552→567 e 513→781, artstampsea HR 1036→741 (atividade, patamar menor), solveclocktext 461→740. Não confirmados: geers.pl 2417, seravia 897, lds.xyz 2223 e testeauditivo24 1569 (ausentes hoje); naturacomfort 494→280. Pulsos de 1.º dia (strength 2×): healthmatters24 Outbrain 2125 e 2075, yournaturalharmony, bacanomart, kalmeda.
- Id 445550 (sem domínio; mesmos dados de 3889376335 wellnessgaze): não reapareceu em 05/12; mantido no master como coletado, sem mesclar, aguardando resposta do usuário.
- Excluídos novos: adskeeper.co.uk G «brucia 7 kg» (emagrecimento); superdin.co.il segue excluído.
- Funis novos (só leitura): suavidaesaude.com (406), cuidadosdocorpo.com (403). Nada foi enviado.
- Entrega: create_or_update_file do conector desescapa entidades HTML; arquivos com entidades (movimentos.html, playbook) vão por push_files.
- Snapshots master_2026-12-04 e players_2026-12-04 copiados antes da mescla.

## Coleta (2026-12-06)
- Date Range: **2026-11-06 a 2026-12-05** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 02/12; lançando = first_seen ≥ 29/11. Diff contra 05/12 (scripts `_06`, base `_05`).
- Contagem conferida com o status do coletor: hearing 204 linhas (E|tinnitus 9, máx. do slider 1102); neuropathy 259 linhas, nenhuma visão com 0 anúncios (D|nerve 5, E|nerve 1 refeita depois de uma travada, E|numbness 13; máx. dos sliders: neuropathy 1284, nerve 637, numbness 950, tingling 950). 73 landers lidos, nenhum em branco.
- Visão F: hearing todos com gravidade 0 (filtro 0-60 confirmado) e neuropathy máx. 50. Auditoria de 20/11 a 06/12 segue com só 01/12 neuropathy F sem filtro.
- **Outlier buyhears.com 5187552178 (painel):** 02/12 15995 / 3.039.063; 03/12 15338 / 3.067.488; 05/12 29920 / 3.126.220; 06/12 29262 / 3.154.825. Confirmado no novo patamar (repetiu, strength subindo). A leitura do painel continua fora do master (o player aparece como parado, última vista 01/12), aguardando decisão do usuário. Fora do top 3.
- Confirmados: testeauditivo24 1569→1909, healthmatters24 Taboola SK 1334→1102 e 1261→1021, seravia (voltou, 715), science-actualite 781→803 e 567→558, beauty-ri 800→741, solveclocktext 740→610. Repetiram idênticos (strength congelado, não confirmam): washbosswhale SI 952 e green-ri AdsKeeper SI 782. Ausentes: geers.pl 2417 e lds.xyz 2223 (última vista 03/12). Artefatos (metade, strength igual): healthmatters24 Outbrain 2075→1038 e naturacomfort 280→140. Pulsos de 1.º dia (strength 2×): healthmatters24 Outbrain 2075, audibene.de, yournaturalharmony (cluster).
- Id 445550 (sem domínio; mesmos dados de 3889376335 wellnessgaze): não reapareceu em 06/12; mantido no master como coletado, sem mesclar, aguardando resposta do usuário.
- Filtro de nicho: acrescentados os termos húngaros bizsergő/zsibbad (sablestuffslate.live tinha sido excluído por engano). Excluídos novos: pgsrc.com G «Sumea näkö…» (visão), consumer-times.com (urinário), snook-nitres-sars.space (anúncio de zumbido num view de neuropatia, nicho hearing); adskeeper.co.uk G e superdin.co.il seguem excluídos.
- Funis novos (só leitura): sablestuffslate.live (HTTP 200 com corpo vazio), nutritionalreinforcement.com (blog de suplemento, sem oferta). Nada foi enviado.
- Entrega: create_or_update_file do conector desescapa entidades HTML; arquivos com entidades (movimentos.html, playbook) vão por push_files; tudo foi por push_files e conferido por SHA de blob.
- Snapshots master_2026-12-05 e players_2026-12-05 copiados antes da mescla.

## Coleta (2026-12-07)
- Date Range: **2026-11-07 a 2026-12-06** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 03/12; lançando = first_seen ≥ 30/11. Diff contra 06/12 (scripts `_07`, base `_06`).
- Contagem conferida por visão: hearing 204 linhas (E|tinnitus 9, máx. do slider 1613); neuropathy 250 linhas, nenhuma visão com 0 anúncios (D|nerve 3, E|nerve 1 com máx. 319, E|numbness 9, E|tingling 12, demais 15). 72 de 73 landers lidos.
- Visão F: hearing todos com gravidade 0 e neuropathy máx. 55 (filtro 0-60 ok). Auditoria de 20/11 a 07/12 segue com só 01/12 neuropathy F sem filtro.
- **Id com painel inválido:** 5722720833 (hearing C/F, Mgid DK «Forskere forbløffede…», a 0): o painel respondeu «selected id is invalid» (API 422) e o domínio ficou em branco, como no caso 445550. Ficou no master sem domínio; a headline é a mesma do cluster pgsrc/herelnd DK.
- **Outlier buyhears.com 5187552178 (painel):** 06/12 29262 / 3.154.825 → 07/12 22766 / 3.171.095 (última vista 07/12). Painel não rotulou os números; primeiro = gravidade (assumido). Recuo de 22% com strength subindo: ativo, sem artefato. Continua fora do master, aguardando decisão do usuário. Fora do top 3.
- Confirmados: lds.xyz 2223→2462 (voltou), testeauditivo24 1266→2203, healthmatters24 Taboola SK 1102→1613 e 1021→1600, audibene.de Outbrain 750→775 (saiu do 2×), science-actualite 803→1176, washbosswhale RO 1109→982 e SI 638→604, green-ri AdsKeeper SI 782→653 (descongelou). Ausentes: geers.pl 1736 e 2417, testeauditivo24 1909, washbosswhale SI 952, beauty-ri 741. Artefatos (strength igual): hearclear 996→498, healthmatters24 Outbrain 1038→260 (¼), portalsaudenews 637→319, yournaturalharmony 825→413 ×2. Congelados: healthmatters24 Outbrain 2075, yournaturalharmony 950.
- Rever amanhã: healthmatters24 AdsKeeper SK 1066, audibene.de AdsKeeper 810, trendy-info.jp 722, lds.xyz 4801378850 815, washbosswhale AdsKeeper BG 1074, bacanomart 430/415.
- Filtro de nicho: acrescentado o espanhol «oye» (ecarrito.es «¿Ya no oye bien…?» tinha sido excluído por engano). Excluídos: gazetatema.net (política albanesa) em hearing; snook-nitres-sars.space (zumbido) e consumer-times.com (urinário) nas visões de neuropathy.
- Funis novos (só leitura): goldenlivingdaily.life (afiliado AU), ecarrito.es (loja Shopify genérica), snook-nitres-sars.space (advertorial, 34900 CLP), natureoffersforsale.top (404), biccy-enviro-pease.site (TIP THERM 799 Kč), deutscher-gesundheits-fachkreis.de (blog). Nada foi enviado.
- Canal do agente: branch padrão ainda em 2c3382a (25/11), sem pastas spy/ e sem spy/conversa no spy-inbox; nenhum pedido a responder.
- Entrega: tudo por push_files (máx. 4 arquivos via $file por chamada), conferido por SHA de blob.
- Snapshots master_2026-12-06 e players_2026-12-06 copiados antes da mescla.

## Coleta (2026-12-09)
- Date Range: **2026-11-09 a 2026-12-08** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 05/12; lançando = first_seen ≥ 02/12. Diff contra 07/12 (scripts `_09`, base `_07`).
- **A rodada de 08/12 foi incorporada a esta:** a rotina automática coletou os dois raws de 08/12 (Date Range 2026-11-08..2026-12-07) mas não leu os landers, não analisou e não entregou. Em 09/12 o raw de 08 entrou como fonte mais antiga: anúncio só em 08 → valores de 08 (data_ultima_coleta 2026-12-08); em 08 e 09 → valores de 09 com views/termos/redes/geo unidos. Lista de landers = ids novos de 08+09 sem domínio em master, landers antigos ou JSON (121 ids, todos lidos). Não houve entrega separada de 08/12.
- 09/12: hearing 206 linhas (E|tinnitus 11); neuropathy 235 linhas, E|numbness 0 (máx. do slider 177), E|nerve 1 (máx. 474), E|tingling 3; F ≤60 nos dois nichos.
- **Outlier buyhears.com:** 29262 → 22766 → 20574 (strength 3.154.825 → 3.171.095 → 3.189.478). Patamar de ~29 mil não se manteve. Continua fora do master.
- Hosts de rastreio que não contam como player novo nem top 3: adskeeper.co.uk, pgsrc.com, lphst.com, naturmedizin-news.de (acrescentados ao filtro de hosts do analyze_09). snook-nitres-sars.space é excluído explicitamente do nicho neuropathy (anúncio de zumbido).
- Regra de pico aplicada a leituras de 3 dias (07/08/09 pelos raws): repetir + strength subindo confirma; metade exata com strength igual = artefato; strength 2× no 1.º dia = pulso; números idênticos com strength congelado não confirmam (trendy-info 486/30026 e beauty-ri 847/68020 em 08 e 09).
- Correção nos textos gerados: os relatórios de movimentos traziam «desde 04/12» / «Diff vs 04/12» fixos desde 05/12; em 09/12 passaram a dizer 07/12.
- Funis novos (só leitura): plasmglintmoze.space (palmilhas Akusoli), portalg5.com.br (home genérica), maarivhaboker.co.il (403 Cloudflare, não lido). Nada foi enviado.
- Snapshots master_2026-12-07 e players_2026-12-07 já existiam (idênticos ao master/players pós-07/12) e foram a base.

## Coleta (2026-12-10)
- Date Range: **2026-11-10 a 2026-12-09** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 06/12; lançando = first_seen ≥ 03/12. Diff contra 09/12 (scripts `_10`, base `_09`; snapshots master/players_2026-12-09 criados a partir do estado pós-09/12).
- Rodada de um dia só: a mescla da fonte extra de 08/12 foi retirada do analyze/convert. 71 landers lidos, nenhum domínio em branco.
- 10/12: hearing 198 linhas (E|tinnitus 3; F máx. 55); neuropathy 233 linhas, E|nerve 0 (máx. do slider 147), E|numbness 2, E|tingling 5, D|nerve 5, D|numbness 11; F máx. 32.
- **Outlier buyhears.com:** 29262 → 22766 → 20574 → 34777 (strength 3.154.825 → 3.171.095 → 3.189.478 → 3.238.458). Voltou acima do pico com strength subindo; é a primeira leitura nesse nível e precisa repetir. Continua fora do master e do top 3.
- Domínios novos conferidos (headline + página por curl, só leitura): solereview.org e stepritual.com no nicho (tapete EMS cool-mania SE/GR); money-for-life.net no nicho (headlines JP de dormência; página padrão XServer); nomads-notebook.com é hearing (site não respondeu); shoporthevia.com fora do nicho (estenose espinal, como drvitalex.com; 403 de verificação de bot, não contornado).
- Filtro: «しびれ/痺れ» (dormência, JP) entrou no NEURO_KEEP_RE; shoporthevia.com entrou em OFF_NICHE_DOMAINS.
- Regra de pico: metades exatas com strength igual (trendy-info 565→283, herelnd 408→204, naturegrove24 387→194, artstampsea 266→133) = artefato; pulsos 2× (nutritionalreinforcement 1125/2250, bonne-audition 475/950) não contam; hearclear 1342 (strength andou) fica em rever.

## Coleta (2026-12-11)
- Date Range: **2026-11-11 a 2026-12-10** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 07/12; lançando = first_seen ≥ 04/12. Diff contra 10/12 (scripts `_11`, base `_10`; snapshots master/players_2026-12-10 criados a partir do estado pós-10/12). O coletor precisou refazer o login.
- 11/12: hearing 200 linhas (E|tinnitus 5; F máx. 50); neuropathy 233 linhas, E|nerve 0 (máx. do slider 170), E|neuropathy 11, D|nerve 6, D|numbness 14, E|numbness 2, E|tingling 5; F máx. 0. 77 landers, nenhum em branco.
- **Outlier buyhears.com veio dentro do hearing_raw (4 linhas):** o convert_raw_11 agora lê `outlier_*.txt` e retira esses ids antes de gerar o raw. Na primeira passada ele chegou a entrar no master (player foi a escalando com 37893); restaurei master/players a partir do snapshot de 10/12 e rodei de novo. Painel: 34777 / 3.238.458 → 37893 / 3.279.468, repetiu com strength subindo (confirma pela regra), mas segue fora do master até o usuário responder.
- Filtros: «pendengaran» (audição, indonésio) entrou no HEAR_KEEP_RE; consumer-times.com entrou em OFF_NICHE_DOMAINS (vale para os dois nichos; em hearing apareceu com anúncio de zumbido em hebraico).
- Regra de pico: metades exatas com strength igual = artefato (testeauditivo24 1012→506 e 1318→659, bonne-audition 573→287, beauty-ri 682→341); pulsos 2× não contam (bacanomart Taboola 2420/4840); hearclear 1342 não repetiu.
- Funis novos (só leitura): neurobeurer.info (Beurer FM 42/Digitec, sem preço), massneurode.info (massageador 59,99 € na OTTO); poojahankgape.rest e apaidhankplod.site com HTTP 522. Nada foi enviado.

## Coleta (2026-12-12)
- Date Range: **2026-11-12 a 2026-12-11** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 08/12; lançando = first_seen ≥ 05/12. Diff contra 11/12 (scripts `_12`, base `_11`; snapshots master/players_2026-12-11 criados a partir do estado pós-11/12). 72 landers lidos, nenhum em branco.
- 12/12: hearing 14 visões, 205 linhas (118 únicos; E|tinnitus 10 cartões, slider máx. 1943; E|hearing máx. 2823; F todos com gravidade 0; G dias 30–553/30–549); neuropathy 19 visões, 263 linhas (144 únicos; sliders máx. nerve 700, numbness 800, tingling 800, neuropathy E 300–3630; E|nerve 4, E|numbness 9, E|tingling 10; F todos a 0; G dias 30–543).
- **Lição nova (Sort):** depois de Reset All a caixa Sort fica vazia (ordem dos mais novos). O sort precisa ser escolhido explicitamente em cada visão e conferido. Sinal de que o sort não foi aplicado: na visão A todos os anúncios com gravidade 0 e first_seen de ontem. Em 12/12 a primeira passada de A do neuropathy gravou assim, para os 4 termos; A foi refeita com Sort Most Popular (Recent) e a primeira passada ficou em coleta_2026-12-12/n/data_first_pass.txt.
- **Outlier buyhears.com** (Revcontent 5187552178, lido no painel, fora do raw pelo `outlier_*.txt`): 34777 / 3.238.458 (10/12) → 37893 / 3.279.468 (11/12) → 31074 / 3.352.780 (12/12). Gravidade -18% com strength +73.312; 3 leituras acima de 31 mil. Segue fora do master e do top 3 até o usuário responder.
- Regra de pico aplicada hoje: nenhuma metade exata com strength igual e nenhum número congelado nas leituras do dia. Pulsos 2× no 1.º dia não contam (getcloudone.de AT 700 / 1.400 e mais 9 cartões, serenatura24 550 / 1.100, yournaturalharmony 275 / 550, bacanomart 5736963467 1482 / 2.965, geers.pl 295 / 590 ×2), mas pulsos de ontem que repetiram com strength subindo contam (bacanomart Taboola CO 5734582856 2420 → 3630; bonne-audition 425 / 850 → 526 / 1.866; audibene.de 325 / 650 → 387 / 1.100). O 1943 de lds.xyz coincide com o de healthmatters24 e com o teto do slider E|tinnitus: valor igual não confirma nível.
- Hosts de rastreio que não contam como player novo nem top 3: adskeeper.co.uk, pgsrc.com, lphst.com, naturmedizin-news.de. O analyze marcou getcloudone.de como escalando por causa do pulso de 700; não vale como escalada.
- Funis novos (só leitura, curl): dampwad.site (botas de massagem Mirusens 129,13 €, GR; headline de zumbido não bate com a lander), blameclapsmaund.fun (Wellnexis COD, $174.900 COP), norsila.site (rolo de madeira € 15,00, IT), biccy-enviro-pease.site (TIP THERM 799 Kč, CZ); apotheken-ratgeber.de devolve 404. Nada foi enviado.
- Canal do agente: branch padrão ainda em 2c3382a (25/11); sem pedidos, aprendizados, resultados, conversa ou revisão.

## Coleta (2026-12-13)
- Date Range: **2026-11-13 a 2026-12-12** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 09/12; lançando = first_seen ≥ 06/12. Diff contra 12/12 (scripts `_13`, base `_12`; snapshots master/players_2026-12-12 criados a partir do estado pós-12/12). 81 landers lidos, nenhum em branco.
- 13/12: hearing 14 visões, 202 linhas (102 únicos; E|tinnitus só 7 cartões, 412–1414; E|hearing 541–1861; F todos a 0); neuropathy 19 visões, 241 linhas (143 únicos; E|nerve 1 cartão, slider máx. 321; E|numbness 5 e E|tingling 6, máx. 740; D|nerve 10, D|numbness 9).
- **F|neuropathy copiada de C:** o coletor anotou que F usou os mesmos 15 primeiros de C (todos a 0, first_seen 12/12). Regra de 20/11 e 25/11 aplicada: `UNRELIABLE_BLOCKS = {("F","neuropathy")}` no convert_raw_13; gravidade e datas entram, a letra F não entra em views nem conta como evidência.
- **Lição nova (artefato de ¼):** além da metade exata, hoje apareceram muitas quedas para exatamente ¼ com strength igual (bacanomart 5734582856 3630 → 908; 9 dos 10 pulsos de getcloudone.de, 700 → 175 etc.; yournaturalharmony, washbosswhale 5704240347, money-for-life). Tratar ½ e ¼ com strength igual como artefato; o pulso 2× do 1.º dia costuma terminar assim no 2.º ou 3.º dia. O maior número do neuropathy de ontem (bacanomart 3630) não se sustentou: cartão com last_seen 09/12 e strength congelada desde 12/12.
- **Outlier buyhears.com** (Revcontent 5187552178, painel, fora do raw pelo `outlier_*.txt`): 37893 / 3.279.468 (11/12) → 31074 / 3.352.780 (12/12) → 21968 / 3.365.642 (13/12). Segunda queda (-29%) e strength desacelerando (+12.862). Segue fora do master e do top 3 até o usuário responder.
- Hearing: recuo geral dos grandes Taboola (naturegrove24 2444 → 1514, drugie-ucho 2345 → 1400, lds.xyz 1943 → 1431, healthmatters24 1867 → 1152) com strength subindo em todos: ativos, patamar menor, não artefato. Só seravia.info (1414) e trendy-info.jp (Popin, 4 dias) subiram entre os grandes.
- Filtro: «goed horen / slecht horen / horen» (NL) entrou no HEAR_KEEP_RE (audika.nl «Dit is waarom goed horen niet duur hoeft te zijn» tinha sido excluído). Para isso, master/players foram restaurados do snapshot de 12/12 e o analyze_13 rodou de novo.
- Pulsos 2× do 1.º dia que o analyze promoveu a escalando (toprisparmio.com 275, gesund-vital-ratgeber.org 175 ×2 em hearing): não valem como escalada.
- Funis novos (só leitura, curl): purcuff.org (protetor auricular Soundbrenner Minuendo 199 €, PT; headline de zumbido não bate com o produto), audika.nl (rede Audika NL, teste grátis). Nada foi enviado.
- Canal do agente: branch padrão ainda em 2c3382a (25/11), sem spy/ (pedidos, aprendizados, resultados, processados, conversa, revisão); spy-inbox sem spy/conversa. Nenhum pedido a responder.

## Coleta (2026-12-14)
- Date Range: **2026-11-14 a 2026-12-13** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 10/12; lançando = first_seen ≥ 07/12. Diff contra 13/12 (scripts `_14`, base `_13`; snapshots master/players_2026-12-13 criados a partir do estado pós-13/12). 90 landers lidos, nenhum em branco.
- 14/12: hearing 14 visões, 204 linhas (127 únicos; E|tinnitus 9 cartões, 300–1075; F todos a 0); neuropathy 19 visões, 241 linhas (131 únicos; E|nerve 0 com slider máx. 203; D|nerve 11, D|numbness 10, E|numbness 5, E|tingling 5).
- **F|neuropathy com os mesmos ids de C, mas legítima:** o coletor leu cada visão da própria página e todos os cartões têm first_seen 13/12 a 0. Tratada como em 26/11 (sobreposição natural de anúncios novos), não como bloco copiado: `UNRELIABLE_BLOCKS` vazio no convert_raw_14.
- **Os «rever» de ontem viraram artefato:** washbosswhale AdsKeeper CZ 5704070438 1942 → 984 → 492 (metade duas vezes, strength congelada desde 12/12) e green-ri Mgid SI 5107502756 916 → 229 (¼, strength igual). Um salto isolado com strength subindo ainda pode virar ½ ou ¼ no dia seguinte: só promover a top 3 depois de repetir.
- **Número idêntico com strength igual em dois dias** (ecarrito.es 5742703485 650 / 1.300) não confirma nível.
- Saltos reais de hoje (strength subindo muito, leitura única, rever amanhã): drugie-ucho.pl 5485982246 249 → 2159 (+4.070) e naturacomfort.com Taboola 5315300313 207 → 1500 (+3.345).
- Grandes ausentes (last_seen 12/12): gaes.es 1861, naturegrove24 Taboola 1514, geers.pl 1167/680/637. Não tratar como queda: só ausência no pull.
- Pulsos 2× que o analyze promoveu a escalando (purcuff.org 225 em hearing; norsila.site 225 em neuropathy): não valem. linfaflowstore.online 246 → 316 (+740) vale, mas é 1 anúncio e a raiz dá 404.
- **Falso positivo de lateralização:** «headline próxima» juntou healthgo.life (chinês) e herelnd.com (hebraico) em 27 pares sem phash. Pares só por headline entre escritas diferentes precisam de conferência manual.
- Funis novos (só leitura, curl): healthgo.life (loja COD de Taiwan, «日本の耳靈通» NT$ 999), deinewohlzeit.com (raiz = cápsulas de creatina com noindex; sinal de página branca), comunicareaparelhosauditivos.com (rede Comunicare BR, Widex/Signia), linfaflowstore.online (404). Nada foi enviado.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 31074 / 3.352.780 (12/12) → 21968 / 3.365.642 (13/12) → 21650 / 3.386.975 (14/12). Queda parou e a strength acelerou (+21.333). Segue fora do master e do top 3 até o usuário responder.
- Hora da entrega: o `date` da caixa mostrou UTC; usar `TZ=America/Sao_Paulo date +%H%M` para o HHMM.
- Canal do agente: branch padrão ainda em 2c3382a (25/11), sem spy/ (pedidos, aprendizados, resultados, processados, conversa, revisão); spy-inbox sem spy/conversa. Nenhum pedido a responder.

## Coleta (2026-12-15)
- Date Range: **2026-11-15 a 2026-12-14** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 11/12; lançando = first_seen ≥ 08/12. Diff contra 14/12 (scripts _15, base _14; snapshots master/players_2026-12-14 criados a partir do estado pós-14/12). 64 landers lidos, nenhum em branco.
- 15/12: hearing 14 visões, 206 linhas (110 únicos; E|tinnitus 11 cartões, 342–1079; E|hearing até 2266; C e F a 0); neuropathy 19 visões, 241 linhas (141 únicos; E|nerve 0 com slider máx. 172; D|nerve 9, D|numbness 9, E|numbness 8, E|tingling 5). O coletor de neuropathy gravou as linhas num arquivo (a resposta não cabia): copiar de /workspace/anstrex_neuropathy_<data>.txt para coleta_<data>/neuropathy_raw.txt.
- **Filtro:** «tintelend/tintelen» (NL) entrou no NEURO_KEEP_RE (neurotens.nl «Tintelende, pijnlijke voeten?» tinha sido excluído). master/players restaurados do snapshot de 14/12 e analyze_15 rodado de novo.
- **adskeeper.com** é host da rede, como adskeeper.co.uk: entrou em TRACKING_HOSTS e no guess_tipo; nunca player novo nem top 3.
- **¼ e ½ de novo, strength congelada:** healthmatters24 Taboola SK 5654447131 1152 → 576 → 144; hearclear 5623007172 1021 → 511 → 256; adskeeper.co.uk 5535748504 1067 → 267.
- Saltos de leitura única para rever amanhã: green-ri AdsKeeper RO 5063716658 377 → 2178 (+3.980); ecarrito.es AdsKeeper ES 5741227716 2266 / 7.300 e 5744733673 1430 / 3.920 (estreia). O salto de ontem de drugie-ucho (2159) se sustentou (1909, strength +1.660); o de naturacomfort Taboola (1500) recuou para 880.
- Números congelados que voltaram a andar (ecarrito Mgid 650 / 1.300 → 850 / 3.150): o congelado de dois dias não era o fim do anúncio.
- Funil novo (só leitura, curl): neurotens.nl (tapete NMES/TENS, € 99,90, 90 dias, checkout próprio). Nada foi enviado.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 21968 / 3.365.642 (13/12) → 21650 / 3.386.975 (14/12) → 17563 / 3.400.452 (15/12). Nova queda; strength desacelerou (+13.477). Segue fora do master e do top 3 até o usuário responder.
- Canal do agente: branch padrão ainda em 2c3382a (25/11), sem spy/ (pedidos, aprendizados, resultados, processados, conversa, revisão). Nenhum pedido a responder.

## Coleta (2026-12-16)
- Date Range: **2026-11-16 a 2026-12-15** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 12/12; lançando = first_seen ≥ 09/12. Diff contra 15/12 (scripts _16, base _15; snapshots master/players_2026-12-15 criados a partir do estado pós-15/12). 50 de 51 landers lidos; o id em branco «17886» não é anúncio (o número de gravidade do outlier foi lido como id na lista de landers): ignorar.
- 16/12: hearing 14 visões, 206 linhas (113 únicos; E|tinnitus 11 cartões, 343–1672; E|hearing 356–3465; máx. dos sliders 1672 e 3465; F|tinnitus até 50, F|hearing a 0); neuropathy 19 visões, 243 linhas (136 únicos; E|nerve 0 com slider máx. 231; D|nerve 8, D|numbness 12, E|numbness 6, E|tingling 7; F ≤ 38).
- **Outlier sem arquivo próprio:** hoje a linha OUTLIER veio só dentro do hearing_raw.txt. Ela já não entra no raw (o parser só lê linhas A–G), mas foi copiada para coleta_2026-12-16/outlier_5187552178.txt para o convert registrar o id como excluído, como nos dias anteriores.
- **Teto do slider:** drugie-ucho 5538344585 3465 e healthmatters24 5654444950 1672 são exatamente os máximos dos sliders de E|hearing e E|tinnitus. O máximo do slider é o maior cartão do intervalo, então a coincidência é esperada; mesmo assim, número igual ao teto conta como leitura única até repetir.
- **Repetições:** o 2159 de drugie-ucho (14/12) ficou em 1909 e depois 1344 (strength +780): sustentou, recuando. O 1500 de naturacomfort Taboola (14/12) não repetiu (880 → 525). ecarrito AdsKeeper ES confirmou (2266 → 2108; 1430 → 1975). green-ri RO 2178 → 1379 (+580): não repetiu o patamar.
- **½ e ¼ com strength congelada:** healthmatters24 Taboola SK 5654447131 144 → 72; serenatura24 Outbrain CZ 500 → 250 e 500 → 125 (strength 1.000). Números idênticos e congelados (ecarrito Mgid 850 / 3.150 e 534 / 3.720) não confirmam nada.
- Hosts: riazor.org (futebol) excluído em hearing; lavanguardia.com (notícia) excluído em neuropathy.
- Funil novo (só leitura, curl): nervopower.com (raiz 404). Nada foi enviado.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 21650 / 3.386.975 (14/12) → 17563 / 3.400.452 (15/12) → 17886 / 3.418.662 (16/12, last_seen 16/12). Voltou a subir um pouco; strength +18.210. Segue fora do master e do top 3 até o usuário responder.
- **Entrega de 15/12 incompleta:** só 14 de 72 arquivos tinham chegado ao spy-inbox (1 arquivo por commit). Os 58 restantes foram enviados em 16/12 em 15 lotes sequenciais («spy 2026-12-15 (complemento em 16/12)») e os 72 conferidos por SHA. Conferir sempre se o último lote chegou.
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-17)
- Date Range: **2026-11-17 a 2026-12-16** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 13/12; lançando = first_seen ≥ 10/12. Diff contra 16/12 (scripts _17, base _16; snapshots master/players_2026-12-16 criados a partir do estado pós-16/12).
- 17/12: hearing 14 visões, 207 linhas (117 únicos; E|tinnitus 12 cartões, 309–1658; E|hearing 375–4222; F máx. 45); neuropathy 19 visões, 224 linhas (139 únicos; D|nerve e E|nerve 0 com máx. 194; D|numbness 6; E|numbness 4 e E|tingling 4, os mesmos cartões; F máx. 25).
- **Linhas `# GRAV|visão|termo|mín|máx` no topo dos raws:** o coletor agora registra os limites do filtro de gravidade por visão. Máximos de hoje: tinnitus 1658, hearing 4222, neuropathy 1858, numbness/tingling 1634, nerve 194, G|tinnitus 919. Valor igual a um desses máximos é leitura única, mesmo com strength subindo (hoje: drugie-ucho 4222, healthmatters24 1658, seravia 919, naturacomfort Outbrain 1634, adskeeper.co.uk 1858, getcloudone 194).
- **Landers rápidos demais:** 56 de 56 domínios. Conferido antes de usar: mesmos ids e mesma ordem de ids_landers.txt; domínio de cada id comparado com headline, rede e país. Nenhum suspeito; os 5 domínios inéditos foram abertos com curl (dailysupfeet.com advertorial de neuropatia; programamundosaude.com WordPress vazio; visionaryecho.com sem resposta; discover-news.tokyo página em branco; capital.fr site de economia). capital.fr («Appels silencieux…») e discover-news.tokyo (ombro/braço) saíram pelo filtro de nicho.
- Cartão 3896703522 (wellnessgaze, Revcontent): segunda bandeira sem tooltip; gravado só «UK». Não juntar 445550 com wellnessgaze.
- **Checagem de ontem:** drugie-ucho 5538344585 3465 → 4222 e healthmatters24 5654444950 1672 → 1658 (os dois de novo no máximo do filtro: leitura única); naturacomfort Outbrain 2485 → 1634 (máximo do filtro; o 2485 era o topo das mesmas visões); naturacomfort Taboola 5314359693 2039 → 1584 (sustentou); audionovabrasil 4984876651 1587 → 876 (não repetiu); testeauditivo24 5731568656 1000 → 1605 (terceira alta); nervopower.com ausente.
- **½ e ¼ com strength congelada:** healthmatters24 Taboola SK 72 → 36; serenatura24 Outbrain CZ 250 → 63, 125 → 63, 258 → 129; science-actualite 5291904741 421 → 211.
- Funis novos (só leitura, curl): dailysupfeet.com (Nouvera NeuroSoothe, US$ 138, 80% OFF; botões para /preclick, não seguidos), programamundosaude.com (vazio), visionaryecho.com (sem resposta). Nada foi enviado.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 17886 / 3.418.662 (16/12) → 14896 / 3.430.569 (17/12, last_seen 17/12). Gravidade −16,7%; strength +11.907. Segue fora do master e do top 3 até o usuário responder.
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-18)
- Date Range: **2026-11-18 a 2026-12-17** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 14/12; lançando = first_seen ≥ 11/12. Diff contra 17/12 (scripts `_1218` gerados a partir dos `_17` com notas_1218/mk.py; os `*_18.py` de novembro não foram usados nem alterados; snapshots master/players_2026-12-17 criados a partir do estado pós-17/12).
- 18/12: hearing 14 visões, 203 linhas (107 únicos; E|tinnitus 8 cartões, 308–2694; E|hearing 302–3959; F máx. 50); neuropathy 19 visões, 230 linhas (137 únicos; D|nerve 5 e E|nerve 0 com máx. 253; D|numbness 7, D|tingling 15, E|numbness 5, E|tingling 6). O site mudou a marcação dos cards, mas o formato das linhas é o mesmo.
- Máximos do filtro (linhas `# GRAV|`): tinnitus 2694, hearing 3959, neuropathy 1973, numbness/tingling 2392, nerve 253. Iguais ao máximo hoje (leitura única): naturegrove24 3959, healthmatters24 2694, naturacomfort Outbrain 2392, beauty-ri 1973, tadahitasurakeizoku 253.
- **Landers:** 53 de 53, mesmos ids e mesma ordem de ids_landers.txt; domínio de cada id comparado com headline, rede e país. Nenhum em branco. Domínios abertos com curl: neurotavaplus.info e neurobeurer.info (ratgeber DE de massageador por afiliado), neuro-socken-de.com (estacionado, Funnelish), portalg5.com.br (portal; raiz com advertorial de barbeador, mas já estava no master com a mesma headline em 06/12). programamundosaude.com continua WordPress vazio; visionaryecho.com continua sem conteúdo.
- Cartão 3896703522 (wellnessgaze, Revcontent): país de novo em branco na segunda bandeira; gravado só «UK». Não juntar 445550 com wellnessgaze.
- **Checagem de ontem:** drugie-ucho 5538344585 4222 → 3946 (abaixo do teto, strength +3.670: sustentou); healthmatters24 5654444950 1658 → 2694 (= máx. tinnitus, leitura única); naturacomfort Outbrain 5230043727 1634 → 2392 (= máx., leitura única); testeauditivo24 5650560415 2082 → 1296 (+510, recuou mas segue alto); nervopower, green-ri 5063716658 e drugie 5485982246 seguem ausentes.
- **½ com strength congelada:** healthmatters24 Outbrain PL 1150 → 575; ecarrito AdsKeeper 1100 → 550; audionovabrasil 4984876651 876 → 438; ecarrito Mgid 499 → 250; adskeeper.co.uk 1858 → 929; adskeeper.com 490 → 245; healthmatters24 Outbrain SK 852 → 213 (¼).
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 14896 / 3.430.569 (17/12) → 20223 / 3.456.119 (18/12, last_seen 18/12). Gravidade +35,8%; strength +25.550. Segue fora do master e do top 3 até o usuário responder.
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-19)
- Date Range: **2026-11-19 a 2026-12-18** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 15/12; lançando = first_seen ≥ 12/12. Diff contra 18/12 (scripts `_1219` gerados a partir dos `_1218` com notas_1219/mk.py; os `*_19.py` de novembro não foram usados nem alterados; snapshots master/players_2026-12-18 criados a partir do estado pós-18/12).
- 19/12: hearing 14 visões, 200 linhas (115 únicos; E|tinnitus 5 cartões); neuropathy 19 visões, 225 linhas (138 únicos; D|nerve 7, E|nerve 1; E|neuropathy 11).
- Máximos do filtro (linhas `# GRAV|`): tinnitus 2694, hearing 3878, neuropathy 1100, numbness/tingling 1933, nerve 343. Iguais ao máximo hoje (leitura única): drugie-ucho 3878, healthmatters24 2694 (igual a ontem, strength igual), naturacomfort Outbrain 1933, beauty-ri 1100, getcloudone 343.
- **Landers:** 55 de 55, mesmos ids e mesma ordem de ids_landers.txt; domínio de cada id comparado com headline, rede e país. Nenhum em branco. Abertos com curl: bedstehoereapparater.dk (quiz de teste grátis DK; https deu captcha, lido pelo redirecionamento de http, sem contornar nada), birmingham-now.co.uk (jornal; anúncio de audiência judicial, fora do nicho), buzzandblink.com e visionaryecho.com (portais de arbitragem do mesmo molde), comunicareaparelhosauditivos.com (rede Comunicare BR); elreporte.online e cuidadosdocorpo.com 403.
- **Filtro de nicho:** buzzandblink.com em búlgaro («слухови апарати») foi excluído por falta de termo reconhecido; birmingham-now.co.uk («appeal hearing») entrou como player novo em hearing, mas é fora do nicho.
- Cartão 3896703522 (wellnessgaze, Revcontent): hoje com geos GB,NG.
- **Checagem de ontem:** naturegrove24 3959 → 3277 (sustentou abaixo do teto); healthmatters24 2694 → 2694 / 39.789 (igual, não confirma); naturacomfort Outbrain 2392 → 1933 (= máx.); beauty-ri 1973 → 1100 (= máx.); gaes.es 3266 → 2216 (sustentou); naturacomfort 5230097006 1158 → 1191 (sustentou); voltaram audionovabrasil 5059054838 (995) e drugie 5485982246 (970); seguem ausentes nervopower, green-ri 5063716658 e testeauditivo24 5731568656.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 20223 / 3.456.119 (18/12) → 17209 / 3.470.315 (19/12, last_seen 19/12). Gravidade −14,9%; strength +14.196. Segue fora do master e do top 3 até o usuário responder.
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-20)
- Date Range: **2026-11-20 a 2026-12-19** em todas as visões, Reset All antes de cada visão. Classes: parado = última vista ≤ 16/12; lançando = first_seen ≥ 13/12. Diff contra 19/12 (scripts `_1220` gerados a partir dos `_1219` com notas_1220/mk.py; os `*_20.py` de novembro não foram usados nem alterados; o trail_1220 precisou de ajuste manual para incluir o dia 20; snapshots master/players_2026-12-19 criados a partir do estado pós-19/12).
- 20/12: hearing 14 visões, 200 linhas (118 únicos; E|tinnitus 5 cartões); neuropathy 19 visões, 229 linhas (139 únicos; E|nerve 1).
- **Geos:** o coletor anotou que os geos vieram como códigos de 2 letras. Já vinham assim em 19/12, e o convert_raw_1220 mantém códigos de 2 letras como estão (norm_geo). Todos os geos do raw ficaram em código, nenhum em branco.
- Máximos do filtro (linhas `# GRAV|`): tinnitus 1125, hearing 4009, neuropathy 896, numbness/tingling 2716, nerve 342. Iguais ao máximo hoje (leitura única): drugie-ucho 4009, healthmatters24 1125, naturacomfort Outbrain 2716, beauty-ri 896, getcloudone Outbrain 5735738061 342.
- **Landers:** 49 de 49, mesmos ids e mesma ordem de ids_landers.txt; domínio de cada id comparado com headline, rede e país. Nenhum em branco. Abertos com curl: dobrello.com (loja COD polonesa multitema), cretaone.gr (portal de notícias; anúncio fora do nicho), lp-im.com (WordPress com template de imobiliária, plataforma de landing), findmebuy.com (arbitragem de busca), biccy-enviro-pease.site (advertorial tcheco TIP THERM), upstreamread.com (portal de arbitragem); programamundosaude continua WordPress vazio; elreporte.online e cuidadosdocorpo.com 403.
- **Filtro de nicho:** cretaone.gr (notícia sobre emprego de surdos) foi excluído; buzzandblink.com em búlgaro continua excluído por falta de termo reconhecido.
- **Checagem de ontem:** drugie-ucho 3878 → 4009 (= máx.); healthmatters24 2694 → 1125 (= máx.); naturacomfort Outbrain 1933 → 2716 (= máx.); beauty-ri 1100 → 896 (= máx.); getcloudone 5694387137 343 → 274; bonne-audition 1504 → 912; voltaram testeauditivo24 5731568656 (772) e green-ri 5063716658 (802); nervopower segue ausente.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 17209 / 3.470.315 (19/12) → 19999 / 3.493.105 (20/12, last_seen 20/12). Gravidade +16,2%; strength +22.790. Segue fora do master e do top 3 até o usuário responder.
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-21)
- Date Range: **2026-11-21 a 2026-12-20** em todas as visões. Classes: parado = última vista ≤ 17/12; lançando = first_seen ≥ 14/12. Diff contra 20/12 (scripts `_1221` gerados a partir dos `_1220` com notas_1221/mk.py, escrito à mão; os `*_21.py` de novembro não foram usados nem alterados (md5 conferido); trail_1221 gerado já inclui o dia 21 nas duas listas de dias; snapshots master/players_2026-12-20 criados a partir do estado pós-20/12).
- 21/12: hearing 14 visões, 199 linhas (116 únicos; E|tinnitus 4 cartões, todos os que existem com ≥ 300); neuropathy 19 visões, 225 linhas (136 únicos; E|nerve 0, máx. de nerve 270; D|nerve 10).
- **F|hearing:** o coletor anotou que F|hearing tem os mesmos 15 cartões mais novos de C|hearing, todos com gravidade 0. É o mesmo padrão de 19 e 20/12 (visões de mais novos extraídas separadamente); tratada como extração válida, UNRELIABLE_BLOCKS vazio.
- Máximos do filtro (linhas `# GRAV|`): tinnitus 1273, hearing 2674, neuropathy 899, numbness/tingling 2783, nerve 270. Iguais ao máximo hoje (leitura única): naturegrove24 2674, seravia 1273, naturacomfort Outbrain 2783, beauty-ri 899, getcloudone Outbrain 5735721771 270.
- **Landers:** 52 de 52, mesmos ids e mesma ordem de ids_landers.txt; domínio de cada id comparado com headline, rede e país. Nenhum em branco. Abertos com curl: giornale-salute.it (blog de saúde em italiano), porchandpine.online (advertorial de massageador de pés, afiliado Amazon), infoseek.co.jp (portal de notícias da Rakuten; anúncio fora do nicho), truevitalhub.com (página «Em breve»); programamundosaude continua WordPress vazio; elreporte.online e cuidadosdocorpo.com 403; lp-im.com continua template de imobiliária; dobrello.com continua loja COD polonesa.
- **Filtro de nicho:** infoseek.co.jp (história sem termo de audição) excluído em hearing; truevitalhub.com (zumbido) e programamundosaude excluídos em neuropathy; discover-news.tokyo continua fora.
- **Checagem de ontem:** drugie-ucho 4009 → 2519 (abaixo do teto, segue alto); healthmatters24 1125 → 282 (artefato ¼); naturacomfort Outbrain 2716 → 2783 (= máx.); beauty-ri 896 → 899 (= máx.); getcloudone 5735738061 (342) ausente; geers.pl 1663 → 1244 (salto sustentado); neurobeurer 543 → 284 (não sustentou); naturacomfort 5230097006 voltou com 985; nervopower segue ausente.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 19999 / 3.493.105 (20/12) → 23707 / 3.520.520 (21/12, last_seen 21/12). Gravidade +18,5%; strength +27.415. Segue fora do master e do top 3 até o usuário responder.
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-23)
- **22/12 ficou sem coleta** (o Cloudflare travou no login). A base de comparação é 21/12; nenhum dado de 22/12 foi criado. A pasta coleta_2026-12-22 só tem os dois arquivos de tarefa.
- Date Range: **2026-11-23 a 2026-12-22** em todas as visões. Classes: parado = última vista ≤ 19/12; lançando = first_seen ≥ 16/12. Diff contra 21/12 (scripts `_1223` gerados a partir dos `_1221` com notas_1223/mk.py: as datas da coleta avançaram 2 dias e a base de comparação, YDAY, snapshots e diff_contra, foi ajustada para 21/12; os `*_23.py` de novembro não foram usados nem alterados (md5 conferido); trail_1223 inclui o dia 23 e não tem o dia 22; snapshots master/players_2026-12-21 criados a partir do estado pós-21/12).
- 23/12: hearing 14 visões, 198 linhas (107 únicos; E|tinnitus 3 cartões); neuropathy 19 visões, 224 linhas (127 únicos; E|nerve 1; D|nerve 10).
- **Visão D de hearing:** nas linhas `# GRAV|D|tinnitus|100|420` e `# GRAV|D|hearing|100|16284` o máximo anotado é o teto da busca, mas os cartões de D ficaram todos entre 100 e 300 (D|tinnitus 115–244, D|hearing 153–295). Visão D tratada como válida.
- **buyhears nas visões:** o 5187552178 apareceu em A, B, E e G de hearing com 16284 / 3.529.382; o convert tirou o id do raw, como nos dias anteriores.
- **F|hearing e F|tinnitus:** idênticas a C (mais novos, gravidade 0), mesmo padrão dos dias anteriores; UNRELIABLE_BLOCKS vazio.
- Máximos do filtro (linhas `# GRAV|`): tinnitus 420, G|tinnitus 312, hearing 16284 (= gravidade do buyhears de hoje), neuropathy 2079, numbness/tingling 1732, nerve 357. Iguais ao máximo hoje (leitura única): lphst.com 5729254413 420 (host), gesund-vital-ratgeber.org 5189682716 312, beauty-ri 5007948473 2079, naturacomfort Outbrain 5230043727 1732, getcloudone 5735721771 357.
- **Landers:** 64 de 64, mesmos ids e mesma ordem de ids_landers.txt; domínio de cada id comparado com headline, rede e país. Nenhum em branco. Abertos com curl: lifetechadviser.com (advertorial de gadgets), sobiologia.com.br (portal de biologia; anúncio fora do nicho), hear-pro.com (página «Content delivery network»), heartlandhealthjournal.com (jornal de saúde e nervos); programamundosaude continua WordPress vazio; elreporte.online e cuidadosdocorpo.com 403; lp-im.com continua template de imobiliária; dobrello.com deu 403 «Verifying your connection...».
- **Filtro de nicho:** sobiologia.com.br («Células nervosas») excluído em neuropathy; pgsrc.com (headline finlandesa sobre visão) excluído em hearing.
- **Checagem de 21/12:** naturegrove24 2674 → 1565 (abaixo do teto, segue alto); seravia 1273 → 209 (não sustentou); naturacomfort Outbrain 2783 → 1732 (= máx.); beauty-ri 899 → 2079 (= máx.); getcloudone 5735721771 270 → 357 (= máx.); testeauditivo24 5765137489 1175 → 570; bonne-audition 5731055610 segue ausente; green-ri 5063716658 voltou com 141; getcloudone 5735738061 voltou com 182; nervopower segue ausente.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 23707 / 3.520.520 (21/12) → 16284 / 3.529.382 (23/12, last_seen 22/12). Gravidade −31,3%; strength +8.862. Segue fora do master e do top 3 até o usuário responder.
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-24)
- 22/12 ficou sem coleta; 23/12 já foi entregue. A base de comparação é 23/12. Date Range: **2026-11-24 a 2026-12-23** em todas as visões. Classes: parado = última vista ≤ 20/12; lançando = first_seen ≥ 17/12. Diff contra 23/12 (scripts `_1224` gerados a partir dos `_1223` com notas_1224/mk.py, escrito à mão: datas de dezembro ≥ 7 avançaram 1 dia, o início do intervalo de novembro avançou para 2026-11-24, e a base de comparação, YDAY, snapshots e diff_contra, foi ajustada para 23/12; os `*_18.py..*_30.py` de novembro não foram alterados (md5 conferido); trail_1224 inclui o dia 24 e não tem o dia 22; snapshots master/players_2026-12-23 criados a partir do estado pós-23/12 e conferidos com cmp).
- 24/12: hearing 14 visões, 200 linhas (111 únicos com o buyhears, 110 no raw; E|tinnitus 5 cartões); neuropathy 19 visões, 226 linhas (124 únicos; E|nerve 1; D|nerve 14).
- **Visão D de hearing:** D=100–300 conferido; os cartões de D ficaram entre 100 e 300 (D|tinnitus 101–270, D|hearing 166–286). Visão D tratada como válida. E=300–máx. conferido.
- **buyhears nas visões:** o 5187552178 apareceu em A, B, E e G de hearing com 34502 / 3.582.102; o convert tirou o id do raw, como nos dias anteriores.
- **F|hearing:** igual a C (mais novos, gravidade 0), mesmo padrão dos dias anteriores; F|tinnitus não é igual a C.
- Tetos do filtro (linhas `# GRAV|`): tinnitus 450, hearing 34502 (= gravidade do buyhears de hoje), neuropathy 1557, nerve 558, numbness/tingling 2653. Iguais ao teto hoje (leitura única): wellnessgaze.com 3889060427 450, beauty-ri 5007948473 1557, getcloudone 5694387137 558, naturacomfort Outbrain 5230043727 2653.
- **Ambiente:** o venv `/tmp/spyvenv/bin/python` não existe mais; o analyze_1224 rodou com o `python3` do sistema (requests, PIL e imagehash instalados). O digest rodou antes do analyze e ficou desatualizado; foi rodado de novo depois.
- **Landers:** 55 de 55, mesmos ids e mesma ordem de ids_landers.txt; domínio de cada id comparado com headline, rede e país. Nenhum em branco. Abertos com curl: doumsbungerdeek.site (página de venda Wellnexis, neuropatia, pagamento na entrega), travelcaribou.com (site de viagens), apothekenblatt.de (guia de saúde; já no master de neuropathy), www.resultssuggestions.com (arbitragem de busca; já no master de hearing), welt-der-gesundheit.net (portal de saúde), dobrello.com (voltou a abrir; loja polonesa); stormpop.fun deu 400; toprisparmio.com falhou na conexão TLS; programamundosaude continua WordPress vazio; elreporte.online e cuidadosdocorpo.com 403; lp-im.com continua template de imobiliária.
- **Filtro de nicho:** buzzday.info (moedas, «10 lire con la spiga») excluído em hearing; travelcaribou.com («nervøs» = nervosismo de viagem) excluído em neuropathy. Players novos de neuropathy conferidos como do nicho pelas headlines: doumsbungerdeek.site, stormpop.fun, welt-der-gesundheit.net. toprisparmio.com e resultssuggestions.com já estavam no master de hearing.
- **Checagem de 23/12:** beauty-ri 2079 → 1557 (= teto); naturacomfort Outbrain 1732 → 2653 (= teto); getcloudone 5735721771 357 → 191; gesund-vital-ratgeber 5189682716 312 → 156 (½, strength igual: artefato); lphst 420 → 243 (host); bacanomart 1192 → 298 (¼, strength igual: artefato); artstampsea 635 → 411; audionovabrasil 5059054838 1799 → 1226 (recuou, segue alto); geers.pl 5683311741 voltou com 423; washbosswhale RO 5538641885 voltou com 362; bonne-audition 5731055610 segue ausente; nervopower segue ausente.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 16284 / 3.529.382 (23/12) → 34502 / 3.582.102 (24/12, last_seen 23/12). Gravidade +111,9%; strength +52.720. Segue fora do master e do top 3 até o usuário responder.
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-25)
- Base de comparação: 24/12. Date Range: **2026-11-25 a 2026-12-24** em todas as visões. Classes: parado = última vista ≤ 21/12; lançando = first_seen ≥ 18/12. Diff contra 24/12 (scripts `_1225` gerados a partir dos `_1224` com notas_1225/mk.py: datas de dezembro ≥ 7 avançaram 1 dia e o início do intervalo de novembro foi para 2026-11-25; a base de comparação, YDAY, snapshots e diff_contra, ficou 24/12; os `*_18.py..*_30.py` de novembro não foram alterados (md5 conferido); trail_1225 inclui o dia 25 e não tem o dia 22; snapshots master/players_2026-12-24 criados a partir do estado pós-24/12 e conferidos com cmp). Analyze rodou com o `python3` do sistema.
- 25/12: hearing 14 visões, 200 linhas (110 únicos; E|tinnitus 5 cartões); neuropathy 19 visões, 224 linhas (126 únicos; E|nerve 1; D|nerve 8).
- **Parser:** o anúncio 5787615611 (sony.cl, C|hearing e F|hearing) tem um «|» literal na headline («Serie 1000X | Audífonos…»), e a linha ficava com 13 campos em vez de 12. O convert_raw_1225 agora lê os 6 primeiros campos fixos e os 4 últimos (gravidade, strength, redes, geo) pelo fim, e junta o meio como headline. Testado: os raw de 23/12 e 24/12 saem idênticos aos do parser antigo; o 5787615611 sai com headline completa, Google, CL, 0 / 0.
- **Visão D de hearing:** D=100–300 conferido (D|tinnitus 102–291, D|hearing 179–291). E=300–máx. conferido.
- **buyhears nas visões:** o 5187552178 não apareceu nas visões hoje; só na linha OUTLIER (23884 / 3.620.418). O teto de hearing (2418) é a gravidade do audionovabrasil 5059054838.
- **F|hearing:** igual a C (mais novos, gravidade 0); F|tinnitus não é igual a C.
- Tetos do filtro (linhas `# GRAV|`): tinnitus 535, hearing 2418, neuropathy 1036, nerve 347, numbness/tingling 4101 (G|neuropathy até 608). Iguais ao teto hoje: audionovabrasil 5059054838 2418, naturegrove24 5283780296 535, naturacomfort Outbrain 5230043727 4101, washbosswhale RO 5779863172 1036, getcloudone 5694387137 347.
- **Landers:** 57 de 57, mesmos ids e mesma ordem de ids_landers.txt; nenhum em branco. Abertos com curl: sonelvia.site (advertorial alemão de tinnitus), doutornature.com (loja de suplementos), pillsenpower.click («youbehealth.com — Coming Soon»), audionovaitalia.it (AudioNova), hear.com, infoseek.co.jp (portal de notícias), doumsbungerdeek.site e welt-der-gesundheit.net (como em 24/12), dobrello.com; nervevantage.online 404; natural-my.click 200 vazio; sony.cl 403; stormpop.fun 400; programamundosaude continua WordPress vazio; elreporte.online e cuidadosdocorpo.com 403; lp-im.com continua template de imobiliária.
- **Filtro de nicho:** excluídos buzzday.info (moedas), sony.cl (fone de ouvido, regra do usuário) e infoseek.co.jp (conto; «耳を疑う» = não acreditar) em hearing; sobiologia.com.br ×2 e travelcaribou.com em neuropathy. Correções de falso negativo: «ouïe» (FR, pillsenpower.click) em hearing; «ból nerwowy» (PL, stormpop.fun), «dor no nervo»/«pés queimando» (PT, doutornature.com) e «idegreset… lábfájás» (HU, natural-my.click) em neuropathy. A primeira passada do analyze tinha excluído esses anúncios e contado sony.cl como player novo; master e players foram restaurados dos snapshots de 24/12 e o analyze rodou de novo.
- **Checagem de 24/12:** wellnessgaze 450 → 313; beauty-ri 1557 → ausente; naturacomfort Outbrain 2653 → 4101 (= teto); getcloudone 5694387137 558 → 347 (= teto de nerve de hoje); naturegrove24 Outbrain 1450 → ausente, 737 → 374, 725 → 182 (¼, artefato), 725 → 363 (½, artefato); centros-auditivos.es 397 → 219; gaes.es 5710101780 voltou com 922; lds.xyz 4657509526 voltou com 589; bonne-audition 5731055610 segue ausente; nervopower segue ausente; stormpop.fun 205 e 200 (pulsos 2×); welt-der-gesundheit.net 50; doumsbungerdeek.site ausente.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 34502 / 3.582.102 (24/12) → 23884 / 3.620.418 (25/12, last_seen 25/12). Gravidade −30,8%; strength +38.316. Segue fora do master e do top 3 até o usuário responder.
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-26)
- Base de comparação: 25/12. Date Range: **2026-11-26 a 2026-12-25** em todas as visões. Classes: parado = última vista ≤ 22/12; lançando = first_seen ≥ 19/12. Diff contra 25/12 (scripts `_1226` gerados a partir dos `_1225` com notas_1226/mk.py: datas de dezembro ≥ 7 avançaram 1 dia e o início do intervalo de novembro foi para 2026-11-26; a base de comparação, YDAY, snapshots e diff_contra, ficou 25/12; os `*_18.py..*_30.py` de novembro não foram alterados (md5 conferido); trail_1226 inclui o dia 26 e não tem o dia 22; snapshots master/players_2026-12-25 criados a partir do estado pós-25/12 e conferidos com cmp). Analyze rodou com o `python3` do sistema.
- 26/12: hearing 14 visões, 193 linhas (117 únicos; E|tinnitus 9 cartões; F|tinnitus 4 cartões com first_seen ≥ 12/12); neuropathy 19 visões, 228 linhas (132 únicos; E|nerve 0; D|nerve 11, 100–224).
- **Teto de nerve 224:** abaixo de 300, então E|nerve ficou com 0 anúncios e D|nerve em 100–224. É o limite do slider, não falha de coleta. getcloudone 5694387137 leu 224, igual a esse teto.
- **Parser:** mantido o ajuste de 25/12 para «|» literal na headline. Hoje nenhuma linha tinha mais de 12 campos. A linha «Status: done (…)» dos raw (no topo do arquivo) já é ignorada pelo parser.
- **Visão D de hearing:** D=100–300 conferido (D|tinnitus 100–298, D|hearing 155–298). E=300–máx. conferido.
- **buyhears nas visões:** o 5187552178 não apareceu nas visões hoje; só na linha OUTLIER (34132 / 3.664.798). O teto de hearing (1914) é a gravidade do audionovabrasil 5059054838.
- Tetos do filtro (linhas `# GRAV|`): tinnitus 575, hearing 1914, neuropathy 1099, nerve 224, numbness/tingling 2950. Iguais ao teto hoje: audionovabrasil 5059054838 1914, herelnd 5692026620 575, naturacomfort Outbrain 5230043727 2950, green-ri 5109869011 1099, getcloudone 5694387137 224.
- **Landers:** 71 de 71, mesmos ids e mesma ordem da lista de ids; nenhum em branco. Abertos com curl: aurorastreams.com e pocketnotebooked.com (portais de conteúdo genérico), numbwax.site (fones/protetores ISOtunes em grego), healthdaily.care (blog de bem-estar), hearease.site (advertorial italiano de acufeni), hoerberatung.at (redireciona para hansaton.at), geers.de (GEERS), lifetechadviser.com (advertorial de gadgets), sonelvia.site e doutornature.com (como em 25/12); nervevantage.online 404; natural-my.click 200 vazio; stormpop.fun 400; medi-komfort.de 403 (verificação de conexão); elreporte.online e cuidadosdocorpo.com 403; programamundosaude continua WordPress vazio.
- **Filtro de nicho:** excluídos buzzday.info (moedas) e pgsrc.com 5000802504 (visão, FI) em hearing; discover-news.tokyo e sobiologia.com.br ×2 em neuropathy. Correções de falso negativo: SK «načúvací prístroj» e BG «слухов апарат» (pocketnotebooked.com) em hearing; PT «Pés formigando» (doutornature.com) e HE «נורופתיה» (lifetechadviser.com, grafia sem י) em neuropathy. A primeira passada do analyze tinha excluído esses anúncios; master e players foram restaurados dos snapshots de 25/12 e o analyze rodou de novo. Mantidos os termos de 25/12 («ouïe», «ból nerwowy», «dor no nervo», «pés queimando», «idegreset… lábfájás») e os anteriores (しびれ, pendengaran, horen).
- **Domínios conferidos:** aurorastreams.com (novo, neuropathy), pocketnotebooked.com, numbwax.site e healthdaily.care (novos, hearing); hearease.site (10 anúncios no master, parado→lançando), hoerberatung.at (3, parado→lançando) e geers.de (9, parado→volumando) já estavam no master de hearing. Todos do nicho pelas headlines.
- **Checagem de 25/12:** audionovabrasil 2418 → 1914 (= teto de hearing de hoje); naturegrove24 5283780296 535 → 428; naturacomfort Outbrain 4101 → 2950 (= teto); washbosswhale RO 5779863172 1036 → 688; getcloudone 347 → 224 (= teto de nerve); mulsh-blogs-ghee.shop 438 → ausente; pillsenpower 690 → ausente; naturegrove24 483 → ausente; beauty-ri 5007948473 e naturegrove24 5780522249 seguem ausentes; bonne-audition 5731055610 voltou com 245; nervopower e doumsbungerdeek.site seguem ausentes; sonelvia.site 125/50/50; doutornature.com 135; nervevantage.online 115.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 23884 / 3.620.418 (25/12) → 34132 / 3.664.798 (26/12, last_seen 26/12). Gravidade +42,9%; strength +44.380. Segue fora do master e do top 3 até o usuário responder.
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-27)
- Base de comparação: 26/12. Date Range: **2026-11-27 a 2026-12-26** em todas as visões. Classes: parado = última vista ≤ 23/12; lançando = first_seen ≥ 20/12. Diff contra 26/12 (scripts _1227 gerados a partir dos _1226: datas de dezembro ≥ 7 avançaram 1 dia e o início do intervalo de novembro foi para 2026-11-27; a base de comparação, YDAY, snapshots e diff_contra, ficou 26/12; os scripts *_18.py..*_30.py de novembro e os scripts anteriores de dezembro não foram alterados; trail_1227 inclui o dia 27 e não tem o dia 22; snapshots master/players_2026-12-26 criados a partir do estado pós-26/12 e conferidos com cmp). Analyze rodou com o python3 do sistema.
- 27/12: hearing 14 visões, 199 linhas (116 únicos; E|tinnitus 4 cartões); neuropathy 19 visões, 221 linhas (125 únicos; E|nerve 0; D|nerve 6, 103–180).
- **Teto de nerve 180:** abaixo de 300, então E|nerve ficou com 0 anúncios e D|nerve em 100–180. É o limite do slider, não falha de coleta. getcloudone 5694387137 leu 180, igual a esse teto.
- **Parser:** mantido o ajuste de 25/12 para «|» literal na headline (6 primeiros campos pelo início, 4 últimos pelo fim, meio = headline). Hoje nenhuma linha tinha mais de 12 campos. Linhas de comentário, «Status:» e OUTLIER ficam fora dos cartões.
- **Visão D de hearing:** D=100–300 conferido (D|tinnitus 107–257, D|hearing 175–298). E=300–máx. conferido.
- **buyhears nas visões:** o 5187552178 não apareceu nas visões hoje; só na linha OUTLIER (21781 / 3.674.228). O teto de hearing (4107) é a gravidade do drugie-ucho 5538344585.
- Tetos do filtro (linhas GRAV): tinnitus 489, hearing 4107, neuropathy 2647, nerve 180, numbness/tingling 2258. Iguais ao teto hoje: drugie-ucho 5538344585 4107, candyai.gg 5285005751 489 (= teto de tinnitus), adskeeper.co.uk 5602090949 2647, naturacomfort Outbrain 5230043727 2258, getcloudone 5694387137 180.
- **Landers:** 50 de 50, mesmos ids e mesma ordem da lista de ids; nenhum em branco. Abertos com curl: clickedpulse.com (portal de conteúdo genérico), footenergy-lov-ob-adv-lof.lovable.app (advertorial italiano «Vivere Meglio» de neuropatia), viveremeglio.net (vitrine de ofertas), medi-komfort.de (abriu hoje, HTTP 200: loja de calçados de conforto); nimbenvirosmug.top HTTP 520; nervevantage.online 404; natural-my.click 200 vazio; stormpop.fun 400; elreporte.online e cuidadosdocorpo.com 403; programamundosaude continua WordPress vazio.
- **Filtro de nicho:** excluídos buzzday.info (moedas), citizen.co.za 5783713360 (audiência judicial, «bail hearing postponed») e pgsrc.com 5000802504 (visão, FI) em hearing; discover-news.tokyo em neuropathy. Correções: «bail hearing» adicionado às exclusões de hearing; «pés queimam» adicionado aos termos de neuropathy (PT «Por que seus pés queimam à noite? A causa escondida no nervo», doutornature.com 5785030326, excluído por engano na primeira passada). Master e players foram restaurados dos snapshots de 26/12 e o analyze rodou de novo.
- **Domínios conferidos:** clickedpulse.com (novo, hearing); footenergy-lov-ob-adv-lof.lovable.app, viveremeglio.net e nimbenvirosmug.top (novos, neuropathy). Do nicho pelas headlines.
- **Checagem de 26/12:** audionovabrasil 1914 → 1582 (abaixo do teto, patamar confirmado); herelnd 575 → 417; naturacomfort Outbrain 2950 → 2258 (= teto); green-ri 1099 → ausente; getcloudone 224 → 180 (= teto de nerve); naturegrove24 Outbrain 1662 → 1256, 687 → 993, 516 → 816; healthmatters24 450 → 400; natural-my.click 435 → ausente; linfaflowstore 720 → 565; washbosswhale RO 5783728701 691 → 464; beauty-ri 5007948473 voltou com 1683; mulsh-blogs-ghee.shop voltou com 310; washbosswhale SI 5710760199, pillsenpower 690, naturegrove24 483, naturegrove24 5780522249, nervopower e doumsbungerdeek.site seguem ausentes.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 34132 / 3.664.798 (26/12) → 21781 / 3.674.228 (27/12, last_seen 27/12). Gravidade −36,2%; strength +9.430. Segue fora do master e do top 3 até o usuário responder.
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-28)
- Base de comparação: 27/12. Date Range: **2026-11-28 a 2026-12-27** em todas as visões. Classes: parado = última vista ≤ 24/12; lançando = first_seen ≥ 21/12. Diff contra 27/12 (scripts _1228 gerados a partir dos _1227 com notas_1228/mk.py: datas de dezembro ≥ 7 avançaram 1 dia e o início do intervalo de novembro foi para 2026-11-28; a base de comparação, YDAY, snapshots e diff_contra, ficou 27/12; os scripts *_18.py..*_30.py de novembro e os scripts anteriores de dezembro não foram alterados; trail_1228 inclui o dia 28 e não tem o dia 22; snapshots master/players_2026-12-27 criados a partir do estado pós-27/12 e conferidos com cmp). Analyze rodou com o python3 do sistema.
- 28/12: hearing 14 visões, 202 linhas (100 únicos; E|tinnitus 7 cartões); neuropathy 19 visões, 225 linhas (121 únicos; E|nerve 0; D|nerve 8, 106–151).
- **Teto de nerve 151:** abaixo de 300, então E|nerve ficou com 0 anúncios e D|nerve em 100–151. É o limite do slider, não falha de coleta.
- **Thumbnails abreviadas:** o neuropathy_raw veio com a nota «~ = https://appresources.anstrex.com/thumbnails/ (abbreviated below)»; quando foi processado, as thumbnails já estavam expandidas (nenhuma linha com «~»). Todas as thumbnails do raw_2026-12-28.csv têm o prefixo completo. 4 thumbnails preenchidas pelo coletor: G neuropathy 5538169195, G neuropathy 5605286238 e A numbness 5716095056 (do master) e C nerve 5782897285 (da mesma anúncio em outra visão de hoje); conferidas contra o master/outra visão.
- **Parser:** mantido o ajuste de 25/12 para «|» literal na headline. Hoje nenhuma linha tinha mais de 12 campos. Linhas de comentário, «Status:» e OUTLIER ficam fora dos cartões.
- **Visão D de hearing:** D=100–300 conferido (D|tinnitus 157–293, D|hearing 187–295). E=300–máx. conferido.
- **buyhears nas visões:** o 5187552178 não apareceu nas visões hoje; só na linha OUTLIER (21781 / 3.674.228, igual a 27/12; last_seen 28/12). O teto de hearing (2358) é a gravidade do naturegrove24 Outbrain 5209873242.
- Tetos do filtro (linhas GRAV): tinnitus 877, hearing 2358, neuropathy 2151, nerve 151, numbness/tingling 1569. Iguais ao teto hoje: naturegrove24 Outbrain 5209873242 2358, adskeeper.co.uk 5602090949 2151, naturacomfort Outbrain 5230043727 1569.
- **Landers:** 36 de 36, mesmos ids e mesma ordem da lista de ids; nenhum em branco. O landers.txt veio com uma nota do coletor depois da última linha («Every ad showed a domain…»); removida para ficar no formato de 27/12 (cópia do original em notas_1228/landers_original.txt). Aberto com curl: aliexpress.com (domínio novo em hearing) devolve página de captcha anti-robô; oferta ilegível.
- **Filtro de nicho:** excluídos buzzday.info (moedas) e pgsrc.com 5000802504 (visão, FI) em hearing; sobiologia.com.br ×2 («impulso nervoso») em neuropathy. Nenhuma correção de filtro necessária hoje; mantidas as exclusões e os termos de 27/12.
- **Domínios conferidos:** aliexpress.com (novo em hearing) é do nicho pela headline (JP «Bluetooth補聴器»); já estava no master de neuropathy com um anúncio de creme de magnésio (16/11, parado).
- **Checagem de 27/12:** drugie-ucho 5538344585 4107 → ausente; naturegrove24 5784287518 1184 → 700; naturegrove24 5194872012 1108 → ausente; geers.pl 5702791597 841 → ausente; geers.pl 5702792985 713 → 501; solveclocktext 5535890565 1760 → ausente; naturacomfort 5232829693 736 → 408; green-ri 5109869011 voltou com 814; natural-my.click 435 segue ausente; players novos de 27/12 clickedpulse.com (1 anúncio novo a 0), footenergy, nimbenvirosmug.top e viveremeglio.net ausentes hoje.
- **Outlier buyhears.com** (Revcontent 5187552178, painel): 21781 / 3.674.228 (27/12) → 21781 / 3.674.228 (28/12, last_seen 28/12). Leitura idêntica. Segue fora do master e do top 3 até o usuário responder.
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-29)
- Base de comparação: 28/12. Date Range: **2026-11-29 a 2026-12-28** em todas as visões (C ≥ 2026-12-22; F ≥ 2026-12-15). Classes: parado = última vista ≤ 25/12; lançando = first_seen ≥ 22/12. Diff contra 28/12 (scripts _1229 gerados a partir dos _1228 com notas_1229/mk.py; scripts *_18.py..*_30.py de novembro e anteriores de dezembro intactos; trail_1229 inclui o dia 29 e não tem o dia 22; snapshots master/players_2026-12-28 conferidos com cmp). Sessão da Anstrex se recuperou sozinha, sem envio de login, sem código e sem Cloudflare. Analyze rodou com o python3 do sistema.
- 29/12: hearing 14 visões, 201 linhas (95 únicos sem buyhears; E|tinnitus 6 cartões); neuropathy 19 visões, 230 linhas (104 únicos; E|nerve 0; D|nerve 12, 106–278).
- **Teto de nerve 278:** abaixo de 300, então E|nerve ficou com 0 anúncios e D|nerve em 106–278 (limite do slider).
- **Visão D de hearing:** D=100–300 conferido (D|tinnitus 162–281, D|hearing 194–281). E=300–máx. conferido.
- **buyhears nas visões:** o 5187552178 apareceu em A, B, E e G de hearing e na linha OUTLIER com 24023 / 3.700.493 (gravidade +10,3%, strength +26.265 sobre 28/12; last_seen 28/12). Gravado em coleta_2026-12-29/outlier_5187552178.txt para o convert_raw retirar do raw; segue fora do master e do top 3.
- Tetos do filtro (linhas GRAV): tinnitus 441, hearing 24023 (= buyhears), neuropathy 2245, nerve 278, numbness/tingling 1954. Iguais ao teto hoje: naturegrove24 Mgid 5296392585 441, adskeeper.co.uk 5602090949 2245 (host), naturacomfort Outbrain 5230097006 1954, tadahitasurakeizoku.click 5607763476 278.
- **Landers:** 37 de 37, mesma ordem da lista de ids; nenhum em branco. Abertos via HTTP: copesnub.info (novo em hearing; loja/advertorial PT de tampões auditivos reutilizáveis Happy Ears, 40,00 €); powerplayinfo.space (novo em neuropathy; 410 Gone, oferta ilegível); eidikosvarikoias.gr (timeout, oferta ilegível).
- **Filtro de nicho:** excluídos buzzday.info (moedas) e tiemposur.com.ar («falta de audiencia», política AR) em hearing; sobiologia.com.br ×2 («impulso nervoso») em neuropathy. Correção de falso negativo: adicionado «varikoias|βαρηκο» em HEAR_KEEP_RE para manter eidikosvarikoias.gr (5801351159, headline grega truncada em «με απώλε&»); master/players restaurados dos snapshots de 28/12 e analyze reexecutado.
- **Lateralização:** pares novos de eidikosvarikoias.gr com herelnd.com (27), trendy-info.jp (3), rrisinsh.com (2) e zeyna.co.il (1) são falsos positivos só por headline entre alfabetos diferentes. Em neuropathy, doutornature.com gerou novos pares reais por imagem (phash 6) com artstampsea.beauty (1) e green-ri.click (1).
- Canal do agente: branch claude/cool-cori-tak1yt ainda em 2c3382a (25/11), sem spy/. Nenhum pedido a responder.

## Coleta (2026-12-30)
- Base de comparação: 29/12. Date Range: **2026-11-30 a 2026-12-29** (C ≥ 2026-12-23; F ≥ 2026-12-16). Classes: parado = última vista ≤ 26/12; lançando = first_seen ≥ 23/12. Scripts _1230 gerados dos _1229 com notas_1230/mk.py; snapshots master/players_2026-12-29 conferidos com cmp. Login feito uma vez com o login salvo do cofre, sem código e sem Cloudflare. Analyze com o python3 do sistema.
- 30/12: hearing 14 visões, 202 linhas (95 únicos; E|tinnitus 7); neuropathy 19 visões, 236 linhas (109 únicos; E|nerve 0; D|nerve 12, 100–241). Três cartões de neuropathy tinham geo extra sem nome (comentários do coletor).
- **buyhears:** só na linha OUTLIER, 25753 / 3.768.409 (29/12: 24023 / 3.700.493). Fora do master e do top 3.
- Tetos: tinnitus 524, hearing 1855, neuropathy 1758, nerve 241, numbness/tingling 1973. Iguais ao teto: naturegrove24 Outbrain 5209873242 1855, naturegrove24 Mgid 5283780296 524, green-ri 5109869011 1758, money-for-life.net 5784677121 241, naturacomfort Outbrain 5230043727 1973.
- **Landers:** 43 de 43; nenhum em branco. health-to.online 403; lipnumb.online 200 (protetores auriculares para músicos, FR); smartgadgetsexperts.com 200 (raiz genérica); mistluckky.site 403.
- **Filtro de nicho:** hearing sem excluídos; neuropathy excluiu sobiologia.com.br ×2. Correção: «כאבי עצבים» adicionado em NEURO_KEEP_RE (smartgadgetsexperts.com); snapshots de 29/12 restaurados e analyze reexecutado.
- Canal do agente: claude/cool-cori-tak1yt em 2c3382a (25/11), sem spy/.

## Coleta (2026-12-31)
- Base de comparação: 30/12. Date Range: **2026-12-01 a 2026-12-30** (C ≥ 2026-12-24; F ≥ 2026-12-17). Classes: parado = última vista ≤ 27/12; lançando = first_seen ≥ 24/12. Scripts _1231 gerados dos _1230 com notas_1231/mk.py; sem datas 32/12 ou de janeiro. make_task_landers_1231.py usa o cabeçalho de coleta_2026-12-19. Snapshots master/players_2026-12-30 conferidos com cmp. Login uma vez com o login salvo, sem código e sem Cloudflare. O coletor viu instruções escondidas para agentes nas páginas e ignorou. Analyze com o python3 do sistema.
- 31/12: hearing 14 visões, 201 linhas (91 únicos; E|tinnitus 6); neuropathy 19 visões, 225 linhas (109 únicos). E|nerve usou 299–300 e trouxe 1 anúncio com 300; D|nerve 9.
- **buyhears:** só na linha OUTLIER, 23191 / 3.789.039 (30/12: 25753 / 3.768.409). Fora do master e do top 3.
- Tetos: tinnitus 472, hearing 2934 (G|hearing 1582), neuropathy 2504, nerve 300, numbness/tingling 1728. Iguais ao teto: gaes.es 5710101780 2934, audionovabrasil 5059054838 1582 (teto de G), naturegrove24 Mgid 5283780296 472, green-ri 5109869011 2504, naturacomfort 5230043727 1728, money-for-life.net 5784677121 300.
- **Landers:** 43 de 43; nenhum em branco. moneypost.jp (portal de finanças JP), healthandmatters.com (blog de saúde 45+), evermeadowpress.com (OmniPro OTC hearing aids) e vitalmorgen.de (guia de saúde 50+) responderam 200.
- **Filtro de nicho:** hearing excluiu thisiscm.com (notícia VN), pgsrc.com 5000802504 (visão, FI) e tmz.com (audiência judicial); neuropathy excluiu sobiologia.com.br ×2. Correção: «nummen i føttene» adicionado em NEURO_KEEP_RE (lifetechadviser.com 3977863497, NO); snapshots de 30/12 restaurados e analyze reexecutado.
- Canal do agente: claude/cool-cori-tak1yt em 2c3382a (25/11), sem spy/.

## Coleta (2027-01-01)
- Base de comparação: 31/12. Date Range: **2026-12-02 a 2026-12-31** (C ≥ 2026-12-25; F ≥ 2026-12-18). Classes: parado = última vista ≤ 28/12; lançando = first_seen ≥ 25/12. Scripts _0101 gerados dos _1231 com notas_0101/mk.py (datetime, virada do ano). Snapshots master/players_2026-12-31 conferidos com cmp. Login uma vez com o login salvo, sem código; um Cloudflare breve liberou sozinho. Analyze com o python3 do sistema.
- 01/01: hearing 14 visões, 192 linhas (90 únicos; E|tinnitus 3; E|hearing 9); neuropathy 19 visões, 217 linhas (105 únicos). E|nerve 1; D|nerve 10.
- **buyhears:** só na linha OUTLIER, 38960 / 3.843.769 (31/12: 23191 / 3.789.039). Fora do master e do top 3.
- Tetos: tinnitus 558, hearing 2586, neuropathy 1952, nerve 790, numbness/tingling 1338. Iguais ao teto: audionovabrasil 5059054838 2586, lphst.com 5695779061 558 (tinnitus, host), green-ri 5109869011 1952, naturacomfort 5230097006 1338, tadahitasurakeizoku 5606161096 790.
- **Landers:** 45 de 45; nenhum em branco. femmeactuelle.fr (revista; anúncio de notícia judicial, excluído), portalg5.com.br (portal genérico; anúncio de neuropatia, mantido), expert-en-audition.be (522; aparelhos auditivos, mantido), thenervetimes.online (404), gesundheitsbrief.online (advertorial NervenGold).
- **Filtro de nicho:** hearing excluiu thisiscm.com (notícia VN), pgsrc.com 5000802504 (visão, FI) e femmeactuelle.fr ×2 (caso Jubillar, «audience» judicial); neuropathy excluiu sobiologia.com.br ×2. Sem correção de filtro.
- Canal do agente: ver resumo do canal.

## Coleta (2027-01-02)
- Base de comparação: 01/01. Date Range: **2026-12-03 a 2027-01-01** (C ≥ 2026-12-26; F ≥ 2026-12-19). Classes: parado = última vista ≤ 29/12; lançando = first_seen ≥ 26/12. Scripts _0102 gerados dos _0101 com notas_0102/mk.py. Snapshots master/players_2027-01-01 conferidos com cmp. Sessão existente restaurada; um Cloudflare inicial liberou sozinho. Analyze com o python3 do sistema.
- 02/01: hearing 14 visões, 197 linhas (80 únicos; E|tinnitus 6; E|hearing 11); neuropathy 19 visões, 213 linhas (98 únicos). E|nerve 1; D|nerve 8.
- **buyhears:** só na linha OUTLIER, 25756 / 3.856.321 (01/01: 38960 / 3.843.769). Fora do master e do top 3.
- Tetos: tinnitus 360, hearing 2318, neuropathy 2231, nerve 915, numbness/tingling 1775. Iguais ao teto: audionovabrasil 5059054838 2318, naturegrove24 5277858275 360 (tinnitus), green-ri 5109869011 2231, naturacomfort 5230043727 1775, tadahitasurakeizoku 5606161096 915.
- **Landers:** 36 de 36; nenhum em branco. O arquivo só registra o domínio.
- **Filtro de nicho:** na primeira passagem, hearing excluiu audio-zen.pl 5817421558 «Jeśli ktoś ma szumy uszne, powinien to zrobić natychmiast» (PL, zumbido). Incluído o termo «szumy uszne|szumów usznych|szumy w uszach» em HEAR_KEEP_RE; snapshots de 01/01 restaurados e analyze repetido. Depois disso, hearing excluiu 0 e neuropathy excluiu sobiologia.com.br ×2.
- Cartão 3888999214 (numbness A): geo «+1» sem nome numa visão; outras visões listam PK.
- Canal do agente: ver resumo do canal.
