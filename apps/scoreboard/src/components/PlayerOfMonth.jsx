import { Link } from 'react-router-dom';
import dstyles from './domain.module.css';
import { Avatar, Card } from './ui';
import { Icon } from './Icon';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';

// Standalone month name: with a year, Greek uses the nominative ("Δεκέμβριος"), not the
// genitive used inside dates ("Δεκεμβρίου").
const monthName = (month, language) => {
    const name = new Intl.DateTimeFormat(language === 'el' ? 'el-GR' : 'en-GB', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    })
        .formatToParts(new Date(`${month}-15T12:00:00Z`))
        .find((part) => part.type === 'month')?.value;
    return name ? name[0].toUpperCase() + name.slice(1) : month;
};

const Leaders = ({ rows, t }) => (
    <div className={dstyles.list}>
        {rows.map((row) => (
            <Link
                key={row.playerId}
                to={`/players/${row.player?.username}`}
                className={dstyles.listItem}
            >
                <strong className="tabular" style={{ width: 20, textAlign: 'center' }}>
                    {row.rank}
                </strong>
                <Avatar player={row.player} />
                <span className="grow ellipsis">
                    <strong>{row.player?.displayName}</strong>
                    <span className="small muted" style={{ display: 'block' }}>
                        {t('month.line', { events: row.events, wins: row.wins })}
                    </span>
                </span>
                <strong className="tabular">{t('month.points', { n: row.points })}</strong>
            </Link>
        ))}
    </div>
);

// Player of the month: last month's winner and the race this month (1 point per event and
// per match win, at least two events).
export const PlayerOfMonth = () => {
    const { t, language } = useI18n();
    const { data } = useApi('/scoreboard/club/player-of-month');
    if (!data || (!data.last.players.length && !data.current.players.length)) return null;
    const winners = data.last.players.filter((row) => row.rank === 1);

    return (
        <Card className="stack" data-tour="playerOfMonth">
            {winners.length > 0 && (
                <div className="stack" style={{ gap: 6 }}>
                    <span className="small muted">
                        <Icon name="crown" size={16} />{' '}
                        {t('month.winnerOf', { month: monthName(data.last.month, language) })}
                    </span>
                    <Leaders rows={winners} t={t} />
                </div>
            )}
            {data.current.players.length > 0 && (
                <div className="stack" style={{ gap: 6 }}>
                    <span className="small muted">
                        {t('month.soFar', { month: monthName(data.current.month, language) })}
                    </span>
                    <Leaders rows={data.current.players} t={t} />
                </div>
            )}
            <p className="small muted">{t('month.rules')}</p>
        </Card>
    );
};
