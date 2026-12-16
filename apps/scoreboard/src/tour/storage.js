import { useSyncExternalStore } from 'react';

// Which tips this device has already seen: { seen: { visitor: true, ... }, skipped: true }.
// Closing a tip marks it seen; "Skip all tips" turns every tip off, including future ones.
const KEY = 'scoreboardTips';
const listeners = new Set();
let cache;

const read = () => {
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

export const markSeen = (...ids) => {
    const current = read();
    write({
        ...current,
        seen: { ...current.seen, ...Object.fromEntries(ids.map((id) => [id, true])) },
    });
};

export const skipAllTips = () => write({ ...read(), skipped: true });

export const resetTips = () => write({});

export const isDue = (tips, id) => !tips.skipped && !tips.seen?.[id];

export const useTips = () => useSyncExternalStore(subscribe, read);
