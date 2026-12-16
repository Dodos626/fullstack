import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useActions } from '../actions/ActionsContext';
import { isDue, markSeen, skipAllTips, useTips } from './storage';
import { NEWS, START_TOURS, TOURS } from './steps';
import { findTarget } from './target';

// The tour itself only downloads when one is due.
const Tour = lazy(() => import('./Tour').then((module) => ({ default: module.Tour })));

const TICK = 700;

// Starts whichever tips are due: the first-run tour on the main tabs, otherwise a hint
// whose element just appeared, otherwise news. Waits while a sheet or dialog is open.
export const TourLauncher = ({ startPage, hintsOnly }) => {
    const { loading, canEdit, isAdmin } = useAuth();
    const { club, canRecord, openRecord } = useActions();
    const tips = useTips();
    const [running, setRunning] = useState(null);
    // At most one tip per page visit, so tips never chain one after another.
    const { key: visit } = useLocation();
    const [closedOn, setClosedOn] = useState(null);

    const forAudience = (id) => {
        const { audience } = TOURS[id];
        return (
            audience === 'all' ||
            (audience === 'visitor' && !canEdit) ||
            (audience === 'member' && canEdit) ||
            (audience === 'admin' && isAdmin)
        );
    };
    const due = Object.keys(TOURS).filter((id) => forAudience(id) && isDue(tips, id));
    // The member tour points at the record button, so it waits for a leaderboard.
    const start = due.filter((id) => START_TOURS.includes(id) && (id !== 'member' || canRecord));
    const others = due.filter(
        (id) => !START_TOURS.includes(id) && (!hintsOnly || TOURS[id].kind === 'hint')
    );
    const candidates = [
        ...(startPage && start.length ? [start] : []),
        ...others
            .filter((id) => !NEWS.includes(id) || !start.length)
            .sort((a, b) => NEWS.includes(a) - NEWS.includes(b))
            .map((id) => [id]),
    ];
    const key = candidates.map((ids) => ids.join('+')).join(',');
    const ready = !loading && Boolean(club.data) && Boolean(key) && !running;

    useEffect(() => {
        if (!ready) {
            return undefined;
        }
        // After a tip on this page, only a follow-up (e.g. the first saved game) may show.
        const groups = key
            .split(',')
            .map((group) => group.split('+'))
            .filter((ids) => closedOn !== visit || TOURS[ids[0]].followUp);
        const timer = setInterval(() => {
            if (document.querySelector('[role="dialog"], [role="alertdialog"]')) {
                return;
            }
            const next = groups.find((ids) => {
                const { requires } = TOURS[ids[0]];
                return ids.length > 1 || !requires || findTarget([requires]);
            });
            if (next) {
                clearInterval(timer);
                setRunning(next);
            }
        }, TICK);
        return () => clearInterval(timer);
    }, [ready, key, closedOn, visit]);

    if (!running) {
        return null;
    }

    const close = ({ skipAll } = {}) => {
        if (skipAll) {
            skipAllTips();
        }
        // Someone taking the first-run tour doesn't need the news from before it.
        const tookStart = running.some((id) => START_TOURS.includes(id));
        markSeen(...running, ...(tookStart ? NEWS : []));
        setRunning(null);
        setClosedOn(visit);
    };

    return (
        <Suspense fallback={null}>
            <Tour
                ids={running}
                onClose={close}
                onAction={(action) => {
                    close();
                    if (action === 'record' && canRecord) {
                        openRecord();
                    }
                }}
            />
        </Suspense>
    );
};
