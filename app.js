import { detectarCartoes } from './leitor.js';

const LETRAS = ['A', 'B', 'C', 'D'];
const app = document.getElementById('app');

// ---------- armazenamento (localStorage) ----------
const chave = p => `${p.quiz.id}_${p.turma.id}`;
const lerPacotes = () => JSON.parse(localStorage.getItem('nbq.pacotes') || '[]');
const gravarPacotes = l => localStorage.setItem('nbq.pacotes', JSON.stringify(l));
// respostas: { [questao_id]: { [numero]: { resposta, lida_em } } }
const lerRespostas = p => JSON.parse(localStorage.getItem(`nbq.respostas.${chave(p)}`) || '{}');
const gravarRespostas = (p, r) => localStorage.setItem(`nbq.respostas.${chave(p)}`, JSON.stringify(r));

function validarPacote(p) {
  if (!p || p.formato !== 'notaboa-quiz-pacote') throw new Error('Arquivo não é um pacote do NotaBoa Quiz.');
  if (p.versao !== 1) throw new Error(`Versão de pacote não suportada: ${p.versao}.`);
  if (!p.quiz || !Number.isInteger(p.quiz.id) || !Array.isArray(p.quiz.questoes) || !p.quiz.questoes.length)
    throw new Error('Pacote sem questões.');
  if (!p.turma || !Number.isInteger(p.turma.id)) throw new Error('Pacote sem turma.');
  if (!Array.isArray(p.alunos)) throw new Error('Pacote sem lista de alunos.');
  for (const q of p.quiz.questoes)
    if (!Number.isInteger(q.id) || !Array.isArray(q.alternativas) || !LETRAS.includes(q.correta))
      throw new Error('Questão inválida no pacote.');
  return p;
}

export function construirResultados(p, agora = new Date()) {
  const r = lerRespostas(p);
  const respostas = [];
  for (const q of p.quiz.questoes)
    for (const [numero, v] of Object.entries(r[q.id] || {}))
      respostas.push({ questao_id: q.id, numero: Number(numero), resposta: v.resposta, lida_em: v.lida_em });
  return {
    formato: 'notaboa-quiz-resultados', versao: 1,
    quiz_id: p.quiz.id, turma_id: p.turma.id,
    exportado_em: agora.toISOString(), respostas,
  };
}

async function exportar(p) {
  const nome = `quiz_${p.quiz.id}_turma_${p.turma.id}_resultados.json`;
  const blob = new Blob([JSON.stringify(construirResultados(p), null, 1)], { type: 'application/json' });
  const arquivo = new File([blob], nome, { type: 'application/json' });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo], title: nome }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = el('a', { href: URL.createObjectURL(blob), download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// ---------- utilitário de DOM (textContent: sem injeção de HTML) ----------
function el(tag, props = {}, ...filhos) {
  const e = Object.assign(document.createElement(tag), props);
  for (const f of filhos.flat()) if (f != null) e.append(f);
  return e;
}
const botao = (texto, onclick, cls = '') => el('button', { textContent: texto, onclick, className: cls });
const tela = (...filhos) => { pararCamera(); app.replaceChildren(...filhos); window.scrollTo(0, 0); };

// ---------- telas ----------
function telaInicio(erro = '') {
  const input = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
  input.onchange = async () => {
    try {
      const p = validarPacote(JSON.parse(await input.files[0].text()));
      gravarPacotes([...lerPacotes().filter(x => chave(x) !== chave(p)), p]);
      telaQuiz(p);
    } catch (e) { telaInicio(e instanceof SyntaxError ? 'Arquivo JSON inválido.' : e.message); }
  };
  const pacotes = lerPacotes();
  tela(
    el('div', { className: 'acoes' }, botao('Abrir pacote do quiz', () => input.click(), 'primario'), input),
    erro && el('p', { className: 'erro', textContent: erro }),
    el('h2', { textContent: 'Pacotes' }),
    pacotes.length ? el('ul', { className: 'lista' }, pacotes.map(p => el('li', {},
      el('button', { className: 'item', onclick: () => telaQuiz(p) },
        el('strong', { textContent: p.quiz.titulo }),
        el('small', { textContent: `Turma ${p.turma.nome} · ${p.quiz.questoes.length} questões · ${p.alunos.length} alunos` })),
      botao('Excluir', () => {
        if (!confirm(`Excluir "${p.quiz.titulo}" (turma ${p.turma.nome}) e as respostas lidas?`)) return;
        gravarPacotes(lerPacotes().filter(x => chave(x) !== chave(p)));
        localStorage.removeItem(`nbq.respostas.${chave(p)}`);
        telaInicio();
      }, 'perigo'),
    ))) : el('p', { className: 'vazio', textContent: 'Nenhum pacote. Exporte um pacote no NotaBoa (desktop) e abra-o aqui.' }),
  );
}

function telaQuiz(p) {
  const r = lerRespostas(p);
  tela(
    botao('‹ Pacotes', () => telaInicio(), 'voltar'),
    el('h2', { textContent: p.quiz.titulo }),
    el('p', { className: 'sub', textContent: `Turma ${p.turma.nome} · ${p.alunos.length} alunos` }),
    el('ul', { className: 'lista' }, [...p.quiz.questoes].sort((a, b) => a.ordem - b.ordem).map(q => el('li', {},
      el('button', { className: 'item', onclick: () => telaQuestao(p, q) },
        el('strong', { textContent: `${q.ordem}. ${q.enunciado}` }),
        el('small', { textContent: `${Object.keys(r[q.id] || {}).length} de ${p.alunos.length} responderam` })),
    ))),
    el('div', { className: 'acoes' }, botao('Exportar resultados', () => exportar(p), 'primario')),
  );
}

function telaQuestao(p, q) {
  const nomes = new Map(p.alunos.map(a => [a.numero, a.nome]));
  const semAluno = new Map(); // numero -> resposta (só nesta sessão, não exportado)
  const lista = el('ul', { className: 'lidas' });
  const contador = el('p', { className: 'contador' });
  const video = el('video', { playsInline: true, muted: true, autoplay: true });
  const overlay = el('canvas', { className: 'overlay' });
  const palco = el('div', { className: 'palco', hidden: true }, video, overlay);
  const bEscanear = botao('Escanear', iniciar, 'primario');
  const bEncerrar = botao('Encerrar questão', encerrar, 'perigo');
  bEncerrar.hidden = true;
  const msg = el('p', { className: 'erro' });

  function atualizar() {
    const lidas = lerRespostas(p)[q.id] || {};
    contador.textContent = `${Object.keys(lidas).length} de ${p.alunos.length} responderam`;
    const linhas = Object.entries(lidas).map(([n, v]) => [Number(n), nomes.get(Number(n)), v.resposta, false])
      .concat([...semAluno].map(([n, l]) => [n, 'cartão sem aluno', l, true]))
      .sort((a, b) => a[0] - b[0]);
    lista.replaceChildren(...linhas.map(([n, nome, l, cinza]) =>
      el('li', { className: cinza ? 'cinza' : '', textContent: `${n} · ${nome} · ${l}` })));
  }

  function registrar(achados) {
    const r = lerRespostas(p);
    const daQuestao = r[q.id] ||= {};
    const agora = new Date().toISOString();
    let mudou = false;
    for (const { numero, resposta } of achados) {
      if (LETRAS.indexOf(resposta) >= q.alternativas.length) continue; // letra fora das alternativas
      if (!nomes.has(numero)) { if (semAluno.get(numero) !== resposta) { semAluno.set(numero, resposta); mudou = true; } continue; }
      if (daQuestao[numero]?.resposta !== resposta) mudou = true;
      daQuestao[numero] = { resposta, lida_em: agora }; // última leitura vale
    }
    gravarRespostas(p, r);
    if (mudou) atualizar();
  }

  async function iniciar() {
    msg.textContent = '';
    try {
      camera.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
      });
    } catch (e) {
      msg.textContent = window.isSecureContext
        ? `Não foi possível abrir a câmera (${e.name}).`
        : 'A câmera exige HTTPS (ou localhost).';
      return;
    }
    video.srcObject = camera.stream;
    await video.play().catch(() => {});
    palco.hidden = false; bEscanear.hidden = true; bEncerrar.hidden = false;
    const quadro = document.createElement('canvas');
    const ctx = quadro.getContext('2d', { willReadFrequently: true });
    const octx = overlay.getContext('2d');
    camera.timer = setInterval(() => {
      if (!video.videoWidth) return;
      const esc = Math.min(1, 1280 / video.videoWidth); // reduz quadros grandes para ≤1280 px
      const w = Math.round(video.videoWidth * esc), h = Math.round(video.videoHeight * esc);
      if (quadro.width !== w) { quadro.width = overlay.width = w; quadro.height = overlay.height = h; }
      ctx.drawImage(video, 0, 0, w, h);
      const achados = detectarCartoes(ctx.getImageData(0, 0, w, h));
      desenhar(octx, w, h, achados);
      if (achados.length) registrar(achados);
    }, 250);
  }

  function desenhar(octx, w, h, achados) {
    octx.clearRect(0, 0, w, h);
    octx.lineWidth = 4; octx.font = 'bold 28px sans-serif';
    for (const { numero, resposta, pontos } of achados) {
      const ok = nomes.has(numero);
      octx.strokeStyle = octx.fillStyle = ok ? '#22c55e' : '#9ca3af';
      octx.beginPath();
      pontos.forEach((pt, i) => i ? octx.lineTo(pt.x, pt.y) : octx.moveTo(pt.x, pt.y));
      octx.closePath(); octx.stroke();
      const cx = pontos.reduce((s, pt) => s + pt.x, 0) / 4, cy = pontos.reduce((s, pt) => s + pt.y, 0) / 4;
      octx.fillText(`${numero} ${resposta}`, cx - 30, cy);
    }
  }

  function encerrar() {
    pararCamera();
    palco.hidden = true; bEncerrar.hidden = true; bEscanear.hidden = false;
    const lidas = Object.values(lerRespostas(p)[q.id] || {});
    const dist = Object.fromEntries(q.alternativas.map((_, i) => [LETRAS[i], 0]));
    for (const v of lidas) dist[v.resposta] = (dist[v.resposta] || 0) + 1;
    const acertos = dist[q.correta] || 0;
    resumo.replaceChildren(
      el('h3', { textContent: 'Resumo' }),
      el('p', { textContent: lidas.length
        ? `${Math.round(100 * acertos / lidas.length)}% de acerto (${acertos} de ${lidas.length})`
        : 'Nenhuma resposta lida.' }),
      el('ul', { className: 'dist' }, Object.entries(dist).map(([l, n]) => el('li', { className: l === q.correta ? 'certa' : '' },
        el('span', { textContent: `${l}${l === q.correta ? ' ✓' : ''}` }),
        el('meter', { min: 0, max: Math.max(1, lidas.length), value: n }),
        el('span', { textContent: String(n) })))),
    );
  }

  const resumo = el('section', { className: 'resumo' });
  tela(
    botao('‹ Questões', () => telaQuiz(p), 'voltar'),
    el('h2', { textContent: `Questão ${q.ordem}` }),
    el('p', { className: 'enunciado', textContent: q.enunciado }),
    el('ol', { className: 'alternativas', type: 'A' }, q.alternativas.map((a, i) =>
      el('li', { className: LETRAS[i] === q.correta ? 'certa' : '', textContent: a }))),
    el('div', { className: 'acoes' }, bEscanear, bEncerrar),
    msg, palco, contador, lista, resumo,
  );
  atualizar();
}

// ---------- câmera ----------
const camera = { stream: null, timer: null };
function pararCamera() {
  clearInterval(camera.timer); camera.timer = null;
  camera.stream?.getTracks().forEach(t => t.stop()); camera.stream = null;
}

window.nbq = { construirResultados, lerPacotes, validarPacote };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
telaInicio();
