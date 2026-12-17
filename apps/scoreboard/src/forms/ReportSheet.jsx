import { useState } from 'react';
import styles from '../pages/Tournament.module.css';
import { Sheet } from '../components/Sheet';
import { Button, ErrorBox, Field, Textarea, useToast } from '../components/ui';
import { Icon } from '../components/Icon';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useSubmit } from './useSubmit';
import { whenOpen } from './whenOpen';
import { reportOf, reportSummary, reporterName } from '../games/report';

// The result another player reported for this table: confirm it (it is then recorded),
// dispute it, or report it differently. The organiser sees the same sheet and may also
// edit the result directly.
const ReportSheetBody = ({ open, game, mine, organiser, onClose, onSaved, onReport, onEdit }) => {
    const { t, relative } = useI18n();
    const toast = useToast();
    const report = reportOf(game);
    const [disputing, setDisputing] = useState(false);
    const [note, setNote] = useState('');
    const { busy, error, run } = useSubmit(async (action) => {
        const saved = await api.post(
            `/scoreboard/games/${game.id}/report/${action}`,
            action === 'dispute' ? { note } : undefined
        );
        toast(t(action === 'confirm' ? 'report.confirmed' : 'report.disputedToast'));
        onSaved?.(saved);
    });

    if (!report) {
        return null;
    }
    // The player who reported it waits; anyone else at the table (or the organiser) answers.
    const canAnswer = organiser || !mine;
    const disputedBy =
        report.disputed &&
        game.participants.find((entry) => entry.playerId === report.disputed.by)?.player;

    return (
        <Sheet
            open={open}
            title={`${t('report.reported')} · ${t('game.table')} ${game.tableNumber ?? ''}`}
            onClose={onClose}
        >
            <div className="stack-lg">
                <ErrorBox error={error} />
                <div className={styles.reportCard}>
                    <span className="small muted">
                        {t('report.reportedBy', {
                            name: reporterName(game, report),
                            when: relative(report.at),
                        })}
                    </span>
                    <strong className={styles.reportResult}>
                        {reportSummary(game, report, t)}
                    </strong>
                    {report.disputed && (
                        <span className={styles.disputeLine}>
                            <Icon name="shield" size={16} />
                            {t('report.disputedBy', {
                                name:
                                    disputedBy?.firstName ||
                                    disputedBy?.displayName ||
                                    t('report.organiser'),
                            })}
                            {report.disputed.note ? ` · “${report.disputed.note}”` : ''}
                        </span>
                    )}
                </div>

                {disputing ? (
                    <div className="stack">
                        <Field label={t('report.noteLabel')} hint={t('report.noteHint')}>
                            <Textarea
                                rows={2}
                                maxLength={300}
                                value={note}
                                onChange={(event) => setNote(event.target.value)}
                            />
                        </Field>
                        <div className={styles.reportActions}>
                            <Button onClick={() => setDisputing(false)}>
                                {t('common.cancel')}
                            </Button>
                            <Button variant="danger" disabled={busy} onClick={() => run('dispute')}>
                                {t('report.dispute')}
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="stack">
                        {canAnswer ? (
                            <Button
                                variant="primary"
                                block
                                disabled={busy}
                                onClick={() => run('confirm')}
                            >
                                <Icon name="check" />
                                {busy ? t('common.saving') : t('report.confirm')}
                            </Button>
                        ) : (
                            <p className="small muted" style={{ textAlign: 'center' }}>
                                {t('report.waitingHint')}
                            </p>
                        )}
                        <div className={styles.reportActions}>
                            {canAnswer && !report.disputed && (
                                <Button disabled={busy} onClick={() => setDisputing(true)}>
                                    <Icon name="shield" />
                                    {t('report.dispute')}
                                </Button>
                            )}
                            {organiser ? (
                                <Button disabled={busy} onClick={onEdit}>
                                    <Icon name="edit" />
                                    {t('report.edit')}
                                </Button>
                            ) : (
                                <Button disabled={busy} onClick={onReport}>
                                    <Icon name="edit" />
                                    {t('report.reportAgain')}
                                </Button>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </Sheet>
    );
};

export const ReportSheet = whenOpen(ReportSheetBody);
