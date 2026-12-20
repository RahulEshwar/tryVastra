import type { ButtonHTMLAttributes } from "react";

const VARIANTS = {
  /** The main action: filled kumkum. */
  primary: "bg-kumkum text-cream hover:bg-kumkum-deep disabled:opacity-40",
  /** A second action: kumkum outline, fills on hover. */
  outline: "border border-kumkum text-kumkum hover:bg-kumkum hover:text-cream disabled:opacity-60",
  /** A quiet action: thin line, kumkum on hover. */
  ghost: "border border-line text-ink hover:border-kumkum hover:text-kumkum disabled:opacity-40",
  /** The main action on a dark surface (viewers and editors). */
  gold: "bg-haldi font-semibold text-[#3a0d18] hover:bg-[#f0bd47]",
  /** A quiet action on a dark surface. */
  ghostDark: "border border-cream/30 text-cream hover:bg-cream/10",
};

const SIZES = {
  sm: "px-4 py-2",
  md: "px-5 py-3",
  lg: "px-8 py-3.5 tracking-wide",
  /** A round button holding one symbol, such as an arrow. */
  icon: "h-11 w-11 justify-center",
};

export type ButtonVariant = keyof typeof VARIANTS;
export type ButtonSize = keyof typeof SIZES;

/** Button classes, for links that should look like buttons. */
export const buttonClass = (variant: ButtonVariant = "primary", size: ButtonSize = "md", extra = "") =>
  `inline-flex items-center gap-2 rounded-full text-sm font-medium transition disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${extra}`;

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export default function Button({ variant = "primary", size = "md", className = "", type = "button", ...rest }: Props) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />;
}
