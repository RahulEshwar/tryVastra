"""One-time template preparation: python -m app.prepare_templates [--force] [template_id ...]"""
from __future__ import annotations

import sys
import time

from .templates import list_templates, prepare, template_dir, write_meta


def main(argv: list[str]) -> None:
    force = "--force" in argv
    ids = [a for a in argv if not a.startswith("--")] or [t["id"] for t in list_templates()]
    for template_id in ids:
        d = template_dir(template_id)
        start = time.time()
        prepare(template_id, force=force)
        name = template_id.split("-", 1)[-1].replace("-", " ").title()
        write_meta(d, name=name)
        print(f"{template_id}: done in {time.time() - start:.1f}s", flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
