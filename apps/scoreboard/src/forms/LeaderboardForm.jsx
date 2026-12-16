import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Button,
    Field,
    Input,
    Segmented,
    Select,
    Textarea,
    useConfirm,
    useToast,
} from '../components/ui';
import { Icon } from '../components/Icon';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useGames } from '../games/GamesContext';
import { useSubmit } from './useSubmit';
import { FormSheet } from './FormSheet';
import { whenOpen } from './whenOpen';

const toForm = (points = {}) => ({
    win: points.win ?? 3,
    draw: points.draw ?? 1,
    loss: points.loss ?? 0,
    participation: points.participation ?? 0,
    placement: (points.placement || []).join(', '),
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
                points: toForm(leaderboard.pointsConfig),
                active: leaderboard.active,
            };
        }
        const game = games[0];
        const format = game?.formats[0];
        return {
            name: '',
            slug: '',
            description: '',
            gameType: game?.id || '',
            format: format?.id || '',
            defaultShape: format?.defaultShape || '1v1',
            tags: game ? game.id : '',
            points: toForm(format?.points),
            active: true,
        };
    });

    const game = useMemo(() => games.find((entry) => entry.id === form?.gameType), [games, form]);
    const format = form ? getFormat(form.gameType, form.format) : null;

    const { busy, error, run } = useSubmit(async () => {
        const placement = form.points.placement
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean)
            .map(Number);
        const body = {
            name: form.name,
            description: form.description,
            format: form.format,
            defaultShape: form.defaultShape,
            tags: form.tags
                .split(',')
                .map((tag) => tag.trim().toLowerCase())
                .filter(Boolean),
            pointsConfig: {
                win: Number(form.points.win),
                draw: Number(form.points.draw),
                loss: Number(form.points.loss),
                participation: Number(form.points.participation),
                ...(placement.length ? { placement } : {}),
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

    const chooseFormat = (gameType, formatId) => {
        const next = getFormat(gameType, formatId);
        setForm({
            ...form,
            gameType,
            format: formatId,
            defaultShape: next?.defaultShape || form.defaultShape,
            points: leaderboard ? form.points : toForm(next?.points),
            name:
                form.name ||
                (next
                    ? `${label(games.find((entry) => entry.id === gameType)?.shortName)} ${label(next.name)}`
                    : ''),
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
            {!leaderboard && (
                <Field label={t('leaderboard.game')}>
                    <Segmented
                        value={form.gameType}
                        onChange={(gameType) => {
                            const first = games.find((entry) => entry.id === gameType)?.formats[0];
                            chooseFormat(gameType, first?.id);
                        }}
                        options={games.map((entry) => ({
                            value: entry.id,
                            label: label(entry.shortName || entry.name),
                        }))}
                    />
                </Field>
            )}
            <Field label={t('leaderboard.format')}>
                <Select
                    value={form.format}
                    onChange={(event) => chooseFormat(form.gameType, event.target.value)}
                >
                    {game?.formats.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                            {label(entry.name)}
                        </option>
                    ))}
                </Select>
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
                {format?.shapes.includes('ffa') && (
                    <Field
                        label={t('leaderboard.placementPoints')}
                        hint={t('leaderboard.placementHint')}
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
