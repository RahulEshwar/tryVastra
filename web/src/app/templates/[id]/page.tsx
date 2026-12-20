import { Suspense } from "react";
import TemplateEditor from "./TemplateEditor";

export default function TemplateEditPage() {
  // useParams() in the client editor needs a Suspense boundary for prerendering.
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-5xl px-4 py-8 text-sm text-stone-500">Loading pose…</main>}>
      <TemplateEditor />
    </Suspense>
  );
}
