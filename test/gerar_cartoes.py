"""Gera cenas de teste (RGBA cru + manifest.json) com cartões NotaBoa Quiz.

Uso: backend\\.venv\\Scripts\\python.exe companion\\test\\gerar_cartoes.py <dir_saida>
Cartão conforme contrato: QR versão 1, ECC H, borda 4, payload "NBQ:<n>".
Rotação em graus no sentido horário: 0->A, 90->D, 180->C, 270->B.
"""
import json
import sys
from pathlib import Path

import qrcode
from PIL import Image


def cartao(numero: int, lado: int) -> Image.Image:
    qr = qrcode.QRCode(version=1, error_correction=qrcode.constants.ERROR_CORRECT_H,
                       box_size=20, border=4)
    qr.add_data(f"NBQ:{numero}")
    qr.make(fit=False)
    img = qr.make_image(fill_color="black", back_color="white").convert("RGB")
    return img.resize((lado, lado), Image.NEAREST)


def girar(img: Image.Image, horario: int) -> Image.Image:
    return img.rotate(-horario, expand=True, fillcolor="white")


def cena(nome, largura, altura, itens, saida: Path):
    """itens: [(numero, rotacao_horaria, lado, x, y)]"""
    fundo = Image.new("RGB", (largura, altura), (235, 235, 235))
    esperado = []
    for numero, rot, lado, x, y in itens:
        fundo.paste(girar(cartao(numero, lado), rot), (x, y))
        esperado.append({"numero": numero, "resposta": "ADCB"[rot // 90]})
    (saida / f"{nome}.rgba").write_bytes(fundo.convert("RGBA").tobytes())
    return {"arquivo": f"{nome}.rgba", "largura": largura, "altura": altura, "esperado": esperado}


def main():
    saida = Path(sys.argv[1])
    saida.mkdir(parents=True, exist_ok=True)
    cenas = [
        cena("a_unico_em_pe", 800, 800, [(7, 0, 600, 100, 100)], saida),
        cena("b_unico_90", 800, 800, [(7, 90, 600, 100, 100)], saida),
        cena("c_quatro", 1280, 420, [
            (3, 0, 300, 10, 60),
            (5, 90, 280, 330, 70),
            (12, 180, 320, 630, 50),
            (27, 270, 290, 970, 65),
        ], saida),
    ]
    (saida / "manifest.json").write_text(json.dumps(cenas, indent=1), encoding="utf-8")
    print(f"{len(cenas)} cenas em {saida}")


if __name__ == "__main__":
    main()
