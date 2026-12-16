import { useState } from 'react';
import { Sheet } from '../components/Sheet';
import {
    Button,
    Chip,
    ErrorBox,
    Field,
    Input,
    Segmented,
    Select,
    Textarea,
    useToast,
} from '../components/ui';
import formStyles from './RecordGameSheet.module.css';
import { PlayerSearch } from './PlayerSearch';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { useSubmit } from './useSubmit';
import { useApi } from '../hooks/useApi';
import { whenOpen } from './whenOpen';
import { Icon } from '../components/Icon';
import { getPresentation } from '../games/presentation';

// Picks the leaderboard first when the form is opened from the sidebar or menu.
const LeaderboardStep = ({ leaderboards, onPick }) => {
    const { t } = useI18n();
    return (
        <div className="stack">
            <span className="small muted">{t('tournament.pickLeaderboard')}</span>
            <div className="stack" style={{ gap: 8 }}>
                {leaderboards.map((entry) => (
                    <button
                        key={entry.id}
                        type="button"
                        className={formStyles.lineupButton}
                        onClick={() => onPick(entry)}
                    >
                        <Icon
                            name={getPresentation(entry.gameType).icon}
                            size={20}
                            style={{ color: getPresentation(entry.gameType).accent }}
                        />
                        <strong className="grow">{entry.name}</strong>
                        <Icon name="next" size={18} />
                    </button>
                ))}
            </div>
        </div>
    );
};

const TournamentFormBody = ({ open, leaderboard: given, leaderboards, onClose, ...props }) => {
    const { t } = useI18n();
    const [picked, setPicked] = useState(
        given || (leaderboards?.length === 1 ? leaderboards[0] : null)
    );

    if (!picked) {
        return (
            <Sheet open={open} title={t('tournament.create')} onClose={onClose}>
                <LeaderboardStep leaderboards={leaderboards || []} onPick={setPicked} />
            </Sheet>
        );
    }

    return <TournamentFields open={open} leaderboard={picked} onClose={onClose} {...props} />;
};

const TournamentFields = ({
    open,
    leaderboard,
    tournament,
    structure,
    placePlayers: givenPlayers,
    onClose,
    onSaved,
}) => {
    const { t, label, formatDate } = useI18n();
    const { getGame } = useGames();
    const toast = useToast();
    const clubPlayers = useApi(givenPlayers ? null : '/scoreboard/players');
    const kinds = getGame(leaderboard?.gameType)?.tournamentKinds || [];
    const defaultsFor = (kindId) => {
        const kind = kinds.find((entry) => entry.id === kindId) || kinds[0];
        return {
            structure: kind?.structure || 'manual',
            scoring: kind?.scoring || 'mtr',
            roundMinutes: kind?.roundMinutes ?? '',
        };
    };
    const [form, setForm] = useState(() =>
        tournament
            ? {
                  name: tournament.name,
                  kind: tournament.kind,
                  notes: tournament.notes || '',
                  players: [],
                  structure: structure?.structure || 'manual',
                  scoring: structure?.scoring || 'mtr',
                  rounds: structure?.rounds ?? '',
                  cut: structure?.cut ?? '',
                  roundMinutes: structure?.roundMinutes ?? '',
              }
            : {
                  name: `${leaderboard.name} · ${formatDate(new Date())}`,
                  kind: kinds[0]?.id || '',
                  notes: '',
                  players: [],
                  rounds: '',
                  cut: '',
                  ...defaultsFor(kinds[0]?.id),
              }
    );
    const paired = Boolean(structure && Object.keys(structure.pairings || {}).length);
    const numberOrNull = (value) => (value === '' || value === null ? null : Number(value));
    const config = {
        structure: form.structure,
        scoring: form.scoring,
        rounds: numberOrNull(form.rounds),
        cut: numberOrNull(form.cut),
    };

    const { busy, error, run } = useSubmit(async () => {
        const saved = tournament
            ? await api.patch(`/scoreboard/tournaments/${tournament.id}`, {
                  name: form.name,
                  kind: form.kind,
                  notes: form.notes,
                  ...(paired ? { scoring: config.scoring } : config),
                  rounds: config.rounds,
                  cut: config.cut,
                  defaultRoundMinutes: numberOrNull(form.roundMinutes),
              })
            : await api.post('/scoreboard/tournaments', {
                  leaderboardId: leaderboard.id,
                  name: form.name,
                  kind: form.kind,
                  notes: form.notes,
                  playerIds: form.players.map((player) => player.id),
                  ...config,
                  roundMinutes: numberOrNull(form.roundMinutes),
              });
        toast(t('common.save'));
        onSaved?.(saved);
    });

    const placePlayers = givenPlayers || clubPlayers.data || [];
    const selected = new Set(form.players.map((player) => player.id));
    const toggle = (player) =>
        setForm({
            ...form,
            players: selected.has(player.id)
                ? form.players.filter((entry) => entry.id !== player.id)
                : [...form.players, player],
        });
    const pool = [
        ...placePlayers,
        ...form.players.filter((player) => !placePlayers.some((entry) => entry.id === player.id)),
    ];

    return (
        <Sheet
            open={open}
            title={tournament ? t('common.edit') : t('tournament.create')}
            onClose={onClose}
            footer={
                <>
                    <Button onClick={onClose}>{t('common.cancel')}</Button>
                    <Button variant="primary" type="submit" form="tournament-form" disabled={busy}>
                        {busy ? t('common.saving') : t('common.save')}
                    </Button>
                </>
            }
        >
            <form
                id="tournament-form"
                className="stack"
                onSubmit={(event) => {
                    event.preventDefault();
                    run();
                }}
            >
                <ErrorBox error={error} />
                <Field label={t('tournament.name')}>
                    <Input
                        value={form.name}
                        onChange={(event) => setForm({ ...form, name: event.target.value })}
                        required
                        minLength={2}
                        maxLength={120}
                    />
                </Field>
                <Field label={t('tournament.kind')}>
                    <Select
                        value={form.kind}
                        onChange={(event) =>
                            setForm({
                                ...form,
                                kind: event.target.value,
                                ...(tournament ? {} : defaultsFor(event.target.value)),
                            })
                        }
                    >
                        {kinds.map((kind) => (
                            <option key={kind.id} value={kind.id}>
                                {label(kind.name)}
                            </option>
                        ))}
                    </Select>
                </Field>
                <Field label={t('structure.format')} hint={t(`structure.hint.${form.structure}`)}>
                    <Segmented
                        value={form.structure}
                        onChange={(value) =>
                            !paired &&
                            setForm({
                                ...form,
                                structure: value,
                                scoring:
                                    value === 'pods'
                                        ? form.scoring === 'placement'
                                            ? 'placement'
                                            : 'cedh'
                                        : leaderboard.gameType === 'fab'
                                          ? 'fab'
                                          : 'mtr',
                            })
                        }
                        options={['swiss', 'pods', 'manual'].map((value) => ({
                            value,
                            label: t(`structure.kind.${value}`),
                        }))}
                    />
                </Field>
                {form.structure !== 'manual' && (
                    <>
                        <Field label={t('structure.scoring')}>
                            <Select
                                value={form.scoring}
                                onChange={(event) =>
                                    setForm({ ...form, scoring: event.target.value })
                                }
                            >
                                {(form.structure === 'pods'
                                    ? ['cedh', 'placement']
                                    : ['mtr', 'fab']
                                ).map((value) => (
                                    <option key={value} value={value}>
                                        {t(`structure.scoringName.${value}`)}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <div className={formStyles.threeCol}>
                            <Field label={t('structure.rounds')}>
                                <Input
                                    type="number"
                                    inputMode="numeric"
                                    min={1}
                                    max={15}
                                    value={form.rounds}
                                    placeholder={t('structure.auto')}
                                    onChange={(event) =>
                                        setForm({ ...form, rounds: event.target.value })
                                    }
                                />
                            </Field>
                            <Field label={t('structure.cut')}>
                                <Select
                                    value={form.cut}
                                    onChange={(event) =>
                                        setForm({ ...form, cut: event.target.value })
                                    }
                                >
                                    <option value="">{t('structure.auto')}</option>
                                    <option value="0">{t('structure.noCut')}</option>
                                    {(form.structure === 'pods' ? [4, 16] : [2, 4, 8]).map(
                                        (size) => (
                                            <option key={size} value={size}>
                                                {t('structure.topN', { n: size })}
                                            </option>
                                        )
                                    )}
                                </Select>
                            </Field>
                            <Field label={t('structure.minutes')}>
                                <Input
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    max={600}
                                    value={form.roundMinutes}
                                    onChange={(event) =>
                                        setForm({ ...form, roundMinutes: event.target.value })
                                    }
                                />
                            </Field>
                        </div>
                        <span className="small muted">{t('structure.autoHint')}</span>
                    </>
                )}
                {!tournament && (
                    <div className="stack">
                        <span className="small" style={{ fontWeight: 600 }}>
                            {t('tournament.pickEntrants')} · {form.players.length}
                        </span>
                        <div className="row-wrap">
                            <Chip
                                onClick={() =>
                                    setForm({
                                        ...form,
                                        players:
                                            selected.size === placePlayers.length
                                                ? []
                                                : placePlayers,
                                    })
                                }
                            >
                                {t('common.all')}
                            </Chip>
                            {pool.map((player) => (
                                <Chip
                                    key={player.id}
                                    active={selected.has(player.id)}
                                    onClick={() => toggle(player)}
                                >
                                    {player.displayName}
                                </Chip>
                            ))}
                        </div>
                        <PlayerSearch exclude={selected} onPick={toggle} />
                    </div>
                )}
                <Field label={t('common.notes')}>
                    <Textarea
                        value={form.notes}
                        onChange={(event) => setForm({ ...form, notes: event.target.value })}
                        maxLength={2000}
                    />
                </Field>
            </form>
        </Sheet>
    );
};

export const TournamentForm = whenOpen(TournamentFormBody);
