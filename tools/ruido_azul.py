#!/usr/bin/env python3
"""ruido_azul.py — genera assets/3d/ruido-azul-64.png: ruido azul de 64×64 con 4 canales independientes.

Uso (desde la raíz del repositorio; necesita numpy y Pillow):
    python3 tools/ruido_azul.py            # escribe assets/3d/ruido-azul-64.png y muestra su calidad

Método «void-and-cluster» de Robert Ulichney («The void-and-cluster method for dither array
generation», SPIE 1913, 1993), programado aquí desde la descripción del artículo (es una técnica
publicada; este código es propio y tiene la misma licencia que el repositorio):
  1. Patrón binario inicial al azar (~10 % de unos) y «relajación»: se quita el uno del cúmulo más
     denso y se pone en el hueco más grande hasta que el que se quita y el que se pone coinciden.
  2. Fase I: desde ese patrón se van quitando unos (siempre del cúmulo más denso) y reciben los
     rangos más bajos, en orden descendente.
  3. Fases II y III: desde el mismo patrón se van poniendo unos en el hueco más grande y reciben los
     rangos siguientes hasta llenar la matriz. (Con una energía lineal, buscar «el cúmulo de ceros
     más denso» de la fase III es lo mismo que buscar el hueco más grande.)
La densidad se mide con un filtro gaussiano toroidal (sigma = 1,5 píxeles, como en el artículo), así
que la textura se repite sin costuras. Cada canal (R, G, B, A) sale de una semilla distinta: son
cuatro ruidos azules independientes. Valores: rango × 256 / 4096 → histograma plano 0..255 (16 de
cada valor).

Uso en los shaders: assets/3d/nucleo3d.js (cargarRuidoAzul y GLSL.ruidoAzul). La textura se lee con
texelFetch (sin filtrar ni mipmaps) y sin espacio de color.
"""
import os
import sys

import numpy as np
from PIL import Image

N = 64
SIGMA = 1.5
SEMILLAS = (1993, 1617, 2718, 3141)  # una por canal (R, G, B, A); fijas para que el resultado sea reproducible
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = os.path.join(RAIZ, 'assets', '3d', 'ruido-azul-64.png')


def nucleo(n, sigma):
    """Gaussiana centrada en (0, 0) con distancias toroidales (para sumarla desplazada con np.roll)."""
    d = np.minimum(np.arange(n), n - np.arange(n)).astype(float)
    return np.exp(-(d[:, None] ** 2 + d[None, :] ** 2) / (2 * sigma * sigma))


def generar(semilla):
    rng = np.random.default_rng(semilla)
    total = N * N
    K = nucleo(N, SIGMA)
    Kf = np.fft.fft2(K)

    def energia(binario):  # convolución circular del patrón con la gaussiana
        return np.real(np.fft.ifft2(np.fft.fft2(binario.astype(float)) * Kf))

    def cambiar(E, i, signo):  # suma o resta la gaussiana centrada en el píxel i
        y, x = divmod(int(i), N)
        E += signo * np.roll(np.roll(K, y, axis=0), x, axis=1)

    # 1) patrón inicial y relajación
    b = np.zeros(total, bool)
    b[rng.choice(total, total // 10, replace=False)] = True
    E = energia(b.reshape(N, N)).ravel()
    for _ in range(20 * total):
        i = np.argmax(np.where(b, E, -np.inf))  # cúmulo más denso (entre los unos)
        b[i] = False
        cambiar(E.reshape(N, N), i, -1)
        j = np.argmin(np.where(b, np.inf, E))  # hueco más grande (entre los ceros)
        b[j] = True
        cambiar(E.reshape(N, N), j, +1)
        if j == i:
            break
    unos = int(b.sum())
    rango = np.full(total, -1)

    # 2) fase I: quitar unos del cúmulo más denso → rangos unos-1 … 0
    b1, E1 = b.copy(), E.copy()
    for r in range(unos - 1, -1, -1):
        i = np.argmax(np.where(b1, E1, -np.inf))
        b1[i] = False
        cambiar(E1.reshape(N, N), i, -1)
        rango[i] = r

    # 3) fases II y III: poner unos en el hueco más grande → rangos unos … total-1
    b2, E2 = b.copy(), E.copy()
    for r in range(unos, total):
        j = np.argmin(np.where(b2, np.inf, E2))
        b2[j] = True
        cambiar(E2.reshape(N, N), j, +1)
        rango[j] = r

    assert (rango >= 0).all() and len(set(rango.tolist())) == total, 'rangos incompletos'
    return (rango.reshape(N, N) * 256 // total).astype(np.uint8)


def calidad(canal):
    """Potencia espectral en frecuencias bajas (radio < N/8) frente a la del ruido blanco (= 1)."""
    x = canal.astype(float) - canal.mean()
    P = np.abs(np.fft.fft2(x)) ** 2 / x.size
    f = np.fft.fftfreq(N) * N
    radio = np.sqrt(f[:, None] ** 2 + f[None, :] ** 2)
    blanco = x.var()
    baja = P[(radio > 0) & (radio < N / 8)].mean() / blanco
    alta = P[radio > N / 4].mean() / blanco
    return baja, alta


def main():
    canales = []
    for k, s in enumerate(SEMILLAS):
        c = generar(s)
        baja, alta = calidad(c)
        hist = np.bincount(c.ravel(), minlength=256)
        print(f'canal {"RGBA"[k]}: potencia baja {baja:.3f}, alta {alta:.2f} (ruido blanco = 1); '
              f'histograma {hist.min()}..{hist.max()} por valor')
        canales.append(c)
    m = np.stack(canales, axis=-1)
    corr = np.corrcoef(m.reshape(-1, 4).T.astype(float))
    print('correlación máxima entre canales: %.3f' % np.abs(corr - np.eye(4)).max())
    # Suma ponderada por posición (la suma simple es igual en todos: el histograma es plano). Sirve para
    # comprobar en el navegador que la textura llega sin gestión de color ni alfa premultiplicado.
    pesos = (np.arange(N * N, dtype=np.int64) * 7919) % 1000
    print('control (suma de valor × ((índice × 7919) mod 1000) por canal):',
          [int((m[..., k].ravel().astype(np.int64) * pesos).sum()) for k in range(4)])
    Image.fromarray(m, 'RGBA').save(SALIDA, optimize=True)
    print('escrito', os.path.relpath(SALIDA, RAIZ), os.path.getsize(SALIDA), 'bytes')


if __name__ == '__main__':
    sys.exit(main())
