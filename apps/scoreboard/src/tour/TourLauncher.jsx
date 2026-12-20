import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useActions } from '../actions/ActionsContext';
import { useToast } from '../components/ui';
import { useI18n } from '../i18n/I18nContext';
import { isDue, markRelease, markSeen, replayTips, skipAllTips, useTips } from './storage';
import { START_TOURS, TOURS } from './steps';
import { LATEST_VERSION, RELEASES, compareVersions } from './releases';
import { findTarget } from './target';
import { isPhone, isStandalone, promptInstall } from './install';
import { guideDestination } from './destinations';

// Tips and What's new only download when one is due.
const Tour = lazy(() => import('./Tour').then((module) => ({ default: module.Tour })));
const WhatsNew = lazy(() => import('./WhatsNew').then((module) => ({ default: module.WhatsNew })));

const TICK = 700;

const conditions = {
    phoneBrowser: () => isPhone() && !isStandalone(),
};

// What's new since the user's last visit, without what they can't use.
export const releaseItems = (since, { canEdit, isAdmin }) =>
    RELEASES.filter((release) => compareVersions(release.version, since) > 0)
        .flatMap((release) => release.items)
        .filter(
            (item) =>
                (!item.audience ||
                    item.audience === 'all' ||
                    (item.audience === 'member' && canEdit) ||
                    (item.audience === 'admin' && isAdmin)) &&
                (!item.phone || isPhone())
        );

// Decides what shows, in this order: a guide the user asked to replay, the first-run tour
// (main tabs), What's new (main tabs), a hint whose element just appeared, then hints
// without an element (main tabs). Waits while a sheet or dialog is open, and shows at
// most one tip per page visit unless it follows from what the user just did.
export const TourLauncher = ({ startPage, hintsOnly }) => {
    const { t } = useI18n();
    const { loading, isLoggedIn, canEdit, isAdmin, me } = useAuth();
    const { club, canRecord } = useActions();
    const navigate = useNavigate();
    const toast = useToast();
    const tips = useTips();
    const [running, setRunning] = useState(null);
    const { key: visit } = useLocation();
    const [closedOn, setClosedOn] = useState(null);
    // Whether the user was logged in when this page opened: no Account guide right after
    // logging in on the Account page.
    const arrival = useRef({ visit: null, isLoggedIn: false });
    useEffect(() => {
        if (!loading && arrival.current.visit !== visit) {
            arrival.current = { visit, isLoggedIn };
        }
    }, [visit, isLoggedIn, loading]);

    // First-time visitors see the latest release, not the entire release history.
    // Announcements are independent of optional guides and appear once per release.
    const since = tips.release ?? RELEASES.at(-2)?.version ?? null;

    const forAudience = (id) => {
        const { audience } = TOURS[id];
        return (
            audience === 'all' ||
            (audience === 'visitor' && !canEdit) ||
            (audience === 'loggedIn' && isLoggedIn) ||
            (audience === 'member' && canEdit) ||
            (audience === 'admin' && isAdmin)
        );
    };
    const allowed = (id) => !TOURS[id].when || conditions[TOURS[id].when]?.();
    const replays = Object.keys(tips.replay || {}).filter((id) => TOURS[id]);
    const due = Object.keys(TOURS).filter(
        (id) => !replays.includes(id) && forAudience(id) && allowed(id) && isDue(tips, id)
    );
    const news = releaseItems(since, { canEdit, isAdmin });
    // A first-run tour the user already took in an older form is announced by What's new
    // instead of running again.
    const updatedTour = (id) => Number(tips.seen?.[id]) > 0;
    // The member tour points at a leaderboard, so it waits for one.
    const start = due.filter(
        (id) =>
            START_TOURS.includes(id) &&
            (id !== 'member' || canRecord) &&
            !(news.length && updatedTour(id))
    );
    const hints = due.filter(
        (id) => !START_TOURS.includes(id) && (!hintsOnly || TOURS[id].kind === 'hint')
    );

    const candidates = [
        ...replays.map((id) => ({ ids: [id], replay: true })),
        ...(news.length ? [{ news: true }] : []),
        ...(startPage && start.length ? [{ ids: start }] : []),
        ...(start.length
            ? []
            : hints.filter((id) => TOURS[id].requires || startPage).map((id) => ({ ids: [id] }))),
    ];
    const key = JSON.stringify(candidates);
    const ready = !loading && Boolean(club.data) && candidates.length > 0 && !running;

    useEffect(() => {
        if (!ready) {
            return undefined;
        }
        const groups = JSON.parse(key);
        const timer = setInterval(() => {
            if (document.querySelector('[role="dialog"], [role="alertdialog"]')) {
                return;
            }
            const next = groups.find((group) => {
                if (group.news) {
                    return closedOn !== visit;
                }
                const tour = TOURS[group.ids[0]];
                if (tour.requires && !findTarget([tour.requires])) return false;
                if (!group.replay && closedOn === visit && !tour.followUp) {
                    return false;
                }
                if (
                    !group.replay &&
                    tour.audience === 'loggedIn' &&
                    !(arrival.current.visit === visit && arrival.current.isLoggedIn)
                ) {
                    return false;
                }
                return group.ids.length > 1 || !tour.requires || findTarget([tour.requires]);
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

    const finish = () => {
        setRunning(null);
        setClosedOn(visit);
    };

    if (running.news) {
        const items = news;
        const close = () => {
            markRelease(LATEST_VERSION);
            markSeen(...due.filter((id) => START_TOURS.includes(id) && updatedTour(id)));
            // Tips that aren't tied to a page were just announced; don't show them again.
            markSeen(
                ...items
                    .map((item) => item.guide)
                    .filter((guide) => guide && !TOURS[guide]?.requires)
            );
            finish();
        };
        return (
            <Suspense fallback={null}>
                <WhatsNew
                    items={items}
                    onClose={close}
                    onShow={(item) => {
                        close();
                        replayTips(item.guide);
                        if (!item.to) return;
                        const { to, note } = guideDestination(item.to, {
                            me,
                            leaderboards: club.data?.leaderboards,
                            upcoming: club.data?.upcoming,
                            tournaments: club.data?.tournaments,
                            lastFinishedId: club.data?.lastFinishedId,
                        });
                        if (to) navigate(to);
                        if (note) toast(t(note));
                    }}
                />
            </Suspense>
        );
    }

    const close = ({ skipAll } = {}) => {
        if (skipAll) {
            skipAllTips();
        }
        markSeen(...running.ids);
        finish();
    };

    return (
        <Suspense fallback={null}>
            <Tour
                ids={running.ids}
                onClose={close}
                onAction={async (action) => {
                    close();
                    if (action === 'install' && !(await promptInstall())) {
                        toast(t('tour.install.later'));
                    }
                }}
            />
        </Suspense>
    );
};
