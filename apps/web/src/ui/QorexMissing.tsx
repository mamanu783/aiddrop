import { qorexStatus } from "@aiddrop/chain";
import { ExternalLink } from "lucide-react";

import { Notice } from "./Notice.js";

/** QoreX's product site, as QoreX's own wallet package lists it (`QOREX_DOWNLOAD_URLS.website`). */
const QOREX_SITE = "https://www.qorechain.io";

/** A calm note, only on pages that need a signature, when QoreX isn't in this browser. */
export function QorexMissing({ purpose }: { purpose: string }) {
  if (qorexStatus().present) return null;
  return (
    <Notice>
      QoreX isn't installed in this browser. Install QoreX to {purpose}; it keeps your account's keys.{" "}
      <a href={QOREX_SITE} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold underline underline-offset-4">
        Get QoreX <ExternalLink aria-hidden className="size-3.5" />
      </a>
    </Notice>
  );
}
