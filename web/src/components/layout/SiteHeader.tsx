import Link from "next/link";

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-display text-[1.7rem] leading-none tracking-tight ${className}`}>
      <span className="italic text-kumkum">try</span>Vastra
    </span>
  );
}

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-ivory/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 sm:h-16 sm:px-5">
        <Link href="/" aria-label="tryVastra home" className="flex items-baseline gap-3 text-ink">
          <Wordmark />
          <span className="hidden text-xs text-muted sm:inline">Fabric to model, in minutes.</span>
        </Link>
      </div>
    </header>
  );
}
