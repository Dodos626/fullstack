import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import styles from '../LiveTournament.module.css';

const PAGE_MS = 10000;
const IDLE_MS = 3000;

// One shared clock for the TV's rotating pages.
export const useTick = (enabled) => {
    const [tick, setTick] = useState(0);

    useEffect(() => {
        if (!enabled) {
            return undefined;
        }
        const timer = setInterval(() => setTick((value) => value + 1), PAGE_MS);
        return () => clearInterval(timer);
    }, [enabled]);

    return tick;
};

// How many grid items fit in the box: rows that fit its height times the grid's columns.
// Measured from the rendered items, so 0 (show everything) until the first layout.
export const useFit = (enabled, signature) => {
    const ref = useRef(null);
    const [fit, setFit] = useState({ rows: 0, columns: 1 });

    useLayoutEffect(() => {
        const box = ref.current;
        if (!enabled || !box) {
            return undefined;
        }
        const measure = () => {
            const grid = box.firstElementChild;
            const items = grid ? [...grid.children] : [];
            if (!items.length) {
                return;
            }
            const style = getComputedStyle(grid);
            const columns = style.gridTemplateColumns.split(' ').filter(Boolean).length || 1;
            const gap = parseFloat(style.rowGap) || 0;
            const height = Math.max(...items.map((item) => item.offsetHeight));
            const rows = Math.max(1, Math.floor((box.clientHeight + gap) / (height + gap)));
            setFit((old) =>
                old.rows === rows && old.columns === columns ? old : { rows, columns }
            );
        };
        // Card heights settle once web fonts load, so watch the grid as well as the box.
        const observer = new ResizeObserver(measure);
        observer.observe(box);
        if (box.firstElementChild) {
            observer.observe(box.firstElementChild);
        }
        document.fonts?.ready.then(measure);
        return () => observer.disconnect();
    }, [enabled, signature]);

    return [ref, enabled ? fit : { rows: 0, columns: 1 }];
};

// Shrinks its content (never enlarges it) so it fits the box, e.g. a wide top-cut bracket.
// With `fillWidth` the content keeps the box's full width and only its height is fitted.
export const ScaleToFit = ({ fillWidth, children }) => {
    const boxRef = useRef(null);
    const innerRef = useRef(null);
    const [scale, setScale] = useState(1);

    useLayoutEffect(() => {
        const box = boxRef.current;
        const inner = innerRef.current;
        if (!box || !inner) {
            return undefined;
        }
        const measure = () => {
            const next = Math.min(
                1,
                fillWidth ? 1 : box.clientWidth / inner.scrollWidth,
                box.clientHeight / inner.scrollHeight
            );
            setScale((old) => (Math.abs(old - next) < 0.01 ? old : next));
        };
        const observer = new ResizeObserver(measure);
        observer.observe(box);
        observer.observe(inner);
        document.fonts?.ready.then(measure);
        return () => observer.disconnect();
    }, [fillWidth]);

    return (
        <div ref={boxRef} className={styles.fill}>
            <div
                ref={innerRef}
                className={styles.scaled}
                style={{
                    transform: `scale(${scale})`,
                    width: fillWidth ? `${100 / scale}%` : undefined,
                }}
            >
                {children}
            </div>
        </div>
    );
};

// Hides the cursor after a few seconds without mouse movement.
export const useIdle = (enabled) => {
    const [idle, setIdle] = useState(false);

    useEffect(() => {
        if (!enabled) {
            return undefined;
        }
        let timer = setTimeout(() => setIdle(true), IDLE_MS);
        const wake = () => {
            setIdle(false);
            clearTimeout(timer);
            timer = setTimeout(() => setIdle(true), IDLE_MS);
        };
        window.addEventListener('mousemove', wake);
        window.addEventListener('pointerdown', wake);
        window.addEventListener('keydown', wake);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('mousemove', wake);
            window.removeEventListener('pointerdown', wake);
            window.removeEventListener('keydown', wake);
        };
    }, [enabled]);

    return enabled && idle;
};
