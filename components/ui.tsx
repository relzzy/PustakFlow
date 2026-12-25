'use client';
import * as Dialog from '@radix-ui/react-dialog';
import { X, LockKeyhole } from 'lucide-react';
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react';

export function Button({
  className = '',
  variant = 'primary',
  type = 'button',
  ...props
}: ComponentProps<'button'> & { variant?: 'primary' | 'quiet' | 'danger' | 'outline' }) {
  return <button type={type} className={`button ${variant} ${className}`} {...props} />;
}
export function IconButton({
  label,
  className = '',
  type = 'button',
  ...props
}: ComponentProps<'button'> & { label: string }) {
  return (
    <button
      type={type}
      title={label}
      aria-label={label}
      className={'icon-button ' + className}
      {...props}
    />
  );
}
export function Field({
  label,
  optional,
  ...props
}: ComponentProps<'input'> & { label: string; optional?: boolean }) {
  return (
    <label className="field">
      <span>
        {label}
        {optional && <span className="optional"> (optional)</span>}
      </span>
      <input className="input" dir="auto" {...props} />
    </label>
  );
}
export function SessionNote() {
  return (
    <p className="session-note">
      <LockKeyhole size={15} />
      <span>
        Stored in this browser. Clearing site data removes documents.{' '}
        <span>Only requested content goes to Sarvam.</span>
      </span>
    </p>
  );
}
type ModalProps = {
  title: string;
  children: ReactNode;
  open: boolean;
  close: () => void;
  variant?: string;
  returnTo?: React.RefObject<HTMLElement | null>;
};
export function Modal({ title, children, open, close, variant = '', returnTo }: ModalProps) {
  // Some mobile keyboards shrink only the visual viewport.
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!open || !viewport) return;
    function fit() {
      const screen = window.visualViewport;
      if (!panel.current || !screen || screen.scale !== 1) return;
      const bottom = Math.max(0, innerHeight - screen.height - screen.offsetTop);
      panel.current.style.setProperty('--keyboard-inset', bottom + 'px');
      panel.current.style.setProperty('--available', screen.height + 'px');
    }
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
    };
  }, [open, variant]);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(show) => {
        if (!show) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content
          ref={panel}
          className={'modal ' + variant}
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            if (returnTo?.current) {
              event.preventDefault();
              returnTo.current.focus();
            }
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <IconButton className="close" label="Close">
                <X />
              </IconButton>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
