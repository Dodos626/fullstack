import { Link } from 'react-router-dom';
import dstyles from './domain.module.css';
import { Avatar, Button, Card } from './ui';
import { Icon } from './Icon';
import { useI18n } from '../i18n/I18nContext';
import { withPrizes } from '../share/prizes';

// Rows shown on the final results: the top three, plus every place that has a prize.
export const finalRows = (standings, prizes) =>
    withPrizes(standings, prizes).filter((row) => row.rank <= 3 || row.prize);

// The finished tournament's podium and prizes, with share and (for organisers) edit.
export const FinalResults = ({ data, canEdit, onShare, onEditPrizes }) => {
    const { t } = useI18n();
    const rows = finalRows(data.standings, data.tournament.prizes);
    if (!rows.length) return null;

    return (
        <Card className="stack" data-tour="finalResults">
            <div className="spread">
                <strong>
                    <Icon name="trophy" size={18} /> {t('prizes.finalResults')}
                </strong>
                {canEdit && (
                    <Button size="small" variant="ghost" onClick={onEditPrizes}>
                        <Icon name="award" size={16} />
                        {data.tournament.prizes.length ? t('prizes.edit') : t('prizes.addPrizes')}
                    </Button>
                )}
            </div>
            <div className={dstyles.list}>
                {rows.map((row) => (
                    <Link
                        key={row.playerId}
                        to={`/players/${row.player?.username}`}
                        className={dstyles.listItem}
                    >
                        <strong
                            className="tabular"
                            style={{
                                width: 28,
                                textAlign: 'center',
                                color: row.rank === 1 ? 'var(--accent)' : undefined,
                            }}
                        >
                            {row.place || row.rank}
                        </strong>
                        <Avatar player={row.player} />
                        <span className="grow ellipsis">
                            <strong>{row.player?.displayName}</strong>
                            {row.prize && (
                                <span className="small muted" style={{ display: 'block' }}>
                                    {row.prize}
                                </span>
                            )}
                        </span>
                    </Link>
                ))}
            </div>
            <Button onClick={onShare} block>
                <Icon name="share" size={18} />
                {t('share.results')}
            </Button>
        </Card>
    );
};
