import { ExternalLink } from "lucide-react";

import { txLink } from "../../chain/rest.js";
import { Notice } from "../../ui/Notice.js";
import type { Status } from "./useAction.js";

/** The status of an action, shown next to the button that started it. */
export function StatusLine({ status, source }: { status?: Status; source: string | string[] }) {
  if (!status || !(Array.isArray(source) ? source : [source]).includes(status.source)) return null;
  return (
    <Notice tone={status.tone} className="mt-3">
      {status.text}{" "}
      {status.hash && (
        <a href={txLink(status.hash)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold underline underline-offset-4">
          View the transaction <ExternalLink aria-hidden className="size-3.5" />
        </a>
      )}
    </Notice>
  );
}
