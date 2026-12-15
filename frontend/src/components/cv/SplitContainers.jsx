import styles from './SplitContainers.module.css';

const toRatio = (ratio) => {
    if (!Array.isArray(ratio) || ratio.length !== 2) {
        return { left: '1fr', right: '1fr' };
    }

    const leftValue = Number(ratio[0]);
    const rightValue = Number(ratio[1]);

    if (!Number.isFinite(leftValue) || !Number.isFinite(rightValue)) {
        return { left: '1fr', right: '1fr' };
    }

    const total = leftValue + rightValue;

    if (total <= 0) {
        return { left: '1fr', right: '1fr' };
    }

    return {
        left: `${leftValue / total}fr`,
        right: `${rightValue / total}fr`,
    };
};

const ratioClassNames = {
    '0.6fr/0.4fr': styles.ratioWideLeft,
    '0.4fr/0.6fr': styles.ratioWideRight,
    '0.5fr/0.5fr': null,
    '1fr/1fr': null,
};

export const SplitContainers = ({ sections = [] }) => {
    return (
        <div className={styles.splitContainers}>
            {sections.map((section, index) => {
                const { left, right } = toRatio(section.ratio);
                const ratioKey = `${left}/${right}`;
                const hasRatioClass = ratioKey in ratioClassNames;
                const isRightSticky = section.stickySide !== 'left';
                const showTitle = Boolean(section.title);
                const mobileOrderClass =
                    section.mobileStackOrder === 'right-first' ? styles.mobileRightFirst : null;
                const titleClassName = [styles.sectionTitle, section.titleClassName]
                    .filter(Boolean)
                    .join(' ');

                return (
                    <div key={section.id} className={styles.splitSection}>
                        {showTitle && (
                            <h2 className={titleClassName} style={section.titleStyle}>
                                {section.title}
                            </h2>
                        )}
                        <section
                            className={[
                                styles.splitRow,
                                ratioClassNames[ratioKey],
                                mobileOrderClass,
                            ]
                                .filter(Boolean)
                                .join(' ')}
                            style={
                                hasRatioClass
                                    ? undefined
                                    : { '--split-left': left, '--split-right': right }
                            }
                        >
                            <div
                                className={[
                                    styles.column,
                                    isRightSticky ? styles.mainColumn : styles.stickyColumn,
                                ]
                                    .filter(Boolean)
                                    .join(' ')}
                            >
                                {section.left}
                            </div>
                            <div
                                className={[
                                    styles.column,
                                    isRightSticky ? styles.stickyColumn : styles.mainColumn,
                                ]
                                    .filter(Boolean)
                                    .join(' ')}
                            >
                                {section.right}
                            </div>
                        </section>
                        {index < sections.length - 1 && <span className={styles.seperator} />}
                    </div>
                );
            })}
        </div>
    );
};
