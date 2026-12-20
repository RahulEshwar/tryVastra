import Image from "next/image";

/** Before the saree is draped: a glimpse of the result, so it's clear what the studio makes. */
export default function LookbookPreview() {
  return (
    <figure className="overflow-hidden rounded-md border border-dashed border-haldi/70 bg-paper">
      <div className="grid gap-0 md:grid-cols-[1fr_16rem]">
        <div className="relative aspect-[2400/506] min-h-28 w-full">
          <Image
            src="/sarees/full-saree.jpg"
            alt="Example: a whole saree laid out flat, with blouse piece, body, borders and pallu"
            fill
            sizes="(min-width: 768px) 50rem, 100vw"
            className="object-cover object-left opacity-90"
          />
        </div>
        <figcaption className="flex flex-col justify-center gap-2 border-t border-line p-5 md:border-t-0 md:border-l">
          <span className="eyebrow">Example</span>
          <span className="font-display text-xl leading-snug">The full saree, made from four photos</span>
          <span className="text-xs text-muted">Your looks appear here after you press Drape on model.</span>
        </figcaption>
      </div>
    </figure>
  );
}
