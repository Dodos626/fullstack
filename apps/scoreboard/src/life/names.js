// A seat's name: the player's first name, or "Player 2" until someone is picked.
export const seatName = (seat, index, t) =>
    seat.player
        ? seat.player.firstName || seat.player.displayName || seat.player.username
        : t('life.seat', { n: index + 1 });
