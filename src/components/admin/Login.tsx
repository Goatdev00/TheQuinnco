import { useRef, useState } from 'preact/hooks';
import { messageOf, signIn, validateLogin, type LoginErrors } from '@/lib/admin';
import { describe, FieldError } from './fields';

interface Props {
  /** Por qué se volvió a esta pantalla, por ejemplo una sesión vencida. */
  notice: string;
  onEnter: () => void;
}

export default function Login({ notice, onEnter }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [problem, setProblem] = useState(notice);
  const [sending, setSending] = useState(false);

  async function submit(event: Event) {
    event.preventDefault();
    if (!form.current || sending) return;
    const data = new FormData(form.current);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');
    const found = validateLogin(email, password);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      form.current.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setSending(true);
    setProblem('');
    try {
      await signIn(email, password);
      onEnter();
    } catch (error) {
      setSending(false);
      setProblem(messageOf(error));
    }
  }

  return (
    <section class="vista">
      <h1 tabIndex={-1}>Panel de eventos</h1>
      <p class="lead">Entra con el correo y la contraseña de admin.</p>
      <form
        ref={form}
        class="formulario entrar"
        onSubmit={submit}
        onInput={(input) => {
          // Al corregir un campo, su error se va.
          const { name } = input.target as HTMLInputElement;
          if (name in errors)
            setErrors((old) =>
              Object.fromEntries(Object.entries(old).filter(([key]) => key !== name)),
            );
        }}
        noValidate
      >
        <div class="campo">
          <label for="email">Correo</label>
          <input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autocomplete="username"
            autoCapitalize="none"
            spellcheck={false}
            maxLength={254}
            {...describe('email', errors.email)}
          />
          <FieldError id="email" error={errors.email} />
        </div>
        <div class="campo">
          <label for="password">Contraseña</label>
          <input
            id="password"
            name="password"
            type="password"
            autocomplete="current-password"
            maxLength={200}
            {...describe('password', errors.password)}
          />
          <FieldError id="password" error={errors.password} />
        </div>
        <button class="boton" type="submit" aria-disabled={sending ? 'true' : undefined}>
          {sending ? 'Entrando…' : 'Entrar'}
        </button>
        <p class="error" role="alert">
          {problem}
        </p>
      </form>
    </section>
  );
}
