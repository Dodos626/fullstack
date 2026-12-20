import { useEffect } from 'react';

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const focusables = (root) =>
    [...root.querySelectorAll(FOCUSABLE)].filter(
        (element) => !element.hidden && element.getClientRects().length > 0
    );

// Open traps, newest last: only the topmost (e.g. a confirm over a sheet) handles Tab.
const stack = [];

// While `active`, Tab and Shift+Tab cycle inside `ref`; on release focus returns to the
// element focused before (or the main content when that element is gone).
export const useFocusTrap = (ref, active, { initialFocus = true } = {}) => {
    useEffect(() => {
        if (!active) {
            return undefined;
        }
        const previous = document.activeElement;
        const entry = {};
        stack.push(entry);
        if (initialFocus && ref.current && !ref.current.contains(document.activeElement)) {
            ref.current.focus();
        }

        const onKey = (event) => {
            const root = ref.current;
            if (event.key !== 'Tab' || !root) {
                return;
            }
            if (stack[stack.length - 1] !== entry) {
                return;
            }
            const items = focusables(root);
            if (!items.length) {
                event.preventDefault();
                root.focus();
                return;
            }
            const first = items[0];
            const last = items[items.length - 1];
            const inside = root.contains(document.activeElement);
            const atStart = document.activeElement === first || document.activeElement === root;
            if (event.shiftKey && (atStart || !inside)) {
                event.preventDefault();
                last.focus();
            } else if (
                !event.shiftKey &&
                (document.activeElement === last || document.activeElement === root || !inside)
            ) {
                event.preventDefault();
                first.focus();
            }
        };
        document.addEventListener('keydown', onKey);

        return () => {
            document.removeEventListener('keydown', onKey);
            stack.splice(stack.indexOf(entry), 1);
            const target =
                previous && previous !== document.body && previous.isConnected
                    ? previous
                    : document.querySelector('main');
            if (target) {
                if (target.tagName === 'MAIN' && !target.hasAttribute('tabindex')) {
                    target.setAttribute('tabindex', '-1');
                }
                target.focus?.({ preventScroll: true });
            } else {
                document.body.focus?.();
            }
        };
    }, [ref, active, initialFocus]);
};
