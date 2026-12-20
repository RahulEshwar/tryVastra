import Spinner from "@/components/ui/Spinner";
import { fileUrl } from "@/services/http";
import type { RenderResult } from "@/types/render";
import type { LookbookItem } from "../hooks/useLookbook";

interface Props {
  looks: LookbookItem[];
  renders: Record<string, RenderResult>;
  pending: Set<string>;
  active: number;
  onSelect: (index: number) => void;
  /** Desktop, portrait look on show: two rows that fill the height left beside the photo. */
  fill: boolean;
}

/** Every look as a thumbnail; click one to show it. */
export default function LookThumbnails({ looks, renders, pending, active, onSelect, fill }: Props) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="eyebrow mb-2">All looks</p>
      <ul className={`grid grid-cols-4 gap-2.5 p-1 ${fill ? "lg:min-h-0 lg:flex-1 lg:grid-rows-2" : "lg:grid-cols-8"}`}>
        {looks.map((l, i) => {
          const r = renders[l.id];
          const isActive = i === active;
          return (
            <li key={l.id} className="min-h-0">
              <button
                type="button"
                onClick={() => onSelect(i)}
                aria-label={l.name}
                aria-current={isActive}
                title={l.name}
                className={`relative block aspect-[3/4] w-full overflow-hidden rounded-sm bg-ivory transition ${fill ? "lg:aspect-auto lg:h-full" : ""} ${
                  isActive ? "ring-2 ring-kumkum ring-offset-2 ring-offset-paper" : "opacity-80 hover:opacity-100"
                }`}
              >
                {r ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fileUrl(r.url)} alt="" loading="lazy" decoding="async" className={`h-full w-full ${l.wide ? "object-cover" : "object-contain"}`} />
                ) : (
                  <span className="shimmer block h-full w-full" />
                )}
                {l.wide && <span className="absolute inset-x-0 bottom-0 bg-night/70 py-0.5 text-center text-[0.55rem] tracking-[0.14em] text-cream uppercase">Full</span>}
                {pending.has(l.id) && r && (
                  <span className="absolute inset-0 flex items-center justify-center bg-paper/40">
                    <Spinner tone="light" />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
