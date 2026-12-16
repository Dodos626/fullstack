import { lazy, Suspense, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useActions } from '../actions/ActionsContext';
import { isDue, markSeen, skipAllTips, useTips } from './storage';

// The tour itself only downloads when one is due.
const Tour = lazy(() => import('./Tour').then((module) => ({ default: module.Tour })));

const START_DELAY = 700;

// Starts the tours for the user's role that this device hasn't seen yet, once the
// page has settled on a main tab and no sheet or dialog is open.
export const TourLauncher = ({ enabled }) => {
    const { loading, canEdit, isAdmin } = useAuth();
    const { club, canRecord } = useActions();
    const tips = useTips();
    const [running, setRunning] = useState(null);

    // The member tour points at the record button, so it waits for a leaderboard.
    const wanted = !canEdit
        ? ['visitor']
        : [...(canRecord ? ['member'] : []), ...(isAdmin ? ['admin'] : [])];
    const due = wanted.filter((id) => isDue(tips, id)).join(',');
    const ready = enabled && !loading && Boolean(club.data) && Boolean(due) && !running;

    useEffect(() => {
        if (!ready) {
            return undefined;
        }
        const timer = setInterval(() => {
            if (!document.querySelector('[role="dialog"], [role="alertdialog"]')) {
                clearInterval(timer);
                setRunning(due.split(','));
            }
        }, START_DELAY);
        return () => clearInterval(timer);
    }, [ready, due]);

    if (!running) {
        return null;
    }

    return (
        <Suspense fallback={null}>
            <Tour
                ids={running}
                onClose={({ skipAll } = {}) => {
                    if (skipAll) {
                        skipAllTips();
                    }
                    markSeen(...running);
                    setRunning(null);
                }}
            />
        </Suspense>
    );
};
