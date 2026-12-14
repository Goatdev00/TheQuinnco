import { site } from '@/config/site';

/** Enlace a WhatsApp con el mensaje escrito. `null` mientras no haya número. */
export const whatsappLink = (message: string): string | null =>
  site.whatsapp ? `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(message)}` : null;
