import type { ReactNode } from "react";

import { Dialog } from "./Dialog.js";
import { ui } from "./styles.js";

/** Asks before a consequential action, naming what it changes. */
export function ConfirmDialog({ open, onOpenChange, title, children, confirm, onConfirm, danger = false, busy = false }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; children: ReactNode; confirm: string; onConfirm: () => void; danger?: boolean; busy?: boolean }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title}>
      <div className="grid gap-3 text-[15px] text-ink">{children}</div>
      <div className="mt-7 flex flex-wrap justify-end gap-3">
        <button type="button" className={ui.secondary} onClick={() => onOpenChange(false)}>
          Cancel
        </button>
        <button type="button" className={danger ? `${ui.primary} bg-refused hover:bg-refused/90` : ui.primary} onClick={onConfirm} disabled={busy}>
          {confirm}
        </button>
      </div>
    </Dialog>
  );
}
