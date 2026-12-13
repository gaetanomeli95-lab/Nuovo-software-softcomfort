import { useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';

interface ConfirmDialogProps {
  /** Elemento che apre il dialog. Facoltativo se l'apertura è controllata con `open`. */
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<unknown> | unknown;
}

/** Dialog di conferma generico per azioni distruttive o irreversibili. */
export function ConfirmDialog({
  trigger, title, description, confirmLabel = 'Conferma', destructive, onConfirm,
  open: openControllato, onOpenChange,
}: ConfirmDialogProps) {
  const [openInterno, setOpenInterno] = useState(false);
  const open = openControllato ?? openInterno;
  const setOpen = (v: boolean) => {
    if (openControllato === undefined) setOpenInterno(v);
    onOpenChange?.(v);
  };
  const [busy, setBusy] = useState(false);

  const handle = async () => {
    setBusy(true);
    try {
      await onConfirm();
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
            Annulla
          </Button>
          <Button variant={destructive ? 'destructive' : 'default'} onClick={handle} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
