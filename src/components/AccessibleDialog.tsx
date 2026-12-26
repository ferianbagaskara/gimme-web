import {
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

export interface AccessibleDialogProps {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  maxWidthClass?: string;
  panelClassName?: string;
  overlayClassName?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  closeOnBackdrop?: boolean;
  children: ReactNode;
}

export function AccessibleDialog({
  open,
  onClose,
  labelledBy,
  maxWidthClass = 'max-w-[560px]',
  panelClassName = '',
  overlayClassName = 'flex items-center justify-center bg-black/40 p-4',
  initialFocusRef,
  closeOnBackdrop = true,
  children,
}: AccessibleDialogProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const mouseDownOnOverlayRef = useRef(false);

  // Capture the triggering element before React commits dialog children (and any autoFocus).
  if (open && !wasOpenRef.current) {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    previousFocusRef.current = active instanceof HTMLElement ? active : null;
  }
  wasOpenRef.current = open;

  useEffect(() => {
    if (!open) return;

    const focusTimer = window.requestAnimationFrame(() => {
      const target = initialFocusRef?.current;
      if (target && target.isConnected) {
        target.focus();
        return;
      }
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = getFocusableElements(panel);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        panel.focus();
      }
    });

    return () => {
      window.cancelAnimationFrame(focusTimer);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [open, initialFocusRef]);

  if (!open) return null;

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      if (event.defaultPrevented) return;
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;

    const focusables = getFocusableElements(panel);
    if (focusables.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || !panel.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !panel.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 ${overlayClassName}`}
      onMouseDown={(event) => {
        mouseDownOnOverlayRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (closeOnBackdrop && mouseDownOnOverlayRef.current && event.target === event.currentTarget) {
          onClose();
        }
        mouseDownOnOverlayRef.current = false;
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        data-gimerra-dialog="true"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={`w-full ${maxWidthClass} focus:outline-none ${panelClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
