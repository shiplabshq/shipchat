import { Button, type ButtonProps } from "./button";

interface ButtonWithLoaderProps extends Omit<ButtonProps, "children" | "asChild"> {
  loading?: boolean;
  initialText: string;
  /** Read out by screen readers while loading; only the loader is visible. */
  loadingText: string;
}

/** Same spoked loader as lucide's `Loader`, used in our other projects. */
export function Loader() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="animate-spin" aria-hidden="true">
      <path d="M12 2v4M16.2 7.8l2.9-2.9M18 12h4M16.2 16.2l2.9 2.9M12 18v4M4.9 19.1l2.9-2.9M2 12h4M4.9 4.9l2.9 2.9" />
    </svg>
  );
}

export function ButtonWithLoader({ loading = false, initialText, loadingText, disabled, ...props }: ButtonWithLoaderProps) {
  return (
    <Button {...props} disabled={loading || disabled} aria-busy={loading} aria-label={loading ? loadingText : undefined}>
      {loading ? <Loader /> : initialText}
    </Button>
  );
}
