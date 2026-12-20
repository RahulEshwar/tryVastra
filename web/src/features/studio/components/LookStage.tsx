import Spinner from "@/components/ui/Spinner";
import { fileUrl } from "@/services/http";
import type { RenderResult } from "@/types/render";
import type { LookbookItem } from "../hooks/useLookbook";

interface Props {
  look: LookbookItem;
  render?: RenderResult;
  error?: string;
  busy: boolean;
  onOpen: () => void;
}

/** The look on show, in a gold frame. Click to open it large. On desktop it's sized to the screen height. */
export default function LookStage({ look, render, error, busy, onOpen }: Props) {
  return (
    <div className={`relative rounded-sm border-2 border-haldi/60 p-2 sm:p-3 ${look.wide ? "" : "lg:shrink-0 lg:self-start"}`}>
      <button
        type="button"
        onClick={onOpen}
        disabled={!render}
        aria-label={`Open ${look.name} in large view`}
        className={`group relative mx-auto block max-w-full overflow-hidden bg-ivory ${
          look.wide ? "aspect-[3/1] w-full" : "aspect-[3/4] max-h-[78vh] w-full lg:h-[calc(100svh-19.5rem)] lg:max-h-none lg:min-h-[24rem] lg:w-auto"
        } ${render ? "cursor-zoom-in" : ""}`}
      >
        {render ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={render.url}
            src={fileUrl(render.url)}
            alt={`The saree, ${look.name}`}
            className={`fade-in h-full w-full object-contain transition duration-500 ${busy ? "opacity-60" : "opacity-100"}`}
          />
        ) : error ? (
          <span className="flex h-full items-center justify-center p-6 text-center text-sm text-muted">{error}</span>
        ) : (
          <span className="shimmer flex h-full w-full items-end justify-center pb-10 text-xs tracking-[0.2em] text-kumkum uppercase">Draping</span>
        )}
        {render && (
          <span className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-night/70 px-3 py-1.5 text-[0.65rem] tracking-[0.14em] text-cream uppercase opacity-90 backdrop-blur-sm transition group-hover:bg-kumkum">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            </svg>
            View large
          </span>
        )}
        {render && busy && (
          <span className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-paper/90 px-3 py-1 text-[0.65rem] tracking-[0.16em] text-kumkum uppercase">
            <Spinner className="h-3 w-3" />
            Updating
          </span>
        )}
      </button>
      <div className="zari-band-thin mt-2 sm:mt-3" aria-hidden />
    </div>
  );
}
