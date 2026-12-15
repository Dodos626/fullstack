import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import styles from './pages.module.css';
import { Badge, Loadable, Section } from '../components/ui';
import { Standings } from '../components/Standings';
import { GameCard } from '../components/GameCard';
import { RoundTimer } from '../components/RoundTimer';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from '../components/Icon';

const QrCode = ({ url }) => {
    const [src, setSrc] = useState(null);

    useEffect(() => {
        QRCode.toDataURL(url, { margin: 1, width: 264 })
            .then(setSrc)
            .catch(() => setSrc(null));
    }, [url]);

    return src ? <img src={src} alt="" width="132" height="132" /> : null;
};

// Full-screen view for a TV or phone at the venue. Polls every 10 seconds.
export const LiveTournament = () => {
    const { id } = useParams();
    const { t } = useI18n();
    const state = useApi(`/scoreboard/tournaments/${id}`, null, { interval: 10000 });
    const followUrl = `${window.location.origin}/tournaments/${id}`;

    return (
        <div className={styles.live}>
            <Loadable state={state}>
                {(data) => {
                    const { tournament, leaderboard } = data;
                    const round =
                        data.rounds.find((entry) => entry.round === tournament.currentRound) ||
                        data.rounds.at(-1);

                    return (
                        <div className="stack-lg">
                            <header className={styles.liveHeader}>
                                <div className="stack" style={{ gap: 4 }}>
                                    <Link to={`/tournaments/${id}`} className="small muted row">
                                        <Icon name="back" size={16} />
                                        {leaderboard.name}
                                    </Link>
                                    <h1>{tournament.name}</h1>
                                    <div className="row">
                                        <Badge live={tournament.status === 'live'}>
                                            {t(`tournament.status.${tournament.status}`)}
                                        </Badge>
                                        {tournament.currentRound > 0 && (
                                            <strong>
                                                {t('tournament.round', {
                                                    n: tournament.currentRound,
                                                })}
                                            </strong>
                                        )}
                                    </div>
                                </div>
                                <div className={styles.qr}>
                                    <QrCode url={followUrl} />
                                    <span>{t('tournament.liveHint')}</span>
                                </div>
                            </header>

                            {tournament.status === 'live' && (
                                <RoundTimer tournament={tournament} serverTime={data.serverTime} />
                            )}

                            <div className={styles.liveGrid}>
                                <Section
                                    title={
                                        round
                                            ? t('tournament.round', { n: round.round })
                                            : t('tournament.rounds')
                                    }
                                >
                                    {round ? (
                                        <div className={styles.tables}>
                                            {round.games.map((game) => (
                                                <GameCard
                                                    key={game.id}
                                                    game={{ ...game, leaderboard }}
                                                    to={`/games/${game.id}`}
                                                />
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="muted">{t('tournament.noTables')}</p>
                                    )}
                                </Section>
                                <Section title={t('tournament.standings')}>
                                    <Standings rows={data.standings} />
                                </Section>
                            </div>
                        </div>
                    );
                }}
            </Loadable>
        </div>
    );
};
