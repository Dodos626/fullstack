import tstyles from '../Tournament.module.css';
import { Section } from '../../components/ui';
import { useI18n } from '../../i18n/I18nContext';
import { isElimination } from '../../games/tournament';

const systemOf = (structure) =>
    structure.structure === 'roundrobin'
        ? ['h2h', 'gwp', 'omwp']
        : structure.scoring === 'vp'
          ? ['totalVp', 'vpShare', 'seconds']
          : structure.scoring === 'fab'
            ? ['cmp', 'mlp']
            : structure.structure === 'pods'
              ? ['omwp', 'mwp']
              : ['omwp', 'gwp', 'ogwp'];

// Tiebreakers are shown to 2 decimals but compared unrounded.
// VP and second places are counts; everything else is a percentage.
const formatValue = (value, key) =>
    value === undefined || value === null
        ? '–'
        : key === 'totalVp' || key === 'seconds' || key === 'h2h'
          ? String(value)
          : `${(value * 100).toFixed(2)}`;

export const Tiebreakers = ({ data }) => {
    const { t } = useI18n();
    const rows = data.standings.filter((row) => row.games > 0);
    if (!rows.length || data.structure.structure === 'manual' || isElimination(data.structure)) {
        return null;
    }
    const system = systemOf(data.structure);
    return (
        <Section title={t('structure.tiebreakers')}>
            <div className={tstyles.tbTable} role="table" aria-label={t('structure.tiebreakers')}>
                <div role="row" className={tstyles.tbHead}>
                    <span role="columnheader">#</span>
                    <span role="columnheader">
                        <span className="visually-hidden">{t('elim.player')}</span>
                    </span>
                    <span role="columnheader">{t('leaderboard.points')}</span>
                    {system.map((key) => (
                        <span role="columnheader" key={key}>
                            {t(`structure.tb.${key}`)}
                        </span>
                    ))}
                </div>
                {rows.map((row) => (
                    <div role="row" key={row.playerId} className={tstyles.tbRow}>
                        <span role="cell">{row.rank}</span>
                        <span role="cell" className="ellipsis">
                            {row.player?.displayName}
                        </span>
                        <strong role="cell">{row.points}</strong>
                        {system.map((key) => (
                            <span role="cell" key={key} className="tabular">
                                {formatValue(row.tiebreakers?.[key], key)}
                            </span>
                        ))}
                    </div>
                ))}
            </div>
        </Section>
    );
};
