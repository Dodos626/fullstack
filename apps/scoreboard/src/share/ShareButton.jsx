import { useState } from 'react';
import { Button, useToast } from '../components/ui';
import { Icon } from '../components/Icon';
import { useI18n } from '../i18n/I18nContext';
import { shareOrDownload, slugify } from './share';

// Renders an image with `render()` (resolves to a canvas) and shares or downloads it.
export const ShareButton = ({ render, fileName, text, label, ...props }) => {
    const { t } = useI18n();
    const toast = useToast();
    const [busy, setBusy] = useState(false);

    const share = async () => {
        setBusy(true);
        try {
            const canvas = await render();
            const result = await shareOrDownload(canvas, `${slugify(fileName)}.png`, text);
            if (result === 'downloaded') {
                toast(t('share.saved'));
            }
        } catch {
            toast.error(t('share.failed'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Button onClick={share} disabled={busy} aria-busy={busy} {...props}>
            <Icon name="share" />
            {busy ? t('share.preparing') : label || t('share.share')}
        </Button>
    );
};
