import { useState } from 'react';
import { Sheet } from '../components/Sheet';
import { Button, Field, Input, useToast } from '../components/ui';
import { Icon } from '../components/Icon';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { whenOpen } from './whenOpen';

const rowsFrom = (prizes) =>
    prizes.length ? prizes.map((entry) => ({ ...entry })) : [{ place: 1, prize: '' }];

// Organisers write a prize for each finishing place. Empty rows are left out on save.
const PrizesSheetBody = ({ open, tournament, onClose, onSaved }) => {
    const { t } = useI18n();
    const toast = useToast();
    const [rows, setRows] = useState(() => rowsFrom(tournament.prizes || []));
    const [busy, setBusy] = useState(false);

    const set = (index, patch) =>
        setRows(rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));
    const nextPlace = () => Math.max(0, ...rows.map((row) => Number(row.place) || 0)) + 1;
    const filled = rows.filter((row) => row.prize.trim());
    const places = filled.map((row) => Number(row.place));
    const duplicate = new Set(places).size !== places.length;

    const save = async () => {
        setBusy(true);
        try {
            const saved = await api.patch(`/scoreboard/tournaments/${tournament.id}`, {
                prizes: filled.map((row) => ({
                    place: Number(row.place),
                    prize: row.prize.trim(),
                })),
            });
            onSaved(saved);
        } catch (error) {
            toast.error(error);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Sheet
            open={open}
            title={t('prizes.title')}
            onClose={onClose}
            footer={
                <Button variant="primary" block onClick={save} disabled={busy || duplicate}>
                    {t('common.save')}
                </Button>
            }
        >
            <div className="stack" data-tour="prizesSheet">
                <p className="small muted">{t('prizes.hint')}</p>
                {rows.map((row, index) => (
                    <div key={index} className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
                        <div style={{ width: 84 }}>
                            <Field label={t('prizes.place')}>
                                <Input
                                    type="number"
                                    inputMode="numeric"
                                    min={1}
                                    max={64}
                                    value={row.place}
                                    onChange={(event) => set(index, { place: event.target.value })}
                                />
                            </Field>
                        </div>
                        <div className="grow">
                            <Field label={t('prizes.prize')}>
                                <Input
                                    value={row.prize}
                                    maxLength={80}
                                    placeholder={t('prizes.placeholder')}
                                    onChange={(event) => set(index, { prize: event.target.value })}
                                />
                            </Field>
                        </div>
                        <Button
                            variant="ghost"
                            aria-label={t('common.remove')}
                            onClick={() => setRows(rows.filter((_, at) => at !== index))}
                        >
                            <Icon name="x" size={18} />
                        </Button>
                    </div>
                ))}
                {duplicate && (
                    <p className="small" role="alert">
                        {t('prizes.duplicate')}
                    </p>
                )}
                {rows.length < 16 && (
                    <Button
                        size="small"
                        onClick={() => setRows([...rows, { place: nextPlace(), prize: '' }])}
                    >
                        <Icon name="plus" size={16} />
                        {t('prizes.add')}
                    </Button>
                )}
            </div>
        </Sheet>
    );
};

export const PrizesSheet = whenOpen(PrizesSheetBody);
