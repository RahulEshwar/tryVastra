const TONES = {
  /** On light surfaces. */
  default: "border-line border-t-kumkum",
  /** On photos. */
  light: "border-cream border-t-kumkum",
  /** Inside a button: follows the text colour. */
  current: "border-current border-t-transparent",
};

/** A small turning circle. `className` sets its size, e.g. "h-4 w-4". */
export default function Spinner({ tone = "default", className = "h-4 w-4", label }: { tone?: keyof typeof TONES; className?: string; label?: string }) {
  return (
    <span
      className={`inline-block shrink-0 animate-spin rounded-full border-2 ${TONES[tone]} ${className}`}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "status" : undefined}
    />
  );
}
