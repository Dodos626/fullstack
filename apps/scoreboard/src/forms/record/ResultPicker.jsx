import styles from '../RecordGameSheet.module.css';
import { Avatar, Button, Chip, Field, Input, Segmented, Select } from '../../components/ui';
import { useI18n } from '../../i18n/I18nContext';
import { Icon } from '../../components/Icon';

const useOrdinal = () => {
    const { language } = useI18n();
    return (n) =>
        language === 'el'
            ? `${n}η`
            : `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
};

const crown = <Icon name="crown" size={14} strokeWidth={2.4} />;

const nameOf = (player) => player.displayName || player.username;

// Sets or clears one entry of the placements map.
const withPlace = (placements, key, value) => {
    const copy = { ...placements };
    if (value) {
        copy[key] = Number(value);
    } else {
        delete copy[key];
    }
    return copy;
};

// One player tile in the result step. Shows the details carried over from their
// last game (commander, hero…) so a deck change is noticed before saving.
const PickTile = ({ player, badge, tone, detail, label, onClick }) => (
    <button
        type="button"
        className={`${styles.pick} ${tone ? styles[tone] : ''}`}
        aria-pressed={tone === 'pickWinner' || tone === 'pickActive'}
        aria-label={label}
        onClick={onClick}
    >
        {badge && <span className={styles.pickBadge}>{badge}</span>}
        <Avatar player={player} />
        <span className={styles.pickName}>{player.firstName || player.displayName}</span>
        {detail && <span className={styles.pickDetail}>{detail}</span>}
    </button>
);

const ModeChip = ({ icon, label, onClick }) => (
    <Chip onClick={onClick}>
        {icon && <Icon name={icon} size={16} />}
        {label}
    </Chip>
);

// Tap the winner; everyone else is recorded as joint 2nd.
const WinnerPick = ({ state, update, detailFor }) => {
    const { t } = useI18n();
    const { players, placements } = state;
    const winnerId = Object.entries(placements).find(([, place]) => place === 1)?.[0];
    const single = Object.values(placements).filter((place) => place === 1).length === 1;

    return (
        <div className="stack">
            <span className="small muted">{t('quick.winnerHint')}</span>
            <div className={styles.picker}>
                {players.map((player) => {
                    const isWinner = single && String(player.id) === winnerId;
                    return (
                        <PickTile
                            key={player.id}
                            player={player}
                            badge={isWinner ? crown : null}
                            tone={isWinner ? 'pickWinner' : winnerId && single ? 'pickLoser' : ''}
                            detail={detailFor(player)}
                            onClick={() =>
                                update({
                                    placements: Object.fromEntries(
                                        players.map((entry) => [
                                            entry.id,
                                            entry.id === player.id ? 1 : 2,
                                        ])
                                    ),
                                })
                            }
                        />
                    );
                })}
            </div>
            <div className="row-wrap">
                <ModeChip
                    icon="listOrdered"
                    label={t('quick.fullOrder')}
                    onClick={() => update({ placeMode: 'tap', placements: {} })}
                />
                <ModeChip
                    icon="sliders"
                    label={t('quick.dropdowns')}
                    onClick={() => update({ placeMode: 'select' })}
                />
            </div>
        </div>
    );
};

// Tap players in finishing order. The last unplaced player fills in automatically;
// "Winner only" ranks everyone else joint 2nd. Ties need the dropdown mode.
const TapOrder = ({ state, update, ordinal, detailFor }) => {
    const { t } = useI18n();
    const { players, placements } = state;
    const placed = Object.keys(placements).length;
    const tap = (player) => {
        const copy = { ...placements };
        if (copy[player.id]) {
            // Untap: remove this player and everyone placed after them.
            const cut = copy[player.id];
            for (const [id, place] of Object.entries(copy)) {
                if (place >= cut) {
                    delete copy[id];
                }
            }
        } else {
            copy[player.id] = Math.max(0, ...Object.values(copy)) + 1;
            const left = players.filter((entry) => !copy[entry.id]);
            if (left.length === 1) {
                copy[left[0].id] = Math.max(...Object.values(copy)) + 1;
            }
        }
        update({ placements: copy });
    };

    return (
        <div className="stack">
            <span className="small muted">{t('quick.tapOrderHint')}</span>
            <div className={styles.picker}>
                {players.map((player) => {
                    const place = placements[player.id];
                    return (
                        <PickTile
                            key={player.id}
                            player={player}
                            badge={place ? (place === 1 ? crown : ordinal(place)) : null}
                            tone={place === 1 ? 'pickWinner' : place ? 'pickActive' : ''}
                            detail={detailFor(player)}
                            label={`${nameOf(player)}${place ? ` · ${ordinal(place)}` : ''}`}
                            onClick={() => tap(player)}
                        />
                    );
                })}
            </div>
            <div className="row-wrap">
                {players.length > 2 && (
                    <ModeChip
                        icon="crown"
                        label={t('quick.winnerOnly')}
                        onClick={() => update({ placeMode: 'winner', placements: {} })}
                    />
                )}
                <ModeChip
                    icon="sliders"
                    label={t('quick.dropdowns')}
                    onClick={() => update({ placeMode: 'select' })}
                />
                {placed > 0 && (
                    <ModeChip
                        icon="undo"
                        label={t('quick.reset')}
                        onClick={() => update({ placements: {} })}
                    />
                )}
            </div>
        </div>
    );
};

const OneVsOne = ({ state, update, detailFor }) => {
    const { t } = useI18n();
    const { players, placements } = state;
    const winner = Object.entries(placements).find(([, place]) => place === 1 && !state.draw)?.[0];

    return (
        <div className="stack">
            <span className="small muted">{t('game.pickWinner')}</span>
            <div className={styles.picker}>
                {players.map((player) => {
                    const isWinner = String(player.id) === winner;
                    return (
                        <PickTile
                            key={player.id}
                            player={player}
                            badge={isWinner ? crown : null}
                            tone={isWinner ? 'pickWinner' : winner ? 'pickLoser' : ''}
                            detail={detailFor(player)}
                            onClick={() => {
                                const other = players.find((entry) => entry.id !== player.id);
                                update({
                                    draw: false,
                                    placements: {
                                        [player.id]: 1,
                                        ...(other ? { [other.id]: 2 } : {}),
                                    },
                                });
                            }}
                        />
                    );
                })}
            </div>
            <div className="row-wrap">
                <Chip
                    active={state.draw}
                    aria-pressed={state.draw}
                    onClick={() =>
                        update({
                            draw: !state.draw,
                            placements: state.draw
                                ? {}
                                : Object.fromEntries(players.map((entry) => [entry.id, 1])),
                        })
                    }
                >
                    {t('game.draw')}
                </Chip>
            </div>
            {players.length === 2 && (
                <div className={styles.twoCol}>
                    {players.map((player) => (
                        <Field
                            key={player.id}
                            label={`${t('game.score')} · ${player.firstName || player.username}`}
                        >
                            <Input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                value={state.scores[player.id] ?? ''}
                                onChange={(event) => {
                                    const { value } = event.target;
                                    update((current) => ({
                                        scores: { ...current.scores, [player.id]: value },
                                    }));
                                }}
                            />
                        </Field>
                    ))}
                </div>
            )}
        </div>
    );
};

const Teams = ({ state, update, ordinal }) => {
    const { t } = useI18n();
    const { players, placements } = state;
    const teamIds = players.map((player) => state.teams[player.id] || 1);
    const maxTeam = Math.max(2, state.teamCount || 0, ...teamIds);
    const teamList = Array.from({ length: maxTeam }, (_, index) => index + 1);

    return (
        <div className="stack">
            <span className="small muted">{t('game.teamHint')}</span>
            {teamList.map((team) => (
                <div key={team} className={styles.teamBlock}>
                    <div className="spread">
                        <strong>
                            {placements[team] === 1 && (
                                <Icon name="crown" size={18} className="accent" />
                            )}
                            {t('game.team')} {team}
                        </strong>
                        <Select
                            className={styles.placeSelect}
                            value={placements[team] ?? ''}
                            aria-label={`${t('game.place')} · ${t('game.team')} ${team}`}
                            onChange={(event) =>
                                update({
                                    placements: withPlace(placements, team, event.target.value),
                                })
                            }
                        >
                            <option value="">—</option>
                            {teamList.map((place) => (
                                <option key={place} value={place}>
                                    {ordinal(place)}
                                </option>
                            ))}
                        </Select>
                    </div>
                    <div className="row-wrap">
                        {players.map((player) => (
                            <Chip
                                key={player.id}
                                active={(state.teams[player.id] || 1) === team}
                                onClick={() =>
                                    update((current) => ({
                                        teams: { ...current.teams, [player.id]: team },
                                    }))
                                }
                            >
                                {player.firstName || player.username}
                            </Chip>
                        ))}
                    </div>
                </div>
            ))}
            <Button size="small" variant="ghost" onClick={() => update({ teamCount: maxTeam + 1 })}>
                <Icon name="plus" />
                {t('game.addTeam')}
            </Button>
        </div>
    );
};

// Dropdown places, the only mode that allows ties.
const SelectPlaces = ({ state, update, ordinal }) => {
    const { t } = useI18n();
    const { players, placements } = state;
    const counts = Object.values(placements).reduce(
        (map, place) => ({ ...map, [place]: (map[place] || 0) + 1 }),
        {}
    );

    return (
        <div className="stack">
            <div className="row-wrap">
                <ModeChip
                    icon="listOrdered"
                    label={t('quick.tapOrder')}
                    onClick={() => update({ placeMode: 'tap', placements: {} })}
                />
                <ModeChip
                    label={t('game.fillOrder')}
                    onClick={() =>
                        update({
                            placements: Object.fromEntries(
                                players.map((player, index) => [player.id, index + 1])
                            ),
                        })
                    }
                />
            </div>
            <span className="small muted">{t('game.placeHint')}</span>
            <div className={styles.placeList}>
                {players.map((player) => {
                    const place = placements[player.id];
                    const tied = place && counts[place] > 1;
                    return (
                        <label
                            key={player.id}
                            className={`${styles.placeRow} ${place === 1 ? styles.placeRowWinner : ''}`}
                        >
                            <Avatar player={player} />
                            <span className="grow">
                                <strong className="ellipsis" style={{ display: 'block' }}>
                                    {nameOf(player)}
                                </strong>
                                {tied && (
                                    <span className="small" style={{ color: 'var(--accent-text)' }}>
                                        {t('game.tie')}
                                    </span>
                                )}
                            </span>
                            <Select
                                className={styles.placeSelect}
                                value={place ?? ''}
                                onChange={(event) =>
                                    update({
                                        placements: withPlace(
                                            placements,
                                            player.id,
                                            event.target.value
                                        ),
                                    })
                                }
                                aria-label={`${t('game.place')} · ${nameOf(player)}`}
                            >
                                <option value="">—</option>
                                {players.map((_, index) => (
                                    <option key={index + 1} value={index + 1}>
                                        {ordinal(index + 1)}
                                    </option>
                                ))}
                            </Select>
                        </label>
                    );
                })}
            </div>
        </div>
    );
};

// Tap-first result entry: tap the winner or the finishing order. Free-for-all can
// also pick places from dropdowns when there are ties; all write the same placements map.
export const ResultPicker = ({ state, update, detailFor }) => {
    const { t } = useI18n();
    const ordinal = useOrdinal();
    const props = { state, update, ordinal, detailFor };

    if (state.shape === 'coop') {
        return (
            <Field label={t('game.groupResult')}>
                <Segmented
                    value={state.outcome}
                    onChange={(outcome) => update({ outcome })}
                    options={[
                        { value: 'win', label: t('game.groupWon') },
                        { value: 'loss', label: t('game.groupLost') },
                    ]}
                />
            </Field>
        );
    }
    if (state.shape === '1v1') {
        return <OneVsOne {...props} />;
    }
    if (state.shape === 'teams') {
        return <Teams {...props} />;
    }
    if (state.placeMode === 'winner') {
        return <WinnerPick {...props} />;
    }
    if (state.placeMode !== 'select') {
        return <TapOrder {...props} />;
    }
    return <SelectPlaces {...props} />;
};
