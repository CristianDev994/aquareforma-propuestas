// Plantillas de las obras típicas de Aquareforma. Son un punto de partida: trabajos y materiales con su
// unidad, sin cantidades ni precios (los pone Diego en cada obra). El vocabulario es el de docs/contexto.md.
import { nuevoId } from './datos.js';

const it = (desc, ud = '', cant = null, precio = null) => ({ id: nuevoId('i'), desc, cant, ud, precio });

/** Forma de pago por fases de una piscina (la que usa Diego en sus presupuestos de piscina). */
export function pagosPiscina() {
  return [
    { id: nuevoId('f'), pct: 20, desc: 'A los 3 días de empezar la construcción del vaso' },
    { id: nuevoId('f'), pct: 30, desc: 'Al terminar el gunitado' },
    { id: nuevoId('f'), pct: 30, desc: 'Con el vaso terminado y alicatado' },
    { id: nuevoId('f'), pct: 10, desc: 'Con el equipo de filtración probado' },
    { id: nuevoId('f'), pct: 10, desc: 'Al comprobar que toda la instalación funciona correctamente' }
  ];
}

export const PLANTILLAS = [
  {
    id: 'piscina-nueva',
    nombre: 'Piscina nueva',
    resumen: 'De hormigón proyectado (gunitado), con su depuración. Trae la forma de pago por fases.',
    crear: () => ({
      titulo: 'Construcción de piscina de hormigón proyectado',
      obra: { descripcion: 'Construcción de piscina de hormigón proyectado (gunitado), con equipo de depuración.' },
      trabajos: [
        it('Replanteo y excavación del vaso'),
        it('Retirada de tierras y escombros'),
        it('Nivelación del fondo con grava y lámina de plástico'),
        it('Ferralla: armado del vaso con hierro y mallazo'),
        it('Mecanizado del vaso: tuberías, boquillas de impulsión, skimmers, sumidero y toma de barrefondo'),
        it('Gunitado del vaso (hormigón proyectado)'),
        it('Escalera y banco de obra'),
        it('Impermeabilización del vaso'),
        it('Revestimiento del vaso (gresite o alicatado) y lechada'),
        it('Coronación del perímetro'),
        it('Caseta o cuarto de depuración con su equipo (bomba y filtro)'),
        it('Iluminación con focos LED'),
        it('Relleno perimetral del vaso'),
        it('Limpieza final, llenado y puesta en marcha')
      ],
      materiales: [
        it('Revestimiento del vaso (gresite o baldosa)', 'm²'),
        it('Piezas de coronación', 'ud'),
        it('Cemento', 'sacos'),
        it('Arena', 'sacos'),
        it('Hierro corrugado', 'barras'),
        it('Malla electrosoldada', 'ud'),
        it('Impermeabilizante', 'kits'),
        it('Adhesivo flexible para piscinas', 'sacos'),
        it('Lechada', 'kg'),
        it('Tubería de PVC', 'tubos'),
        it('Codos, manguitos y tes de PVC', 'ud'),
        it('Pegamento de PVC', 'l')
      ],
      pagos: pagosPiscina()
    })
  },
  {
    id: 'reforma-piscina',
    nombre: 'Reforma de piscina',
    resumen: 'Reparación, impermeabilización y revestimiento nuevo.',
    crear: () => ({
      titulo: 'Reforma de piscina',
      obra: { descripcion: 'Reforma de piscina: reparación del vaso, impermeabilización y revestimiento nuevo.' },
      trabajos: [
        it('Vaciado y limpieza del vaso'),
        it('Picado y retirada del revestimiento dañado'),
        it('Reparación de grietas y fugas'),
        it('Impermeabilización del vaso'),
        it('Revestimiento nuevo (gresite) y lechada'),
        it('Sustitución de la coronación'),
        it('Revisión y renovación de la depuración'),
        it('Iluminación con focos LED'),
        it('Retirada de escombros y limpieza final'),
        it('Llenado y puesta a punto')
      ],
      materiales: [
        it('Gresite', 'm²'),
        it('Adhesivo flexible para piscinas', 'sacos'),
        it('Impermeabilizante', 'kits'),
        it('Piezas de coronación', 'ud'),
        it('Lechada', 'kg')
      ]
    })
  },
  {
    id: 'mantenimiento-piscina',
    nombre: 'Mantenimiento o reparación de piscina',
    resumen: 'Puesta a punto, fugas y depuración.',
    crear: () => ({
      titulo: 'Puesta a punto de piscina',
      obra: { descripcion: 'Revisión y puesta a punto de la piscina y de su depuración.' },
      trabajos: [
        it('Revisión de la piscina y de la depuración'),
        it('Detección y reparación de fugas'),
        it('Limpieza del vaso'),
        it('Tratamiento del agua'),
        it('Puesta a punto del equipo de filtración')
      ],
      materiales: []
    })
  },
  {
    id: 'bano',
    nombre: 'Reforma de baño',
    resumen: 'Completa o cambio de bañera por plato de ducha.',
    crear: () => ({
      titulo: 'Reforma de baño',
      obra: { descripcion: 'Reforma completa de baño.' },
      trabajos: [
        it('Demolición y retirada de escombros'),
        it('Fontanería: agua y desagües nuevos'),
        it('Electricidad: puntos de luz y enchufes'),
        it('Plato de ducha en lugar de la bañera'),
        it('Alicatado y solado'),
        it('Sanitarios y grifería'),
        it('Mampara'),
        it('Falso techo de pladur'),
        it('Pintura'),
        it('Limpieza final')
      ],
      materiales: [
        it('Azulejo de pared', 'm²'),
        it('Baldosa de suelo', 'm²'),
        it('Plato de ducha', 'ud'),
        it('Sanitarios', 'ud'),
        it('Grifería', 'ud'),
        it('Mampara', 'ud')
      ]
    })
  },
  {
    id: 'cocina',
    nombre: 'Reforma de cocina',
    resumen: 'Instalaciones, alicatado, solado y montaje.',
    crear: () => ({
      titulo: 'Reforma de cocina',
      obra: { descripcion: 'Reforma completa de cocina.' },
      trabajos: [
        it('Demolición y retirada de escombros'),
        it('Fontanería: tomas de agua y desagües'),
        it('Electricidad: circuitos, puntos de luz y enchufes'),
        it('Alicatado y solado'),
        it('Montaje de muebles y encimera'),
        it('Montaje de electrodomésticos'),
        it('Falso techo e iluminación'),
        it('Pintura'),
        it('Limpieza final')
      ],
      materiales: [
        it('Azulejo de pared', 'm²'),
        it('Baldosa de suelo', 'm²')
      ]
    })
  },
  {
    id: 'integral',
    nombre: 'Reforma integral de vivienda',
    resumen: 'Todos los oficios, con un responsable de obra fijo.',
    crear: () => ({
      titulo: 'Reforma integral de vivienda',
      obra: { descripcion: 'Reforma integral de la vivienda, coordinando todos los oficios con un responsable de obra fijo.' },
      trabajos: [
        it('Demolición y retirada de escombros'),
        it('Albañilería y tabiquería'),
        it('Fontanería'),
        it('Electricidad'),
        it('Pladur y falsos techos'),
        it('Solados y alicatados'),
        it('Carpintería'),
        it('Pintura'),
        it('Limpieza final de obra')
      ],
      materiales: []
    })
  },
  {
    id: 'impermeabilizacion',
    nombre: 'Impermeabilización',
    resumen: 'Terraza, cubierta, muro o porche.',
    crear: () => ({
      titulo: 'Impermeabilización de terraza',
      obra: { descripcion: 'Impermeabilización de terraza.' },
      trabajos: [
        it('Limpieza y preparación del soporte'),
        it('Reparación de fisuras'),
        it('Impermeabilización con lámina o membrana'),
        it('Protección y acabado'),
        it('Prueba de estanqueidad'),
        it('Retirada de escombros y limpieza final')
      ],
      materiales: [
        it('Lámina o membrana impermeable', 'm²')
      ]
    })
  },
  {
    id: 'blanco',
    nombre: 'En blanco',
    resumen: 'Sin trabajos ni materiales: lo escribes todo tú.',
    crear: () => ({})
  }
];
