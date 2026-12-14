# NotaBoa Quiz (companion)

PWA estática para o celular do professor: abre o pacote do quiz exportado pelo NotaBoa
(desktop), escaneia com a câmera os cartões QR dos alunos (estilo Plickers: o aluno gira
o cartão para A/B/C/D) e exporta o arquivo de resultados para importar no desktop.
Sem servidor, sem conta: tudo fica no `localStorage` do navegador e trafega por arquivo.

Publicado em **https://walterfr.com.br/notaboa-quiz/** (repositório público `walterfr/notaboa-quiz`, GitHub Pages).

## Hospedagem

Qualquer host estático **HTTPS** serve (GitHub Pages, Netlify, Cloudflare Pages...):
publique o conteúdo desta pasta como está, sem build. A câmera só funciona em HTTPS
ou em `localhost`. Depois da primeira visita o app funciona offline (service worker);
pode ser instalado pelo menu do navegador ("Adicionar à tela inicial").

Teste local: `backend\.venv\Scripts\python -m http.server 8765 --directory companion`
e abra http://localhost:8765.

Ao alterar arquivos, incremente `CACHE` em `sw.js` para os celulares baixarem a nova versão.

## Teste do leitor

```
backend\.venv\Scripts\python.exe companion\test\gerar_cartoes.py %TEMP%\cartoes
node companion\test\leitor.test.mjs %TEMP%\cartoes
```

`vendor/jsQR.js` é o jsQR 1.4.0 (Apache-2.0, ver `vendor/jsQR.LICENSE`).
