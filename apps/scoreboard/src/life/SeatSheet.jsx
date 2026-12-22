import { useState } from 'react';
import { Sheet } from '../components/Sheet';
import { Button, Chip, Input } from '../components/ui';
import { Icon } from '../components/Icon';
import { useI18n } from '../i18n/I18nContext';
import { useApi } from '../hooks/useApi';
import { useGames } from '../games/GamesContext';
import { MetaFields } from '../forms/MetaFields';
import { SavedDeckPicker } from '../forms/record/SavedDeckPicker';
import { normalize } from '../forms/names';
import { nameOf } from '../forms/record/helpers';
import { seatName } from './names';

// Who sits here and what they play, plus the seat actions: knock out, bring back,
// remove. Tournament seats can't change player.
export const SeatSheet = ({
    session,
    seat,
    index,
    recent,
    lastMeta,
    suggestions,
    onPlayer,
    onMeta,
    onLife,
    onKnockOut,
    onBackIn,
    onRemove,
    onClose,
}) => {
    const { t } = useI18n();
    const { getGame } = useGames();
    const [query, setQuery] = useState('');
    const [life, setLife] = useState(String(seat.life));
    const leaderboard = session.leaderboard;
    const term = normalize(query.trim());
    const club = useApi(session.locked ? null : '/scoreboard/players');
    const pFields = (getGame(leaderboard.gameType)?.participantFields || []).filter(
        (field) =>
            (!field.formats || field.formats.includes(leaderboard.format)) &&
            (!field.shapes || field.shapes.includes(session.shape)) &&
            (field.type === 'card' || field.key === 'colors')
    );
    const taken = new Set(
        session.seats.filter((entry) => entry.player).map((entry) => entry.player.id)
    );
    const free = (list = []) => list.filter((player) => !taken.has(player.id));
    const matches = (player) =>
        [player.displayName, player.firstName, player.lastName, player.username].some((value) =>
            normalize(value).includes(term)
        );
    const today = free(recent?.today);
    const regulars = free(recent?.frequent).filter(
        (player) => !today.some((entry) => entry.id === player.id)
    );
    const found = term
        ? free(club.data || [])
              .filter(matches)
              .slice(0, 12)
        : [];
    const pick = (player) => {
        setQuery('');
        onPlayer(player, lastMeta?.[player.id]);
    };
    const chips = (list) => (
        <div className="row-wrap">
            {list.map((player) => (
                <Chip key={player.id} onClick={() => pick(player)}>
                    <Icon name="plus" size={16} />
                    {nameOf(player)}
                </Chip>
            ))}
        </div>
    );
    const lifeNumber = Number.parseInt(life, 10);

    return (
        <Sheet open title={seatName(seat, index, t)} onClose={onClose}>
            <div className="stack-lg">
                {!session.locked && (
                    <div className="stack">
                        {seat.player && (
                            <div className="row-wrap">
                                <Chip active onClick={() => onPlayer(null)}>
                                    {nameOf(seat.player)}
                                    <Icon name="x" size={16} />
                                </Chip>
                            </div>
                        )}
                        <Input
                            type="search"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder={t('common.searchPlayers')}
                            aria-label={t('common.searchPlayers')}
                            autoCapitalize="none"
                            autoCorrect="off"
                            enterKeyHint="done"
                            onKeyDown={(event) => {
                                if (event.key === 'Enter' && found[0]) {
                                    event.preventDefault();
                                    pick(found[0]);
                                }
                            }}
                        />
                        {term ? (
                            found.length ? (
                                chips(found)
                            ) : (
                                <span className="small muted">
                                    {t('player.noMatch', { q: query.trim() })}
                                </span>
                            )
                        ) : (
                            <>
                                {today.length > 0 && (
                                    <div className="stack" style={{ gap: 6 }}>
                                        <span className="small muted">{t('quick.today')}</span>
                                        {chips(today)}
                                    </div>
                                )}
                                {regulars.length > 0 && (
                                    <div className="stack" style={{ gap: 6 }}>
                                        <span className="small muted">{t('quick.regulars')}</span>
                                        {chips(regulars.slice(0, 12))}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}

                {seat.player && pFields.length > 0 && (
                    <div className="stack">
                        <SavedDeckPicker
                            player={seat.player}
                            leaderboard={leaderboard}
                            value={seat.meta}
                            onChange={onMeta}
                        />
                        <MetaFields
                            compact
                            fields={pFields}
                            format={leaderboard.format}
                            value={seat.meta}
                            suggestions={suggestions}
                            onChange={onMeta}
                        />
                    </div>
                )}

                <div className="row">
                    <Input
                        type="number"
                        inputMode="numeric"
                        value={life}
                        onChange={(event) => setLife(event.target.value)}
                        aria-label={t('life.setLife')}
                        style={{ width: 110 }}
                    />
                    <Button
                        disabled={!Number.isInteger(lifeNumber) || lifeNumber === seat.life}
                        onClick={() => onLife(lifeNumber)}
                    >
                        {t('life.setLife')}
                    </Button>
                </div>

                <div className="stack">
                    {seat.out ? (
                        <Button block onClick={onBackIn}>
                            <Icon name="undo" />
                            {t('life.backIn')}
                        </Button>
                    ) : (
                        <Button block variant="danger" onClick={onKnockOut}>
                            <Icon name="skull" />
                            {t('life.knockOut')}
                        </Button>
                    )}
                    <span className="small muted">{t('life.knockOutHint')}</span>
                    {onRemove && (
                        <Button block variant="ghost" onClick={onRemove}>
                            <Icon name="trash" />
                            {t('life.removeSeat')}
                        </Button>
                    )}
                </div>
            </div>
        </Sheet>
    );
};
