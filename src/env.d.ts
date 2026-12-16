interface ImportMetaEnv {
  readonly PUBLIC_SUPABASE_URL?: string;
  readonly PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  /** `1` muestra el pago en línea con Bold. Se activa cuando Supabase y Bold están listos. */
  readonly PUBLIC_PAGOS_BOLD?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
