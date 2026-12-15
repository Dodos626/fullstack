import { useEffect, useState } from 'react';
import styles from './MatrixBackground.module.css';

const COLUMN_COUNT = 40;

// Column timing, speed and blur live in MatrixBackground.module.css so the
// pre-rendered HTML has no inline style attributes.
export const MatrixBackground = () => {
    const [isPageVisible, setIsPageVisible] = useState(() =>
        typeof document === 'undefined' ? true : !document.hidden
    );

    useEffect(() => {
        const handleVisibilityChange = () => setIsPageVisible(!document.hidden);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, []);

    return (
        <div
            className={`${styles.matrixContainer} ${isPageVisible ? '' : styles.matrixPaused}`}
            aria-hidden="true"
        >
            <div className={styles.matrixPattern}>
                {Array.from({ length: COLUMN_COUNT }, (_, index) => (
                    <span key={index} className={styles.matrixColumn} />
                ))}
            </div>
        </div>
    );
};
