import { Component } from 'react';
import { useLocation } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import { Button } from './ui';

class Boundary extends Component {
    state = { error: null };

    static getDerivedStateFromError(error) {
        return { error };
    }

    componentDidCatch(error, info) {
        console.error(error, info?.componentStack);
    }

    componentDidUpdate(previous) {
        if (this.state.error && previous.resetKey !== this.props.resetKey) {
            this.setState({ error: null });
        }
    }

    render() {
        const { title, body, reloadLabel, children } = this.props;

        if (!this.state.error) {
            return children;
        }

        return (
            <div
                role="alert"
                className="stack"
                style={{
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: '60dvh',
                    padding: 24,
                    textAlign: 'center',
                }}
            >
                <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{title}</h1>
                <p className="muted" style={{ margin: 0, maxWidth: 420 }}>
                    {body}
                </p>
                <Button variant="primary" onClick={() => window.location.reload()}>
                    {reloadLabel}
                </Button>
            </div>
        );
    }
}

// Catches render errors anywhere below and offers a reload instead of a blank screen.
// Navigating to another page clears the error. Must be rendered inside the router.
export const ErrorBoundary = ({ children }) => {
    const { t } = useI18n();
    const { pathname } = useLocation();

    return (
        <Boundary
            resetKey={pathname}
            title={t('common.crashTitle')}
            body={t('common.crashBody')}
            reloadLabel={t('common.reload')}
        >
            {children}
        </Boundary>
    );
};
