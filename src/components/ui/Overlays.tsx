import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X, CheckCircle2, AlertTriangle, Info, XCircle } from 'lucide-react';
import { Button } from './Primitives';
import { useToastStore } from '@/store/toastStore';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/utils/cn';
import type { ToastVariant } from '@/types';

// ------------------------------ Modal -------------------------------
interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  children,
  size = 'md',
}) => {
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    if (open) window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, onClose]);

  const width = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' }[size];

  return createPortal(
    <AnimatePresence>
      {open && (
        // Altezza da --app-height e non inset-0: su iOS la tastiera riduce il
        // visualViewport ma non il layout viewport, e con inset-0 il fondo del
        // sheet (input e pulsanti) finirebbe sotto la tastiera.
        <motion.div
          className="fixed inset-x-0 top-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          style={{ height: 'var(--app-height, 100dvh)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div
            className="absolute inset-0 bg-ink/60 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            className={cn(
              'relative z-10 flex max-h-[92%] w-full flex-col rounded-t-3xl bg-white p-5 dark:bg-ink-800 sm:max-h-[88%] sm:rounded-2xl',
              width
            )}
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
          >
            {/* Grab handle (solo mobile) */}
            <div className="mx-auto mb-3 h-1.5 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-ink-700 sm:hidden" />
            <div className="mb-4 flex shrink-0 items-center justify-between">
              <h3 className="font-display text-lg font-semibold">{title}</h3>
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="Chiudi">
                <X size={18} />
              </Button>
            </div>
            <div className="-mr-1 flex-1 overflow-y-auto overscroll-contain pr-1">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

// --------------------------- ConfirmDialog --------------------------
export const ConfirmDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  body?: string;
}> = ({ open, onClose, onConfirm, title, body }) => {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} size="sm" title={title ?? t('delete.title')}>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {body ?? t('delete.body')}
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {t('common.delete')}
        </Button>
      </div>
    </Modal>
  );
};

// ------------------------------ Toaster -----------------------------
const toastIcon: Record<ToastVariant, React.ReactNode> = {
  success: <CheckCircle2 size={18} className="text-accent" />,
  error: <XCircle size={18} className="text-red-500" />,
  warning: <AlertTriangle size={18} className="text-amber-500" />,
  info: <Info size={18} className="text-brand" />,
};

export const Toaster: React.FC = () => {
  const toasts = useToastStore((s) => s.toasts);
  const remove = useToastStore((s) => s.remove);

  return createPortal(
    <div className="no-print pointer-events-none fixed right-4 z-[60] flex w-[min(92vw,360px)] flex-col gap-2 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] lg:bottom-4">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            className="card pointer-events-auto flex items-center gap-3 p-3.5"
            initial={{ opacity: 0, x: 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 60 }}
            onClick={() => remove(toast.id)}
          >
            {toastIcon[toast.variant]}
            <span className="text-sm">{toast.message}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body
  );
};
