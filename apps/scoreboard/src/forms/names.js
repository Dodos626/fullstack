// Lower-case and strip accents so "Γιώργος" matches "γιωργος".
export const normalize = (value) =>
    String(value || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '');

export const usernameFor = (firstName, lastName, max = 40) =>
    normalize(`${firstName}${lastName ? `.${lastName}` : ''}`)
        .replace(/[^\p{L}\p{N}._-]+/gu, '')
        .slice(0, max);
