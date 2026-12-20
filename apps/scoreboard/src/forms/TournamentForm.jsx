import { useState } from 'react';
import { Sheet } from '../components/Sheet';
import {
    Button,
    Chip,
    Field,
    Input,
    Segmented,
    Select,
    Textarea,
    useToast,
} from '../components/ui';
import { StepBar } from '../components/Steps';
import formStyles from './RecordGameSheet.module.css';
import { PlayerSearch } from './PlayerSearch';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { useSubmit } from './useSubmit';
import { useApi } from '../hooks/useApi';
import { whenOpen } from './whenOpen';
import { Icon } from '../components/Icon';
import { GameMark } from '../components/GameMark';
import { toLocalInput } from './record/state';

// datetime-local value ('2026-12-24T18:00', local time) to an ISO date, or null when empty.
const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null);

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
                        <GameMark gameType={entry.gameType} size={20} />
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
    const { getGame, getFormat } = useGames();
    const toast = useToast();
    const clubPlayers = useApi(givenPlayers ? null : '/scoreboard/players');
    const [stepIndex, setStepIndex] = useState(0);
    // Tournament types, structures and scoring all come from the leaderboard's game rules.
    const format = getFormat(leaderboard?.gameType, leaderboard?.format);
    const rules = format?.tournamentRules || { structures: ['manual'], scoring: [], shapes: [] };
    const kinds = (getGame(leaderboard?.gameType)?.tournamentKinds || []).filter(
        (kind) =>
            (!kind.formats || kind.formats.includes(leaderboard?.format)) &&
            rules.structures.includes(kind.structure || 'manual')
    );
    const defaultsFor = (kindId) => {
        const kind = kinds.find((entry) => entry.id === kindId) || kinds[0];
        return {
            structure: kind?.structure || 'manual',
            scoring: kind?.scoring || rules.scoring[0] || 'mtr',
            roundMinutes: kind?.roundMinutes ?? '',
            rounds: kind?.rounds ?? '',
            cut: kind?.cut ?? '',
        };
    };
    const ELIM_DEFAULTS = { seeding: 'random', thirdPlace: false, reset: true };
    const elimination = (value) => value === 'elimination' || value === 'double';
    const scoringFor = (structure) =>
        rules.scoring.filter((value) =>
            structure === 'pods'
                ? ['cedh', 'placement'].includes(value)
                : structure === 'draft'
                  ? value === 'mtr'
                  : structure === 'tables'
                    ? value === 'vp'
                    : ['mtr', 'fab'].includes(value)
        );
    const [form, setForm] = useState(() =>
        tournament
            ? {
                  name: tournament.name,
                  kind: tournament.kind,
                  notes: tournament.notes || '',
                  players: [],
                  structure: structure?.structure || 'manual',
                  scoring: structure?.scoring || 'mtr',
                  bestOf: structure?.bestOf ?? null,
                  elim: { ...ELIM_DEFAULTS, ...structure?.elim },
                  rounds: structure?.rounds ?? '',
                  cut: structure?.cut ?? '',
                  roundMinutes: structure?.roundMinutes ?? '',
                  startsAt: toLocalInput(tournament.startsAt),
                  signupOpen: Boolean(tournament.signup?.open),
                  signupClosesAt: tournament.signup?.closesAt
                      ? toLocalInput(tournament.signup.closesAt)
                      : '',
              }
            : {
                  name: `${leaderboard.name} · ${formatDate(new Date())}`,
                  kind: kinds[0]?.id || '',
                  notes: '',
                  players: [],
                  cut: '',
                  elim: ELIM_DEFAULTS,
                  // Magic matches start at the leaderboard's best-of.
                  bestOf: format?.bestOf
                      ? Number(leaderboard.pointsConfig?.bestOf ?? format.bestOf)
                      : null,
                  // Uprising: free-for-all tables or 3v3 teams.
                  shape: rules.shapes?.includes(leaderboard.defaultShape)
                      ? leaderboard.defaultShape
                      : rules.shapes?.[0] || null,
                  ...defaultsFor(kinds[0]?.id),
                  startsAt: toLocalInput(new Date()),
                  signupOpen: false,
                  signupClosesAt: '',
              }
    );
    // Start time and sign-up only matter before the tournament starts.
    const beforeStart = !tournament || tournament.status === 'draft';
    const signup = {
        open: form.signupOpen,
        closesAt: form.signupOpen ? fromLocalInput(form.signupClosesAt) : null,
    };
    const tableSize =
        format?.tournament?.table?.[form.shape || leaderboard?.defaultShape]?.size ||
        format?.tournament?.table?.ffa?.size;
    const paired = Boolean(structure && Object.keys(structure.pairings || {}).length);
    const numberOrNull = (value) => (value === '' || value === null ? null : Number(value));
    const config = {
        structure: form.structure,
        scoring: form.scoring,
        rounds: numberOrNull(form.rounds),
        cut: elimination(form.structure) ? null : numberOrNull(form.cut),
        ...(format?.bestOf && form.bestOf ? { bestOf: Number(form.bestOf) } : {}),
        ...(elimination(form.structure) ? { elim: form.elim } : {}),
    };

    const { busy, error, run } = useSubmit(async () => {
        const saved = tournament
            ? await api.patch(`/scoreboard/tournaments/${tournament.id}`, {
                  name: form.name,
                  kind: form.kind,
                  notes: form.notes,
                  ...(paired ? { scoring: config.scoring, bestOf: config.bestOf } : config),
                  rounds: config.rounds,
                  cut: config.cut,
                  defaultRoundMinutes: numberOrNull(form.roundMinutes),
                  ...(beforeStart
                      ? { startsAt: fromLocalInput(form.startsAt) || undefined, signup }
                      : {}),
              })
            : await api.post('/scoreboard/tournaments', {
                  leaderboardId: leaderboard.id,
                  name: form.name,
                  kind: form.kind,
                  notes: form.notes,
                  playerIds: form.players.map((player) => player.id),
                  ...config,
                  ...(form.structure === 'tables' && form.shape ? { shape: form.shape } : {}),
                  roundMinutes: numberOrNull(form.roundMinutes),
                  startsAt: fromLocalInput(form.startsAt) || undefined,
                  signup,
              });
        toast(t('common.saved'));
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

    // Steps: what kind of event, its rules (prefilled from the game), the players, recap.
    const steps = [
        { id: 'type', label: t('steps.type') },
        { id: 'rules', label: t('steps.rules') },
        !tournament && { id: 'players', label: t('game.players') },
        { id: 'recap', label: t('steps.recap') },
    ].filter(Boolean);
    const current = Math.min(stepIndex, steps.length - 1);
    const step = steps[current];
    const goTo = (index) => setStepIndex(Math.max(0, Math.min(index, steps.length - 1)));
    const kind = kinds.find((entry) => entry.id === form.kind);
    const nameMissing = form.name.trim().length < 2;
    const cutLabel = (size) =>
        form.structure === 'tables'
            ? t('structure.finalTable', { n: size })
            : form.structure === 'pods' && Number(size) === 10
              ? t('structure.topTen')
              : t('structure.topN', { n: size });
    const cutOptions =
        form.structure === 'tables'
            ? [tableSize || 4]
            : form.structure === 'pods'
              ? [4, 10, 16]
              : form.structure === 'draft'
                ? [8]
                : form.structure === 'roundrobin'
                  ? [2, 4]
                  : [2, 4, 8];
    const changeStructure = (value) =>
        !paired &&
        setForm({
            ...form,
            structure: value,
            cut: '',
            rounds: value === 'roundrobin' ? '' : form.rounds,
            scoring: scoringFor(value).includes(form.scoring)
                ? form.scoring
                : scoringFor(value)[0] || form.scoring,
        });
    const setElim = (patch) => setForm({ ...form, elim: { ...form.elim, ...patch } });
    // Elimination: the bracket fills the next power of two; the top seeds get the byes.
    const bracketOf = (count) => {
        let size = 2;
        while (size < count) size *= 2;
        return size;
    };
    const fieldNote =
        form.players.length < 2
            ? null
            : form.structure === 'roundrobin'
              ? t('elim.rrPreview', {
                    n: form.players.length % 2 ? form.players.length : form.players.length - 1,
                })
              : elimination(form.structure)
                ? t('elim.bracketPreview', {
                      size: bracketOf(form.players.length),
                      n: bracketOf(form.players.length) - form.players.length,
                  })
                : null;
    const fieldLimit =
        form.structure === 'roundrobin' ? 32 : elimination(form.structure) ? 64 : null;
    const deadlineLate =
        form.signupOpen &&
        form.signupClosesAt &&
        form.startsAt &&
        new Date(form.signupClosesAt) > new Date(form.startsAt);
    const blocked =
        step.id === 'type' && nameMissing
            ? t('tournament.nameNeeded')
            : step.id === 'recap' && deadlineLate
              ? t('signup.deadlineAfterStart')
              : step.id === 'players' && fieldLimit && form.players.length > fieldLimit
                ? t('elim.tooMany', { n: fieldLimit })
                : null;
    const rulesLine = [
        t(`structure.kind.${form.structure}`),
        form.structure === 'tables' && tableSize ? t('structure.tableOf', { n: tableSize }) : null,
        format?.bestOf && form.structure !== 'pods' ? `Bo${form.bestOf || format.bestOf}` : null,
        form.structure !== 'manual' && form.scoring
            ? t(`structure.scoringShort.${form.scoring}`)
            : t('structure.leaderboardPoints'),
        elimination(form.structure)
            ? null
            : form.structure === 'roundrobin'
              ? t('elim.everyone')
              : form.rounds
                ? t('structure.roundsN', { n: form.rounds })
                : t('structure.roundsAuto'),
        elimination(form.structure) ? t(`elim.seeding.${form.elim.seeding}`) : null,
        form.structure === 'elimination' && form.elim.thirdPlace ? t('elim.thirdPlace') : null,
        form.structure === 'double'
            ? form.elim.reset
                ? t('elim.resetOn')
                : t('elim.resetOff')
            : null,
        elimination(form.structure) || form.cut === '' || form.cut === null
            ? null
            : Number(form.cut) === 0
              ? t('structure.noCut')
              : cutLabel(form.cut),
    ]
        .filter(Boolean)
        .join(' · ');

    return (
        <Sheet
            open={open}
            title={tournament ? t('common.edit') : t('tournament.create')}
            onClose={onClose}
            footer={
                <>
                    {error ? (
                        <span className={formStyles.footerError} role="alert">
                            {error.message || t('common.error')}
                        </span>
                    ) : (
                        blocked && <span className={formStyles.summary}>{blocked}</span>
                    )}
                    {current > 0 ? (
                        <Button onClick={() => goTo(current - 1)}>
                            <Icon name="back" size={18} />
                            {t('steps.back')}
                        </Button>
                    ) : (
                        <Button onClick={onClose}>{t('common.cancel')}</Button>
                    )}
                    {step.id === 'recap' ? (
                        <Button variant="primary" disabled={busy} onClick={run}>
                            {busy
                                ? t('common.saving')
                                : tournament
                                  ? t('common.save')
                                  : t('tournament.create')}
                        </Button>
                    ) : (
                        <Button
                            variant="primary"
                            disabled={Boolean(blocked)}
                            onClick={() => goTo(current + 1)}
                        >
                            {t('steps.next')}
                            <Icon name="next" size={18} />
                        </Button>
                    )}
                </>
            }
        >
            <div className="stack-lg">
                <StepBar steps={steps} current={current} onGo={goTo} />

                {step.id === 'type' && (
                    <div className="stack">
                        <Field label={t('tournament.name')}>
                            <Input
                                value={form.name}
                                onChange={(event) => setForm({ ...form, name: event.target.value })}
                                required
                                minLength={2}
                                maxLength={120}
                            />
                        </Field>
                        <div
                            className={formStyles.kindList}
                            role="radiogroup"
                            aria-label={t('tournament.kind')}
                        >
                            {kinds.map((entry) => (
                                <button
                                    key={entry.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={entry.id === form.kind}
                                    className={`${formStyles.kindOption} ${entry.id === form.kind ? formStyles.kindActive : ''}`}
                                    onClick={() =>
                                        setForm({
                                            ...form,
                                            kind: entry.id,
                                            ...(tournament
                                                ? entry.structure === 'roundrobin'
                                                    ? { rounds: '', cut: '' }
                                                    : {}
                                                : defaultsFor(entry.id)),
                                        })
                                    }
                                >
                                    <strong>{label(entry.name)}</strong>
                                    <span className="small muted">
                                        {t(`structure.hint.${entry.structure}`)}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {step.id === 'rules' && (
                    <div className="stack">
                        <div className={formStyles.rulesCard}>
                            <GameMark gameType={leaderboard.gameType} size={24} />
                            <span className="grow small">
                                <strong style={{ display: 'block' }}>
                                    {t('structure.rulesOf', {
                                        game: `${label(getGame(leaderboard.gameType)?.name)} · ${label(format?.name)}`,
                                    })}
                                </strong>
                                <span className="muted">{rulesLine}</span>
                            </span>
                        </div>
                        {!tournament && form.structure === 'tables' && rules.shapes?.length > 1 && (
                            <Field label={t('game.type')}>
                                <Segmented
                                    value={form.shape}
                                    onChange={(shape) => setForm({ ...form, shape })}
                                    options={rules.shapes.map((shape) => ({
                                        value: shape,
                                        label:
                                            shape === 'teams' && format?.teams
                                                ? t('structure.teamsOf', {
                                                      count: format.teams.count,
                                                      size: format.teams.size,
                                                  })
                                                : t(`shape.${shape}`),
                                    }))}
                                />
                            </Field>
                        )}
                        {rules.structures.length > 1 && (
                            <Field
                                label={t('structure.format')}
                                hint={t(`structure.hint.${form.structure}`)}
                            >
                                {rules.structures.length > 4 ? (
                                    <Select
                                        value={form.structure}
                                        disabled={paired}
                                        onChange={(event) => changeStructure(event.target.value)}
                                    >
                                        {rules.structures.map((value) => (
                                            <option key={value} value={value}>
                                                {t(`structure.kind.${value}`)}
                                            </option>
                                        ))}
                                    </Select>
                                ) : (
                                    <Segmented
                                        value={form.structure}
                                        onChange={changeStructure}
                                        options={rules.structures.map((value) => ({
                                            value,
                                            label: t(`structure.kind.${value}`),
                                        }))}
                                    />
                                )}
                            </Field>
                        )}
                        {format?.bestOf && form.structure !== 'pods' && (
                            <Field label={t('match.matchLength')}>
                                <Segmented
                                    value={Number(form.bestOf || format.bestOf)}
                                    onChange={(bestOf) => setForm({ ...form, bestOf })}
                                    options={[1, 3, 5].map((n) => ({ value: n, label: `Bo${n}` }))}
                                />
                            </Field>
                        )}
                        {form.structure !== 'manual' && (
                            <>
                                {scoringFor(form.structure).length > 1 && (
                                    <Field label={t('structure.scoring')}>
                                        <Select
                                            value={form.scoring}
                                            onChange={(event) =>
                                                setForm({ ...form, scoring: event.target.value })
                                            }
                                        >
                                            {scoringFor(form.structure).map((value) => (
                                                <option key={value} value={value}>
                                                    {t(`structure.scoringName.${value}`)}
                                                </option>
                                            ))}
                                        </Select>
                                    </Field>
                                )}
                                {elimination(form.structure) && (
                                    <>
                                        <Field
                                            label={t('elim.seedingLabel')}
                                            hint={t(`elim.seedingHint.${form.elim.seeding}`)}
                                        >
                                            <Segmented
                                                value={form.elim.seeding}
                                                onChange={(seeding) =>
                                                    !paired && setElim({ seeding })
                                                }
                                                options={['random', 'leaderboard'].map((value) => ({
                                                    value,
                                                    label: t(`elim.seeding.${value}`),
                                                }))}
                                            />
                                        </Field>
                                        {form.structure === 'elimination' ? (
                                            <Field
                                                label={t('elim.thirdPlace')}
                                                hint={t('elim.thirdPlaceHint')}
                                            >
                                                <Segmented
                                                    value={form.elim.thirdPlace}
                                                    onChange={(thirdPlace) =>
                                                        !paired && setElim({ thirdPlace })
                                                    }
                                                    options={[
                                                        { value: false, label: t('elim.off') },
                                                        { value: true, label: t('elim.on') },
                                                    ]}
                                                />
                                            </Field>
                                        ) : (
                                            <Field
                                                label={t('elim.reset')}
                                                hint={t('elim.resetHint')}
                                            >
                                                <Segmented
                                                    value={form.elim.reset}
                                                    onChange={(reset) =>
                                                        !paired && setElim({ reset })
                                                    }
                                                    options={[
                                                        { value: true, label: t('elim.on') },
                                                        { value: false, label: t('elim.off') },
                                                    ]}
                                                />
                                            </Field>
                                        )}
                                        <p className="small muted">{t('elim.drawHint')}</p>
                                    </>
                                )}
                                <div
                                    className={
                                        elimination(form.structure)
                                            ? undefined
                                            : form.structure === 'roundrobin'
                                              ? formStyles.twoCol
                                              : formStyles.threeCol
                                    }
                                >
                                    {!elimination(form.structure) &&
                                        form.structure !== 'roundrobin' && (
                                            <Field label={t('structure.rounds')}>
                                                <Input
                                                    type="number"
                                                    inputMode="numeric"
                                                    min={1}
                                                    max={15}
                                                    value={form.rounds}
                                                    placeholder={t('structure.auto')}
                                                    disabled={paired}
                                                    onChange={(event) =>
                                                        setForm({
                                                            ...form,
                                                            rounds: event.target.value,
                                                        })
                                                    }
                                                />
                                            </Field>
                                        )}
                                    {!elimination(form.structure) && (
                                        <Field label={t('structure.cut')}>
                                            <Select
                                                value={form.cut}
                                                disabled={paired}
                                                onChange={(event) =>
                                                    setForm({ ...form, cut: event.target.value })
                                                }
                                            >
                                                <option value="">{t('structure.auto')}</option>
                                                <option value="0">{t('structure.noCut')}</option>
                                                {cutOptions.map((size) => (
                                                    <option key={size} value={size}>
                                                        {cutLabel(size)}
                                                    </option>
                                                ))}
                                            </Select>
                                        </Field>
                                    )}
                                    <Field label={t('structure.minutes')}>
                                        <Input
                                            type="number"
                                            inputMode="numeric"
                                            min={0}
                                            max={600}
                                            value={form.roundMinutes}
                                            onChange={(event) =>
                                                setForm({
                                                    ...form,
                                                    roundMinutes: event.target.value,
                                                })
                                            }
                                        />
                                    </Field>
                                </div>
                                <span className="small muted">
                                    {paired
                                        ? t('structure.planFixed')
                                        : form.structure === 'roundrobin'
                                          ? t('elim.rrHint')
                                          : elimination(form.structure)
                                            ? t('elim.bracketHint')
                                            : t('structure.autoHint')}
                                </span>
                            </>
                        )}
                    </div>
                )}

                {step.id === 'players' && (
                    <div className="stack">
                        <span className="small muted">
                            {t('tournament.pickEntrants')} · {form.players.length}
                            {form.structure === 'draft' && form.players.length > 0
                                ? ` · ${t('structure.draftPodsPreview', { n: Math.ceil(form.players.length / 8) })}`
                                : ''}
                            {fieldNote ? ` · ${fieldNote}` : ''}
                        </span>
                        {fieldLimit && form.players.length > fieldLimit && (
                            <span
                                className="small"
                                role="alert"
                                style={{ color: 'var(--danger-text)' }}
                            >
                                {t('elim.tooMany', { n: fieldLimit })}
                            </span>
                        )}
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
                        <span className="small muted">{t('tournament.entrantsLater')}</span>
                    </div>
                )}

                {step.id === 'recap' && (
                    <div className="stack">
                        <div className={formStyles.recapBlock}>
                            <div className="spread">
                                <strong>{form.name}</strong>
                                <button
                                    type="button"
                                    className={formStyles.recapEdit}
                                    onClick={() => goTo(0)}
                                >
                                    <Icon name="edit" size={14} />
                                    {t('common.edit')}
                                </button>
                            </div>
                            <span className="small">{label(kind?.name)}</span>
                            <span className="small muted">{rulesLine}</span>
                            {!tournament && (
                                <span className="small muted">
                                    {t('tournament.entrantsCount', { n: form.players.length })}
                                    {form.signupOpen ? ` · ${t('signup.openShort')}` : ''}
                                </span>
                            )}
                        </div>
                        {beforeStart && (
                            <div className="stack" data-tour="signupSettings">
                                <Field label={t('signup.startsAt')}>
                                    <Input
                                        type="datetime-local"
                                        value={form.startsAt}
                                        onChange={(event) =>
                                            setForm({ ...form, startsAt: event.target.value })
                                        }
                                    />
                                </Field>
                                <Field label={t('signup.title')} hint={t('signup.settingHint')}>
                                    <Segmented
                                        label={t('signup.title')}
                                        value={form.signupOpen}
                                        onChange={(signupOpen) => setForm({ ...form, signupOpen })}
                                        options={[
                                            { value: false, label: t('signup.closedOption') },
                                            { value: true, label: t('signup.openOption') },
                                        ]}
                                    />
                                </Field>
                                {form.signupOpen && (
                                    <Field
                                        label={t('signup.deadline')}
                                        hint={t('signup.deadlineHint')}
                                    >
                                        <Input
                                            type="datetime-local"
                                            value={form.signupClosesAt}
                                            max={form.startsAt || undefined}
                                            onChange={(event) =>
                                                setForm({
                                                    ...form,
                                                    signupClosesAt: event.target.value,
                                                })
                                            }
                                        />
                                    </Field>
                                )}
                            </div>
                        )}
                        <Field label={t('common.notes')}>
                            <Textarea
                                value={form.notes}
                                onChange={(event) =>
                                    setForm({ ...form, notes: event.target.value })
                                }
                                maxLength={2000}
                            />
                        </Field>
                    </div>
                )}
            </div>
        </Sheet>
    );
};

export const TournamentForm = whenOpen(TournamentFormBody);
