import { Navigate, Outlet, useLocation } from 'react-router';
import { useLearner } from '../../state/learner';
/** /onboarding redirects to the first configured step. */
const FIRST_ONBOARDING = '/onboarding';

/** Signed-in learners only. New learners finish (or skip) onboarding first. */
export function RequireAuth() {
  const { state, signedIn } = useLearner();
  const location = useLocation();
  if (!signedIn) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (!state.onboarded) return <Navigate to={FIRST_ONBOARDING} replace />;
  return <Outlet />;
}

/** Onboarding: signed in, not yet onboarded. */
export function RequireOnboarding() {
  const { state, signedIn } = useLearner();
  if (!signedIn) return <Navigate to="/signup" replace />;
  if (state.onboarded) return <Navigate to="/home" replace />;
  return <Outlet />;
}

/** Landing, log in and sign up: signed-in learners go straight home. */
export function PublicOnly() {
  const { signedIn } = useLearner();
  return signedIn ? <Navigate to="/home" replace /> : <Outlet />;
}

/** Only allow same-site relative paths as ?next= targets. */
export function safeNext(next: string | null, fallback = '/home'): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : fallback;
}
