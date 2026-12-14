// Uso: node companion/test/leitor.test.mjs <dir gerado por gerar_cartoes.py>
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { detectarCartoes, respostaPorCantos, usarJsQR } from '../leitor.js';

usarJsQR(createRequire(import.meta.url)('../vendor/jsQR.js'));

const dir = process.argv[2];
if (!dir) throw new Error('informe o diretório das cenas');

test('respostaPorCantos: 4 ângulos com inclinação de ±20°', () => {
  const esperado = { 0: 'A', 90: 'D', 180: 'C', 270: 'B' };
  for (const [base, letra] of Object.entries(esperado)) {
    for (const d of [-20, -10, 0, 10, 20]) {
      const a = (Number(base) + d) * Math.PI / 180;
      const tl = { x: 50, y: 50 };
      const tr = { x: 50 + 100 * Math.cos(a), y: 50 + 100 * Math.sin(a) };
      assert.equal(respostaPorCantos({ topLeftCorner: tl, topRightCorner: tr }), letra, `${base}${d >= 0 ? '+' : ''}${d}°`);
    }
  }
});

const ordenar = l => l.map(({ numero, resposta }) => ({ numero, resposta })).sort((a, b) => a.numero - b.numero);

for (const c of JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf-8'))) {
  test(`cena ${c.arquivo}`, () => {
    const data = new Uint8ClampedArray(readFileSync(join(dir, c.arquivo)));
    const achados = detectarCartoes({ data, width: c.largura, height: c.altura });
    assert.deepEqual(ordenar(achados), ordenar(c.esperado));
  });
}
