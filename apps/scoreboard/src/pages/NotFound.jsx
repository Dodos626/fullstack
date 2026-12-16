import { ButtonLink, Empty } from '../components/ui';
import { useI18n } from '../i18n/I18nContext';
import { useTitle } from '../hooks/useTitle';

export const NotFound = () => {
    const { t } = useI18n();
    useTitle(t('common.notFound'));

    return (
        <div className="stack-lg">
            <Empty>{t('common.notFound')}</Empty>
            <ButtonLink to="/" variant="primary">
                {t('nav.club')}
            </ButtonLink>
        </div>
    );
};
