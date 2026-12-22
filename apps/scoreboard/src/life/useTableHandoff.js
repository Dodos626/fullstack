import { useEffect } from 'react';
import { useToast } from '../components/ui';
import { useI18n } from '../i18n/I18nContext';
import { reportOf } from '../games/report';
import { useLife } from './LifeContext';

// On a tournament page: a concluded life counter game for one of its tables opens that
// table's result (organiser) or report (player) with the counter's result. If the table
// changed meanwhile, says so and keeps the game: another player already reported (their
// report opens to review), it already has a result, or it is no longer in this tournament.
export const useTableHandoff = (data, { canEdit, openResult, openReport, openReview }) => {
    const { t } = useI18n();
    const toast = useToast();
    const { handoff, markRouted, release } = useLife();
    const tournamentId = data?.tournament?.id;

    useEffect(() => {
        if (!handoff || handoff.routed || !data || handoff.tournamentId !== tournamentId) {
            return;
        }
        markRouted();
        const game = data.rounds
            .flatMap((round) => round.games)
            .find((entry) => entry.id === handoff.gameId);
        if (!game) {
            release();
            toast.error(t('life.tableGone'));
            return;
        }
        if (game.status === 'completed') {
            release();
            toast.error(t('life.tableDone'));
            return;
        }
        if (reportOf(game)) {
            release();
            toast(t('life.tableReported'));
            openReview(game);
            return;
        }
        if (canEdit) {
            openResult(game);
        } else {
            openReport(game);
        }
    }, [
        handoff,
        data,
        tournamentId,
        canEdit,
        markRouted,
        release,
        openResult,
        openReport,
        openReview,
        t,
        toast,
    ]);
};
