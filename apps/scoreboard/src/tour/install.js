// "Add to home screen": Android/Chrome offer a prompt we can trigger from a button;
// iPhones need Share → Add to Home Screen, so the tip explains that instead.
let deferred = null;

if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        deferred = event;
    });
    window.addEventListener('appinstalled', () => {
        deferred = null;
    });
}

export const canPrompt = () => Boolean(deferred);

export const promptInstall = async () => {
    const event = deferred;
    deferred = null;
    if (!event) {
        return false;
    }
    event.prompt();
    const choice = await event.userChoice.catch(() => null);
    return choice?.outcome === 'accepted';
};

export const isStandalone = () =>
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

export const isIos = () =>
    /iphone|ipad|ipod/i.test(window.navigator.userAgent) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);

export const isPhone = () =>
    Boolean(window.matchMedia?.('(pointer: coarse)').matches) && window.innerWidth < 1024;
