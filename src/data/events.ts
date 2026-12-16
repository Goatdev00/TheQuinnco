import sirviendo from '@/assets/img/besties-sirviendo.webp';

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
  },
];
