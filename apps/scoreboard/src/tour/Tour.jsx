import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './Tour.module.css';
import { useI18n } from '../i18n/I18nContext';
import { Button } from '../components/ui';
import { Icon } from '../components/Icon';
import { TOURS } from './steps';

const GAP = 12;
const PAD = 6;
const MARGIN = 12;
const BUBBLE_WIDTH = 320;

const findTarget = (names = []) => {
    for (const name of names) {
        for (const element of document.querySelectorAll(`[data-tour~="${name}"]`)) {
            const rect = element.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                return element;
            }
        }
    }
    return null;
};

// The steps that can be shown right now. When two steps point at the same element
// (on phones the admin's Manage tab is also where things are added), the later one wins.
const resolveSteps = (ids) => {
    const steps = ids.flatMap((id) =>
        TOURS[id].map((step) => ({
            ...step,
            key: `${id}.${step.id}`,
            element: step.target ? findTarget(step.target) : null,
        }))
    );
    return steps.filter(
        (step, index) =>
            (!step.target || step.element) &&
            !steps.slice(index + 1).some((later) => later.element && later.element === step.element)
    );
};

// Bubble beside a sidebar entry, otherwise above or below the target; centred without one.
const place = (rect, bubble) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(BUBBLE_WIDTH, vw - MARGIN * 2);
    const height = bubble?.offsetHeight || 180;
    if (!rect) {
        return { width, left: (vw - width) / 2, top: Math.max(MARGIN, (vh - height) / 2) };
    }
    const clampTop = (top) => Math.min(Math.max(MARGIN, top), vh - height - MARGIN);
    if (rect.right + GAP + width + MARGIN <= vw && rect.left < vw / 3 && vw >= 1024) {
        return {
            width,
            left: rect.right + PAD + GAP,
            top: clampTop(rect.top + rect.height / 2 - height / 2),
            side: 'right',
        };
    }
    const left = Math.min(
        Math.max(MARGIN, rect.left + rect.width / 2 - width / 2),
        vw - width - MARGIN
    );
    const below = rect.top + rect.height / 2 < vh / 2;
    return {
        width,
        left,
        top: clampTop(below ? rect.bottom + PAD + GAP : rect.top - PAD - GAP - height),
        side: below ? 'below' : 'above',
    };
};

export const Tour = ({ ids, onClose }) => {
    const { t } = useI18n();
    const [steps] = useState(() => resolveSteps(ids));
    const [index, setIndex] = useState(0);
    const [rect, setRect] = useState(null);
    const [position, setPosition] = useState(null);
    const bubble = useRef(null);
    const step = steps[index];
    const last = index === steps.length - 1;
    const closeRef = useRef(onClose);
    useEffect(() => {
        closeRef.current = onClose;
    });

    useEffect(() => {
        if (!steps.length) {
            closeRef.current();
        }
    }, [steps.length]);

    // Track the target while the page scrolls or resizes.
    useLayoutEffect(() => {
        if (!step) {
            return undefined;
        }
        const element = step.element?.isConnected ? step.element : findTarget(step.target);
        element?.scrollIntoView({ block: 'nearest' });
        const measure = () => {
            const box = element?.getBoundingClientRect();
            setRect(box && box.width > 0 ? box : null);
        };
        measure();
        window.addEventListener('resize', measure);
        window.addEventListener('scroll', measure, true);
        return () => {
            window.removeEventListener('resize', measure);
            window.removeEventListener('scroll', measure, true);
        };
    }, [step]);

    useLayoutEffect(() => {
        if (step) {
            setPosition(place(rect, bubble.current));
        }
    }, [rect, step]);

    useEffect(() => {
        bubble.current?.focus();
    }, [index]);

    useEffect(() => {
        const previous = document.activeElement;
        const onKey = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeRef.current();
            } else if (event.key === 'Tab' && bubble.current) {
                const items = [...bubble.current.querySelectorAll('button')];
                const first = items[0];
                const end = items[items.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    end.focus();
                } else if (!event.shiftKey && document.activeElement === end) {
                    event.preventDefault();
                    first.focus();
                } else if (!bubble.current.contains(document.activeElement)) {
                    event.preventDefault();
                    first.focus();
                }
            }
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('keydown', onKey);
            previous?.focus?.();
        };
    }, []);

    if (!step) {
        return null;
    }

    const [tour, id] = step.key.split('.');

    return createPortal(
        <div className={styles.layer}>
            {rect ? (
                <div
                    className={styles.spotlight}
                    style={{
                        top: rect.top - PAD,
                        left: rect.left - PAD,
                        width: rect.width + PAD * 2,
                        height: rect.height + PAD * 2,
                    }}
                    aria-hidden="true"
                />
            ) : (
                <div className={styles.dim} aria-hidden="true" />
            )}
            <div
                ref={bubble}
                className={styles.bubble}
                data-side={position?.side}
                role="dialog"
                aria-modal="true"
                aria-labelledby="tour-title"
                aria-describedby="tour-body"
                tabIndex={-1}
                style={
                    position
                        ? { top: position.top, left: position.left, width: position.width }
                        : { visibility: 'hidden' }
                }
            >
                <div className={styles.head}>
                    <span className={styles.count}>
                        {t('tour.count', { n: index + 1, total: steps.length })}
                    </span>
                    <button
                        type="button"
                        className={styles.close}
                        onClick={() => onClose()}
                        aria-label={t('common.close')}
                    >
                        <Icon name="x" size={18} />
                    </button>
                </div>
                <strong id="tour-title" className={styles.title}>
                    {t(`tour.${tour}.${id}.title`)}
                </strong>
                <p id="tour-body" className={styles.body}>
                    {t(`tour.${tour}.${id}.body`)}
                </p>
                <div className={styles.actions}>
                    <button
                        type="button"
                        className={styles.skip}
                        onClick={() => onClose({ skipAll: true })}
                    >
                        {t('tour.skipAll')}
                    </button>
                    {index > 0 && (
                        <Button size="small" onClick={() => setIndex(index - 1)}>
                            {t('common.back')}
                        </Button>
                    )}
                    <Button
                        size="small"
                        variant="primary"
                        onClick={() => (last ? onClose() : setIndex(index + 1))}
                    >
                        {last ? t('tour.done') : t('tour.next')}
                    </Button>
                </div>
            </div>
        </div>,
        document.body
    );
};
