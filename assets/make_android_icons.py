"""
Gera os icones de launcher do app Android a partir do MESMO desenho
procedural de make_icon.py (o "$" cortado sobre o quadrado grafite) --
para o Android nao ganhar uma marca diferente da do Windows por acidente.

Sao dois conjuntos:

  - ic_launcher.png / ic_launcher_round.png: o icone completo, de cantos
    transparentes, usado so no Android 7 (API 24/25);
  - icone adaptativo (Android 8+): fundo grafite liso (values/
    ic_launcher_background.xml) e uma camada da frente com o "$", a lamina e
    os estilhacos, ligados por mipmap-anydpi-v26/ic_launcher*.xml. O launcher
    recorta as duas camadas no formato escolhido pelo usuario (quadrado,
    circulo, gota...). Sem isso, um launcher com icones quadrados poe o PNG de
    cantos arredondados sobre fundo branco e os cantos ficam brancos.

Camadas adaptativas tem 108dp e o launcher mostra so os 72dp do meio: o
quadro 0..64 do desenho ocupa esses 72dp, e a camada inteira vai de -16 a 80.
O "$" fica dentro da zona segura (66dp) e a lamina atravessa a camada toda,
para o corte passar de borda a borda em qualquer formato.

Uso:
    python assets/make_android_icons.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_icon import VIEW, encode_png, render_rgba  # noqa: E402

ANDROID_RES = Path(__file__).resolve().parent.parent / "android" / "app" / "src" / "main" / "res"

# Tamanhos padrao de mipmap do Android (48dp) e da camada adaptativa (108dp).
DENSITIES = {
    "mipmap-mdpi": 1.0,
    "mipmap-hdpi": 1.5,
    "mipmap-xhdpi": 2.0,
    "mipmap-xxhdpi": 3.0,
    "mipmap-xxxhdpi": 4.0,
}

LAYER_MARGIN = VIEW * 18 / 72  # 18dp de cada lado, em unidades do desenho (= 16)

ADAPTIVE_XML = """<?xml version="1.0" encoding="utf-8"?>
<!-- Gerado por assets/make_android_icons.py -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
"""

BACKGROUND_XML = """<?xml version="1.0" encoding="utf-8"?>
<!-- Gerado por assets/make_android_icons.py: a cor grafite de css/style.css -->
<resources>
    <color name="ic_launcher_background">#1C2230</color>
</resources>
"""


def main():
    for folder, density in DENSITIES.items():
        target_dir = ANDROID_RES / folder
        target_dir.mkdir(parents=True, exist_ok=True)

        size = round(48 * density)
        png = encode_png(size, render_rgba(size))
        for name in ("ic_launcher.png", "ic_launcher_round.png"):
            (target_dir / name).write_bytes(png)

        layer = round(108 * density)
        fg = render_rgba(layer, origin=-LAYER_MARGIN, span=VIEW + 2 * LAYER_MARGIN, tile=False)
        (target_dir / "ic_launcher_foreground.png").write_bytes(encode_png(layer, fg))
        print(f"{folder}: {size}x{size} + camada {layer}x{layer} ok")

    anydpi = ANDROID_RES / "mipmap-anydpi-v26"
    anydpi.mkdir(parents=True, exist_ok=True)
    for name in ("ic_launcher.xml", "ic_launcher_round.xml"):
        (anydpi / name).write_text(ADAPTIVE_XML, encoding="utf-8")
    (ANDROID_RES / "values" / "ic_launcher_background.xml").write_text(BACKGROUND_XML, encoding="utf-8")
    print("mipmap-anydpi-v26 + values/ic_launcher_background.xml ok")


if __name__ == "__main__":
    main()
