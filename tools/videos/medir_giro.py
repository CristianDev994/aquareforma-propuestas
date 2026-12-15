# Mide cuánto gira la imagen de un vídeo entre fotograma y fotograma (giro del móvil alrededor del objetivo).
# Método: espectro de amplitud (no depende del desplazamiento) en coordenadas log-polares y correlación de fase:
# un giro de la imagen es un desplazamiento en el eje del ángulo. Solo numpy y el ffmpeg que se le pase.
import json, subprocess, sys
import numpy as np

args = sys.argv[1:] + [''] * 4
FF, VIDEO, SALIDA = args[0], args[1], args[2]
FPS = float(args[3]) if args[3] else 15.0
W, H = 144, 256            # fotograma reducido (vertical, como se ve)
N = 128                    # cuadrado central que se compara
NT, NR = 360, 64           # ángulos (sobre 180°) y radios de la rejilla log-polar


def fotogramas():
    cmd = [FF, '-v', 'error', '-i', VIDEO, '-vf', f'fps={FPS},scale={W}:{H},format=gray', '-f', 'rawvideo', '-']
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    n = W * H
    while True:
        b = p.stdout.read(n)
        if len(b) < n:
            break
        yield np.frombuffer(b, np.uint8).reshape(H, W).astype(np.float32)
    p.wait()


# Ventana circular suave: lo que entra y sale por las esquinas al girar no cuenta
yy, xx = np.mgrid[0:N, 0:N]
rr = np.hypot(xx - (N - 1) / 2, yy - (N - 1) / 2) / (N / 2)
VENTANA = np.where(rr < 1, 0.5 * (1 + np.cos(np.pi * np.clip(rr, 0, 1))), 0).astype(np.float32)
# Filtro paso alto del espectro (resta importancia a la continua y a las frecuencias muy bajas)
fy = np.fft.fftshift(np.fft.fftfreq(N))[:, None]
fx = np.fft.fftshift(np.fft.fftfreq(N))[None, :]
rad = np.cos(np.pi * fy) * np.cos(np.pi * fx)
PASOALTO = ((1 - rad) * (2 - rad)).astype(np.float32)
# Rejilla log-polar (0..180°, porque la amplitud es simétrica)
th = np.linspace(0, np.pi, NT, endpoint=False)
r = np.exp(np.linspace(np.log(3), np.log(N / 2 - 2), NR))
c = N / 2
X = c + r[None, :] * np.cos(th)[:, None]
Y = c - r[None, :] * np.sin(th)[:, None]
X0, Y0 = np.floor(X).astype(int), np.floor(Y).astype(int)
AX, AY = X - X0, Y - Y0


def logpolar(img):
    y0 = (H - N) // 2
    x0 = (W - N) // 2
    sq = img[y0:y0 + N, x0:x0 + N]
    sq = (sq - sq.mean()) * VENTANA
    a = np.abs(np.fft.fftshift(np.fft.fft2(sq))) * PASOALTO
    a = np.log1p(a)
    v = (a[Y0, X0] * (1 - AX) * (1 - AY) + a[Y0, X0 + 1] * AX * (1 - AY)
         + a[Y0 + 1, X0] * (1 - AX) * AY + a[Y0 + 1, X0 + 1] * AX * AY)
    v = v - v.mean()
    return np.fft.fft2(v)


def giro(FA, FB):
    cp = FA * np.conj(FB)
    cp /= np.abs(cp) + 1e-9
    corr = np.real(np.fft.ifft2(cp))
    # solo desplazamientos pequeños de escala (fila de radios cerca de 0)
    banda = np.concatenate([corr[:, :4], corr[:, -4:]], axis=1).max(axis=1)
    k = int(np.argmax(banda))
    # subpíxel (parábola)
    a, b, cc = banda[(k - 1) % NT], banda[k], banda[(k + 1) % NT]
    den = a - 2 * b + cc
    d = 0.5 * (a - cc) / den if den != 0 else 0
    ang = (k + d) * 180.0 / NT
    if ang > 90:
        ang -= 180
    calidad = float((b - banda.mean()) / (banda.std() + 1e-9))
    return ang, calidad


def principal():
    tiempos, giros, calidades = [0.0], [0.0], [0.0]
    prev = None
    for i, f in enumerate(fotogramas()):
        F = logpolar(f)
        if prev is not None:
            a, q = giro(prev, F)
            tiempos.append(i / FPS)
            giros.append(a)
            calidades.append(q)
        prev = F

    acum = np.cumsum(giros)
    json.dump({'fps': FPS, 't': [round(t, 3) for t in tiempos], 'paso': [round(g, 3) for g in giros],
               'calidad': [round(q, 2) for q in calidades], 'acumulado': [round(float(x), 2) for x in acum]},
              open(SALIDA, 'w'))
    print(f'{len(tiempos)} fotogramas, giro acumulado final {acum[-1]:.1f}°')


if __name__ == '__main__':
    principal()
