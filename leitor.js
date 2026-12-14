// Detecção de cartões NotaBoa Quiz (QR "NBQ:<n>") numa imagem RGBA.
// Puro: sem DOM. No navegador usa globalThis.jsQR (vendor/jsQR.js via <script>);
// no Node o teste injeta com usarJsQR().

let jsQRImpl = null;
export function usarJsQR(fn) { jsQRImpl = fn; }

const PADRAO = /^NBQ:(\d{1,2})$/;
const LETRAS = ['A', 'D', 'C', 'B']; // índice = round(ângulo / 90°) mod 4

// Ângulo do vetor TL→TR (y para baixo): 0°→A, +90°→D, ±180°→C, −90°→B.
export function respostaPorCantos(location) {
  const { topLeftCorner: tl, topRightCorner: tr } = location;
  const graus = Math.atan2(tr.y - tl.y, tr.x - tl.x) * 180 / Math.PI;
  return LETRAS[((Math.round(graus / 90) % 4) + 4) % 4];
}

// Pinta de branco o quadrilátero (expandido ~15% em torno do centro).
function apagar(data, w, h, loc) {
  const cantos = [loc.topLeftCorner, loc.topRightCorner, loc.bottomRightCorner, loc.bottomLeftCorner];
  const cx = cantos.reduce((s, p) => s + p.x, 0) / 4;
  const cy = cantos.reduce((s, p) => s + p.y, 0) / 4;
  const q = cantos.map(p => ({ x: cx + (p.x - cx) * 1.15, y: cy + (p.y - cy) * 1.15 }));
  const x0 = Math.max(0, Math.floor(Math.min(...q.map(p => p.x))));
  const x1 = Math.min(w - 1, Math.ceil(Math.max(...q.map(p => p.x))));
  const y0 = Math.max(0, Math.floor(Math.min(...q.map(p => p.y))));
  const y1 = Math.min(h - 1, Math.ceil(Math.max(...q.map(p => p.y))));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      // dentro do quadrilátero convexo: mesmo sinal do produto vetorial nas 4 arestas
      let pos = false, neg = false;
      for (let i = 0; i < 4; i++) {
        const a = q[i], b = q[(i + 1) % 4];
        const c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
        if (c > 0) pos = true; else if (c < 0) neg = true;
      }
      if (pos && neg) continue;
      const k = (y * w + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = 255;
    }
  }
}

// ponytail: custo por quadro = N chamadas sequenciais de jsQR (uma por cartão) + mascaramento;
// ok para ~40 alunos a 3-5 fps em celular médio. Se turmas grandes ficarem lentas,
// trocar por BarcodeDetector nativo (detecta vários QR de uma vez) ou OpenCV.js ArUco.
export function detectarCartoes(imageData) {
  const jsQR = jsQRImpl || globalThis.jsQR;
  const { width: w, height: h } = imageData;
  const data = new Uint8ClampedArray(imageData.data); // cópia de trabalho
  const achados = [];
  for (let i = 0; i < 60; i++) {
    const r = jsQR(data, w, h, { inversionAttempts: 'dontInvert' });
    if (!r) break;
    const m = PADRAO.exec(r.data);
    if (m) {
      const l = r.location;
      achados.push({
        numero: Number(m[1]),
        resposta: respostaPorCantos(l),
        pontos: [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner],
      });
    }
    apagar(data, w, h, r.location);
  }
  return achados;
}
