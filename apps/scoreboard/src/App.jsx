import { Fragment, lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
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
import { Players } from './pages/Players';
import { NotFound } from './pages/NotFound';
import { BadgeCelebration } from './components/Badges';

// Pages other than the home, leaderboard and players lists load on demand (Layout shows a
// spinner meanwhile; the live view also brings the QR code library).
const page = (load, name) => lazy(() => load().then((module) => ({ default: module[name] })));
const LiveTournament = page(() => import('./pages/LiveTournament'), 'LiveTournament');
const Summary = page(() => import('./pages/Summary'), 'Summary');
const DeckPage = page(() => import('./pages/DeckPage'), 'DeckPage');
const Tournament = page(() => import('./pages/tournament/Tournament'), 'Tournament');
const PlayerProfile = page(() => import('./pages/PlayerProfile'), 'PlayerProfile');
const Rivalry = page(() => import('./pages/Rivalry'), 'Rivalry');
const RivalryPicker = page(() => import('./pages/Rivalry'), 'RivalryPicker');
const Account = page(() => import('./pages/Account'), 'Account');
const Manage = page(() => import('./pages/Manage'), 'Manage');
const GameDetail = page(() => import('./pages/GameDetail'), 'GameDetail');
const Challenge = page(() => import('./pages/Challenge'), 'Challenge');
const Combined = page(() => import('./pages/Combined'), 'Combined');

// Remounts the page when its route params change, so no state carries over from the
// previous tournament, player or game.
const Keyed = ({ children }) => {
    const params = useParams();
    return <Fragment key={JSON.stringify(params)}>{children}</Fragment>;
};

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
                                                    <Keyed>
                                                        <Summary />
                                                    </Keyed>
                                                }
                                            />
                                            <Route
                                                path="players/:username/decks/:deckId"
                                                element={
                                                    <Keyed>
                                                        <DeckPage />
                                                    </Keyed>
                                                }
                                            />
                                            <Route
                                                path="players/:username"
                                                element={
                                                    <Keyed>
                                                        <PlayerProfile />
                                                    </Keyed>
                                                }
                                            />
                                            <Route path="vs" element={<RivalryPicker />} />
                                            <Route path="vs/:a" element={<RivalryPicker />} />
                                            <Route
                                                path="vs/:a/:b"
                                                element={
                                                    <Keyed>
                                                        <Rivalry />
                                                    </Keyed>
                                                }
                                            />
                                            <Route
                                                path="games/:id"
                                                element={
                                                    <Keyed>
                                                        <GameDetail />
                                                    </Keyed>
                                                }
                                            />
                                            <Route
                                                path="tournaments/:id"
                                                element={
                                                    <Keyed>
                                                        <Tournament />
                                                    </Keyed>
                                                }
                                            />
                                            <Route
                                                path="challenges/:id"
                                                element={
                                                    <Keyed>
                                                        <Challenge />
                                                    </Keyed>
                                                }
                                            />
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
                                                element={
                                                    <Keyed>
                                                        <Leaderboard />
                                                    </Keyed>
                                                }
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
