const test = require('node:test');
const assert = require('node:assert/strict');
const {
    canManageDecks,
    normalizeDeck,
    deckLabel,
    deckMatches,
    assertDeckSelection,
    sameDeckIdentity,
} = require('../modules/scoreboard/scoreboard.decks');

test('only the linked owner or an admin manages decks, never another member or creator', () => {
    const player = { id: 2, userId: 7, createdById: 8 };
    assert.equal(canManageDecks({ id: 7, role: 'user' }, player), true);
    assert.equal(canManageDecks({ id: 8, role: 'scoreboard' }, player), false);
    assert.equal(canManageDecks(null, player), false);
    assert.equal(canManageDecks({ id: 8, role: 'scoreboard_admin' }, player), true);
    assert.equal(
        canManageDecks({ id: 8, role: 'scoreboard' }, { userId: null, createdById: 8 }),
        false
    );
});
test('new assignments reject archived or contradictory identities; historical snapshots survive changes', () => {
    const board = { gameType: 'fab', format: 'cc' };
    const deck = { id: 8, playerId: 1, ...board, meta: { hero: 'Bravo' }, archived: false };
    const row = { playerId: 1, meta: { hero: 'Bravo', savedDeckId: 8 } };
    assert.doesNotThrow(() => assertDeckSelection(deck, row, board));
    assert.throws(
        () => assertDeckSelection({ ...deck, archived: true }, row, board),
        /active deck/
    );
    assert.throws(
        () =>
            assertDeckSelection(
                deck,
                { ...row, meta: { hero: 'Dorinthea', savedDeckId: 8 } },
                board
            ),
        /changed/
    );
    const changed = { ...deck, archived: true, meta: { hero: 'Oldhim' } };
    assert.doesNotThrow(() => assertDeckSelection(changed, row, board, [row]));
    assert.throws(() =>
        assertDeckSelection(
            changed,
            { ...row, meta: { hero: 'Dorinthea', savedDeckId: 8 } },
            board,
            [row]
        )
    );
    assert.throws(() => assertDeckSelection({ ...changed, playerId: 2 }, row, board, [row]));
});
test('Commander identity treats colour order and missing optional partner consistently', () => {
    assert.equal(
        sameDeckIdentity(
            'mtg',
            'commander',
            { commander: 'Atraxa', colors: ['U', 'G'] },
            { commander: 'Atraxa', partner: '', colors: ['G', 'U'] }
        ),
        true
    );
    assert.equal(
        sameDeckIdentity(
            'mtg',
            'commander',
            { commander: 'Atraxa', colors: ['U'] },
            { commander: 'Atraxa', colors: ['G'] }
        ),
        false
    );
    assert.equal(
        sameDeckIdentity('mtg', 'commander', { commander: 'A', partner: 'B' }, { commander: 'A' }),
        false
    );
});
test('rematches keep details but require a new saved-deck selection', async () => {
    const { rematchState } = await import('../../apps/scoreboard/src/forms/record/state.js');
    const original = {
        shape: '1v1',
        participants: [{ playerId: 1, player: { id: 1 }, meta: { hero: 'Bravo', savedDeckId: 8 } }],
    };
    const next = rematchState({}, original);
    assert.deepEqual(next.participantMeta[1], { hero: 'Bravo' });
    assert.equal(original.participants[0].meta.savedDeckId, 8);
});
test('deck identities require a commander or hero and a matching format', () => {
    // Without a nickname the deck follows its hero, including after the hero changes.
    const unnamed = normalizeDeck({ gameType: 'fab', format: 'cc', meta: { hero: 'Bravo' } });
    assert.equal(unnamed.name, '');
    assert.equal(deckLabel(unnamed), 'Bravo');
    assert.equal(deckLabel({ ...unnamed, meta: { hero: 'Dorinthea' } }), 'Dorinthea');
    assert.equal(
        deckLabel({ name: '', meta: { commander: 'Tymna', partner: 'Thrasios' } }),
        'Tymna + Thrasios'
    );
    assert.equal(deckLabel({ name: 'Blink', meta: { commander: 'Atraxa' } }), 'Blink');
    assert.throws(() => normalizeDeck({ gameType: 'mtg', format: 'cc', meta: { hero: 'Bravo' } }));
    assert.throws(() => normalizeDeck({ gameType: 'catan', format: 'standard', meta: {} }));
    assert.throws(() => normalizeDeck({ gameType: 'mtg', format: 'commander', meta: {} }));
    const deck = normalizeDeck({
        gameType: 'mtg',
        format: 'commander',
        name: 'My deck',
        meta: { commander: 'Atraxa', colors: ['W', 'U', 'B', 'G'], arbitrary: 'discard' },
    });
    assert.equal(deck.meta.arbitrary, undefined);
});
test('match references cannot select another player’s deck or another format', () => {
    const deck = { playerId: 1, gameType: 'fab', format: 'cc' };
    assert.equal(deckMatches(deck, 1, { gameType: 'fab', format: 'cc' }), true);
    assert.equal(deckMatches(deck, 2, { gameType: 'fab', format: 'cc' }), false);
    assert.equal(deckMatches(deck, 1, { gameType: 'fab', format: 'blitz' }), false);
});

test('saved decks for constructed Magic, Twilight Imperium and Dune, with a decklist link', () => {
    const modern = normalizeDeck({
        gameType: 'mtg',
        format: 'duel',
        link: 'https://moxfield.com/decks/abc',
        meta: { deck: 'Burn', colors: ['R'], commander: 'ignored' },
    });
    assert.deepEqual(modern.meta, { deck: 'Burn', colors: ['R'] });
    assert.equal(deckLabel({ ...modern, name: '' }), 'Burn');
    assert.throws(() =>
        normalizeDeck({ gameType: 'mtg', format: 'duel', meta: { colors: ['R'] } })
    );
    assert.throws(() =>
        normalizeDeck({
            gameType: 'mtg',
            format: 'duel',
            link: 'http://x.com/d',
            meta: { deck: 'Burn' },
        })
    );
    assert.throws(() =>
        normalizeDeck({
            gameType: 'mtg',
            format: 'duel',
            link: 'javascript:alert(1)',
            meta: { deck: 'B' },
        })
    );
    const ti4 = normalizeDeck({
        gameType: 'ti4',
        format: 'standard',
        meta: { faction: 'The Arborec' },
    });
    assert.equal(deckLabel({ ...ti4, name: '' }), 'The Arborec');
    assert.throws(() =>
        normalizeDeck({ gameType: 'ti4', format: 'standard', meta: { faction: 'Nope' } })
    );
    const dune = normalizeDeck({
        gameType: 'dune',
        format: 'imperium',
        meta: { leader: 'Paul Atreides' },
    });
    assert.equal(deckLabel({ ...dune, name: 'Spice' }), 'Spice');
    assert.equal(
        sameDeckIdentity(
            'mtg',
            'duel',
            { deck: 'Burn', colors: ['R', 'W'] },
            { deck: 'Burn ', colors: ['W', 'R'] }
        ),
        true
    );
    assert.equal(sameDeckIdentity('mtg', 'duel', { deck: 'Burn' }, { deck: 'Zoo' }), false);
});
