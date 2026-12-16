"""
Gera assets/icon.ico -- o icone do executavel e da janela.

Escrito a mao, com zlib e struct da biblioteca padrao, em vez de usar Pillow:
o icone e um detalhe de empacotamento, e nao valeria acrescentar uma
dependencia de 3 MB (e um passo a mais no build de quem clonar o projeto) so
para rasterizar um desenho.

O desenho e o "$" cortado de assets/icon.svg (o mesmo do cabecalho das
paginas), com as MESMAS coordenadas, num quadro de 64x64:

  - quadrado arredondado grafite;
  - "$" amarelo-etiqueta, de pontas retas, partido por uma diagonal: a metade de baixo desliza
    um pouco para baixo e a esquerda; a de cima abre do lado esquerdo e ainda
    gira presa do direito, como se a lamina estivesse passando;
  - lamina branca de borda a borda, grossa na entrada (esquerda) e afinando
    ate a saida, com dois rastros na cor do fundo que afinam junto;
  - tres estilhacos amarelos saindo pela direita.

Se mudar o desenho, mude os dois arquivos juntos.

Uso:
    python assets/make_icon.py
"""

import math
import struct
import zlib
from pathlib import Path

# Mesmas cores do design system em css/style.css.
GRAPHITE = (28, 34, 48)  # --graphite
TAG = (242, 194, 48)     # --tag, amarelo-etiqueta
WHITE = (255, 255, 255)

SIZES = (16, 24, 32, 48, 64, 128, 256)
SUPERSAMPLE = 4  # antialiasing por media: sem isso as bordas serram

OUTPUT = Path(__file__).resolve().parent / "icon.ico"

VIEW = 64.0  # o desenho e descrito num quadro de 64x64, como o SVG


# --------------------------------------------------------------- geometria ---

def _cubic(p0, p1, p2, p3, steps=24):
    pts = []
    for i in range(1, steps + 1):
        t = i / steps
        u = 1 - t
        pts.append((
            u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
            u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
        ))
    return pts


def _s_curve():
    """O "S" do cifrao: o mesmo caminho de curvas do SVG, achatado em retas."""
    start = (43, 21.5)
    curves = [
        ((43, 16), (38, 13), (32, 13)),
        ((25.5, 13), (21, 16.5), (21, 21.5)),
        ((21, 28), (27, 30), (32, 31.2)),
        ((38, 32.5), (43, 35.5), (43, 42)),
        ((43, 48), (38, 51), (32, 51)),
        ((25.5, 51), (21, 48), (21, 43)),
    ]
    pts = [start]
    for c1, c2, end in curves:
        pts += _cubic(pts[-1], c1, c2, end)
    return pts


def _dist_segment(x, y, seg):
    (sx, sy), (ex, ey) = seg
    dx, dy = ex - sx, ey - sy
    length_sq = dx * dx + dy * dy
    t = 0.0 if length_sq == 0 else max(0.0, min(1.0, ((x - sx) * dx + (y - sy) * dy) / length_sq))
    return math.hypot(x - (sx + t * dx), y - (sy + t * dy))


class _Strokes:
    """
    Tracos de ponta reta (stroke-linecap="butt", como no SVG): um ponto esta
    no traco se a distancia ate a linha for no maximo meia espessura e ele nao
    estiver alem de uma das duas pontas. "Alem da ponta" e testado contra o
    traco inteiro, nao so contra o primeiro/ultimo segmento: numa curva
    achatada em retas curtas, a emenda vizinha arredondaria a ponta de novo.
    Os segmentos ficam numa grade para cada consulta olhar so os vizinhos.
    """

    CELL = 4.0

    def __init__(self, strokes):
        self.grid = {}
        self.caps = []
        for index, (points, half) in enumerate(strokes):
            self.caps.append((half, [self._cap(points[0], points[1]), self._cap(points[-1], points[-2])]))
            for seg in zip(points, points[1:]):
                (ax, ay), (bx, by) = seg
                x0 = int((min(ax, bx) - half) // self.CELL)
                x1 = int((max(ax, bx) + half) // self.CELL)
                y0 = int((min(ay, by) - half) // self.CELL)
                y1 = int((max(ay, by) + half) // self.CELL)
                for cx in range(x0, x1 + 1):
                    for cy in range(y0, y1 + 1):
                        self.grid.setdefault((cx, cy), []).append((seg, half, index))

    @staticmethod
    def _cap(end, inner):
        """Ponta do traco e a direcao que aponta para dentro dele."""
        dx, dy = inner[0] - end[0], inner[1] - end[1]
        length = math.hypot(dx, dy)
        return end, (dx / length, dy / length)

    def _past_cap(self, x, y, index):
        half, caps = self.caps[index]
        for (px, py), (dx, dy) in caps:
            # atras do plano da ponta, e perto dela (longe dali o traco pode
            # legitimamente passar "atras" desse plano, como o meio do S)
            if (x - px) * dx + (y - py) * dy < 0 and math.hypot(x - px, y - py) <= half * 1.6:
                return True
        return False

    def hit(self, x, y):
        for seg, half, index in self.grid.get((int(x // self.CELL), int(y // self.CELL)), ()):
            if _dist_segment(x, y, seg) <= half and not self._past_cap(x, y, index):
                return True
        return False


def _in_polygon(x, y, poly):
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def _in_rounded_square(x, y, radius=14.0):
    inner = VIEW - radius
    dx = max(radius - x, 0.0, x - inner)
    dy = max(radius - y, 0.0, y - inner)
    return 0 <= x <= VIEW and 0 <= y <= VIEW and dx * dx + dy * dy <= radius * radius


# "$" no seu proprio quadro: escala 0,8 em torno do centro (respiro no quadrado)
_GLYPH = _Strokes([
    (_s_curve(), 6.2 / 2),
    ([(32, 7), (32, 57)], 5.0 / 2),
])


def _in_glyph(x, y):
    return _GLYPH.hit((x - 32) / 0.8 + 32, (y - 32) / 0.8 + 32)


# linha do corte (a mesma dos clipPath do SVG): de (-10, 44.2) a (74, 21.4)
def _above_cut(x, y):
    return (y - 44.2) * 84 + (x + 10) * 22.8 < 0


# metade de cima: translate(0.5 -1) rotate(5 54 25.5) -- aqui, a inversa
_ROT = math.radians(5)


def _top_local(x, y):
    x, y = x - 0.5, y + 1
    dx, dy = x - 54, y - 25.5
    c, s = math.cos(-_ROT), math.sin(-_ROT)
    return 54 + c * dx - s * dy, 25.5 + s * dx + c * dy


def _extend_left(near, far, x=-16.0):
    """Ponto em x da reta que passa por near e far (prolonga a borda para a esquerda)."""
    (nx, ny), (fx, fy) = near, far
    return (x, fy + (x - fx) * (ny - fy) / (nx - fx))


def _wedge(left_a, apex, left_b):
    """Cunha com as duas bordas prolongadas ate x = -16, nas mesmas retas."""
    return [_extend_left(left_a, apex), apex, _extend_left(left_b, apex)]


# Lamina e rastros: as coordenadas do SVG, com as bordas prolongadas a
# esquerda ate x = -16 sobre as mesmas retas. No quadrado 0..64 o resultado e
# identico (o que passa da borda e recortado); o prolongamento serve ao icone
# adaptativo do Android, cuja camada da frente vai de -16 a 80 e que o
# launcher recorta no formato que quiser.
BLADE = [
    _extend_left((-1.62, 45.18), (64.91, 20.81)),
    (64.91, 20.81), (65.93, 20.68), (65.09, 21.27),
    _extend_left((-0.38, 48.34), (65.09, 21.27)),
]
TRAILS = [
    _wedge((-1.41, 45.70), (27.72, 35.09), (-1.10, 46.49)),
    _wedge((-0.90, 47.02), (17.82, 39.98), (-0.61, 47.77)),
]
SHARDS = [
    [(48.6, 24.4), (53.4, 21.4), (51.4, 26.4)],
    [(54.6, 27.6), (57.8, 26.2), (56.0, 29.4)],
    [(50.8, 18.2), (53.6, 16.8), (52.8, 19.8)],
]


def _color_at(x, y, tile=True):
    """
    Cor do desenho no ponto (x, y) do quadro 64x64, ou None (transparente).

    tile=True: o icone completo, recortado no quadrado arredondado.
    tile=False: so a camada da frente do icone adaptativo -- sem quadrado
    nem fundo (o fundo grafite vira outra camada), sem recorte nas bordas.
    """
    if tile and not _in_rounded_square(x, y):
        return None
    if any(_in_polygon(x, y, p) for p in SHARDS):
        return TAG
    if any(_in_polygon(x, y, p) for p in TRAILS):
        return GRAPHITE
    if _in_polygon(x, y, BLADE):
        return WHITE
    bx, by = x + 1.2, y - 1.2  # metade de baixo: translate(-1.2 1.2)
    if not _above_cut(bx, by) and _in_glyph(bx, by):
        return TAG
    tx, ty = _top_local(x, y)
    if _above_cut(tx, ty) and _in_glyph(tx, ty):
        return TAG
    return GRAPHITE if tile else None


def render_rgba(size, origin=0.0, span=VIEW, tile=True):
    """
    Renderiza a janela [origin, origin + span] do quadro (nos dois eixos).

    Amostra o desenho numa grade SUPERSAMPLE vezes mais densa que os pixels e
    tira a media: a fracao de amostras dentro do quadrado vira o alfa, e a
    media das cores das amostras vira a cor -- e o que da a borda suave.
    """
    scale = span / size
    step = 1.0 / SUPERSAMPLE
    total = SUPERSAMPLE * SUPERSAMPLE
    pixels = bytearray()
    for py in range(size):
        for px in range(size):
            r = g = b = hits = 0
            for sy in range(SUPERSAMPLE):
                y = origin + (py + (sy + 0.5) * step) * scale
                for sx in range(SUPERSAMPLE):
                    color = _color_at(origin + (px + (sx + 0.5) * step) * scale, y, tile)
                    if color is None:
                        continue
                    hits += 1
                    r += color[0]
                    g += color[1]
                    b += color[2]
            if not hits:
                pixels += bytes((0, 0, 0, 0))
                continue
            pixels += bytes((round(r / hits), round(g / hits), round(b / hits), round(hits / total * 255)))
    return bytes(pixels)


def encode_png(size, rgba):
    """PNG RGBA de 8 bits, um IDAT, todas as linhas com filtro 0."""
    raw = bytearray()
    stride = size * 4
    for py in range(size):
        raw.append(0)
        raw += rgba[py * stride: (py + 1) * stride]

    def chunk(kind, payload):
        data = kind + payload
        return struct.pack(">I", len(payload)) + data + struct.pack(">I", zlib.crc32(data))

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + chunk(b"IEND", b"")
    )


def build_ico(sizes=SIZES):
    """
    ICO com cada tamanho guardado como PNG. O Windows aceita entradas PNG desde
    o Vista, e isso deixa o arquivo uma ordem de grandeza menor do que o BMP
    com mascara que o formato original exigia.
    """
    images = [encode_png(size, render_rgba(size)) for size in sizes]

    header = struct.pack("<HHH", 0, 1, len(images))
    offset = len(header) + 16 * len(images)
    entries = bytearray()
    for size, png in zip(sizes, images):
        entries += struct.pack(
            "<BBBBHHII",
            0 if size >= 256 else size,  # 0 significa 256 no formato
            0 if size >= 256 else size,
            0,  # paleta
            0,  # reservado
            1,  # planos
            32,  # bits por pixel
            len(png),
            offset,
        )
        offset += len(png)

    return header + bytes(entries) + b"".join(images)


if __name__ == "__main__":
    OUTPUT.write_bytes(build_ico())
    print(f"{OUTPUT} gerado ({OUTPUT.stat().st_size} bytes, tamanhos: {', '.join(map(str, SIZES))})")
