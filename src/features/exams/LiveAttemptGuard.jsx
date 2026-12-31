import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getCurrentUserUuid, resultService } from '../../services/api';
import { LIVE, MAX_LIVE_ATTEMPTS, liveAttemptsLeft } from './examData';

// Wraps the test engines. The live test list already stops a used-up test; this also
// covers reaching the engine another way (browser Back after the result, a second tab).
// The test opens at once and closes again if the attempts turn out to be used up.
export default function LiveAttemptGuard({ children }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const chapterId = state?.testType === LIVE ? state.chapter?.id : null;
  const examId = state?.exam?.id;
  const mode = state?.mode;

  useEffect(() => {
    if (!chapterId) return undefined;
    let cancelled = false;
    const userId = getCurrentUserUuid() || localStorage.getItem('userId');
    if (!userId) return undefined;
    resultService.getUserResults(userId)
      .then((rows) => {
        const used = (rows || []).filter((r) => r.chapter_id === chapterId).length;
        if (cancelled || liveAttemptsLeft(used) > 0) return;
        navigate(`/live-test/exam/${examId}?mode=${encodeURIComponent(mode || '')}`, { replace: true });
        alert(`You have already taken this test ${MAX_LIVE_ATTEMPTS} times. No attempts are left.`);
      })
      .catch(() => { /* could not check: do not block the student */ });
    return () => { cancelled = true; };
  }, [chapterId, examId, mode, navigate]);

  return children;
}
