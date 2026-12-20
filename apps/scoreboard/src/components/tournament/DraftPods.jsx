import { useI18n } from '../../i18n/I18nContext';

// Draft seating: each pod with its draft seats (seat 1 passes to seat 2 in pack 1).
// `classes`: { root, pods, pod, seat, name, hint } from the page's styles; without a
// root the pods and the hint render side by side in the parent.
export const DraftPods = ({ pods, name, classes }) => {
    const { t } = useI18n();
    const content = (
        <>
            <div className={classes.pods}>
                {pods.map((pod, index) => (
                    <div key={index} className={classes.pod}>
                        <strong>{t('structure.draftPod', { n: index + 1 })}</strong>
                        <ol>
                            {pod.map((id, seat) => (
                                <li key={id}>
                                    <span className={classes.seat}>{seat + 1}</span>
                                    <span className={classes.name}>{name(id)}</span>
                                </li>
                            ))}
                        </ol>
                    </div>
                ))}
            </div>
            <p className={classes.hint}>{t('structure.draftSeatingHint')}</p>
        </>
    );
    return classes.root ? <div className={classes.root}>{content}</div> : content;
};
