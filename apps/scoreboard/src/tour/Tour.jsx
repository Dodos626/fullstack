import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './Tour.module.css';
import { useI18n } from '../i18n/I18nContext';
import { Button } from '../components/ui';
import { Icon } from '../components/Icon';
import { TOURS } from './steps';
import { findTarget } from './target';
import { canPrompt, isIos } from './install';

const GAP = 14;
const PAD = 6;
const MARGIN = 12;
const BUBBLE_WIDTH = 320;
const ARROW_INSET = 18;
const SWIPE = 50;

const visible = (element) => {
    const box = element?.isConnected ? element.getBoundingClientRect() : null;
    return box && box.width > 0 ? box : null;
};

// The steps that can be shown right now. When two steps point at the same element
// (on phones the admin's Manage tab is also where things are added), the later one wins.
const resolveSteps = (ids) => {
    const steps = ids.flatMap((tour) =>
        TOURS[tour].steps.map((step) => ({
            ...step,
            tour,
            element: step.target ? findTarget(step.target) : null,
        }))
    );
    return steps.filter(
        (step, index) =>
            (!step.target || step.element) &&
            !steps.slice(index + 1).some((later) => later.element && later.element === step.element)
    );
};

const clamp = (value, min, max) => Math.min(Math.max(min, value), max);

// Bubble beside a sidebar entry, otherwise above or below the target; centred without one.
// The arrow offset points at the middle of the target.
const place = (rect, bubble) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(BUBBLE_WIDTH, vw - MARGIN * 2);
    const height = bubble?.offsetHeight || 180;
    if (!rect) {
        return { width, left: (vw - width) / 2, top: Math.max(MARGIN, (vh - height) / 2) };
    }
    const middleX = rect.left + rect.width / 2;
    const middleY = rect.top + rect.height / 2;
    if (vw >= 1024 && rect.left < vw / 3 && rect.right + GAP + width + MARGIN <= vw) {
        const top = clamp(middleY - height / 2, MARGIN, vh - height - MARGIN);
        return {
            width,
            top,
            left: rect.right + PAD + GAP,
            side: 'right',
            arrow: clamp(middleY - top, ARROW_INSET, height - ARROW_INSET),
        };
    }
    const left = clamp(middleX - width / 2, MARGIN, vw - width - MARGIN);
    const below = middleY < vh / 2;
    return {
        width,
        left,
        top: clamp(
            below ? rect.bottom + PAD + GAP : rect.top - PAD - GAP - height,
            MARGIN,
            vh - height - MARGIN
        ),
        side: below ? 'below' : 'above',
        arrow: clamp(middleX - left, ARROW_INSET, width - ARROW_INSET),
    };
};

export const Tour = ({ ids, onClose, onAction }) => {
    const { t } = useI18n();
    const [steps] = useState(() => resolveSteps(ids));
    const [index, setIndex] = useState(0);
    const [rect, setRect] = useState(null);
    const [position, setPosition] = useState(null);
    const bubble = useRef(null);
    const touch = useRef(null);
    const step = steps[index];
    const last = index === steps.length - 1;
    // The install step explains the iPhone way, or the browser menu, when the browser
    // can't show its own install prompt.
    const variant = step?.action === 'install' && !canPrompt() ? (isIos() ? 'Ios' : 'Menu') : '';
    const action = !variant && step?.action;
    const closeRef = useRef(onClose);
    useEffect(() => {
        closeRef.current = onClose;
    });

    useEffect(() => {
        if (!steps.length) {
            closeRef.current();
        }
    }, [steps.length]);

    // Track the target while the page scrolls or resizes; a hint on something that goes
    // away by itself (the "Game saved" toast) closes with it.
    useLayoutEffect(() => {
        if (!step) {
            return undefined;
        }
        const element = step.element?.isConnected ? step.element : findTarget(step.target);
        element?.scrollIntoView({ block: 'nearest' });
        const measure = () => {
            const box = visible(element);
            if (!box && step.target && TOURS[step.tour].closeWhenGone) {
                closeRef.current();
                return;
            }
            setRect(box);
        };
        measure();
        const timer = setInterval(measure, 500);
        window.addEventListener('resize', measure);
        window.addEventListener('scroll', measure, true);
        return () => {
            clearInterval(timer);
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

    const next = () => (last ? onClose() : setIndex(index + 1));
    const back = () => index > 0 && setIndex(index - 1);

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
                        ? {
                              top: position.top,
                              left: position.left,
                              width: position.width,
                              '--arrow': `${position.arrow ?? 0}px`,
                          }
                        : { visibility: 'hidden' }
                }
                onTouchStart={(event) => {
                    touch.current = event.touches[0].clientX;
                }}
                onTouchEnd={(event) => {
                    const dx = event.changedTouches[0].clientX - (touch.current ?? 0);
                    touch.current = null;
                    if (dx <= -SWIPE) {
                        next();
                    } else if (dx >= SWIPE) {
                        back();
                    }
                }}
            >
                <div className={styles.head}>
                    {steps.length > 1 ? (
                        <span className={styles.dots}>
                            <span className="visually-hidden">
                                {t('tour.count', { n: index + 1, total: steps.length })}
                            </span>
                            {steps.map((entry, dot) => (
                                <span
                                    key={`${entry.tour}.${entry.id}`}
                                    className={styles.dot}
                                    data-active={dot === index || undefined}
                                    aria-hidden="true"
                                />
                            ))}
                        </span>
                    ) : (
                        <span className={styles.label}>{t('tour.tip')}</span>
                    )}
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
                    {t(`tour.${step.tour}.${step.id}.title`)}
                </strong>
                <p id="tour-body" className={styles.body}>
                    {t(`tour.${step.tour}.${step.id}.body${variant}`)}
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
                        <Button size="small" onClick={back}>
                            {t('common.back')}
                        </Button>
                    )}
                    {action ? (
                        <>
                            <Button size="small" onClick={next}>
                                {t('tour.done')}
                            </Button>
                            <Button size="small" variant="primary" onClick={() => onAction(action)}>
                                <Icon name={action === 'install' ? 'upload' : 'plus'} size={16} />
                                {t(`tour.action.${action}`)}
                            </Button>
                        </>
                    ) : (
                        <Button size="small" variant="primary" onClick={next}>
                            {last ? t('tour.done') : t('tour.next')}
                        </Button>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};
