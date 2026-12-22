import { Button, Empty, Section } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { GameCard } from '../../components/GameCard';
import { useI18n } from '../../i18n/I18nContext';
import { matchTag, roundMatches, roundTitle } from '../../games/tournament';
import { reportOf } from '../../games/report';
import { PairingCard } from './PairingCard';
import { RemindButton } from './RemindButton';
import { YourTable } from './YourTable';

// Lines under a round's tables: byes, late-entry losses and players sitting out.
const NOTES = [
    ['byes', 'structure.byeFor'],
    ['losses', 'late.lossFor'],
    ['rest', 'elim.sitsOut'],
];

export const RoundsTab = ({
    data,
    view: { auto, canEdit, live, playerId, myTable, currentRound, unseated },
    onOpenTable,
    onAddTable,
    onLifeCounter,
}) => {
    const { t } = useI18n();
    const { tournament, leaderboard } = data;
    const namesOf = (ids) =>
        (ids || [])
            .map((id) => data.entrants.find((entry) => entry.id === id)?.displayName)
            .filter(Boolean);

    return (
        <div className="stack-lg">
            {myTable && (
                <YourTable
                    game={myTable}
                    tournament={tournament}
                    serverTime={data.serverTime}
                    playerId={playerId}
                    onOpen={onOpenTable}
                    onLifeCounter={onLifeCounter}
                />
            )}
            {canEdit && tournament.status !== 'finished' && !auto && (
                <Button variant="primary" block onClick={onAddTable} data-tour="tournamentAction">
                    <Icon name="plus" />
                    {t('tournament.addTable')} ·{' '}
                    {t('tournament.round', { n: Math.max(1, tournament.currentRound) })}
                </Button>
            )}
            {data.rounds.length === 0 && <Empty icon="swords">{t('tournament.noTables')}</Empty>}
            {[...data.rounds].reverse().map((round) => {
                const done = round.games.filter((game) => game.status === 'completed').length;
                const tags = roundMatches(round, data);
                const remind =
                    canEdit &&
                    live &&
                    round.round === tournament.currentRound &&
                    round.games.some((game) => game.status !== 'completed' && !reportOf(game));
                return (
                    <Section
                        key={round.round}
                        title={roundTitle(round, data, t)}
                        action={
                            <span className="row" style={{ gap: 8 }}>
                                <span className="small muted">
                                    {t('structure.pairedTables', {
                                        done,
                                        total: round.games.length,
                                    })}
                                </span>
                                {remind && <RemindButton tournamentId={tournament.id} />}
                            </span>
                        }
                    >
                        {round.games.map((game) =>
                            auto ? (
                                <PairingCard
                                    key={game.id}
                                    game={game}
                                    round={round}
                                    canEdit={canEdit}
                                    playerId={playerId}
                                    live={live}
                                    tag={
                                        tags.get(game.id) &&
                                        matchTag(tags.get(game.id), data.bracket, t)
                                    }
                                    colors={leaderboard.gameType === 'mtg'}
                                    onOpen={onOpenTable}
                                />
                            ) : (
                                <GameCard key={game.id} game={{ ...game, leaderboard }} />
                            )
                        )}
                        {NOTES.map(([field, key]) => {
                            const names = namesOf(round[field]);
                            return names.length > 0 ? (
                                <p key={field} className="small muted">
                                    {t(key, { names: names.join(', ') })}
                                </p>
                            ) : null;
                        })}
                    </Section>
                );
            })}
            {canEdit && !auto && unseated.length > 0 && live && currentRound && (
                <p className="small muted">
                    {t('tournament.bye')}: {unseated.map((entry) => entry.displayName).join(', ')}
                </p>
            )}
        </div>
    );
};
