import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { I18nProvider } from './i18n/I18nContext';
import { ThemeProvider } from './theme/ThemeContext';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { GamesProvider } from './games/GamesContext';
import { ConfirmProvider, ToastProvider, Spinner } from './components/ui';
import { ActionsProvider } from './actions/ActionsContext';
import { Layout } from './components/Layout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Home } from './pages/Home';
import { Leaderboard } from './pages/Leaderboard';
import { Combined } from './pages/Combined';
import { Tournament } from './pages/Tournament';
import { GameDetail } from './pages/GameDetail';
import { Players } from './pages/Players';
import { PlayerProfile } from './pages/PlayerProfile';
import { Rivalry, RivalryPicker } from './pages/Rivalry';
import { Account } from './pages/Account';
import { Manage } from './pages/Manage';
import { NotFound } from './pages/NotFound';
import { Challenge } from './pages/Challenge';
import { BadgeCelebration } from './components/Badges';

// Rarely opened pages load on demand (the live view also brings the QR code library).
const LiveTournament = lazy(() =>
    import('./pages/LiveTournament').then((module) => ({ default: module.LiveTournament }))
);
const Summary = lazy(() =>
    import('./pages/Summary').then((module) => ({ default: module.Summary }))
);
const DeckPage = lazy(() =>
    import('./pages/DeckPage').then((module) => ({ default: module.DeckPage }))
);

const EditorOnly = ({ children }) => {
    const { loading, canEdit } = useAuth();

    if (loading) {
        return <Spinner />;
    }

    return canEdit ? children : <Navigate to="/account" replace />;
};

export const App = () => (
    <ThemeProvider>
        <I18nProvider>
            <AuthProvider>
                <GamesProvider>
                    <ToastProvider>
                        <ConfirmProvider>
                            <BrowserRouter>
                                <BadgeCelebration />
                                <ErrorBoundary>
                                    <Routes>
                                        <Route
                                            path="/live/:id"
                                            element={
                                                <Suspense fallback={<Spinner />}>
                                                    <LiveTournament />
                                                </Suspense>
                                            }
                                        />
                                        <Route
                                            element={
                                                <ActionsProvider>
                                                    <Layout />
                                                </ActionsProvider>
                                            }
                                        >
                                            <Route index element={<Home />} />
                                            <Route path="players" element={<Players />} />
                                            <Route
                                                path="players/:username/summary"
                                                element={
                                                    <Suspense fallback={<Spinner />}>
                                                        <Summary />
                                                    </Suspense>
                                                }
                                            />
                                            <Route
                                                path="players/:username/decks/:deckId"
                                                element={
                                                    <Suspense fallback={<Spinner />}>
                                                        <DeckPage />
                                                    </Suspense>
                                                }
                                            />
                                            <Route
                                                path="players/:username"
                                                element={<PlayerProfile />}
                                            />
                                            <Route path="vs" element={<RivalryPicker />} />
                                            <Route path="vs/:a" element={<RivalryPicker />} />
                                            <Route path="vs/:a/:b" element={<Rivalry />} />
                                            <Route path="games/:id" element={<GameDetail />} />
                                            <Route
                                                path="tournaments/:id"
                                                element={<Tournament />}
                                            />
                                            <Route path="challenges/:id" element={<Challenge />} />
                                            <Route path="account" element={<Account />} />
                                            <Route
                                                path="manage"
                                                element={
                                                    <EditorOnly>
                                                        <Manage />
                                                    </EditorOnly>
                                                }
                                            />
                                            <Route path="combined" element={<Combined />} />
                                            <Route
                                                path=":leaderboardSlug"
                                                element={<Leaderboard />}
                                            />
                                            <Route path="*" element={<NotFound />} />
                                        </Route>
                                    </Routes>
                                </ErrorBoundary>
                            </BrowserRouter>
                        </ConfirmProvider>
                    </ToastProvider>
                </GamesProvider>
            </AuthProvider>
        </I18nProvider>
    </ThemeProvider>
);
