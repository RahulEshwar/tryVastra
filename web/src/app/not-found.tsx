import Link from "next/link";
import SiteHeader from "@/components/layout/SiteHeader";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-24 text-center">
        <p className="eyebrow">Page not found</p>
        <h1 className="mt-4 font-display text-5xl font-medium">
          This thread <span className="italic text-kumkum">came loose.</span>
        </h1>
        <p className="mt-4 text-muted">The page you were looking for isn&apos;t here.</p>
        <Link href="/" className="mt-9 rounded-full bg-kumkum px-7 py-3 text-sm font-medium text-cream transition hover:bg-kumkum-deep">
          Back to the studio
        </Link>
      </main>
      <div className="zari-band-thin" aria-hidden />
    </>
  );
}
