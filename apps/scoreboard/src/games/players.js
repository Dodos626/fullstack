// The short name used in sentences ("Anna chooses"): first name, else the display name.
export const firstNameOf = (player) => player?.firstName || player?.displayName;
