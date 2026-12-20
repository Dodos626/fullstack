import { useApi } from '../../hooks/useApi';
import { useI18n } from '../../i18n/I18nContext';
import { Chip, ChipRow } from '../../components/ui';

const IDENTITY_KEYS = ['commander', 'partner', 'hero', 'colors', 'savedDeckId'];

const withoutIdentity = (value) =>
    Object.fromEntries(Object.entries(value).filter(([key]) => !IDENTITY_KEYS.includes(key)));

export const SavedDeckPicker = ({ player, leaderboard, value = {}, onChange }) => {
    const { t } = useI18n();
    const supported =
        leaderboard.gameType === 'fab' ||
        (leaderboard.gameType === 'mtg' && leaderboard.format === 'commander');
    const state = useApi(supported ? `/scoreboard/players/${player.id}/decks` : null);
    const decks = (state.data?.decks || []).filter(
        (deck) =>
            !deck.archived &&
            deck.gameType === leaderboard.gameType &&
            deck.format === leaderboard.format
    );
    if (!supported) return null;
    if (state.error && !state.data)
        return (
            <span className="small muted" role="status">
                {t('decks.loadError')}
            </span>
        );
    // Hold the line while decks load, so the fields below don't jump when chips appear.
    if (state.loading && !state.data)
        return (
            <span className="small muted" role="status">
                {t('decks.loading')}
            </span>
        );
    if (!decks.length && !value.savedDeckId) return null;
    return (
        <div className="stack" style={{ gap: 6 }}>
            {value.savedDeckId && (
                <span className="small muted">
                    {t('decks.recordedSelection', {
                        name: [value.commander || value.hero, value.partner]
                            .filter(Boolean)
                            .join(' + '),
                    })}
                </span>
            )}
            <span className="small muted">
                {t('decks.playerDecks', { name: player.firstName || player.displayName })}
            </span>
            <ChipRow>
                {decks.map((deck) => (
                    <Chip
                        key={deck.id}
                        active={value.savedDeckId === deck.id}
                        aria-pressed={value.savedDeckId === deck.id}
                        onClick={() =>
                            value.savedDeckId !== deck.id &&
                            onChange({
                                ...withoutIdentity(value),
                                ...deck.meta,
                                savedDeckId: deck.id,
                            })
                        }
                    >
                        {deck.label || deck.name}
                    </Chip>
                ))}
                <Chip
                    active={!value.savedDeckId}
                    aria-pressed={!value.savedDeckId}
                    // Leaving a saved deck clears its details; with none selected, whatever is
                    // typed or carried over below stays as it is.
                    onClick={() => value.savedDeckId && onChange(withoutIdentity(value))}
                >
                    {t(
                        leaderboard.gameType === 'fab'
                            ? 'decks.anotherHero'
                            : 'decks.anotherCommander'
                    )}
                </Chip>
            </ChipRow>
        </div>
    );
};
