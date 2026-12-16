import type { JSX } from 'preact';
import type { Icon } from '@/lib/checkout/methods';

/** Íconos dibujados, sin logos de bancos ni de franquicias. */
const shapes: Record<Icon, JSX.Element> = {
  tarjeta: (
    <>
      <rect x="3" y="7" width="26" height="18" rx="3" />
      <path d="M3 12.5h26M8 20h6" />
    </>
  ),
  banco: <path d="M4 12 16 5l12 7M6 12h20M8 15v8M13 15v8M19 15v8M24 15v8M5 26h22" />,
  celular: (
    <>
      <rect x="9" y="3" width="14" height="26" rx="3" />
      <path d="M14 7h4M15 24h2" />
    </>
  ),
  chat: (
    <path d="M6 7h20a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H14l-6 5v-5H6a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3ZM10 13.5h12M10 17.5h8" />
  ),
};

export default function MethodIcon({ icon }: { icon: Icon }) {
  return (
    <svg
      class="medio-icono"
      viewBox="0 0 32 32"
      width="32"
      height="32"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {shapes[icon]}
    </svg>
  );
}
