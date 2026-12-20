// Applies the saved theme before first paint (a blocking script, so no flash of the default).
try {
    var a = JSON.parse(localStorage.getItem('scoreboard.appearance') || '{}');
    var r = document.documentElement;
    if (['map', 'felt', 'parchment'].indexOf(a.theme) > -1) r.dataset.theme = a.theme;
    if (['map', 'hex', 'cards', 'plain'].indexOf(a.background) > -1) r.dataset.bg = a.background;
} catch {
    // Storage can be unavailable in private modes.
}
