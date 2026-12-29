import { toast } from "sonner";

/**
 * Short notices that slide in over the page (components/Toasts.tsx draws them).
 * For what happened after an action when the proof is not already in front of the
 * shopper: "Address saved", "Saved for later", a save that failed. Errors a form can
 * show beside the field still go there; a notice is for the rest.
 */
export const notify = {
  /** It worked. `action` adds one button, e.g. "See saved items". */
  ok(message: string, action?: { label: string; href: string }) {
    toast.success(message, action ? { action: { label: action.label, onClick: () => window.location.assign(action.href) } } : undefined);
  },
  /** It did not work; stays longer so it can be read. */
  error(message: string) {
    toast.error(message, { duration: 7000 });
  },
  /** Something to know that is neither. A stable `id` replaces the earlier notice instead of stacking. */
  info(message: string, id?: string, sticky = false) {
    toast(message, { id, duration: sticky ? Infinity : undefined });
  },
  dismiss(id: string) {
    toast.dismiss(id);
  },
};
