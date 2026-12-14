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

const ordenadas = p => [...p.quiz.questoes].sort((a, b) => a.ordem - b.ordem);
const primeiroNome = nome => (nome || '').split(/\s+/)[0];

function barra(valor, total, cls = '') {
  const pct = total ? Math.round(100 * valor / total) : 0;
  return el('div', { className: `barra ${cls}` }, el('div', { className: 'preench', style: `width:${pct}%` }));
}

function telaQuiz(p) {
  const r = lerRespostas(p);
  const total = p.alunos.length;
  const qs = ordenadas(p);
  const feitas = qs.filter(q => Object.keys(r[q.id] || {}).length).length;
  tela(
    botao('‹ Pacotes', () => telaInicio(), 'voltar'),
    el('h2', { textContent: p.quiz.titulo }),
    el('p', { className: 'sub', textContent: `Turma ${p.turma.nome} · ${total} alunos · ${feitas} de ${qs.length} questões aplicadas` }),
    el('ul', { className: 'lista' }, qs.map(q => {
      const n = Object.keys(r[q.id] || {}).length;
      return el('li', {}, el('button', { className: 'item questao', onclick: () => telaQuestao(p, q) },
        el('span', { className: `num ${n ? 'feita' : ''}`, textContent: n ? '✓' : String(q.ordem) }),
        el('span', { className: 'corpo' },
          el('strong', { className: 'trunc', textContent: q.enunciado }),
          barra(n, total),
          el('small', { textContent: `${n} de ${total} responderam` }))));
    })),
    el('div', { className: 'rodape' }, botao('⇪ Exportar resultados', () => exportar(p), 'primario')),
  );
}

function telaQuestao(p, q, revelar = false) {
  const qs = ordenadas(p);
  const idx = qs.indexOf(q);
  const total = p.alunos.length;
  const nomes = new Map(p.alunos.map(a => [a.numero, a.nome]));
  const letrasQ = LETRAS.slice(0, q.alternativas.length);
  const semAluno = new Map(); // numero -> resposta (só nesta sessão, não exportado)
  const lidas = () => lerRespostas(p)[q.id] || {};

  // ----- conteúdo fixo da questão -----
  const alternativas = el('ul', { className: 'alternativas' });
  const bRevelar = botao('', () => { revelar = !revelar; atualizar(); }, 'secundario');
  const resultado = el('section', { className: 'resultado' });

  // ----- modo câmera (tela cheia) -----
  const video = el('video', { playsInline: true, muted: true, autoplay: true });
  const overlay = el('canvas', { className: 'overlay' });
  const contadorCam = el('div', { className: 'contador-cam' });
  const gradeCam = el('div', { className: 'grade mini' });
  const msg = el('p', { className: 'erro' });
  const camTela = el('div', { className: 'cam', hidden: true },
    el('div', { className: 'cam-topo' },
      el('span', { className: 'cam-q', textContent: `Q${q.ordem}` }), contadorCam,
      botao('Concluir', concluir, 'primario')),
    el('div', { className: 'cam-video' }, el('div', { className: 'quadro' }, video, overlay)),
    gradeCam);

  function chip(a, v, detalhado) {
    const letra = v?.resposta;
    let cls = 'chip';
    // na câmera (grade mini) só azul = lido: a turma vê quem pode baixar o cartão, não quem errou
    if (letra) cls += detalhado && revelar ? (letra === q.correta ? ' certo' : ' errado') : ' lido';
    const filhos = [el('b', { textContent: String(a.numero) })];
    if (detalhado) filhos.push(el('span', { className: 'nome', textContent: primeiroNome(a.nome) }));
    if (letra && (detalhado || revelar)) filhos.push(el('span', { className: 'letra', textContent: letra }));
    const c = el(detalhado ? 'button' : 'div', { className: cls }, filhos);
    if (detalhado && letra) c.onclick = () => {
      if (!confirm(`Apagar a resposta de ${a.numero} · ${a.nome}?`)) return;
      const r = lerRespostas(p); delete r[q.id][a.numero]; gravarRespostas(p, r); atualizar();
    };
    return c;
  }

  function atualizar() {
    const l = lidas();
    const n = Object.keys(l).length;
    alternativas.replaceChildren(...q.alternativas.map((t, i) => el('li', {
      className: revelar && LETRAS[i] === q.correta ? 'certa' : '' },
      el('span', { className: 'letra', textContent: LETRAS[i] }), el('span', { textContent: t }))));
    bRevelar.textContent = revelar ? '🙈 Ocultar resposta' : '👁 Mostrar resposta';

    contadorCam.textContent = `${n} / ${total}`;
    gradeCam.replaceChildren(...p.alunos.map(a => chip(a, l[a.numero], false)));

    const dist = Object.fromEntries(letrasQ.map(x => [x, 0]));
    for (const v of Object.values(l)) if (v.resposta in dist) dist[v.resposta]++;
    const acertos = dist[q.correta] || 0;
    const sem = [...semAluno].map(([num, x]) => `${num}(${x})`).join(', ');
    resultado.replaceChildren(
      el('div', { className: 'stats' },
        el('div', {}, el('b', { textContent: `${n}/${total}` }), el('small', { textContent: 'responderam' })),
        el('div', {}, el('b', { textContent: revelar && n ? `${Math.round(100 * acertos / n)}%` : '—' }),
          el('small', { textContent: 'de acerto' }))),
      el('ul', { className: 'dist' }, letrasQ.map(x => el('li', { className: revelar && x === q.correta ? 'certa' : '' },
        el('span', { className: 'letra', textContent: x }),
        barra(dist[x], Math.max(1, n), revelar ? (x === q.correta ? 'ok' : 'nok') : ''),
        el('span', { className: 'qtd', textContent: String(dist[x]) })))),
      el('h3', { textContent: 'Alunos' }),
      el('p', { className: 'dica', textContent: 'Toque num aluno para apagar uma leitura errada.' }),
      el('div', { className: 'grade' }, p.alunos.map(a => chip(a, l[a.numero], true))),
      sem && el('p', { className: 'dica', textContent: `Cartões sem aluno na turma: ${sem}` }),
      n ? botao('Limpar respostas desta questão', () => {
        if (!confirm('Apagar todas as respostas lidas nesta questão?')) return;
        const r = lerRespostas(p); delete r[q.id]; gravarRespostas(p, r); atualizar();
      }, 'perigo') : null,
    );
  }

  function registrar(achados) {
    const r = lerRespostas(p);
    const daQuestao = r[q.id] ||= {};
    const agora = new Date().toISOString();
    let novos = 0, mudou = false;
    for (const { numero, resposta } of achados) {
      if (!letrasQ.includes(resposta)) continue; // letra fora das alternativas
      if (!nomes.has(numero)) { if (semAluno.get(numero) !== resposta) { semAluno.set(numero, resposta); mudou = true; } continue; }
      if (!daQuestao[numero]) novos++;
      if (daQuestao[numero]?.resposta !== resposta) mudou = true;
      daQuestao[numero] = { resposta, lida_em: agora }; // última leitura vale
    }
    gravarRespostas(p, r);
    if (novos) navigator.vibrate?.(40);
    if (mudou) atualizar();
  }

  async function escanear() {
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
    camera.wake = await navigator.wakeLock?.request('screen').catch(() => null);
    video.srcObject = camera.stream;
    await video.play().catch(() => {});
    camTela.hidden = false; document.body.classList.add('escaneando');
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
    octx.lineWidth = 5; octx.font = 'bold 30px system-ui, sans-serif'; octx.textAlign = 'center'; octx.textBaseline = 'middle';
    for (const { numero, resposta, pontos } of achados) {
      const ok = nomes.has(numero);
      octx.strokeStyle = ok ? '#22c55e' : '#9ca3af';
      octx.beginPath();
      pontos.forEach((pt, i) => i ? octx.lineTo(pt.x, pt.y) : octx.moveTo(pt.x, pt.y));
      octx.closePath(); octx.stroke();
      const cx = pontos.reduce((s, pt) => s + pt.x, 0) / 4, cy = pontos.reduce((s, pt) => s + pt.y, 0) / 4;
      const txt = String(numero);
      octx.fillStyle = ok ? '#16a34add' : '#6b7280dd';
      const lw = octx.measureText(txt).width + 20;
      octx.fillRect(cx - lw / 2, cy - 22, lw, 44);
      octx.fillStyle = '#fff'; octx.fillText(txt, cx, cy);
    }
  }

  function concluir() {
    pararCamera();
    camTela.hidden = true; document.body.classList.remove('escaneando');
    atualizar();
  }

  const nav = el('div', { className: 'nav-q' },
    botao('‹', () => telaQuestao(p, qs[idx - 1], revelar), 'secundario'),
    el('span', { textContent: `Questão ${q.ordem} de ${qs.length}` }),
    botao('›', () => telaQuestao(p, qs[idx + 1], revelar), 'secundario'));
  nav.children[0].disabled = idx === 0;
  nav.children[2].disabled = idx === qs.length - 1;

  tela(
    botao('‹ Questões', () => telaQuiz(p), 'voltar'),
    nav,
    el('section', { className: 'cartao-q' },
      el('p', { className: 'enunciado', textContent: q.enunciado }), alternativas),
    el('div', { className: 'acoes' }, botao('📷 Escanear turma', escanear, 'primario grande'), bRevelar),
    msg, resultado, camTela,
  );
  atualizar();
}

// ---------- câmera ----------
const camera = { stream: null, timer: null, wake: null };
function pararCamera() {
  clearInterval(camera.timer); camera.timer = null;
  camera.stream?.getTracks().forEach(t => t.stop()); camera.stream = null;
  camera.wake?.release().catch(() => {}); camera.wake = null;
  document.body.classList.remove('escaneando');
}

window.nbq = { construirResultados, lerPacotes, validarPacote };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
telaInicio();
