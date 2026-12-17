import { authErrorTitle, type AuthErrorContext } from '@/lib/auth/auth-errors';

type AuthFormErrorProps = {
  message: string;
  context: AuthErrorContext;
  id?: string;
};

export function AuthFormError({ message, context, id }: AuthFormErrorProps) {
  if (!message) return null;

  return (
    <div id={id} className="auth-error" role="alert" aria-live="polite">
      <p className="auth-error-title">{authErrorTitle(context)}</p>
      <p className="auth-error-message">{message}</p>
    </div>
  );
}
