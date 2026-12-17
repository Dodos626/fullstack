import { useSyncExternalStore } from 'react';
import { versionOf } from './steps';

// Which tips this device has seen:
// { seen: { visitor: 1, ... }, skipped: true, replay: { member: true }, release: '0.0.1' }.
// `release` is the last version whose "What's new" the user saw (see releases.js).
// Closing a tip stores the version seen; "Skip all tips" turns every tip off, including
// future ones; a replay (from Account → Guides) shows one guide again even after skipping.
const KEY = 'scoreboardTips';
const listeners = new Set();
let cache;

export const readTips = () => {
    if (cache === undefined) {
        try {
            cache = JSON.parse(window.localStorage.getItem(KEY) || '{}') || {};
        } catch {
            cache = {};
        }
    }
    return cache;
};

const write = (next) => {
    cache = next;
    try {
        window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
        // Storage can be unavailable in private modes; the choice then lasts for this visit.
    }
    listeners.forEach((listener) => listener());
};

const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

const without = (object = {}, ids) =>
    Object.fromEntries(Object.entries(object).filter(([key]) => !ids.includes(key)));

export const markSeen = (...ids) => {
    const current = readTips();
    write({
        ...current,
        seen: { ...current.seen, ...Object.fromEntries(ids.map((id) => [id, versionOf(id)])) },
        replay: without(current.replay, ids),
    });
};

export const replayTips = (...ids) => {
    const current = readTips();
    write({
        ...current,
        replay: { ...current.replay, ...Object.fromEntries(ids.map((id) => [id, true])) },
    });
};

export const markRelease = (release) => write({ ...readTips(), release });

export const skipAllTips = () => write({ ...readTips(), skipped: true, replay: {} });

export const resetTips = () => write({});

// Older saves stored `true`, which counts as version 1.
export const isDue = (tips, id) =>
    Boolean(tips.replay?.[id]) || (!tips.skipped && (Number(tips.seen?.[id]) || 0) < versionOf(id));

export const useTips = () => useSyncExternalStore(subscribe, readTips);
