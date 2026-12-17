import { Sheet } from '../components/Sheet';
import { Button } from '../components/ui';
import { Icon } from '../components/Icon';
import { useI18n } from '../i18n/I18nContext';
import { LATEST_VERSION } from './releases';
import styles from './Tour.module.css';

// One pop-up per release with every change since the user's last visit; "Show me" opens
// the matching guide.
export const WhatsNew = ({ items, onClose, onShow }) => {
    const { t } = useI18n();

    return (
        <Sheet
            open
            title={`${t('whatsNew.title')} · v${LATEST_VERSION}`}
            onClose={onClose}
            footer={
                <Button variant="primary" onClick={onClose}>
                    {t('tour.done')}
                </Button>
            }
        >
            <div className="stack">
                <p className="small muted">{t('whatsNew.intro')}</p>
                <ul className={styles.news}>
                    {items.map((item) => (
                        <li key={item.id} className={styles.newsItem}>
                            <span className={styles.newsIcon} aria-hidden="true">
                                <Icon name={item.icon} size={20} />
                            </span>
                            <span className="grow">
                                <strong className={styles.newsTitle}>
                                    {t(`whatsNew.items.${item.id}.title`)}
                                </strong>
                                <span className="small muted">
                                    {t(`whatsNew.items.${item.id}.body`)}
                                </span>
                            </span>
                            {item.guide && (
                                <Button size="small" onClick={() => onShow(item)}>
                                    {t('whatsNew.show')}
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            </div>
        </Sheet>
    );
};
