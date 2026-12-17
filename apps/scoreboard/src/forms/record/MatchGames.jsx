import styles from '../RecordGameSheet.module.css';
import { Avatar, Button, Chip } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../i18n/I18nContext';
import { matchScore } from './state';

// Best-of match entry: who won each game, in order. Both players keep their deck for the
// whole match, so decks are entered once (details step). The match ends as soon as one
// player has the wins needed; drawn games (MTR) don't count towards them.
export const MatchGames = ({ state, update, bestOf, detailFor }) => {
    const { t } = useI18n();
    const [a, b] = state.players;
    const games = state.games || [];
    const { wins, finished } = matchScore(games, bestOf);
    const set = (next) => update({ games: next });
    const name = (player) => player.firstName || player.displayName;

    return (
        <div className="stack">
            <div className={styles.matchHead}>
                {[a, b].map((player, index) => (
                    <span key={player.id}>
                        <Avatar player={player} size="large" />
                        <strong>{player.displayName}</strong>
                        {detailFor(player) && (
                            <span className="small muted ellipsis">{detailFor(player)}</span>
                        )}
                        <span className={styles.matchWins}>{wins[index]}</span>
                    </span>
                ))}
            </div>
            <span className="small muted" style={{ textAlign: 'center' }}>
                {t('match.bestOf', { n: bestOf })} · {t('match.hint')}
            </span>
            <ol className={styles.matchGames}>
                {games.map((winner, index) => (
                    <li key={index} className={styles.matchGame}>
                        <span className={styles.matchGameNo}>
                            {t('match.game', { n: index + 1 })}
                        </span>
                        <strong className="grow">
                            {winner === 'draw'
                                ? t('game.draw')
                                : t('structure.wins', { name: name(winner === 'a' ? a : b) })}
                        </strong>
                        {index === games.length - 1 && (
                            <button
                                type="button"
                                className={styles.matchUndo}
                                onClick={() => set(games.slice(0, -1))}
                                aria-label={t('match.removeGame', { n: index + 1 })}
                            >
                                <Icon name="undo" size={18} />
                            </button>
                        )}
                    </li>
                ))}
            </ol>
            {!finished && (
                <div className="stack" style={{ gap: 8 }}>
                    <span className="small" style={{ fontWeight: 700 }}>
                        {t('match.whoWon', { n: games.length + 1 })}
                    </span>
                    <div className={styles.matchPick}>
                        <Button onClick={() => set([...games, 'a'])}>
                            <Icon name="crown" size={16} />
                            {t('report.seatWins', { seat: 1, name: name(a) })}
                        </Button>
                        <Button onClick={() => set([...games, 'b'])}>
                            <Icon name="crown" size={16} />
                            {t('report.seatWins', { seat: 2, name: name(b) })}
                        </Button>
                    </div>
                    <div className="row-wrap" style={{ justifyContent: 'center' }}>
                        <Chip onClick={() => set([...games, 'draw'])}>{t('match.drawnGame')}</Chip>
                        {games.length > 0 && (
                            // Time ran out or the players agreed: the match ends as it stands.
                            <Chip
                                active={state.matchEnded}
                                aria-pressed={Boolean(state.matchEnded)}
                                onClick={() => update({ matchEnded: !state.matchEnded })}
                            >
                                {t('match.endHere')}
                            </Chip>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
