import { Button } from './ui';
import { Icon } from './Icon';
import { useI18n } from '../i18n/I18nContext';

// Previous / "page / total" / next row for paged lists.
export const Pager = ({ page, total, pageSize, onPage }) => {
    const { t } = useI18n();
    return (
        <div className="spread">
            <Button
                size="small"
                disabled={page === 1}
                onClick={() => onPage(page - 1)}
                aria-label={t('common.previous')}
            >
                <Icon name="back" />
            </Button>
            <span className="small muted tabular">
                {page} / {Math.max(1, Math.ceil(total / pageSize))}
            </span>
            <Button
                size="small"
                disabled={page * pageSize >= total}
                onClick={() => onPage(page + 1)}
                aria-label={t('common.next')}
            >
                <Icon name="next" />
            </Button>
        </div>
    );
};
