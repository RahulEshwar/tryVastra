import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/errors";
import { getHealth, REQUIRED_API_VERSION } from "@/services/health";
import { listPoses } from "@/services/poses";
import type { Pose } from "@/types/pose";

/** What the server offers: the poses ready for draping, whether AI draping is set up, and whether it's out of date. */
export function useServerStatus() {
  const [poses, setPoses] = useState<Pose[]>([]);
  const [staleApi, setStaleApi] = useState(false);
  const [aiReady, setAiReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getHealth()
      .then((h) => {
        setStaleApi(h.version < REQUIRED_API_VERSION);
        setAiReady(h.ai);
      })
      .catch(() => undefined); // an unreachable server shows up as the poses' error below
    listPoses()
      .then((all) => setPoses(all.filter((p) => p.prepared)))
      .catch((err) => setError(errorMessage(err, "Could not load poses")));
  }, []);

  return { poses, staleApi, aiReady, error };
}
