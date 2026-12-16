import aleja from '@/assets/img/besties-aleja.webp';
import manos from '@/assets/img/besties-manos.webp';
import sirviendo from '@/assets/img/besties-sirviendo.webp';
import vasitos from '@/assets/img/besties-vasitos.webp';
import posterBesties from '@/assets/img/poster-besties-loop.webp';

/**
 * Eventos fijos del portafolio, con fotos del repositorio. Los nuevos no van aquí: los sube
 * el admin en /admin/ y se leen de Supabase (ver `src/lib/events.ts`).
 */
export interface StaticEvent {
  id: string;
  name: string;
  city: string | null;
  place: string | null;
  /** `AAAA-MM-DD`. `null`: pendiente, y el evento va al final. */
  date: string | null;
  summary: string | null;
  photo: ImageMetadata;
  alt: string;
  /**
   * Video corto sin audio (`public/media/<name>.mp4`, ver `scripts/media/manifest.mjs`). Con
   * él, el evento va destacado, con el video de principal y sus fotos al lado.
   */
  video?: { name: string; poster: ImageMetadata; label: string };
  /** Más fotos del evento, después de `photo`. */
  gallery?: { photo: ImageMetadata; alt: string }[];
}

export const staticEvents: StaticEvent[] = [
  {
    id: 'besties',
    name: 'Encuentro Besties',
    // Pendiente: ciudad y fecha (docs/PENDIENTES.md).
    city: null,
    place: null,
    date: null,
    summary: 'Lo servimos con yogur y arándanos, vasito por vasito.',
    photo: sirviendo,
    alt: 'Unas manos sirven cereal sobre vasitos de yogur',
    // Sin primeros planos de asistentes: el video es un corte del resumen del evento.
    video: {
      name: 'besties-loop',
      poster: posterBesties,
      label: 'Bolsas de The Quinn Co, el aviso del evento, el salón y vasitos de yogur con cereal',
    },
    gallery: [
      { photo: aleja, alt: 'Aleja sonríe con dos bolsas de The Quinn Co en la terraza del evento' },
      { photo: manos, alt: 'Una mano le pasa a otra un vasito de cereal frente al aviso' },
      { photo: vasitos, alt: 'Vasitos de yogur con cereal, arándanos y cucharas' },
    ],
  },
];
