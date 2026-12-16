import { useId } from 'react';
import { Sheet } from '../components/Sheet';
import { Button, ErrorBox } from '../components/ui';
import { useI18n } from '../i18n/I18nContext';

// A Sheet holding one form, with Cancel / Save in the footer and the error on top.
// `beforeError` renders above the error box; `extraFooter` goes before Cancel.
export const FormSheet = ({
    open,
    title,
    onClose,
    onSubmit,
    busy,
    error,
    saveLabel,
    beforeError,
    extraFooter,
    children,
}) => {
    const { t } = useI18n();
    const id = useId();
    return (
        <Sheet
            open={open}
            title={title}
            onClose={onClose}
            footer={
                <>
                    {extraFooter}
                    <Button onClick={onClose}>{t('common.cancel')}</Button>
                    <Button variant="primary" type="submit" form={id} disabled={busy}>
                        {busy ? t('common.saving') : saveLabel || t('common.save')}
                    </Button>
                </>
            }
        >
            <form
                id={id}
                className="stack"
                onSubmit={(event) => {
                    event.preventDefault();
                    onSubmit();
                }}
            >
                {beforeError}
                <ErrorBox error={error} />
                {children}
            </form>
        </Sheet>
    );
};
