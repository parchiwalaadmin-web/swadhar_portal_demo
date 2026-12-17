import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, message, onConfirm, onCancel }: ConfirmDialogProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
        onCancel();
      }}
    >
      <h1 id={titleId} style={{ fontSize: '1.15rem', marginTop: 0, color: 'var(--navy)' }}>
        {title}
      </h1>
      <p style={{ marginBottom: '1.25rem' }}>{message}</p>
      <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn secondary" autoFocus onClick={onCancel}>
          {t('admin.cancel')}
        </button>
        <button type="button" className="btn danger" onClick={onConfirm}>
          {t('admin.delete')}
        </button>
      </div>
    </dialog>
  );
}
