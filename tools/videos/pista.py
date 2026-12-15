# Construye la pista de giro de cada vídeo: lista de [segundo, grados] (grados = giro CSS que endereza la imagen,
# positivo en el sentido de las agujas del reloj). Entre puntos, interpolación lineal. Cada cambio de postura del
# móvil va en una ventana [desde, hasta]: si en esa ventana el detector midió que la imagen gira en el sentido
# contrario a la corrección, la corrección sigue la forma de ese giro medido (así la imagen queda quieta mientras
# el móvil gira); si no se midió giro (Diego levanta el móvil y aparece el horizonte), se usa una curva suave.
import json, sys
import numpy as np

ANOTACION = {
    'escalera': dict(original='16.01.05', fin=62.0, inicial=0, cambios=[(39.85, 40.10, 90), (53.65, 55.80, 0)]),
    'verde': dict(original='16.01.00', fin=None, inicial=0, cambios=[(22.8, 23.8, -90), (34.45, 36.85, 0), (40.7, 41.6, 90), (48.05, 50.2, 0), (58.4, 59.4, -90)]),
    'ladrillo': dict(original='15.58.25', fin=None, inicial=90, cambios=[(34.9, 36.3, 0), (38.9, 39.9, 90)]),
    'pared': dict(original='15.59.54', fin=None, inicial=0, cambios=[]),
}


def suave(x):
    return x * x * (3 - 2 * x)


def pista(nombre):
    a = ANOTACION[nombre]
    puntos = [[0.0, float(a['inicial'])]]
    actual = float(a['inicial'])
    try:
        d = json.load(open(f'giro-{nombre}.json'))
        t, paso = np.array(d['t']), np.array(d['paso'])
    except FileNotFoundError:
        t, paso = np.array([0.0]), np.array([0.0])
    for desde, hasta, destino in a['cambios']:
        delta = destino - actual
        m = (t > desde) & (t <= hasta)
        medido = paso[m]
        # el giro medido de la imagen debe ir al revés que la corrección (imagen +x => corrección -x)
        sigue = len(medido) > 0 and np.sign(-medido.sum()) == np.sign(delta) and abs(medido.sum()) > 0.35 * abs(delta)
        puntos.append([round(desde, 2), actual])
        if sigue:
            acum = np.cumsum(-medido)
            # solo los pasos que van en el sentido del giro (los de vuelta son temblor)
            acum = np.maximum.accumulate(acum) if delta > 0 else np.minimum.accumulate(acum)
            frac = acum / acum[-1]
            for tt, f in zip(t[m], frac):
                if tt < hasta - 1e-6:
                    puntos.append([round(float(tt), 2), round(actual + delta * float(f), 1)])
        else:
            for k in range(1, 6):
                x = k / 6
                puntos.append([round(desde + (hasta - desde) * x, 2), round(actual + delta * suave(x), 1)])
        puntos.append([round(hasta, 2), float(destino)])
        actual = float(destino)
    # quita puntos repetidos seguidos con el mismo ángulo (salvo los extremos de cada tramo)
    limpio = []
    for p in puntos:
        if limpio and abs(p[0] - limpio[-1][0]) < 1e-6:
            limpio[-1] = p
            continue
        limpio.append(p)
    return limpio, a


if __name__ == '__main__':
    salida = {}
    for n in ANOTACION:
        p, a = pista(n)
        salida[n] = dict(original=a['original'], fin=a['fin'], giros=p)
        json.dump({'giros': p}, open(f'pista-{n}.json', 'w'))
        print(n, len(p), 'puntos:', json.dumps(p)[:260])
    json.dump(salida, open('pistas.json', 'w'), indent=1)
