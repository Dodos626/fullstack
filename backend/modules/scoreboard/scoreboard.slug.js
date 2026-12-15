// prettier-ignore
const GREEK = {
    α: 'a', ά: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', έ: 'e', ζ: 'z', η: 'i', ή: 'i',
    θ: 'th', ι: 'i', ί: 'i', ϊ: 'i', ΐ: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x',
    ο: 'o', ό: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', ύ: 'y', ϋ: 'y',
    ΰ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o', ώ: 'o',
};

const DIGRAPHS = [
    [/ου|ού/g, 'ou'],
    [/αι|αί/g, 'ai'],
    [/ει|εί/g, 'ei'],
    [/οι|οί/g, 'oi'],
    [/μπ/g, 'b'],
    [/ντ/g, 'nt'],
];

const slugify = (value) =>
    DIGRAPHS.reduce(
        (text, [pattern, latin]) => text.replace(pattern, latin),
        String(value || '').toLowerCase()
    )
        .split('')
        .map((char) => GREEK[char] ?? char)
        .join('')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);

module.exports = { slugify };
