import { Link } from 'react-router-dom';
import tstyles from '../Tournament.module.css';
import { Icon } from '../../components/Icon';
import { MatchLine } from '../../components/MatchLine';
import { useI18n } from '../../i18n/I18nContext';
import { reportOf, reporterName, seatOf } from '../../games/report';
import { firstNameOf } from '../../games/players';

// One paired table: players in seat order with the result once entered. In 1v1 the first
// player listed is the higher-ranked one, who chooses to play or draw; in pods Seat 1
// starts. Members tap a table to enter its result; players tap their own to report it.
export const PairingCard = ({ game, round, canEdit, playerId, live, tag, colors, onOpen }) => {
    const { t } = useI18n();
    const done = game.status === 'completed';
    const report = reportOf(game);
    const seated = Boolean(seatOf(game, playerId));
    const reportable = live && seated && !done;
    const flag = report ? (report.disputed ? 'disputed' : 'reported') : null;
    const ordered = done
        ? [...game.participants].sort((a, b) => (a.placement ?? 9) - (b.placement ?? 9))
        : game.participants;
    const content = (
        <>
            <span className={tstyles.tableNo}>
                <span className="small">{t('game.table')}</span>
                <strong>{game.tableNumber}</strong>
                {tag && <span className={tstyles.matchTag}>{tag}</span>}
            </span>
            <span
                className={tstyles.tablePlayers}
                data-tour={
                    colors && game.shape === '1v1' && (canEdit || reportable)
                        ? 'tournamentColors'
                        : undefined
                }
            >
                {game.shape === '1v1' ? (
                    <span className={tstyles.versus}>
                        {game.participants.map((entry, index) => (
                            <span
                                key={entry.playerId}
                                className={`${tstyles.side} ${entry.result === 'win' ? tstyles.won : ''} ${done && entry.result === 'loss' ? tstyles.lost : ''}`}
                            >
                                {index === 1 && (
                                    <span className="muted small">{t('game.vs')} </span>
                                )}
                                {entry.player?.displayName}
                                {done && Number.isFinite(entry.score) && (
                                    <strong className="tabular"> {entry.score}</strong>
                                )}
                            </span>
                        ))}
                        {done ? (
                            <MatchLine game={game} className={tstyles.tableNote} />
                        ) : report ? null : (
                            <span className={tstyles.tableNote}>
                                {t('structure.chooses', {
                                    name: firstNameOf(game.participants[0]?.player),
                                })}
                            </span>
                        )}
                    </span>
                ) : (
                    <ol className={tstyles.podList}>
                        {ordered.map((entry) => (
                            <li
                                key={entry.playerId}
                                className={entry.result === 'win' ? tstyles.won : ''}
                            >
                                <span
                                    className={tstyles.seat}
                                    title={
                                        done
                                            ? undefined
                                            : t('structure.seatN', { n: entry.meta?.seat })
                                    }
                                >
                                    {done ? entry.placement || '½' : entry.meta?.seat}
                                </span>
                                {entry.player?.displayName}
                                {!done && entry.meta?.seat === 1 && (
                                    <span className={tstyles.starts}>{t('structure.starts')}</span>
                                )}
                                {game.shape === 'teams' && entry.team ? (
                                    <span className="small muted">
                                        {' '}
                                        · {t('game.teamShort', { n: entry.team })}
                                    </span>
                                ) : null}
                                {done && Number.isFinite(entry.score) ? (
                                    <strong className="small tabular"> {entry.score}</strong>
                                ) : null}
                                {done && entry.points ? (
                                    <span className="small muted"> · {entry.points}</span>
                                ) : null}
                            </li>
                        ))}
                    </ol>
                )}
                {report && (
                    <span
                        className={`${tstyles.tableNote} ${report.disputed ? tstyles.disputeNote : tstyles.reportNote}`}
                    >
                        {report.disputed
                            ? t('report.disputedNote', { name: reporterName(game, report) })
                            : t('report.waitingNote', { name: reporterName(game, report) })}
                    </span>
                )}
            </span>
            <span className={tstyles.tableState}>
                {done ? (
                    <Icon name="check" size={20} />
                ) : flag && (canEdit || seated) ? (
                    <span className={flag === 'disputed' ? tstyles.disputed : tstyles.enter}>
                        {flag === 'disputed'
                            ? t('report.disputed')
                            : report.reportedBy === playerId && !canEdit
                              ? t('report.waiting')
                              : t('report.review')}
                    </span>
                ) : canEdit ? (
                    <span className={tstyles.enter}>{t('structure.enterResult')}</span>
                ) : reportable ? (
                    <span className={tstyles.enter}>{t('report.action')}</span>
                ) : (
                    <span className={tstyles.playing}>{t('tournament.awaiting')}</span>
                )}
            </span>
        </>
    );
    const classes = `${tstyles.table} ${done ? tstyles.tableDone : ''} ${flag === 'disputed' ? tstyles.tableDisputed : flag ? tstyles.tableReported : ''} ${seated && !done ? tstyles.tableMine : ''}`;

    return canEdit || reportable ? (
        <button
            type="button"
            id={`table-${game.id}`}
            className={classes}
            onClick={() => onOpen(game, round)}
            data-tour="tournamentTable"
        >
            {content}
        </button>
    ) : (
        <Link to={`/games/${game.id}`} id={`table-${game.id}`} className={classes}>
            {content}
        </Link>
    );
};
