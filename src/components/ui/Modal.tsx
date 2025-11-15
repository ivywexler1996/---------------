import { ReactNode, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

let openModals = 0;
let originalBodyOverflow = '';
let originalBodyPaddingRight = '';
let scrollLockApplied = false;

const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  labelledBy?: string;
  describedBy?: string;
  children: ReactNode;
  className?: string;
  overlayClassName?: string;
  closeOnOverlayClick?: boolean;
}

export function Modal({
  isOpen,
  onClose,
  labelledBy,
  describedBy,
  children,
  className,
  overlayClassName,
  closeOnOverlayClick = true,
}: ModalProps) {
  const portalNodeRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const lastFocusedRef = useRef<Element | null>(null);

  if (isBrowser && !portalNodeRef.current) {
    const node = document.createElement('div');
    node.setAttribute('data-modal-root', '');
    portalNodeRef.current = node;
  }

  useEffect(() => {
    if (!isBrowser) return;
    if (!isOpen || !portalNodeRef.current) return;
    document.body.appendChild(portalNodeRef.current);
    return () => {
      if (portalNodeRef.current?.parentNode === document.body) {
        document.body.removeChild(portalNodeRef.current);
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isBrowser) return;
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const node = contentRef.current;
      if (!node) return;
      const focusable = getFocusable(node);
      if (!focusable.length) {
        event.preventDefault();
        node.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (active === first || !focusable.includes(active as HTMLElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isBrowser) return;
    if (!isOpen) return;

    lastFocusedRef.current = document.activeElement;
    const node = contentRef.current;
    if (node) {
      const autoFocusTarget = node.querySelector<HTMLElement>('[data-autofocus]');
      if (autoFocusTarget) {
        autoFocusTarget.focus();
      } else {
        const focusable = getFocusable(node);
        if (focusable.length > 0) {
          focusable[0].focus();
        } else {
          node.focus();
        }
      }
    }

    openModals += 1;
    if (!scrollLockApplied) {
      originalBodyOverflow = document.body.style.overflow;
      originalBodyPaddingRight = document.body.style.paddingRight;
      const scrollBarGap = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = 'hidden';
      if (scrollBarGap > 0) {
        document.body.style.paddingRight = `${scrollBarGap}px`;
      }
      scrollLockApplied = true;
    }

    return () => {
      openModals = Math.max(0, openModals - 1);
      if (openModals === 0 && scrollLockApplied) {
        document.body.style.overflow = originalBodyOverflow;
        document.body.style.paddingRight = originalBodyPaddingRight;
        scrollLockApplied = false;
      }
      if (lastFocusedRef.current instanceof HTMLElement) {
        lastFocusedRef.current.focus();
      }
    };
  }, [isOpen]);

  if (!isBrowser || !portalNodeRef.current || !isOpen) {
    return null;
  }

  const handleOverlayMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!closeOnOverlayClick) return;
    if (event.target !== event.currentTarget) return;
    onClose();
  };

  const overlayClasses = [
    'fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4',
    overlayClassName ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const contentClasses = [
    'relative max-h-[90vh] w-full overflow-y-auto focus:outline-none',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return createPortal(
    <div className={overlayClasses} onMouseDown={handleOverlayMouseDown}>
      <div
        ref={contentRef}
        className={contentClasses}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        onMouseDown={event => event.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    portalNodeRef.current
  );
}

const focusableSelectors =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

const getFocusable = (node: HTMLElement): HTMLElement[] =>
  Array.from(node.querySelectorAll<HTMLElement>(focusableSelectors)).filter(
    el => !el.hasAttribute('data-focus-guard') && !el.hasAttribute('disabled') && el.offsetParent !== null
  );
