import tstyles from '../Tournament.module.css';
import { Button } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../i18n/I18nContext';
import { useCountdown } from '../../hooks/useCountdown';
import { reportOf, reportStateFor, reporterName, seatOf } from '../../games/report';
import { firstNameOf } from '../../games/players';

// The viewer's own table in a live round, pinned above the rounds: where to sit, who
// they play, and the report / confirm action. Once the round timer runs out it reminds
// them to report.
export const YourTable = ({ game, tournament, serverTime, playerId, onOpen, onLifeCounter }) => {
    const { t } = useI18n();
    const countdown = useCountdown(tournament.roundEndsAt, serverTime);
    const me = seatOf(game, playerId);
    const others = game.participants.filter((entry) => entry.playerId !== playerId);
    const state = reportStateFor(game, playerId);
    const report = reportOf(game);
    const late = countdown?.expired && state !== 'waiting';
    const names = others.map((entry) => entry.player?.displayName).join(', ');

    return (
        <div className="stack">
            {late && (
                <div className={tstyles.timeUpBanner} role="alert">
                    <Icon name="timer" size={20} />
                    <span>
                        <strong>{t('report.timeUp')}</strong>
                        <span className="small">{t('report.timeUpHint')}</span>
                    </span>
                </div>
            )}
            <section className={tstyles.yourTable} aria-label={t('report.yourTable')}>
                <span className={tstyles.tableNo}>
                    <span className="small">{t('game.table')}</span>
                    <strong>{game.tableNumber}</strong>
                </span>
                <span className={tstyles.yourTableBody}>
                    <span className={tstyles.yourTableLabel}>{t('report.yourTable')}</span>
                    <strong className="ellipsis">
                        {game.shape === '1v1' ? t('report.versus', { names }) : names}
                    </strong>
                    <span className="small muted">
                        {game.shape === '1v1'
                            ? game.participants[0]?.playerId === playerId
                                ? t('report.youChoose')
                                : t('structure.chooses', {
                                      name: firstNameOf(game.participants[0]?.player),
                                  })
                            : me?.meta?.seat
                              ? `${t('structure.seatN', { n: me.meta.seat })}${me.meta.seat === 1 ? ` · ${t('structure.starts')}` : ''}`
                              : ''}
                    </span>
                    {report && (
                        <span
                            className={`small ${report.disputed ? tstyles.disputeNote : tstyles.reportNote}`}
                        >
                            {state === 'disputed'
                                ? t('report.disputedNote', { name: reporterName(game, report) })
                                : state === 'waiting'
                                  ? t('report.waitingYou')
                                  : t('report.toConfirm', { name: reporterName(game, report) })}
                        </span>
                    )}
                </span>
                <Button
                    variant={state === 'open' || state === 'confirm' ? 'primary' : undefined}
                    className={tstyles.yourTableAction}
                    onClick={() => onOpen(game)}
                >
                    <Icon name={state === 'confirm' ? 'check' : 'edit'} size={18} />
                    {state === 'confirm'
                        ? t('report.confirm')
                        : state === 'open'
                          ? t('report.action')
                          : t('report.view')}
                </Button>
            </section>
            {onLifeCounter && state === 'open' && (
                <Button block onClick={onLifeCounter} data-tour="tableLifeCounter">
                    <Icon name="heart" />
                    {t('life.openCounter')}
                </Button>
            )}
        </div>
    );
};
