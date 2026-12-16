// "What's new": returning users see one pop-up listing every change since their last
// visit; new users never see older releases. To announce a release, add an entry at the
// end with the next version number, and its texts under `whatsNew.items.<id>` in
// i18n/messages.js (en and el).
//
// item: { id, icon, audience?: 'all' | 'member' | 'admin', guide?: tour id from steps.js,
//         to?: path to open for "Show me", phone?: only on phones }
// "Show me" replays the guide (and opens `to` first); items without a guide just inform.
export const RELEASES = [
    // 1: first-use tips (baseline for everyone who already had them).
    { version: 1, items: [] },
    {
        version: 2,
        items: [
            { id: 'whatsNew', icon: 'sparkles' },
            { id: 'accountGuide', icon: 'palette', guide: 'account', to: '/account' },
            { id: 'pageGuides', icon: 'compass' },
            { id: 'install', icon: 'upload', guide: 'install', to: '/', phone: true },
            {
                id: 'manageGuide',
                icon: 'sliders',
                audience: 'admin',
                guide: 'manage',
                to: '/manage',
            },
        ],
    },
];

export const LATEST_RELEASE = RELEASES[RELEASES.length - 1].version;
