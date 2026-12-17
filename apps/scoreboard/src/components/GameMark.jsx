import styles from './GameMark.module.css';
import { Icon } from './Icon';
import { getPresentation, logoFor } from '../games/presentation';

// A game's visual mark. `variant="logo"` shows the wide game logo (scoreboard cards, page
// headers, the game picker); `variant="emblem"` a square mark for icon-sized spots. Games
// without the image fall back to their icon in the game's accent colour.
export const GameMark = ({ gameType, format, variant = 'emblem', size = 20, title, className }) => {
    const presentation = getPresentation(gameType);
    const src = variant === 'logo' ? logoFor(gameType, format) : presentation.emblem;

    // Single-colour emblems (Catan) are painted in the game's accent so they show on any theme.
    if (variant !== 'logo' && src && presentation.tintEmblem) {
        return (
            <span
                role={title ? 'img' : undefined}
                aria-label={title}
                aria-hidden={title ? undefined : 'true'}
                className={`${styles.tinted} ${className || ''}`}
                style={{
                    width: size,
                    height: size,
                    color: presentation.accent,
                    WebkitMaskImage: `url(${src})`,
                    maskImage: `url(${src})`,
                }}
            />
        );
    }

    if (!src) {
        return (
            <Icon
                name={presentation.icon}
                size={size}
                className={className}
                style={{ color: presentation.accent }}
                label={title}
            />
        );
    }

    const plate = presentation.plate
        ? styles.plate
        : presentation.lightPlate
          ? styles.lightPlate
          : '';

    return (
        <img
            src={src}
            alt={title || ''}
            aria-hidden={title ? undefined : 'true'}
            className={`${variant === 'logo' ? styles.logo : styles.emblem} ${plate} ${className || ''}`}
            // Logos keep their aspect ratio inside `size` high and the parent's width.
            style={variant === 'logo' ? { maxHeight: size } : { width: size, height: size }}
            loading="lazy"
            decoding="async"
            draggable="false"
        />
    );
};
