import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Field, Input, Segmented, Textarea, useConfirm, useToast } from '../components/ui';
import { Icon } from '../components/Icon';
import { GameMark } from '../components/GameMark';
import styles from './LeaderboardForm.module.css';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { useSubmit } from './useSubmit';
import { FormSheet } from './FormSheet';
import { whenOpen } from './whenOpen';

const toForm = (points = {}, format) => ({
    win: points.win ?? 3,
    draw: points.draw ?? 1,
    loss: points.loss ?? 0,
    participation: points.participation ?? 0,
    placement: (points.placement || []).join(', '),
    bestOf: points.bestOf ?? format?.bestOf ?? null,
});

const LeaderboardFormBody = ({ open, leaderboard, onClose, onSaved }) => {
    const { t, label } = useI18n();
    const { games, getFormat } = useGames();
    const toast = useToast();
    const confirm = useConfirm();
    const navigate = useNavigate();
    const [deleting, setDeleting] = useState(false);
    const [form, setForm] = useState(() => {
        if (leaderboard) {
            return {
                name: leaderboard.name,
                slug: leaderboard.slug,
                description: leaderboard.description || '',
                gameType: leaderboard.gameType,
                format: leaderboard.format,
                defaultShape: leaderboard.defaultShape,
                tags: leaderboard.tags.join(', '),
                points: toForm(
                    leaderboard.pointsConfig,
                    getFormat(leaderboard.gameType, leaderboard.format)
                ),
                active: leaderboard.active,
                mode: leaderboard.mode || 'competitive',
            };
        }
        const game = games[0];
        const format = game?.formats.find((entry) => !entry.legacy);
        return {
            name: '',
            slug: '',
            description: '',
            gameType: game?.id || '',
            format: format?.id || '',
            defaultShape: format?.defaultShape || '1v1',
            tags: game ? game.id : '',
            points: toForm(format?.points, format),
            active: true,
            mode: 'competitive',
        };
    });

    const game = useMemo(() => games.find((entry) => entry.id === form?.gameType), [games, form]);
    const format = form ? getFormat(form.gameType, form.format) : null;
    // Retired formats stay on existing leaderboards but are not offered for new ones.
    const offered = (entry) => entry.formats.filter((option) => !option.legacy);

    const { busy, error, run } = useSubmit(async () => {
        const placement = form.points.placement
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean)
            .map(Number);
        const body = {
            mode: form.mode,
            name: form.name,
            description: form.description,
            defaultShape: form.defaultShape,
            tags: form.tags
                .split(',')
                .map((tag) => tag.trim().toLowerCase())
                .filter(Boolean),
            pointsConfig: {
                win: form.mode === 'casual' ? 1 : Number(form.points.win),
                draw: form.mode === 'casual' ? 0 : Number(form.points.draw),
                loss: form.mode === 'casual' ? 0 : Number(form.points.loss),
                participation: form.mode === 'casual' ? 0 : Number(form.points.participation),
                ...(form.mode !== 'casual' && placement.length ? { placement } : {}),
                ...(format?.bestOf && form.points.bestOf
                    ? { bestOf: Number(form.points.bestOf) }
                    : {}),
            },
            ...(form.slug ? { slug: form.slug } : {}),
        };
        const saved = leaderboard
            ? await api.patch(`/scoreboard/leaderboards/${leaderboard.id}`, {
                  ...body,
                  active: form.active,
              })
            : await api.post('/scoreboard/leaderboards', {
                  ...body,
                  gameType: form.gameType,
                  format: form.format,
              });
        toast(t('common.saved'));
        onClose();
        onSaved?.(saved);
    });

    const remove = async () => {
        if (
            !(await confirm({
                title: t('leaderboard.deleteTitle', { name: leaderboard.name }),
                body: t('leaderboard.deleteBody'),
                confirmLabel: t('common.delete'),
                danger: true,
            }))
        ) {
            return;
        }
        setDeleting(true);
        try {
            await api.delete(`/scoreboard/leaderboards/${leaderboard.id}`);
            navigate('/', { replace: true });
            onClose();
            toast(t('leaderboard.deleted', { name: leaderboard.name }));
        } catch (caught) {
            setDeleting(false);
            toast.error(caught);
        }
    };

    const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
    const setPoints = (key) => (event) =>
        setForm({ ...form, points: { ...form.points, [key]: event.target.value } });

    // Suggested name, e.g. "MTG Commander" or "Catan"; kept in sync until edited by hand.
    const suggestedName = (gameType, formatId) => {
        const entry = games.find((option) => option.id === gameType);
        const next = getFormat(gameType, formatId);
        if (!entry || !next) {
            return '';
        }
        // "MTG Commander", "Dune Uprising"; games with one format use the game's name.
        return offered(entry).length > 1
            ? `${label(entry.shortName || entry.name)} ${label(next.name)}`
            : label(entry.name);
    };

    const chooseFormat = (gameType, formatId) => {
        const next = getFormat(gameType, formatId);
        const autoName = !form.name || form.name === suggestedName(form.gameType, form.format);
        setForm({
            ...form,
            gameType,
            format: formatId,
            defaultShape: next?.defaultShape || form.defaultShape,
            points: leaderboard ? form.points : toForm(next?.points, next),
            tags: leaderboard || form.tags !== form.gameType ? form.tags : gameType,
            name: autoName ? suggestedName(gameType, formatId) : form.name,
        });
    };

    return (
        <FormSheet
            open={open}
            title={leaderboard ? t('leaderboard.edit') : t('place.newLeaderboard')}
            onClose={onClose}
            onSubmit={run}
            busy={busy}
            error={error}
        >
            {leaderboard ? (
                // The game and format are fixed once the leaderboard exists.
                <div className={styles.locked}>
                    <GameMark
                        gameType={leaderboard.gameType}
                        format={leaderboard.format}
                        variant="logo"
                        size={32}
                    />
                    <span className="grow">
                        <strong style={{ display: 'block' }}>{label(game?.name)}</strong>
                        <span className="small muted">{label(format?.name)}</span>
                    </span>
                    <Icon name="lock" size={18} label={t('leaderboard.lockedHint')} />
                </div>
            ) : (
                <>
                    <div
                        className={styles.games}
                        role="radiogroup"
                        aria-label={t('leaderboard.game')}
                    >
                        {games.map((entry) => (
                            <button
                                key={entry.id}
                                type="button"
                                role="radio"
                                aria-checked={entry.id === form.gameType}
                                className={`${styles.game} ${entry.id === form.gameType ? styles.gameActive : ''}`}
                                onClick={() =>
                                    entry.id !== form.gameType &&
                                    chooseFormat(entry.id, offered(entry)[0]?.id)
                                }
                            >
                                <span className={styles.gameLogo}>
                                    <GameMark
                                        gameType={entry.id}
                                        format={offered(entry)[0]?.id}
                                        variant="logo"
                                        size={34}
                                    />
                                </span>
                                <span className={styles.gameName}>{label(entry.name)}</span>
                            </button>
                        ))}
                    </div>
                    {game && offered(game).length > 1 && (
                        <Field label={t('leaderboard.format')}>
                            <Segmented
                                value={form.format}
                                onChange={(formatId) => chooseFormat(form.gameType, formatId)}
                                options={offered(game).map((entry) => ({
                                    value: entry.id,
                                    label: label(entry.name),
                                }))}
                            />
                        </Field>
                    )}
                    <p className="small muted">{t('leaderboard.lockedHint')}</p>
                </>
            )}
            <Field
                label={t('leaderboard.mode')}
                hint={form.mode === 'casual' ? t('leaderboard.casualHint') : undefined}
            >
                <Segmented
                    value={form.mode}
                    onChange={(mode) => setForm({ ...form, mode })}
                    options={[
                        { value: 'competitive', label: t('leaderboard.competitive') },
                        { value: 'casual', label: t('leaderboard.casual') },
                    ]}
                />
            </Field>
            <Field label={t('common.name')}>
                <Input
                    value={form.name}
                    onChange={set('name')}
                    required
                    minLength={2}
                    maxLength={120}
                />
            </Field>
            {format && format.shapes.length > 1 && (
                <Field label={t('leaderboard.defaultShape')}>
                    <Segmented
                        value={form.defaultShape}
                        onChange={(defaultShape) => setForm({ ...form, defaultShape })}
                        options={format.shapes.map((shape) => ({
                            value: shape,
                            label: t(`shape.${shape}`),
                        }))}
                    />
                </Field>
            )}
            <Field label={t('common.tags')} hint={t('common.tagsHint')}>
                <Input value={form.tags} onChange={set('tags')} autoCapitalize="none" />
            </Field>
            {format?.bestOf && (
                <Field label={t('match.matchLength')} hint={t('match.matchLengthHint')}>
                    <Segmented
                        value={Number(form.points.bestOf || format.bestOf)}
                        onChange={(bestOf) =>
                            setForm({ ...form, points: { ...form.points, bestOf } })
                        }
                        options={[1, 3, 5].map((n) => ({ value: n, label: `Bo${n}` }))}
                    />
                </Field>
            )}
            {form.mode !== 'casual' && (
                <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
                    <legend className="small" style={{ fontWeight: 700, marginBottom: 8 }}>
                        {t('leaderboard.pointsRules')}
                    </legend>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                        {['win', 'draw', 'loss', 'participation'].map((key) => (
                            <Field key={key} label={t(`leaderboard.${key}`)}>
                                <Input
                                    type="number"
                                    inputMode="numeric"
                                    value={form.points[key]}
                                    onChange={setPoints(key)}
                                    min={-100}
                                    max={100}
                                    required
                                />
                            </Field>
                        ))}
                    </div>
                    {(format?.shapes.includes('ffa') || format?.scored) && (
                        <Field
                            label={t('leaderboard.placementPoints')}
                            hint={t(
                                format?.scored
                                    ? 'leaderboard.placementScoredHint'
                                    : 'leaderboard.placementHint'
                            )}
                        >
                            <Input
                                value={form.points.placement}
                                onChange={setPoints('placement')}
                                inputMode="numeric"
                                pattern="\s*-?\d+(\s*,\s*-?\d+)*\s*"
                            />
                        </Field>
                    )}
                </fieldset>
            )}
            <Field label={t('common.description')}>
                <Textarea value={form.description} onChange={set('description')} maxLength={2000} />
            </Field>
            <Field label={t('common.shortLink')} hint={t('common.shortLinkHint')}>
                <Input
                    value={form.slug}
                    onChange={set('slug')}
                    pattern="[a-z0-9]+(-[a-z0-9]+)*"
                    autoCapitalize="none"
                />
            </Field>
            {leaderboard && (
                <Segmented
                    value={form.active}
                    onChange={(active) => setForm({ ...form, active })}
                    options={[
                        { value: true, label: t('common.active') },
                        { value: false, label: t('common.inactive') },
                    ]}
                />
            )}
            {leaderboard && (
                <Button variant="danger" block disabled={busy || deleting} onClick={remove}>
                    <Icon name="trash" />
                    {t('leaderboard.delete')}
                </Button>
            )}
        </FormSheet>
    );
};

export const LeaderboardForm = whenOpen(LeaderboardFormBody);
