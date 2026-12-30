# BeSoGood

Agenda com tarefas, online e offline, para iPhone, iPad e Mac.

- Cada dia tem duas metades: manhã (09-13) e tarde (14-18).
- Cada tarefa tem o dia em que se faz, a duração em meios dias e uma data limite.
- As tarefas ficam no dispositivo e, com a sincronização ligada, num repositório **privado** à parte, encriptadas com uma password. Este repositório é público e nunca contém tarefas, chaves nem passwords.

## Desenvolvimento

A raiz tem a app compilada, que o GitHub Pages serve a partir do ramo `main`. O código está em `codigo/`: é lá que se fazem as alterações.

```sh
cd codigo
npm install
npm run dev      # app em modo de desenvolvimento
npm test         # regras das tarefas, dos dias, das cópias e das versões
npm run build
CHROME=/caminho/do/chrome node scripts/e2e.mjs          # percorre a app sem internet
CHROME=/caminho/do/chrome node scripts/e2e-week.mjs     # vista da semana e arrastar tarefas
CHROME=/caminho/do/chrome node scripts/e2e-sync.mjs     # dois dispositivos com um GitHub a fingir
CHROME=/caminho/do/chrome node scripts/e2e-update.mjs   # atualiza de uma versão para a seguinte
CHROME=/caminho/do/chrome node scripts/e2e-duo.mjs      # iPhone Duo, fechado e aberto
CHROME=/caminho/do/chrome node scripts/e2e-tasks.mjs    # concluir, apagar, cores e scroll
CHROME=/caminho/do/chrome node scripts/e2e-repeat.mjs   # tarefas que se repetem
```

## Nova versão

```sh
cd codigo
npm run release   # sobe a versão, testa, compila, copia para a raiz e cria o zip em releases/
```

Depois, commit com a versão no título e envio para `main`. A mesma compilação serve o endereço próprio, na Cloudflare: `wrangler.jsonc` diz o que é publicado, `.assetsignore` o que fica de fora e `_headers` (criado ao compilar) as regras de segurança. O GitHub Pages publica sozinho e a app avisa que há uma versão nova. As versões são vX.X.X: sobe o número da direita e, depois do 9, passa ao seguinte (v0.1.9, v0.2.0).

Designed and Developed by Bruno S. Gonçalves with Claude
