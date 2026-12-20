import { Wordmark } from "./SiteHeader";

export default function SiteFooter() {
  return (
    <footer className="bg-night text-cream/70">
      <div className="zari-band-thin opacity-80" aria-hidden />
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs sm:flex-row sm:px-5">
        <Wordmark className="text-xl! text-cream" />
        <span>Fabric to model, in minutes.</span>
      </div>
    </footer>
  );
}
