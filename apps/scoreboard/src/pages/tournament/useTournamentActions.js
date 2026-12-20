import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useConfirm, useToast } from '../../components/ui';
import { api } from '../../api/client';
import { useI18n } from '../../i18n/I18nContext';
import { reportOf } from '../../games/report';

// The next unfinished table of the same round after `game` (by table number, wrapping).
const nextTableAfter = (data, game) => {
    const round = data?.rounds.find((entry) => entry.round === game.round);
    const open = (round?.games || []).filter(
        (entry) => entry.status !== 'completed' && entry.id !== game.id
    );
    return (
        [...open]
            .sort((a, b) => (a.tableNumber ?? 0) - (b.tableNumber ?? 0))
            .find((entry) => (entry.tableNumber ?? 0) > (game.tableNumber ?? 0)) ??
        open[0] ??
        null
    );
};

// Organiser actions of the tournament page and the open result sheets. `state` is the
// page's useApi result.
export const useTournamentActions = (id, state) => {
    const { t } = useI18n();
    const navigate = useNavigate();
    const toast = useToast();
    const confirm = useConfirm();
    const [busy, setBusy] = useState(false);
    const [openGame, setOpenGame] = useState(null);
    // A player's own table: { game, mode: 'report' | 'review' }; organisers review reports too.
    const [reporting, setReporting] = useState(null);
    // A saved table waiting for the reload that every save triggers: { game, from }.
    const [advancing, setAdvancing] = useState(null);

    const path = `/scoreboard/tournaments/${id}`;
    const confirmThen = (options, action) => async () => {
        if (await confirm(options)) {
            action();
        }
    };

    const call = async (request) => {
        setBusy(true);
        try {
            const next = await request();
            state.setData(next);
            return next;
        } catch (error) {
            toast.error(error);
            return null;
        } finally {
            setBusy(false);
        }
    };
    const update = (body) => call(() => api.patch(path, body));
    const pair = () => call(() => api.post(`${path}/pair`));

    const repair = confirmThen(
        {
            title: t('structure.repair'),
            body: t('structure.confirmRepair'),
            confirmLabel: t('structure.repair'),
            danger: true,
        },
        () => call(() => api.delete(`${path}/pair`))
    );

    const finishEarly = confirmThen(
        {
            title: t('structure.finishEarly'),
            body: t('structure.confirmFinish'),
            confirmLabel: t('tournament.finish'),
            danger: true,
        },
        () => update({ status: 'finished' })
    );

    const finish = confirmThen(
        {
            title: t('tournament.finishTitle'),
            body: t('tournament.finishBody'),
            confirmLabel: t('tournament.finish'),
        },
        () => update({ status: 'finished' })
    );

    const remove = confirmThen(
        {
            title: t('tournament.deleteTitle'),
            body: t('common.confirmDelete'),
            confirmLabel: t('common.delete'),
            danger: true,
        },
        async () => {
            try {
                await api.delete(path);
                navigate('/', { replace: true });
            } catch (error) {
                toast.error(error);
            }
        }
    );

    // Opens the next unreported table of the same round: its review when a player already
    // reported it, otherwise the result sheet.
    const afterResult = (data, game) => {
        const next = nextTableAfter(data, game);
        if (next && reportOf(next)) {
            setOpenGame(null);
            setReporting({ game: next, mode: 'review' });
        } else {
            setReporting(null);
            setOpenGame(next);
        }
    };

    // After a table is saved, moves on once the page's data has reloaded (saves reload
    // every open screen). A save queued offline moves on with the data at hand.
    const advance = (game, saved) => {
        if (saved?.queued) {
            afterResult(state.data, game);
        } else {
            setOpenGame(null);
            setReporting(null);
            setAdvancing({ game, from: state.data });
        }
    };
    if (advancing && state.data && state.data !== advancing.from) {
        setAdvancing(null);
        afterResult(state.data, advancing.game);
    }

    return {
        busy,
        setBusy,
        update,
        pair,
        repair,
        finishEarly,
        finish,
        remove,
        advance,
        openGame,
        setOpenGame,
        reporting,
        setReporting,
    };
};
