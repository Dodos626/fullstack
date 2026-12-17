import { useState } from 'react';
import { whenOpen } from './whenOpen';
import { Button, Field, Input, Select, Textarea, useConfirm, useToast } from '../components/ui';
import { Icon } from '../components/Icon';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { useSubmit } from './useSubmit';
import { FormSheet } from './FormSheet';

export const METRICS = [
    'gamesPlayed',
    'wins',
    'distinctTitles',
    'distinctCommanders',
    'distinctHeroes',
    'tournamentsPlayed',
    'gameDays',
];
// Goals that belong to one game: picking one sets the game.
const METRIC_GAME_TYPES = { distinctCommanders: 'mtg', distinctHeroes: 'fab' };
const BOARD_GAME_TYPES = ['boardgame', 'catan', 'dune', 'ti4'];

const dateInput = (value) => {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
        return value.slice(0, 10);
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

const defaults = () => {
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return {
        title: '',
        description: '',
        metric: 'gamesPlayed',
        target: '10',
        gameType: '',
        leaderboardId: '',
        startsAt: dateInput(now),
        endsAt: dateInput(end),
    };
};

const ChallengeFormBody = ({ open, challenge, leaderboards = [], onClose, onSaved, onDeleted }) => {
    const { t, label } = useI18n();
    const { games } = useGames();
    const toast = useToast();
    const confirm = useConfirm();
    const [deleting, setDeleting] = useState(false);
    const [form, setForm] = useState(() =>
        challenge
            ? {
                  title: challenge.title,
                  description: challenge.description || '',
                  metric: challenge.metric,
                  target: String(challenge.target),
                  gameType: challenge.gameType || '',
                  leaderboardId: challenge.leaderboardId ? String(challenge.leaderboardId) : '',
                  startsAt: dateInput(challenge.startsAt),
                  endsAt: dateInput(challenge.endsAt),
              }
            : defaults()
    );
    const fixedGame = METRIC_GAME_TYPES[form.metric];
    const gameType = fixedGame || form.gameType;
    const gameOptions = games.filter((game) =>
        form.metric === 'distinctTitles'
            ? BOARD_GAME_TYPES.includes(game.id)
            : leaderboards.some((entry) => entry.gameType === game.id)
    );
    const leaderboardOptions = leaderboards.filter(
        (entry) => !gameType || entry.gameType === gameType
    );

    const { busy, error, run } = useSubmit(async () => {
        const body = {
            title: form.title,
            description: form.description,
            metric: form.metric,
            target: Number(form.target),
            gameType: gameType || null,
            leaderboardId: form.leaderboardId ? Number(form.leaderboardId) : null,
            // Whole days, in the viewer's time zone.
            startsAt: new Date(`${form.startsAt}T00:00:00`).toISOString(),
            endsAt: new Date(`${form.endsAt}T23:59:59`).toISOString(),
        };
        const saved = challenge
            ? await api.patch(`/scoreboard/challenges/${challenge.id}`, body)
            : await api.post('/scoreboard/challenges', body);
        toast(t('common.saved'));
        onClose();
        onSaved?.(saved);
    });

    const remove = async () => {
        if (
            !(await confirm({
                title: t('challenges.deleteTitle', { name: challenge.title }),
                body: t('challenges.deleteBody'),
                confirmLabel: t('common.delete'),
                danger: true,
            }))
        ) {
            return;
        }
        setDeleting(true);
        try {
            await api.delete(`/scoreboard/challenges/${challenge.id}`);
            onClose();
            onDeleted?.();
            toast(t('challenges.deleted', { name: challenge.title }));
        } catch (caught) {
            setDeleting(false);
            toast.error(caught);
        }
    };

    const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

    return (
        <FormSheet
            open={open}
            title={challenge ? t('challenges.edit') : t('challenges.new')}
            onClose={onClose}
            onSubmit={run}
            busy={busy}
            error={error}
            extraFooter={
                challenge && (
                    <Button variant="danger" onClick={remove} disabled={deleting}>
                        <Icon name="trash" size={18} />
                        {t('common.delete')}
                    </Button>
                )
            }
        >
            <Field label={t('challenges.titleLabel')}>
                <Input
                    value={form.title}
                    onChange={set('title')}
                    placeholder={t('challenges.titlePlaceholder')}
                    required
                    minLength={2}
                    maxLength={120}
                />
            </Field>
            <Field label={t('challenges.goal')} hint={t(`challenges.metric.${form.metric}.hint`)}>
                <Select
                    value={form.metric}
                    onChange={(event) =>
                        setForm({
                            ...form,
                            metric: event.target.value,
                            gameType: METRIC_GAME_TYPES[event.target.value] || '',
                            leaderboardId: '',
                        })
                    }
                >
                    {METRICS.map((metric) => (
                        <option key={metric} value={metric}>
                            {t(`challenges.metric.${metric}.label`)}
                        </option>
                    ))}
                </Select>
            </Field>
            <Field label={t('challenges.target')}>
                <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={1000}
                    value={form.target}
                    onChange={set('target')}
                    required
                />
            </Field>
            {!fixedGame && (
                <Field label={t('challenges.game')}>
                    <Select
                        value={form.gameType}
                        onChange={(event) =>
                            setForm({ ...form, gameType: event.target.value, leaderboardId: '' })
                        }
                    >
                        <option value="">{t('challenges.anyGame')}</option>
                        {gameOptions.map((game) => (
                            <option key={game.id} value={game.id}>
                                {label(game.name)}
                            </option>
                        ))}
                    </Select>
                </Field>
            )}
            {leaderboardOptions.length > 1 && (
                <Field label={t('challenges.leaderboard')}>
                    <Select value={form.leaderboardId} onChange={set('leaderboardId')}>
                        <option value="">{t('challenges.anyLeaderboard')}</option>
                        {leaderboardOptions.map((entry) => (
                            <option key={entry.id} value={entry.id}>
                                {entry.name}
                            </option>
                        ))}
                    </Select>
                </Field>
            )}
            <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
                <div className="grow">
                    <Field label={t('challenges.starts')}>
                        <Input
                            type="date"
                            value={form.startsAt}
                            onChange={set('startsAt')}
                            required
                        />
                    </Field>
                </div>
                <div className="grow">
                    <Field label={t('challenges.ends')}>
                        <Input
                            type="date"
                            value={form.endsAt}
                            min={form.startsAt}
                            onChange={set('endsAt')}
                            required
                        />
                    </Field>
                </div>
            </div>
            <Field label={t('challenges.description')}>
                <Textarea value={form.description} onChange={set('description')} maxLength={2000} />
            </Field>
        </FormSheet>
    );
};

export const ChallengeForm = whenOpen(ChallengeFormBody);
