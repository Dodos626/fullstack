import { Link } from 'react-router-dom';
import styles from './domain.module.css';

// One row of a `dstyles.list`: leading (avatar/icon), a title with an optional muted
// subtitle (plus any extra `children`), and trailing content. A link with `to`, a button
// with `onClick`, otherwise a div (or `as`).
export const ListRow = ({
    to,
    onClick,
    as,
    leading,
    title,
    subtitle,
    subtitleClassName = 'small muted',
    trailing,
    className,
    children,
    ...props
}) => {
    const Component = as || (to ? Link : onClick ? 'button' : 'div');
    return (
        <Component
            to={to}
            type={Component === 'button' ? 'button' : undefined}
            onClick={onClick}
            className={className ? `${styles.listItem} ${className}` : styles.listItem}
            {...props}
        >
            {leading}
            <span className="grow">
                {title !== undefined && <strong className={styles.title}>{title}</strong>}
                {subtitle !== undefined && <span className={subtitleClassName}>{subtitle}</span>}
                {children}
            </span>
            {trailing}
        </Component>
    );
};
