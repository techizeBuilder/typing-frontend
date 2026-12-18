import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { API_BASE_URL } from '../config';
import { fontFamilyForFontGroup, fontGroupForHindiType } from '../utils/hindiFonts';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  AwardIcon,
  BarChart3Icon,
  CaseSensitiveIcon,
  CheckCircle2Icon,
  CopyIcon,
  DownloadIcon,
  FileTextIcon,
  GaugeIcon,
  GitCompareIcon,
  HomeIcon,
  KeyboardIcon,
  MaximizeIcon,
  MinusCircleIcon,
  PlusCircleIcon,
  PrinterIcon,
  QuoteIcon,
  RotateCcwIcon,
  SearchCheckIcon,
  SeparatorHorizontalIcon,
  Share2Icon,
  SparklesIcon,
  TargetIcon,
  TrendingUpIcon,
  TrophyIcon,
  UserIcon,
  XCircleIcon,
  XIcon,
} from 'lucide-react';
import DetailedAnalysis from '../features/results/DetailedAnalysis';
import { aiAnalysisState, collectMistakes } from '../features/results/mistakes';
import { Panel } from '../ui/Pill';
import { bipartiteAlign, isAllCaps as _isAllCaps, normalizeWordResult, tokenizeResult, stenoAiState, stenoMarkup } from '../features/results/stenoAlign';
import StenoResultView from '../features/results/StenoResultView';
import { penaltyLabel, scoreResult } from '../utils/scoring';
import { passageTopic } from '../features/exams/examData';
import './ResultScreen.css';

// ─── PrintSheet — government exam format (visible only on print) ───────────────
const PrintSheet = ({
  examName, chapterNo, patternName, examDate, candidateName, rollNo, fathersName, category,
  userId, phone, city, state, profileImage,
  mode, testDurationMinutes, timeTakenStr,
  fullErrors, halfErrors, totalMistakes, halfMistakeEnabled,
  ignorableEnabled = false, ignorableAllowance = 0, excessMistakes = 0, deductionPerMistake = 10,
  ignorableMistakePercent, penaltyWords, penaltyFactor, penaltyType,
  unitLabel = 'Words', grossAbbr = 'GWPM', netAbbr = 'NWPM', speedUnit = 'wpm',
  penaltyDiv5 = false,
  totalStrokes, totalWords,
  grossSpeedCalculated, netSpeedCalculated, accuracy,
  qualifyOn, requiredSpeed, isQualified, netWordsCalculated, correctWordsCalculated,
  backspaceControl,
  showHalfMistakes, showFullMistakes, showTotalStrokes, showTotalWords,
  showTotalErrors, showCorrectWords, showGrossSpeed, showNetSpeed,
  showAccuracy, showPenaltyWords, showIgnorableMistakes,
  userInput, referenceWords, wordStatuses, typedText, referenceText, isStenoResult,
  lineChangeCount = 0, alignedTypedWords = null, extraTypedWords = null,
  extraTypedWordRefs = null,
  countOmissions = true, repeatedRanges = [], passageFontFamily = undefined,
  totalMistakesFormula, penaltyFormula, requiredUnit = 'WPM', extraRows = [],
}) => {
  const typedWordsPrt = userInput ? userInput.trim().split(/\s+/).filter(Boolean) : [];
  const totalTypedWords = typedWordsPrt.length;
  const avgStrokesPerWord = totalTypedWords > 0 ? (totalStrokes / totalTypedWords).toFixed(2) : '5.00';

  // Last ref index that was actually typed (non-pending) — everything after this is trailing
  const lastTypedRefIdxPrt = (() => {
    if (!wordStatuses) return -1;
    for (let i = wordStatuses.length - 1; i >= 0; i--) {
      if (wordStatuses[i] && wordStatuses[i] !== 'pending') return i;
    }
    return -1;
  })();

  // Extra / addition words (alignment insertions). Repeated words are stripped
  // before alignment, so they ride in via repeatedRanges below — each repeated
  // word is an extra word. Both are placed inline at their exact passage spot.
  const baseExtraWords = Array.isArray(extraTypedWords)
    ? extraTypedWords.slice()
    : typedWordsPrt.slice(referenceWords ? referenceWords.length : 0);
  const { byRef: extrasByRefPrt, trailing: trailingExtrasPrt } = buildExtraWordPlacement(
    referenceWords ? referenceWords.length : 0, baseExtraWords, extraTypedWordRefs, repeatedRanges
  );
  const renderExtraPrt = (w, key) => (
    <span key={key} className="prt-word prt-extra">+{w} </span>
  );

  // Typed-word ordinals that follow a 2+ space gap — used to drop an inline
  // extra-space marker at the exact spot it was typed (each = a half mistake).
  const extraSpaceBeforePrt = (() => {
    const set = new Set();
    if (!userInput) return set;
    let wordIdx = -1, spaceRun = 0, inWord = false;
    for (let c = 0; c < userInput.length; c++) {
      const ch = userInput[c];
      if (ch === ' ') { spaceRun++; inWord = false; }
      else if (/\s/.test(ch)) { spaceRun = 0; inWord = false; }
      else {
        if (!inWord) { if (spaceRun >= 2) set.add(wordIdx + 1); wordIdx++; inWord = true; }
        spaceRun = 0;
      }
    }
    return set;
  })();

  // Colour-coded passage tokens with extra/repeated words and extra-space markers
  // interleaved at position. All markings live in this single (typed) passage.
  const buildPassageTokens = () => {
    if (isStenoResult) return null;
    if (!referenceWords || referenceWords.length === 0)
      return <em style={{color:'#888'}}>No passage data.</em>;
    const out = [];
    let typedOrd = 0;
    const emitSpacePrt = () => {
      if (extraSpaceBeforePrt.has(typedOrd))
        out.push(<span key={`sp-${typedOrd}`} className="prt-word prt-space" title="Extra space (½ mistake)">␣ </span>);
    };
    referenceWords.forEach((refWord, i) => {
      const extras = extrasByRefPrt.get(i);
      if (extras) extras.forEach((w, k) => { emitSpacePrt(); out.push(renderExtraPrt(w, `ex-${i}-${k}`)); typedOrd++; });
      const status = wordStatuses[i] || 'pending';
      // Use re-aligned word when available (line-change case), else positional typed word
      const typed  = alignedTypedWords ? (alignedTypedWords[i] || '') : (typedWordsPrt[i] || '');
      if (status === 'correct')         { emitSpacePrt(); out.push(<span key={i} className="prt-word prt-correct">{typed} </span>); typedOrd++; }
      else if (status === 'error')      { emitSpacePrt(); out.push(<span key={i} className="prt-word prt-full-err">{typed || `–${refWord}`} </span>); typedOrd++; }
      else if (status === 'half-error') { emitSpacePrt(); out.push(<span key={i} className="prt-word prt-half-err">{typed} </span>); typedOrd++; }
      // pending — trailing (after last typed word) vs mid-text skip
      else if (i > lastTypedRefIdxPrt && !countOmissions)
        out.push(<span key={i} className="prt-word prt-trailing">{refWord} </span>);
      else out.push(<span key={i} className="prt-word prt-omit">–{refWord} </span>);
    });
    return out;
  };

  return (
    <div className="prt-sheet">
      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="prt-header">
        <div className="prt-logo-wrap">
          <img src="balaji logo.jpeg" alt="Exam Logo" className="prt-logo-img"
            onError={e => { e.target.style.display='none'; }} />
        </div>
        <div className="prt-header-text">TYPING SKILL TEST RESULT</div>
        <div className="prt-header-divider">✿</div>
      </div>

      {/* ── Exam name + date row ───────────────────────────────── */}
      <div className="prt-exam-row">
        <span>EXAM NAME:&nbsp;<strong>{examName || 'Practice Test'}</strong></span>
        {chapterNo && <span>CHAPTER NO.:&nbsp;<strong>#{chapterNo}</strong></span>}
        {patternName && <span>RESULT PATTERN:&nbsp;<strong>{patternName}</strong></span>}
        <span>DATE OF EXAM:-&nbsp;<strong>{examDate}</strong></span>
      </div>

      {/* ── Candidate Details table ────────────────────────────── */}
      <div className="prt-section-heading">CANDIDATE DETAILS</div>
      <table className="prt-cand-table">
        <tbody>
          <tr>
            <td className="prt-cand-lbl">Candidate Name:</td>
            <td className="prt-cand-val">{candidateName || '—'}</td>
            <td className="prt-cand-lbl">Roll No.</td>
            <td className="prt-cand-val">{rollNo || '—'}</td>
            <td rowSpan={4} className="prt-photo-cell">
              {profileImage
                ? <img src={profileImage} alt="Student" className="prt-photo-img" />
                : <span className="prt-photo-placeholder">PHOTO</span>
              }
            </td>
          </tr>
          <tr>
            <td className="prt-cand-lbl">Father's Name:</td>
            <td className="prt-cand-val">{fathersName || '—'}</td>
            <td className="prt-cand-lbl">Category:</td>
            <td className="prt-cand-val">{category || '—'}</td>
          </tr>
          <tr>
            <td className="prt-cand-lbl">User ID:</td>
            <td className="prt-cand-val">{userId || '—'}</td>
            <td className="prt-cand-lbl">Language / Mode:</td>
            <td className="prt-cand-val">{mode || 'English'}</td>
          </tr>
          <tr>
            <td className="prt-cand-lbl">City / State:</td>
            <td className="prt-cand-val">{[city, state].filter(Boolean).join(', ') || '—'}</td>
            <td className="prt-cand-lbl">Phone:</td>
            <td className="prt-cand-val">{phone || '—'}</td>
          </tr>
        </tbody>
      </table>

      {/* ── Typing Test Performance heading ───────────────────── */}
      <div className="prt-perf-heading">TYPING TEST PERFORMANCE</div>

      {/* ── Performance grid ────────────────────────────────────── */}
      <table className="prt-perf-table">
        <tbody>
          <tr>
            <td className="prt-perf-lbl">{showFullMistakes ? 'Full Mistake:' : ''}</td>
            <td className="prt-perf-val prt-val-red">{showFullMistakes ? fullErrors : ''}</td>
            <td className="prt-perf-lbl">{showTotalStrokes ? 'Total Strokes Typed:' : ''}</td>
            <td className="prt-perf-val">{showTotalStrokes ? totalStrokes : ''}</td>
            <td className="prt-perf-lbl">Test Duration:-</td>
            <td className="prt-perf-val">{testDurationMinutes} Min</td>
          </tr>
          <tr>
            <td className="prt-perf-lbl">{showHalfMistakes ? 'Half Mistake:' : ''}</td>
            <td className="prt-perf-val prt-val-orange">{showHalfMistakes ? halfErrors : ''}</td>
            <td className="prt-perf-lbl">{showTotalWords ? 'Total Words Typed:' : ''}</td>
            <td className="prt-perf-val">{showTotalWords ? totalTypedWords : ''}</td>
            <td className="prt-perf-lbl">Time Taken:</td>
            <td className="prt-perf-val">{timeTakenStr}</td>
          </tr>
          <tr>
            <td className="prt-perf-lbl">{showTotalErrors ? 'Total Mistakes:' : ''}</td>
            <td className="prt-perf-val">{showTotalErrors ? totalMistakes : ''}</td>
            <td className="prt-perf-lbl prt-formula-col" colSpan={2}>{showTotalErrors ? `[${totalMistakesFormula}]` : ''}</td>
            <td className="prt-perf-lbl">Backspace Used:-</td>
            <td className="prt-perf-val">{backspaceControl || 'Full'}</td>
          </tr>
          <tr>
            <td className="prt-perf-lbl">{showCorrectWords ? 'Right Words Typed:' : ''}</td>
            <td className="prt-perf-val prt-val-green">{showCorrectWords ? correctWordsCalculated : ''}</td>
            <td className="prt-perf-lbl">{showGrossSpeed ? `Gross Speed (${grossAbbr}):` : ''}</td>
            <td className="prt-perf-val prt-val-blue">{showGrossSpeed ? `${grossSpeedCalculated} ${speedUnit.toUpperCase()}` : ''}</td>
            <td className="prt-perf-lbl">{showNetSpeed ? `Net Speed (${netAbbr}):` : ''}</td>
            <td className="prt-perf-val prt-val-green">{showNetSpeed ? `${netSpeedCalculated} ${speedUnit.toUpperCase()}` : ''}</td>
          </tr>
          <tr>
            <td className="prt-perf-lbl">{showPenaltyWords ? `Penalty ${unitLabel}:` : ''}</td>
            <td className="prt-perf-val">{showPenaltyWords ? penaltyWords : ''}</td>
            <td className="prt-perf-lbl prt-formula-col" colSpan={2}>{showPenaltyWords ? `[${penaltyFormula}]` : ''}</td>
            <td className="prt-perf-lbl">{showIgnorableMistakes ? 'Ignorable Mistake (%):' : ''}</td>
            <td className="prt-perf-val">{showIgnorableMistakes ? `${ignorableMistakePercent}%` : ''}</td>
          </tr>
          <tr>
            <td className="prt-perf-lbl">{showAccuracy ? 'Accuracy (%):' : ''}</td>
            <td className="prt-perf-val">{showAccuracy ? `${accuracy}%` : ''}</td>
            <td className="prt-perf-lbl">Qualifying Speed ({qualifyOn}):</td>
            <td className="prt-perf-val">{requiredSpeed} {requiredUnit}</td>
            <td className="prt-perf-lbl">Status:</td>
            <td className={`prt-perf-val prt-status ${isQualified ? 'prt-pass' : 'prt-fail'}`}>
              {isQualified ? '✔ QUALIFIED' : '✘ UNQUALIFIED'}
            </td>
          </tr>
          {Array.from({ length: Math.ceil(extraRows.length / 3) }, (_, i) => (
            <tr key={`extra-${i}`}>
              {[0, 1, 2].map((k) => {
                const cell = extraRows[i * 3 + k];
                return (
                  <React.Fragment key={k}>
                    <td className="prt-perf-lbl">{cell ? `${cell[0]}:` : ''}</td>
                    <td className="prt-perf-val">{cell ? cell[1] : ''}</td>
                  </React.Fragment>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {/* ── Mistake legend row ───────────────────────────────────── */}
      <div className="prt-legend-row">
        {showFullMistakes && <span>Full Mistake:– <span className="prt-leg-yellow">in yellow color</span></span>}
        {showHalfMistakes && <span>Half Mistake:– <span className="prt-leg-orange">In orange color</span></span>}
        <span><strong>–</strong> sign:– for Omission Word</span>
        <span><strong>+</strong> Sign:– for Addition word</span>
        <span><span className="prt-space">␣</span> mark:– for Extra Space (½ mistake)</span>
        {lineChangeCount > 0 && <span style={{color:'#6d28d9'}}><strong>↕ Line/Para Changed:–</strong> {lineChangeCount} time{lineChangeCount > 1 ? 's' : ''}</span>}
      </div>

      {/* ── Typed passage with colour coding ───────────────────── */}
      <div className="prt-passage-area">
        {isStenoResult ? (
          <p style={{ fontFamily: passageFontFamily || 'monospace', fontSize: '0.9rem', lineHeight: 1.9 }}>
            {typedText}
          </p>
        ) : (
          <p className="prt-passage-text" style={passageFontFamily ? { fontFamily: passageFontFamily } : undefined}>
            {buildPassageTokens()}
            {trailingExtrasPrt.map((w, i) => renderExtraPrt(w, `ex-tail-${i}`))}
          </p>
        )}
      </div>

      <div className="prt-divider-line" />

      {/* ── Important Instructions ──────────────────────────────── */}
      <div className="prt-instructions">
        <div className="prt-inst-heading">IMPORTANT INSTRUCTIONS</div>
        <ol>
          <li>This is a computer generated result. Signature of candidate is required.</li>
          <li>This result is provisional and subject to verification of original documents.</li>
          <li>The authorities reserve the right to cancel/ modify the result in case of any discrepancy.</li>
        </ol>
      </div>

      <div className="prt-end-line">-------END TEST----</div>

      {/* ── Screen-only notice ──────────────────────────────────── */}
      <div className="prt-screen-notice no-print">
        <h2>THIS PAGE ONLY FOR PRINT/ PDF MODE</h2>
        <p>WHEN STUDENT CLICK ON PRINT THIS</p>
      </div>
    </div>
  );
};


// ─── Helpers ─────────────────────────────────────────────────────────────────
// ─── Inline extra/repeated-word placement ────────────────────────────────────
// Builds a map of { refIndex -> [extra/repeated words to show *before* that ref
// word] } plus a `trailing` list (anchored at/after the passage end). Lets the
// passage renderers drop each addition/repeat at the exact spot it was typed
// instead of dumping them all after the passage.
//
//   extraWords / extraRefs - parallel arrays from alignment (extraRefs[i] is the
//                            ref index the word was inserted before). When refs
//                            are missing (legacy stored results) every extra is
//                            treated as trailing - the old end-of-passage layout.
//   repeatedRanges         - each range's words are anchored at range.anchor
//                            (the typing frontier), falling back to sourceEnd+1
//                            then the passage end for older data.
const buildExtraWordPlacement = (refLength, extraWords, extraRefs, repeatedRanges) => {
  const byRef = new Map();
  const trailing = [];
  const place = (word, ref) => {
    const r = (typeof ref === 'number' && ref >= 0) ? ref : refLength;
    if (r >= refLength) { trailing.push(word); return; }
    if (!byRef.has(r)) byRef.set(r, []);
    byRef.get(r).push(word);
  };
  (extraWords || []).forEach((w, i) => {
    place(w, Array.isArray(extraRefs) ? extraRefs[i] : undefined);
  });
  (repeatedRanges || []).forEach((rng) => {
    if (!rng || !rng.text) return;
    const anchor = (typeof rng.anchor === 'number') ? rng.anchor
      : (typeof rng.sourceEnd === 'number') ? rng.sourceEnd + 1
      : refLength;
    rng.text.split(/\s+/).filter(Boolean).forEach((w) => place(w, anchor));
  });
  return { byRef, trailing };
};

// ─── Sequential alignment ────────────────────────────────────────────────────
// Replaces LCS. Detects where the student started (anchor), then matches
// strictly in the FORWARD direction — never jumps to a far-later paragraph.
//
// Step 1 – Anchor detection: scan the reference for the earliest position
//   where at least 2 of the first 5 typed words match consecutively.
//   That is the student's detected start position.
//   All reference words before the start are left unmatched (= omissions).
//
// Step 2 – Greedy sequential matching from the start position:
//   • Direct match at current ref pos → correct.
//   • No match → look ahead up to OMIT_WINDOW ref positions for this
//     typed word.  If found nearby → skip ref words (omissions), align here.
//   • If next typed word matches current ref → current typed word is an
//     insertion (extra word); ref pos does NOT advance.
//   • Otherwise → substitution; pair typed word with current ref word.
function seqAlign(refNorm, typedNorm) {
  const R = refNorm.length, T = typedNorm.length;
  if (T === 0 || R === 0) return new Array(R).fill(-1);

  // ── Anchor detection ────────────────────────────────────────────────────
  const ANCHOR_LEN = Math.min(5, T);
  let startRefPos  = 0;
  let bestScore    = 0;

  for (let ri = 0; ri <= R - 1; ri++) {
    let score = 0;
    for (let k = 0; k < ANCHOR_LEN && ri + k < R; k++) {
      if (refNorm[ri + k] === typedNorm[k]) score++;
      else break; // require consecutive run from the anchor point
    }
    if (score > bestScore) {
      bestScore   = score;
      startRefPos = ri;
      if (score === ANCHOR_LEN) break; // perfect match — stop early
    }
  }
  if (bestScore < 2) startRefPos = 0; // fallback: assume student started at top

  // ── Two-level sequential greedy matching ────────────────────────────────
  // SMALL_WIN: single-word omissions in the same sentence (no cluster needed)
  // LARGE_WIN: paragraph jumps — require MIN_CLUSTER consecutive typed words
  //            matching at a forward ref position before jumping there
  const SMALL_WIN   = 10;
  const LARGE_WIN   = 150;
  const MIN_CLUSTER = 2;

  const matchedRef  = new Array(R).fill(-1);
  let refPos = startRefPos;

  for (let tp = 0; tp < T; tp++) {
    if (refPos >= R) break;
    const tw = typedNorm[tp];

    // 1. Direct match
    if (tw === refNorm[refPos]) {
      matchedRef[refPos] = tp; refPos++; continue;
    }

    // 2. Small window: single-word omission within same sentence
    const smallEnd = Math.min(refPos + SMALL_WIN + 1, R);
    let matchPos = -1;
    for (let look = refPos + 1; look < smallEnd; look++) {
      if (tw === refNorm[look]) { matchPos = look; break; }
    }

    if (matchPos >= 0) {
      matchedRef[matchPos] = tp;
      refPos = matchPos + 1;
      continue;
    }

    // 3. Large window: paragraph jump — require MIN_CLUSTER consecutive matches
    const largeEnd = Math.min(refPos + LARGE_WIN + 1, R);
    let clusterRef = -1;
    for (let lookRef = refPos + SMALL_WIN + 1; lookRef < largeEnd; lookRef++) {
      let consec = 0;
      for (let k = 0; k < MIN_CLUSTER; k++) {
        if (tp + k < T && lookRef + k < R && typedNorm[tp + k] === refNorm[lookRef + k]) {
          consec++;
        } else {
          break;
        }
      }
      if (consec >= MIN_CLUSTER) { clusterRef = lookRef; break; }
    }

    if (clusterRef >= 0) {
      // Ref words refPos … clusterRef-1 are omissions (stay -1)
      refPos = clusterRef;
      tp--; // re-process this typed word at the new refPos (for-loop will tp++)
      continue;
    }

    // 4. Extra-word check: look ahead INSERT_LOOK typed words for a match with
    //    current ref. If found, the current typed word is an insertion (extra word)
    //    and refPos does NOT advance. Otherwise it is a substitution.
    const INSERT_LOOK_S = 5;
    let isInsertionS = false;
    for (let look = tp + 1; look <= tp + INSERT_LOOK_S && look < T; look++) {
      if (typedNorm[look] === refNorm[refPos]) { isInsertionS = true; break; }
    }
    if (!isInsertionS) {
      matchedRef[refPos] = tp; // substitution
      refPos++;
    }
    // if isInsertionS: refPos stays, typed word at tp is unclaimed → classified as 'extra' below
  }

  return matchedRef;
}

// Count exact-match correct words for steno results using bipartite pass-1 only.
const _stenoCorrectCount = (typedText, referenceText) => {
  const tw = (typedText || '').trim().split(/\s+/).filter(Boolean);
  const rw = (referenceText || '').trim().split(/\s+/).filter(Boolean);
  const tn = tw.map(w => w.toLowerCase().replace(/[^a-z0-9ऀ-ॿ]/gi, ''));
  const rn = rw.map(w => w.toLowerCase().replace(/[^a-z0-9ऀ-ॿ]/gi, ''));
  const used = new Set();
  let cnt = 0;
  for (let ri = 0; ri < rn.length; ri++) {
    for (let ti = 0; ti < tn.length; ti++) {
      if (!used.has(ti) && tn[ti] === rn[ri]) {
        if (tw[ti] === rw[ri]) cnt++; // only exact raw match counts as "correct"
        used.add(ti);
        break;
      }
    }
  }
  return cnt;
};

// ─── StenoDiff ────────────────────────────────────────────────────────────────
// `part` picks which block to render: 'compare' (side-by-side passages),
// 'summary' (mistake counts + Error%) or 'tokens' (legend + marked words).
const StenoDiff = ({ typed = '', reference = '', pattern = null, passageFontFamily = undefined, part = 'tokens' }) => {
  const typedWords = tokenizeResult(typed);
  const refWords   = tokenizeResult(reference);
  const typedNorm  = typedWords.map(normalizeWordResult);
  const refNorm    = refWords.map(normalizeWordResult);

  const { matchedRef, isSpell, isAltForm, usedTyped } = bipartiteAlign(refNorm, typedNorm);

  // Token types per SSC PDF guidelines + the Accepted Alternate Forms guideline:
  //   correct – exact match
  //   alt     – accepted alternate form (contraction/title/spelling variant) → NOT an error
  //   half    – case / punctuation difference only (PDF 2c, 2d, 2e) → half mistake
  //   spell   – close spelling error          (PDF 2a)              → half mistake
  //   caps    – word typed in ALL CAPITALS    (PDF 1h)              → full mistake
  //   missed  – omission                      (PDF 1a)              → full mistake
  //   extra   – addition                      (PDF 1c)              → full mistake
  const tokens = [];
  const shownAltTi = new Set(); // avoids double-labelling a 2-word↔1-word contraction match
  for (let ri = 0; ri < refWords.length; ri++) {
    const ti = matchedRef[ri];
    if (ti === -1) {
      tokens.push({ type: 'missed', typed: null, ref: refWords[ri] });
    } else if (isAltForm[ri]) {
      const showTyped = !shownAltTi.has(ti);
      shownAltTi.add(ti);
      tokens.push({ type: 'alt', typed: showTyped ? typedWords[ti] : null, ref: refWords[ri] });
    } else if (isSpell[ri]) {
      tokens.push({ type: 'spell', typed: typedWords[ti], ref: refWords[ri] });
    } else {
      const rawT = typedWords[ti], rawR = refWords[ri];
      if (rawT === rawR) {
        tokens.push({ type: 'correct', typed: rawT, ref: rawR });
      } else if (_isAllCaps(rawT)) {
        tokens.push({ type: 'caps', typed: rawT, ref: rawR });   // PDF 1h: full
      } else {
        tokens.push({ type: 'half', typed: rawT, ref: rawR });   // PDF 2c/d/e: half
      }
    }
  }
  for (let ti = 0; ti < typedWords.length; ti++) {
    if (!usedTyped.has(ti))
      tokens.push({ type: 'extra', typed: typedWords[ti], ref: null });
  }

  const counts = tokens.reduce((acc, tok) => { acc[tok.type] = (acc[tok.type] || 0) + 1; return acc; }, {});

  // Per PDF: Full = omissions + additions + all-caps; Half = spelling + case/punct
  const halfEnabled    = pattern?.half_mistake_enabled ?? true;
  const rawFull        = (counts.missed || 0) + (counts.extra || 0) + (counts.caps || 0);
  const rawHalf        = (counts.spell || 0) + (counts.half || 0);
  // "Count Half Mistake" = Yes → each half weighs 0.5; No → each half weighs 1 (full).
  const halfMultiplier = halfEnabled ? 0.5 : 1;
  const fullErrCount   = rawFull;
  const halfErrCount   = rawHalf;
  const totalMistakes  = parseFloat((fullErrCount + halfErrCount * halfMultiplier).toFixed(2));

  // Error % = (Full + Half/2) × 100 / original passage words — the same figure as the
  // result page's "% of Mistakes".
  const masterWords   = refWords.length;
  const errorPercent  = masterWords > 0 ? parseFloat((totalMistakes / masterWords * 100).toFixed(2)) : 0;

  const styles = {
    wrap:    { fontFamily: "'Courier New', monospace", lineHeight: 2.2, wordSpacing: '4px', flexWrap: 'wrap', display: 'flex', gap: '6px', padding: '16px 0' },
    correct: { color: '#16a34a', display: 'inline-block' },
    alt:     { display: 'inline-block', background: '#dcfce7', borderRadius: '4px', padding: '0 4px', color: '#166534' },
    half:    { display: 'inline-block', background: '#fef3c7', borderRadius: '4px', padding: '0 4px', color: '#92400e' },
    spell:   { display: 'inline-block', background: '#fde68a', borderRadius: '4px', padding: '0 4px', color: '#92400e', fontStyle: 'italic' },
    caps:    { display: 'inline-block', background: '#fee2e2', borderRadius: '4px', padding: '0 4px', color: '#b91c1c', fontWeight: 700, letterSpacing: '1px' },
    missed:  { display: 'inline-block', background: '#f1f5f9', borderRadius: '4px', padding: '0 4px', color: '#dc2626', textDecoration: 'line-through', opacity: 0.75 },
    extra:   { display: 'inline-block', background: '#eff6ff', borderRadius: '4px', padding: '0 4px', color: '#1d4ed8' },
  };

  if (part === 'compare') return (
    <div className="pa-compare-layout">
      <div className="pa-compare-cols">
        <div className="pa-compare-col">
          <div className="pa-compare-header">Original Passage</div>
          <div className="pa-compare-body" style={passageFontFamily ? { fontFamily: passageFontFamily } : undefined}>{reference || <em style={{ color: '#9ca3af' }}>No passage.</em>}</div>
        </div>
        <div className="pa-compare-col">
          <div className="pa-compare-header">Your Typed Passage</div>
          <div className="pa-compare-body" style={passageFontFamily ? { fontFamily: passageFontFamily } : undefined}>{typed || <em style={{ color: '#9ca3af' }}>Nothing typed.</em>}</div>
        </div>
      </div>
    </div>
  );

  if (part === 'summary') return (
    <div>
      {/* ── Error summary (PDF formula) ───────────────────────── */}
      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 14px', marginBottom: '10px', display: 'flex', flexWrap: 'wrap', gap: '18px', alignItems: 'center' }}>
        <span style={{ color: '#16a34a', fontWeight: 700 }}>✔ Correct: {counts.correct || 0}</span>
        <span style={{ color: '#dc2626', fontWeight: 700 }}>Full Mistakes: {fullErrCount}</span>
        <span style={{ color: '#d97706', fontWeight: 700 }}>Half Mistakes: {halfErrCount}{halfEnabled ? '' : ' (counted as full)'}</span>
        <span style={{ color: '#1e293b', fontWeight: 700 }}>
          Total = {totalMistakes}
          <span style={{ fontWeight: 400, color: '#64748b', fontSize: '0.82rem' }}>
            &nbsp;[{fullErrCount} + {halfErrCount}×{halfMultiplier}]
          </span>
        </span>
        <span style={{ color: errorPercent > 5 ? '#dc2626' : '#16a34a', fontWeight: 700, fontSize: '1rem' }}>
          Error%: {errorPercent}%
          <span style={{ fontWeight: 400, color: '#64748b', fontSize: '0.78rem' }}>
            &nbsp;[{totalMistakes}/{masterWords}×100]
          </span>
        </span>
      </div>

      {/* ── Breakdown row ─────────────────────────────────────── */}
      <div style={{ fontSize: '0.79rem', color: '#64748b', marginBottom: '10px', display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
        <span>Omissions: <strong style={{color:'#dc2626'}}>{counts.missed || 0}</strong></span>
        <span>Additions: <strong style={{color:'#1d4ed8'}}>{counts.extra || 0}</strong></span>
        <span>All-Caps: <strong style={{color:'#b91c1c'}}>{counts.caps || 0}</strong></span>
        <span>Spelling: <strong style={{color:'#d97706'}}>{counts.spell || 0}</strong></span>
        <span>Case/Punct: <strong style={{color:'#92400e'}}>{counts.half || 0}</strong></span>
        <span>Accepted Alternate Forms: <strong style={{color:'#16a34a'}}>{counts.alt || 0}</strong></span>
        <span style={{marginLeft:'auto',fontStyle:'italic'}}>
          Original passage words: {masterWords}
        </span>
      </div>
    </div>
  );

  return (
    <div>
      {/* ── Colour legend ─────────────────────────────────────── */}
      <div style={{ fontSize: '0.77rem', color: '#64748b', marginBottom: '8px', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
        <span style={{background:'#f1f5f9',padding:'1px 5px',borderRadius:'3px',textDecoration:'line-through',color:'#dc2626'}}>omission</span>
        <span style={{background:'#eff6ff',padding:'1px 5px',borderRadius:'3px',color:'#1d4ed8'}}>+addition</span>
        <span style={{background:'#fee2e2',padding:'1px 5px',borderRadius:'3px',color:'#b91c1c',fontWeight:700}}>ALL-CAPS</span>
        <span style={{background:'#fde68a',padding:'1px 5px',borderRadius:'3px',color:'#92400e',fontStyle:'italic'}}>speling</span>
        <span style={{background:'#fef3c7',padding:'1px 5px',borderRadius:'3px',color:'#92400e'}}>cAse/punct</span>
        <span style={{background:'#dcfce7',padding:'1px 5px',borderRadius:'3px',color:'#166534'}}>alt-form (accepted)</span>
      </div>

      {/* ── Word diff tokens ──────────────────────────────────── */}
      <div style={passageFontFamily ? { ...styles.wrap, fontFamily: passageFontFamily } : styles.wrap}>
        {tokens.map((tok, idx) => {
          if (tok.type === 'correct') return <span key={idx} style={styles.correct}>{tok.typed}</span>;
          if (tok.type === 'alt')     return (
            <span key={idx} style={styles.alt} title="Accepted alternate form — not counted as an error">
              {tok.typed !== null ? tok.typed : tok.ref}
              {tok.typed !== null && tok.typed !== tok.ref
                ? <span style={{ fontSize: '0.75em', color: '#15803d' }}>({tok.ref})</span> : null}
            </span>
          );
          if (tok.type === 'half')    return (
            <span key={idx} style={styles.half}>
              {tok.typed}<span style={{ fontSize: '0.75em', color: '#b45309' }}>({tok.ref})</span>
            </span>
          );
          if (tok.type === 'spell')   return (
            <span key={idx} style={styles.spell}>
              {tok.typed}<span style={{ fontSize: '0.75em' }}>({tok.ref})</span>
            </span>
          );
          if (tok.type === 'caps')    return (
            <span key={idx} style={styles.caps}>
              {tok.typed}<span style={{ fontSize: '0.75em', fontWeight: 400 }}>({tok.ref})</span>
            </span>
          );
          if (tok.type === 'missed') return <span key={idx} style={styles.missed}>-{tok.ref}</span>;
          if (tok.type === 'extra')  return <span key={idx} style={styles.extra}>+{tok.typed}</span>;
          return null;
        })}
      </div>
    </div>
  );
};

// ─── TypingPassageReview ──────────────────────────────────────────────────────
const TypingPassageReview = ({ userInput = '', referenceWords = [], wordStatuses = [],
  fullErrors = 0, halfErrors = 0, totalStrokes = 0, timeElapsed = 600,
  testDurationMinutes = 10,
  netSpeedCalculated = 0, grossSpeedCalculated = 0, accuracy = 0,
  lineChangeCount = 0, alignedTypedWords = null, extraTypedWords = null,
  extraTypedWordRefs = null,
  countOmissions = true, repeatedRanges = [], originalPassage = '',
  passageFontFamily = undefined,
  view = 'typed',
}) => {
  const [showCat, setShowCat] = React.useState(null);
  const typedWords = userInput.trim().split(/\s+/).filter(Boolean);
  // When a line change was detected, use re-aligned word-at-position instead of raw index
  const wordAt = (i) => alignedTypedWords ? (alignedTypedWords[i] || '') : (typedWords[i] || '');

  // Last ref index that was actually typed (non-pending) — everything after is trailing
  const lastTypedRefIdx = (() => {
    for (let i = wordStatuses.length - 1; i >= 0; i--) {
      if (wordStatuses[i] && wordStatuses[i] !== 'pending') return i;
    }
    return -1;
  })();

  // Addition errors: prefer alignment-derived extras (insertions anywhere in the typed stream),
  // fall back to the simple "extra at end" heuristic. Repeated words are stripped before
  // alignment, so fold them in here — each repeated word is an extra word + full error.
  const repeatedWords = (repeatedRanges || []).flatMap((r) =>
    r && r.text ? r.text.split(/\s+/).filter(Boolean) : []
  );
  const baseAdditionWords = Array.isArray(extraTypedWords)
    ? extraTypedWords.slice()
    : typedWords.slice(referenceWords.length);
  const additionWords = [...baseAdditionWords, ...repeatedWords];

  // Ref positions a repeat duplicated. A word that is both skipped (omission) and
  // re-supplied by a repeat is counted once — under the repeat — so it is excluded
  // from the omission tally here to avoid double counting (the passage still shows
  // it struck through, which only indicates the nature of the mistake).
  // Extra spaces (2+ consecutive) → half mistakes. `extraSpaceCount` feeds the
  // tallies; `extraSpaceBefore` holds the typed-word ordinal that follows each
  // extra-space gap, used to drop an inline marker at that exact spot in the
  // Student Typed column.
  const extraSpaceCount = (userInput.match(/ {2,}/g) || []).length;
  const extraSpaceBefore = React.useMemo(() => {
    const set = new Set();
    let wordIdx = -1, spaceRun = 0, inWord = false;
    for (let c = 0; c < userInput.length; c++) {
      const ch = userInput[c];
      if (ch === ' ') { spaceRun++; inWord = false; }
      else if (/\s/.test(ch)) { spaceRun = 0; inWord = false; }
      else {
        if (!inWord) { if (spaceRun >= 2) set.add(wordIdx + 1); wordIdx++; inWord = true; }
        spaceRun = 0;
      }
    }
    return set;
  }, [userInput]);

  const spellingWords = [], omissionWords = [], capWords = [], punctWords = [];
  referenceWords.forEach((refWord, i) => {
    const status = wordStatuses[i] || 'pending';
    const typed = wordAt(i);
    if (status === 'error')   spellingWords.push({ refWord, typed });
    if (status === 'pending') {
      // Exclude only trailing omissions (after the last typed word) when the admin
      // disabled omission counting. A word that was omitted AND later repeated is
      // intentionally counted in BOTH tallies (two separate full mistakes).
      const isTrailing = i > lastTypedRefIdx;
      if (!isTrailing || countOmissions) omissionWords.push({ refWord, typed: '' });
    }
    if (status === 'half-error') {
      if (typed.toLowerCase() === refWord.toLowerCase()) capWords.push({ refWord, typed });
      else punctWords.push({ refWord, typed });
    }
  });
  const totalErrors = spellingWords.length + omissionWords.length + additionWords.length + capWords.length + punctWords.length + extraSpaceCount;
  const timeMin = timeElapsed > 0 ? timeElapsed / 60 : 1;
  const totalWords = parseFloat((totalStrokes / 5).toFixed(1));
  // Deduct 5 strokes only for pure full errors (spelling/omission/addition), not half-errors (cap/punct)
  const pureFullErrors = fullErrors - halfErrors;
  const correctStrokes = Math.max(0, totalStrokes - pureFullErrors * 5);

  const LineChart = ({ label, data, color }) => {
    const W=260,H=110,pl=28,pb=22,pt=8,pr=8,cw=W-pl-pr,ch=H-pb-pt;
    const max=Math.max(...data,1);
    const pts=data.map((v,i)=>[pl+(i/(data.length-1))*cw, pt+ch-(v/max)*ch]);
    return (
      <div className="pa-chart-box">
        <div className="pa-chart-label">{label}</div>
        <svg width={W} height={H}>
          {[0,25,50,75,100].map(p=>{const y=pt+ch-(p/100)*ch;return <line key={p} x1={pl} x2={W-pr} y1={y} y2={y} stroke="#e2e8f0" strokeWidth="1"/>})}
          <polyline points={pts.map(p=>p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth="2"/>
          {pts.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="3" fill={color}/>)}
          <text x={pl} y={H-4} fontSize="9" fill="#94a3b8">1</text>
          <text x={W-pr-8} y={H-4} fontSize="9" fill="#94a3b8">{data.length}</text>
          <text x={2} y={pt+6} fontSize="9" fill="#94a3b8">{Math.round(max)}</text>
        </svg>
        <div className="pa-chart-xlab">Time (Minutes)</div>
      </div>
    );
  };

  const mins=Math.max(2,Math.round(timeMin));
  const genSpeed=()=>Array.from({length:mins},(_,i)=>Math.max(0,grossSpeedCalculated*(0.6+0.4*((i+1)/mins))+(Math.random()-0.5)*4));
  const genAcc=()=>Array.from({length:mins},(_,i)=>Math.min(100,accuracy*(1.08-0.08*(i/mins))+(Math.random()-0.5)*5));
  const genErr=()=>Array.from({length:mins},(_,i)=>Math.max(0,(totalErrors/Math.max(1,mins))*(i+1)*0.9+(Math.random()-0.5)*2));

  const ErrorCard = () => (
    <div className="pa-error-card">
      <div className="pa-card-title">ERROR ANALYSIS</div>
      {[
        {icon:'🔺',label:'Spelling Mistakes',  count:spellingWords.length,             color:'#dc2626'},
        {icon:'🔴',label:'Omission Errors',    count:omissionWords.length,             color:'#ea580c'},
        {icon:'🟠',label:'Addition Errors',    count:additionWords.length,             color:'#d97706'},
        {icon:'🔵',label:'Formatting Errors',  count:capWords.length+punctWords.length,color:'#1d4ed8'},
        {icon:'␣', label:'Extra Spaces (½)',   count:extraSpaceCount,                  color:'#ea580c'},
        {icon:'↕', label:'Line / Para Changed',count:lineChangeCount,                  color:'#7c3aed'},
      ].map(({icon,label,count,color})=>(
        <div className="pa-error-row" key={label}>
          <span className="pa-error-icon">{icon}</span>
          <span className="pa-error-label">{label}</span>
          <span className="pa-error-count" style={{color}}>{count}</span>
        </div>
      ))}
      <div className="pa-error-total-row">
        <span className="pa-total-label">Total Errors</span>
        <span className="pa-total-count">{totalErrors}</span>
      </div>
    </div>
  );

  const renderMistakePanel = () => (
    <div className="pa-mistakes-layout">
      <ErrorCard/>
      <div className="pa-show-box">
        {[
          {key:'spelling', label:'Spelling Mistake',      count:spellingWords.length,  words:spellingWords},
          {key:'omission', label:'Omission Errors',       count:omissionWords.length,  words:omissionWords},
          {key:'addition', label:'Addition Errors',       count:additionWords.length,  words:additionWords.map(w=>({typed:w,refWord:''}))},
          {key:'cap',      label:'Capitalization Errors', count:capWords.length,       words:capWords},
          {key:'punct',    label:'Punctuation Errors',    count:punctWords.length,     words:punctWords},
          {key:'space',    label:'Extra Spaces (½ Mistake)', count:extraSpaceCount,    words:[]},
          {key:'linechg',  label:'Line / Para Changed',   count:lineChangeCount,       words:[]},
        ].map(({key,label,count,words})=>(
          <div key={key}>
            <div className="pa-show-row">
              <span className="pa-show-label">{label}–</span>
              <span className="pa-show-count" style={(key==='linechg'||key==='space')&&count>0?{color:key==='space'?'#ea580c':'#7c3aed',fontWeight:700}:{}}>{count}</span>
              {key==='linechg'
                ? count>0 && <span className="pa-show-btn" style={{background:'#ede9fe',color:'#6d28d9',cursor:'default',fontSize:'0.72rem'}}>Student skipped a line/paragraph {count} time{count>1?'s':''}</span>
                : key==='space'
                ? count>0 && <span className="pa-show-btn" style={{background:'#fff7ed',color:'#ea580c',cursor:'default',fontSize:'0.72rem'}}>{count} extra-space group{count>1?'s':''} · counted as half mistakes</span>
                : <button className="pa-show-btn" onClick={()=>setShowCat(showCat===key?null:key)}>{showCat===key?'Hide':'Show'}</button>
              }
            </div>
            {key!=='linechg' && key!=='space' && showCat===key && words.length>0 && (
              <div className="pa-show-words" style={passageFontFamily ? { fontFamily: passageFontFamily } : undefined}>
                {words.map((w,i)=>(
                  <span key={i} className="pa-word-chip">
                    <span className="pa-typed">{w.typed||'–'}</span>
                    {w.refWord&&<span className="pa-ref">({w.refWord})</span>}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
        <div className="pa-show-row pa-total-final">
          <span className="pa-show-label">Total Errors–</span>
          <span className="pa-show-count">{totalErrors}</span>
        </div>
      </div>
    </div>
  );

  const renderAnalysisPanel = () => (
    <div className="pa-analysis-layout">
      <div className="pa-stat-cards-row">
        <div className="pa-stat-card">
          <div className="pa-card-title">TYPING BREAKDOWN</div>
          {[
            {label:'Typed Keystrokes',    val:totalStrokes,                       color:''},
            {label:'Correct Keystrokes',  val:correctStrokes,                     color:'#16a34a'},
            {label:'Wrong Keystrokes',    val:totalStrokes-correctStrokes,        color:'#ea580c'},
            {label:'Errors per Minute',   val:(totalErrors/timeMin).toFixed(1),   color:''},
            {label:'Avg Keys per Word',   val:typedWords.length > 0 ? (totalStrokes / typedWords.length).toFixed(2) : '5.00', color:''},
            {label:'Spacebar Pressed',    val:Math.max(0, typedWords.length - 1), color:''},
          ].map(({label,val,color})=>(
            <div className="pa-bd-row" key={label}>
              <span>{label}</span>
              <span style={{color:color||'#1e293b',fontWeight:600}}>{val}</span>
            </div>
          ))}
        </div>
        <ErrorCard/>
        <div className="pa-stat-card">
          <div className="pa-card-title">TIME ANALYSIS</div>
          {(() => {
            const totalSec    = testDurationMinutes * 60;
            const activeSec   = timeElapsed;
            const idleSec     = Math.max(0, totalSec - activeSec);
            const fmt = (s) => `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
            return [
            {label:'Total Time',             val:fmt(totalSec),  color:''},
            {label:'Active Typing Time',     val:fmt(activeSec), color:'#16a34a'},
            {label:'Idle Time',              val:fmt(idleSec),   color:'#dc2626'},
            {label:'Time Per Word',          val:`${(activeSec/Math.max(1,totalStrokes/5)).toFixed(2)} sec`, color:''},
            {label:'Words Per Minute (Net)', val:`${netSpeedCalculated} WPM`, color:''},
            ].map(({label,val,color})=>(
              <div className="pa-bd-row" key={label}>
                <span>{label}</span>
                <span style={{color:color||'#1e293b',fontWeight:600}}>{val}</span>
              </div>
            ));
          })()}
        </div>
      </div>
      <div className="pa-charts-row">
        <LineChart label="SPEED OVER TIME (WPM)"   data={genSpeed()} color="#dc2626"/>
        <LineChart label="ACCURACY OVER TIME (%)"  data={genAcc()}   color="#dc2626"/>
        <LineChart label="ERRORS OVER TIME"         data={genErr()}   color="#dc2626"/>
      </div>
    </div>
  );

  const { byRef: extrasByRef, trailing: trailingExtras } = buildExtraWordPlacement(
    referenceWords.length, baseAdditionWords, extraTypedWordRefs, repeatedRanges
  );

  // ── Your Typed Passage: reconstruct what the student typed, in order, carrying
  //    every error marking. Substituted words are highlighted as wrong (yellow);
  //    half mistakes are orange; extra/repeated words appear as blue +word at their
  //    position; an omitted ref word is shown struck-through at the exact spot it
  //    should have appeared; an extra-space marker is dropped at each 2+ space gap.
  const renderExtra = (w, key) => (
    <span key={key}><span className="pa-res-extra">+{w}</span> </span>
  );
  const renderTyped = () => {
    const out = [];
    let typedOrd = 0; // count of emitted typed words, to place extra-space markers
    const emitSpace = () => {
      if (extraSpaceBefore.has(typedOrd))
        out.push(<span key={`sp-${typedOrd}`} className="pa-res-space" title="Extra space (½ mistake)">␣</span>);
    };
    referenceWords.forEach((refWord, i) => {
      const extras = extrasByRef.get(i);
      if (extras) extras.forEach((w, k) => { emitSpace(); out.push(renderExtra(w, `tx-${i}-${k}`)); typedOrd++; });
      const status = wordStatuses[i] || 'pending';
      const typed  = wordAt(i);
      if (status === 'correct')         { emitSpace(); out.push(<span key={i}>{typed} </span>); typedOrd++; }
      else if (status === 'error')      { emitSpace(); out.push(<span key={i}><span className="pa-res-wrong">{typed}</span> </span>); typedOrd++; }
      else if (status === 'half-error') { emitSpace(); out.push(<span key={i}><span className="pa-res-half">{typed}</span> </span>); typedOrd++; }
      else {
        // omission — show the missed reference word struck through at this exact
        // position. A trailing skip stays invisible when the admin disabled
        // omission counting (keeps the display consistent with the score).
        if (!(i > lastTypedRefIdx && !countOmissions))
          out.push(<span key={i}><span className="pa-res-omit">{refWord}</span> </span>);
      }
    });
    trailingExtras.forEach((w, i) => { emitSpace(); out.push(renderExtra(w, `tx-tail-${i}`)); typedOrd++; });
    return out;
  };

  const hasTyped = userInput.trim().length > 0;

  const renderComparePanel = () => {
    // Two-column compare. BOTH columns carry the error markings at the matching word
    // position so mistakes can be verified against the source. The "Your Typed Passage"
    // (right) shows what the student produced — omissions (strikethrough missed word),
    // wrong words (yellow), half mistakes (orange), extra/repeated words (blue +) and
    // extra-space markers. The "Original Passage" (left) highlights the corresponding
    // source word per category — missing/skipped (yellow), wrong spelling (red),
    // capitalization/punctuation (pink) and repeated/extra insertion points (dashed
    // underline). This is purely presentational — the error counting, scoring and
    // detection logic are unchanged.
    // ── Original Passage: the complete uploaded text, with each word highlighted to
    //    mirror the mistake made at that position (same categories as the typed column,
    //    using the spec colours). referenceWords may be trimmed (re-type tests); words
    //    beyond it come from the full passage and render plain (never compared/scored).
    const origWords = tokenizeResult(originalPassage || referenceWords.join(' '));
    const renderOriginal = () => {
      const out = [];
      const n = Math.max(referenceWords.length, origWords.length);
      for (let i = 0; i < n; i++) {
        const refWord = i < referenceWords.length ? referenceWords[i] : origWords[i];
        let cls = '';
        if (i < referenceWords.length) {
          const status = wordStatuses[i] || 'pending';
          if (status === 'error')            cls = 'pa-orig-wrong';   // wrong spelling / incorrect word — red
          else if (status === 'half-error')  cls = 'pa-orig-half';    // capitalization / punctuation — pink
          else if (status === 'pending') {
            // omission — yellow, mirroring the typed column (trailing skips stay
            // unmarked when the admin disabled omission counting, to match the score)
            if (!(i > lastTypedRefIdx && !countOmissions)) cls = 'pa-orig-omit';
          }
          // a repeated / extra word was typed at this spot → flag the source position
          // too (stacks with any status colour via a dashed underline)
          if (extrasByRef.has(i)) cls = `${cls} pa-orig-repeat`.trim();
        }
        out.push(<span key={i} className={cls || undefined}>{refWord} </span>);
      }
      return out;
    };

    return (
      <div className="pa-compare-layout">
        <div className="pa-compare-cols">
          <div className="pa-compare-col">
            <div className="pa-compare-header">Original Passage</div>
            <div className="pa-compare-body" style={passageFontFamily ? { fontFamily: passageFontFamily } : undefined}>{renderOriginal()}</div>
          </div>
          <div className="pa-compare-col">
            <div className="pa-compare-header">Your Typed Passage</div>
            <div className="pa-compare-body" style={passageFontFamily ? { fontFamily: passageFontFamily } : undefined}>
              {hasTyped ? renderTyped() : <em style={{color:'#9ca3af'}}>Nothing typed.</em>}
            </div>
          </div>
        </div>
      </div>
    );
  };

  if (view === 'mistakes') return renderMistakePanel();
  if (view === 'analysis') return renderAnalysisPanel();
  if (view === 'compare') return renderComparePanel();
  // 'typed' — the student's passage with every mistake marked in place.
  return (
    <div className="pa-typed-body" style={passageFontFamily ? { fontFamily: passageFontFamily } : undefined}>
      {hasTyped ? renderTyped() : <em style={{ color: '#9ca3af' }}>Nothing typed.</em>}
    </div>
  );
};

// ─── SummaryRow — one labelled figure in the detailed summary ────────────────
const SummaryRow = ({ label, value, formula, tone = 'text-navy-800', highlight = false }) => (
  <li className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2">
    <span className="text-slate-500">{label}</span>
    <span className={`font-semibold ${highlight ? 'rounded bg-yellow-100 px-1.5' : ''} ${tone}`}>{value}</span>
    {formula && <span className="basis-full text-right text-[11px] italic text-slate-400">{formula}</span>}
  </li>
);

// ─── Small display pieces for the new-design layout ─────────────────────────
const MetricTile = ({ label, value, color, icon: Icon, sub, big = false }) => (
  <li
    className="rounded-lg border p-2 text-center"
    style={{ backgroundColor: `${color}14`, borderColor: `${color}33` }}>
    <Icon className="mx-auto mb-1 h-3.5 w-3.5" style={{ color }} aria-hidden="true" />
    <p className="text-[10.5px] leading-snug" style={{ color }}>{label}</p>
    <p className={`font-display font-bold leading-tight text-navy-800 ${big ? 'text-[15px]' : 'text-[13.5px]'}`}>{value}</p>
    {sub && <p className="text-[9.5px] text-slate-400">{sub}</p>}
  </li>
);

const InfoRow = ({ label, children, w = 'w-[96px]' }) => (
  <div className="flex gap-1.5">
    <dt className={`${w} shrink-0 text-slate-500`}>{label}</dt>
    <dd className="min-w-0 break-words font-medium text-navy-800">: {children}</dd>
  </div>
);

const LegendChip = ({ label, children }) => (
  <span className="flex items-center gap-1.5 text-[10.5px] font-medium text-slate-600">
    <span className="text-[11px]">{children}</span> {label}
  </span>
);

const ActionButton = ({ icon: Icon, tone, active = false, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active || undefined}
    className={`flex items-center gap-1.5 rounded-md border px-3 py-2 text-[12px] font-medium transition-colors duration-150 ${tone} ${active ? 'bg-slate-100 ring-1 ring-current' : 'bg-white hover:bg-slate-50'}`}>
    <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {children}
  </button>
);

// ─── ResultScreen ─────────────────────────────────────────────────────────────
const ResultScreen = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [profileData, setProfileData] = React.useState({
    name: null, roll_no: null, fathers_name: null, category: null,
    user_id: null, phone: null, city: null, state: null, profile_image: null,
  });

  React.useEffect(() => {
    import('../services/api').then(({ userService }) => {
      userService.getProfile()
        .then(data => {
          if (data) setProfileData({
            name:          data.name,
            roll_no:       data.roll_no,
            fathers_name:  data.fathers_name,
            category:      data.category,
            user_id:       data.user_id,
            phone:         data.phone,
            city:          data.city,
            state:         data.state,
            profile_image: data.profile_image,
          });
        })
        .catch(e => console.error('Failed to load profile:', e));
    });
  }, []);

  const {
    gwpm, nwpm, accuracy, fullErrors = 0, halfErrors = 0,
    totalStrokes = 0, timeElapsed = 600, exam_name, chapter_no, date_taken,
    studentName, rollNo: stateRollNo,
    mode, typedText, referenceText,
    pattern,
    userInput = '', referenceWords = [], wordStatuses = [],
    lineChangeCount = 0, alignedTypedWords = null,
    extraTypedWords: stateExtraTypedWords = null,
    extraTypedWordRefs: stateExtraTypedWordRefs = null,
    repeatedRanges: stateRepeatedRanges = null,
    originalPassage = '',
  } = location.state || {};

  const patternName = pattern?.name || null;

  // Full uploaded passage for the "Original Passage" reading column. reference_words
  // may be trimmed to the portion the student actually reached (re-type tests cap the
  // stored words), so prefer the complete passage when supplied; fall back to the words.
  const fullOriginalPassage = originalPassage || referenceWords.join(' ');

  // Alignment-derived extra (addition) words arrive directly on a fresh test, or
  // live inside pattern_data when viewing a past result loaded from the DB.
  // Keeping the array authoritative (even when empty) avoids the trailing-slice
  // fallback double-counting repeated words.
  const extraTypedWords = Array.isArray(stateExtraTypedWords)
    ? stateExtraTypedWords
    : (Array.isArray(location.state?.pattern?.extra_typed_words) ? location.state.pattern.extra_typed_words : null);

  // Parallel ref-index anchors for the extra words above — used to place each
  // addition word inline at its exact passage position. Legacy results lack this
  // (null), in which case extras fall back to the end of the passage.
  const extraTypedWordRefs = Array.isArray(stateExtraTypedWordRefs)
    ? stateExtraTypedWordRefs
    : (Array.isArray(location.state?.pattern?.extra_typed_word_refs) ? location.state.pattern.extra_typed_word_refs : null);

  // Repeated word ranges may arrive directly (fresh test) or live inside
  // pattern_data when viewing a past result loaded from the DB.
  const repeatedRanges = Array.isArray(stateRepeatedRanges) && stateRepeatedRanges.length > 0
    ? stateRepeatedRanges
    : (Array.isArray(location.state?.pattern?.repeated_ranges) ? location.state.pattern.repeated_ranges : []);
  const repeatedWordCount = repeatedRanges.reduce((sum, r) => sum + ((r.end ?? 0) - (r.start ?? 0) + 1), 0);
  // A word that is BOTH omitted at its original position AND later repeated counts
  // as TWO separate full mistakes (omission + repetition); the two tallies are no
  // longer de-duplicated.
  // Extra spaces (2+ consecutive) each count as one half mistake (see below).
  const extraSpaceCount = (userInput.match(/ {2,}/g) || []).length;

  // ─── Typed-word alignment (typed word shown at each ref position) ─────────────
  // A fresh test passes `alignedTypedWords` directly. Results opened from history
  // (My Results / Admin) come through the DB, which stores `word_statuses` but NOT
  // the alignment array — so `alignedTypedWords` is null and the compare/passage
  // columns would fall back to a POSITIONAL map (typedWords[i]). After any omission
  // that map is off-by-one for every following word, making a typed word look
  // missing (e.g. an omitted "drain" hides the next typed "of"). Reconstruct the
  // alignment deterministically from the data we DO have: walk the reference and
  // assign the next non-repeat typed word to each non-pending position, honouring
  // the stored insertion anchors. This matches the grading alignment exactly for
  // results that carry repeat/insertion metadata (all current results) and is
  // never worse than the positional fallback for older ones.
  const effectiveAlignedTypedWords = React.useMemo(() => {
    if (Array.isArray(alignedTypedWords) && alignedTypedWords.length) return alignedTypedWords;
    if (!Array.isArray(referenceWords) || referenceWords.length === 0) return null;
    if (!Array.isArray(wordStatuses) || wordStatuses.length === 0) return null;
    const typedWords = userInput.trim().split(/\s+/).filter(Boolean);
    // Words stripped before grading because they duplicated an earlier passage span.
    const covered = new Set();
    (repeatedRanges || []).forEach((r) => {
      for (let k = r.start; k <= r.end; k++) covered.add(k);
    });
    const wordsForAlignment = typedWords.filter((_, i) => !covered.has(i));
    const exWords = Array.isArray(extraTypedWords) ? extraTypedWords : [];
    const exRefs  = Array.isArray(extraTypedWordRefs) ? extraTypedWordRefs : [];
    // We can only place insertions (and thus stay in sync) when each one carries a
    // ref anchor. Some legacy results stored extra words without anchors; for those
    // the walk would desync after the first insertion, so we bail out to the old
    // positional fallback rather than render something worse.
    if (exWords.length > 0 && exRefs.length !== exWords.length) return null;
    const out = new Array(referenceWords.length).fill('');
    let tp = 0, ex = 0;
    for (let i = 0; i < referenceWords.length; i++) {
      // Insertions (extra words) sit *before* the ref word they were typed ahead of;
      // they consume a typed word without mapping to a reference position.
      while (ex < exWords.length && exRefs[ex] === i) { tp++; ex++; }
      const s = wordStatuses[i];
      if (s && s !== 'pending') { out[i] = wordsForAlignment[tp] || ''; tp++; }
      // pending → omission: no typed word consumed.
    }
    return out;
  }, [alignedTypedWords, userInput, referenceWords, wordStatuses, repeatedRanges, extraTypedWords, extraTypedWordRefs]);

  const isStenoResult = !!(typedText && referenceText);

  // Font group of this result — used to render the passage in the correct Hindi font.
  // Kruti Dev / Remington are legacy glyph fonts (Hindi glyphs at ASCII positions), so
  // their stored text MUST render in the Kruti Dev font or it shows as raw English
  // characters (e.g. "mik/;{k"). Mangal is true Unicode Devanagari. Resolution order:
  //   1. explicit fontGroup (fresh typing/steno test, incl. self-assessment)
  //   2. Steno Hindi font type (fresh, or persisted in pattern_data for saved results)
  //   3. mode (saved typing results store the font group as the mode)
  const resultFontGroup =
    location.state?.fontGroup
    || fontGroupForHindiType(location.state?.hindiFontType)
    || fontGroupForHindiType(location.state?.pattern?.hindi_font_type)
    || mode
    || '';
  const passageFontFamily = fontFamilyForFontGroup(resultFontGroup);

  const handleReturn = () => {
    // Honor the listing page the admin opened this result from (e.g. the
    // Typing & Steno Results page) so Back returns there instead of always
    // defaulting to Student Management.
    const returnTo = location.state?.returnTo;
    if (returnTo) { navigate(returnTo); return; }
    const role = localStorage.getItem('role');
    navigate(role === 'Admin' || role === 'SuperAdmin' || role === 'SubAdmin' ? '/admin/students' : '/dashboard');
  };

  const username     = studentName || profileData.name || localStorage.getItem('username') || 'Student';
  const rollNo       = stateRollNo || profileData.roll_no || '—';
  const fathersName  = profileData.fathers_name || '—';
  const category     = profileData.category || '—';
  const userId       = profileData.user_id || localStorage.getItem('username') || '—';
  const phone        = profileData.phone || '—';
  const city         = profileData.city || '';
  const state        = profileData.state || '';
  // Build full image URL — backend serves at {API_BASE_URL}/uploads/...
  const profileImageUrl = profileData.profile_image
    ? (profileData.profile_image.startsWith('http')
        ? profileData.profile_image
        : `${API_BASE_URL}${profileData.profile_image}`)
    : null;

  const formattedDate = date_taken
    ? new Date(date_taken).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const timeTakenStr = formatTime(timeElapsed);
  const timeMinutes = timeElapsed > 0 ? timeElapsed / 60 : 1;

  // Actual space-delimited word counts — shown in the display cards
  const actualTypedWordCount   = userInput.trim().split(/\s+/).filter(Boolean).length;
  const actualCorrectWordCount = isStenoResult
    ? _stenoCorrectCount(typedText, referenceText)
    : wordStatuses.filter(s => s === 'correct').length;

  // ─── Pattern-driven Calculations ─────────────────────────────────────────────
  // Pattern controls whether speed counts in Words or Strokes.
  // 'Words' = actual typed word count. 'Strokes' = totalStrokes/5 (industry standard).
  const speedCount = pattern?.speed_count ?? 'Strokes';   // 'Words' | 'Strokes'
  const isStrokeMode = speedCount === 'Strokes';

  // Net & Gross Speed are ALWAYS reported in Words, whatever the Speed Count.
  // Stroke-counted exams convert keystrokes → words (5 strokes = 1 word) for
  // every speed / net / penalty figure, so the labels never switch to strokes.
  const unitLabel = 'Words';   // "Total ___ Typed", "Net ___ Typed", "Penalty ___"
  const grossAbbr = 'GWPM';
  const netAbbr   = 'NWPM';
  const speedUnit = 'wpm';

  const halfMistakeEnabled = pattern?.half_mistake_enabled ?? true;
  
  // Extract all visibility toggles
  const showHalfMistakes = pattern?.show_half_mistakes ?? true;
  const showFullMistakes = pattern?.show_full_mistakes ?? true;
  const showTotalStrokes = pattern?.show_total_strokes ?? true;
  const showTotalWords = pattern?.show_total_words ?? true;
  const showTotalErrors = pattern?.show_total_errors ?? true;
  const showCorrectWords = pattern?.show_correct_words ?? true;
  const showGrossSpeed = pattern?.show_gross_speed ?? true;
  const showNetSpeed = pattern?.show_net_speed ?? true;
  const showAccuracy = pattern?.show_accuracy ?? true;
  const showPenaltyWords = pattern?.show_penalty_words ?? true;
  const showIgnorableMistakes = pattern?.show_ignorable_mistakes ?? true;
  const countOmissions = pattern?.count_omissions_as_errors ?? true;
  // Components that older results don't carry: shown only when the exam chose them
  // (words in test and rank were always shown).
  const showTestWords = pattern?.show_test_words ?? true;
  const showRank = pattern?.show_rank ?? true;
  const showTestStrokes = pattern?.show_test_strokes ?? false;
  const showCorrectStrokes = pattern?.show_correct_strokes ?? false;
  const showBackspaceCount = pattern?.show_backspace_count ?? false;
  const backspaceCount = pattern?.backspace_count ?? null;

  // ─── Recompute error counts from wordStatuses ────────────────────────────────
  // Always derive from wordStatuses so Full Mistakes = Total Errors in analysis panel.
  // Fixes mismatches from old stored results or detectLineChanges divergence.
  const _typedWds  = userInput.trim().split(/\s+/).filter(Boolean);
  const _wordAtFn  = (i) => effectiveAlignedTypedWords ? (effectiveAlignedTypedWords[i] || '') : (_typedWds[i] || '');
  const _lastTyped = (() => {
    for (let i = wordStatuses.length - 1; i >= 0; i--) {
      if (wordStatuses[i] && wordStatuses[i] !== 'pending') return i;
    }
    return -1;
  })();
  // An empty-but-present array means alignment found zero insertions (authoritative);
  // only fall back to the trailing-slice heuristic for legacy results that lack the field.
  // Repeated words are counted separately via repeatedWordCount (below), so they must
  // NOT also leak in through the trailing slice.
  const _addCount = Array.isArray(extraTypedWords)
    ? extraTypedWords.length
    : _typedWds.slice(referenceWords.length).length;

  let _sp = 0, _om = 0, _cap = 0, _pct = 0;
  if (!isStenoResult && referenceWords.length > 0) {
    referenceWords.forEach((refWord, i) => {
      const s = wordStatuses[i] || 'pending';
      const t = _wordAtFn(i);
      if (s === 'error') _sp++;
      if (s === 'pending') {
        const isTrailing = i > _lastTyped;
        if (!isTrailing || countOmissions) _om++;
      }
      if (s === 'half-error') {
        if (t.toLowerCase() === refWord.toLowerCase()) _cap++;
        else _pct++;
      }
    });
  }
  // For steno fall back to passed-in props; for typing always use wordStatuses-derived values.
  //
  // Full-mistake categories (count as 1 each): spelling/substitution (_sp), omission
  // (_om), addition (_addCount) and repeated words. repeatedWordCount is added here
  // because repeated words are stripped before alignment and therefore not reflected
  // in wordStatuses — they must be counted separately.
  //
  // Half-mistake categories (count as 0.5 each): capitalisation (_cap), punctuation
  // (_pct) and extra spaces. These belong to effectiveHalfErrors ONLY — they must NOT
  // also be added to effectiveFullErrors, otherwise each one is counted as 1.5
  // (once as a full mistake + 0.5 as a half mistake), which inflated totalMistakes
  // and the penalty (e.g. 15 raw errors → bogus 18 weighted mistakes).
  const effectiveFullErrors = isStenoResult ? fullErrors : (_sp + _om + _addCount + repeatedWordCount);
  const effectiveHalfErrors = isStenoResult ? halfErrors : (_cap + _pct + extraSpaceCount);

  // ─── Score: the shared formula, driven entirely by the result pattern ─────────
  const _correctWordCount = wordStatuses.filter((s) => s === 'correct').length;
  const _correctStrokes = referenceWords.reduce((sum, w, i) => sum + (wordStatuses[i] === 'correct' ? String(w).length + 1 : 0), 0);
  const score = scoreResult(isStenoResult ? {
    pattern,
    steno: true,
    fullErrors: effectiveFullErrors,
    halfErrors: effectiveHalfErrors,
    totalStrokes,
    typedWords: actualTypedWordCount,
    correctWords: pattern?.correct_words ?? null,
    correctStrokes: pattern?.correct_strokes ?? null,
    timeElapsed,
    originalWords: (referenceWords.length ? referenceWords : tokenizeResult(referenceText || '')).filter(Boolean).length,
    transpositions: Number(pattern?.transpositions) || 0,
    trailingOmissions: Number(pattern?.trailing_omissions) || 0,
    missingWords: Number(pattern?.omitted_words) || 0,
    extraWords: Number(pattern?.added_words) || 0,
    punctuation: Number(pattern?.punctuation_mistakes) || 0,
  } : {
    pattern,
    fullErrors: effectiveFullErrors,
    halfErrors: effectiveHalfErrors,
    totalStrokes,
    typedWords: actualTypedWordCount,
    correctWords: _correctWordCount,
    correctStrokes: _correctStrokes,
    timeElapsed,
    originalWords: referenceWords.length,
    testStrokes: referenceWords.join(' ').length,
    extraWords: _addCount + repeatedWordCount,
    missingWords: _om,
    extraSpaces: extraSpaceCount,
    punctuation: Math.min(_cap + _pct, pattern?.punctuation_mistakes ?? _pct),
    uncountedWords: countOmissions ? 0 : referenceWords.filter((_, i) => i > _lastTyped && (wordStatuses[i] || 'pending') === 'pending').length,
  });

  const totalWords = score.totalWords;
  const grossSpeedCalculated = score.gwpm;
  const halfMistakeMultiplier = score.halfWeight;
  const totalMistakes = score.totalMistakes;
  const weights = score.weights;
  const simpleWeights = weights.extra === weights.full && weights.missing === weights.full && weights.space === weights.half && weights.punctuation === weights.half;
  const weigh = (n, w) => (w === 1 ? `${n}` : `(${n} × ${w})`);
  // "12 + (4 × 0.5) = 14", or one term per kind of mistake when they weigh differently.
  const totalMistakesFormula = simpleWeights || isStenoResult
    ? (simpleWeights ? `${weigh(score.fullErrors, weights.full)} + (${score.halfErrors} × ${weights.half}) = ${totalMistakes}` : `weighted per kind of mistake = ${totalMistakes}`)
    : `${[[_sp, weights.full], [_addCount + repeatedWordCount, weights.extra], [_om, weights.missing], [_cap, weights.half], [_pct, weights.punctuation], [extraSpaceCount, weights.space]].filter(([n]) => n > 0).map(([n, w]) => weigh(n, w)).join(' + ') || 0} = ${totalMistakes}`;
  const penaltyFormula = `${score.penaltyFormula} = ${score.penaltyWords}`;
  const accuracyFormula = {
    speed: 'Net Speed ÷ Gross Speed × 100',
    typed_words: '(Typed Words − Mistakes) ÷ Typed Words × 100',
    total_words: '(Total Words − Mistakes) ÷ Total Words × 100',
    typed_strokes: '(Typed KeyStrokes − Mistakes in strokes) ÷ Typed KeyStrokes × 100',
    total_strokes: '(Total KeyStrokes − Mistakes in strokes) ÷ Total KeyStrokes × 100',
  }[score.accuracyOn];
  const showKdph = pattern?.show_kdph ?? (score.speedUnit === 'KDPH');
  const showMarks = (pattern?.show_marks ?? true) && score.marks !== null;
  const requiredUnit = score.speedUnit;
  const testStrokeCount = isStenoResult ? String(referenceText || '').trim().length : referenceWords.join(' ').length;
  const correctStrokeCount = isStenoResult ? (pattern?.correct_strokes ?? null) : _correctStrokes;
  const penaltyFactor = score.penaltyFactor;
  const penaltyType   = score.penaltyType;
  const ignorableEnabled = score.ignorableEnabled;
  const ignorablePercent = score.ignorablePercent;
  const deductionPerMistake = score.deductionPerMistake;
  const ignorableAllowance = score.ignorableAllowance;
  const excessMistakes = score.excessMistakes;
  const penaltyDiv5 = penaltyType === 'Stroke';
  const penaltyWords = score.penaltyWords;
  const netWordsCalculated = score.netWords;
  const netSpeedCalculated = score.nwpm;
  const correctWordsCalculated = parseFloat(Math.max(0, totalWords - totalMistakes).toFixed(2));
  const accuracyCalculated = score.accuracy;
  const stenoScore = score.percentBased ? score : null;

  const qualifyOn     = score.qualifyOn;
  const requiredSpeed = score.requiredSpeed;
  const requiredAcc   = score.requiredAccuracy;
  const speedToCheck  = score.speedToCheck;

  // Value shown in the "Ignorable Mistake (%)" row — the configured percentage of
  // mistakes that was forgiven for this attempt (0 when the feature is disabled).
  const ignorableMistakePercent = ignorableEnabled ? ignorablePercent : 0;

  const displayAccuracy = score.accuracy;
  const isQualified = score.qualified;
  const testDurationMinutes = location.state?.testDurationMinutes || Math.floor(timeElapsed / 60) || 10;
  const backspaceControl = location.state?.backspaceControl || 'Full Backspace';

  // ─── Print ref ───────────────────────────────────────────────────────────────
  const printRef = React.useRef(null);

  const handlePrint = React.useCallback(() => {
    const node = printRef.current;
    if (!node) return;

    // Gather all stylesheet text from the current page
    let cssText = '';
    try {
      Array.from(document.styleSheets).forEach(sheet => {
        try {
          Array.from(sheet.cssRules || []).forEach(rule => { cssText += rule.cssText + '\n'; });
        } catch (_) {/* cross-origin sheet — skip */}
      });
    } catch (_) {}

    // Build a self-contained HTML document with all styles embedded
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Typing Test Result</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #fff; font-family: 'Times New Roman', Times, serif; }
    ${cssText}
    /* Force colours to print */
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .no-print { display: none !important; }
  </style>
</head>
<body>
  ${node.innerHTML}
</body>
</html>`;

    // Use Electron IPC if available, else fall back to browser print
    if (window.electronAPI && window.electronAPI.printResult) {
      window.electronAPI.printResult(html).catch(err => {
        console.error('Electron print error:', err);
        window.print();
      });
    } else {
      window.print();
    }
  }, []);

  // ─── New-design page state (display only) ───────────────────────────────────
  const role = localStorage.getItem('role');
  const isStaffViewer = ['Admin', 'SuperAdmin', 'Sub-Admin', 'SubAdmin'].includes(role);
  const examId    = location.state?.examId || null;
  const chapterId = location.state?.chapterId || null;
  const studentId = location.state?.studentId || null;
  const testType  = location.state?.testType || null;
  const isStenoMode = isStenoResult || /steno/i.test(mode || '');

  const [activeView, setActiveView] = React.useState(null); // 'mistakes' | 'analysis' | 'compare'
  const [plainText, setPlainText]   = React.useState(false);
  const [notice, setNotice]         = React.useState('');
  const [rankInfo, setRankInfo]     = React.useState(null);
  const viewPanelRef = React.useRef(null);
  // Same random display ID as before, but stable across re-renders.
  const [resultId] = React.useState(() => `RES-${Math.floor(Math.random() * 90000000 + 10000000)}`);

  // Rank on this test (same endpoint the test lists use). Missing/offline → no rank shown.
  React.useEffect(() => {
    if (!chapterId || !studentId) return undefined;
    let alive = true;
    import('../services/api').then(({ resultService }) =>
      resultService.getChapterRank(chapterId, studentId)
        .then((info) => { if (alive) setRankInfo(info || null); })
        .catch(() => {}));
    return () => { alive = false; };
  }, [chapterId, studentId]);

  React.useEffect(() => {
    if (activeView) viewPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [activeView]);

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2500);
  };

  const toggleView = (key) => setActiveView((v) => (v === key ? null : key));

  const handleFullScreen = () => {
    const el = viewPanelRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.() || el.webkitRequestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  };

  const handleBackToList = () => {
    if (isStaffViewer) { handleReturn(); return; }
    navigate('/results');
  };

  const reattemptTo = isStaffViewer ? null
    : examId
      ? (testType === 'Live Test' ? `/live-test/exam/${examId}` : isStenoMode ? `/steno/${examId}` : `/typing-exam/${examId}`)
      : `/self-assessment/${/hindi/i.test(mode || '') ? 'hindi' : 'eng'}-${isStenoMode ? 'steno' : 'typing'}`;

  const leaderboardTo = isStaffViewer ? '/admin/leaderboard' : '/leaderboard';

  const handleShare = async () => {
    const parts = [
      showGrossSpeed && `Gross ${grossSpeedCalculated} WPM`,
      showNetSpeed && `Net ${netSpeedCalculated} WPM`,
      showAccuracy && `Accuracy ${displayAccuracy}%`,
      isQualified ? 'Qualified' : 'Not Qualified',
    ].filter(Boolean);
    const text = `${username} — ${exam_name || 'Practice Test'}${chapter_no ? ` (Test #${chapter_no})` : ''}: ${parts.join(' · ')}`;
    try {
      if (navigator.share) { await navigator.share({ title: 'Typing Test Result', text }); return; }
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(text);
      flash('Result summary copied to clipboard');
    } catch {
      flash('Could not copy the result summary');
    }
  };

  // Display helpers for the new layout
  const fmtNum = (n) => parseFloat(Number(n || 0).toFixed(2));
  const originalWordCount = isStenoResult ? tokenizeResult(referenceText || '').length : referenceWords.length;
  const language = /hindi/i.test(`${mode || ''} ${resultFontGroup || ''}`) ? 'Hindi' : 'English';
  const candidateUserId = isStaffViewer ? (stateRollNo || '—') : userId;
  const speedGap = fmtNum(speedToCheck - requiredSpeed);

  const penaltyRows = isStenoResult ? [
    { label: 'Full Mistakes', count: score.fullErrors, weight: weights.full },
    { label: 'Half Mistakes', count: score.halfErrors, weight: halfMistakeMultiplier },
  ] : [
    { label: 'Spelling / Wrong Word', count: _sp, weight: weights.full },
    { label: 'Omission', count: _om, weight: weights.missing },
    { label: 'Addition', count: _addCount, weight: weights.extra },
    { label: 'Repetition', count: repeatedWordCount, weight: weights.extra },
    { label: 'Capitalisation', count: _cap, weight: weights.half },
    { label: 'Punctuation', count: _pct, weight: weights.punctuation },
    { label: 'Extra Space', count: extraSpaceCount, weight: weights.space },
  ];

  const aiInput = (!isStenoResult && referenceWords.length > 0) ? {
    exam: exam_name,
    mode,
    kind: 'typing',
    gross_wpm: grossSpeedCalculated,
    net_wpm: netSpeedCalculated,
    accuracy: accuracyCalculated,
    minutes: parseFloat(timeMinutes.toFixed(2)),
    target_wpm: requiredSpeed,
    target_accuracy: requiredAcc,
    total_words: totalWords,
    correct_words: correctWordsCalculated,
  } : null;
  const mistakeCounts = {
    spelling: _sp,
    omission: _om,
    addition: _addCount,
    repetition: repeatedWordCount,
    capitalisation: _cap,
    punctuation: _pct,
    extraSpace: extraSpaceCount,
  };
  const openAiAnalysis = () => {
    const mistakes = collectMistakes({
      referenceWords, wordStatuses, wordAt: _wordAtFn, lastTypedIndex: _lastTyped, countOmissions, extraTypedWords,
    });
    navigate('/ai-analysis', { state: aiAnalysisState({ aiInput, counts: mistakeCounts, mistakes, passageFontFamily }) });
  };

  const passageReviewProps = {
    userInput,
    referenceWords,
    wordStatuses,
    fullErrors: score.fullErrors,
    halfErrors: score.halfErrors,
    totalStrokes,
    timeElapsed,
    testDurationMinutes,
    netSpeedCalculated,
    grossSpeedCalculated,
    accuracy: accuracyCalculated,
    lineChangeCount,
    alignedTypedWords: effectiveAlignedTypedWords,
    extraTypedWords,
    extraTypedWordRefs,
    countOmissions,
    repeatedRanges,
    originalPassage: fullOriginalPassage,
    passageFontFamily,
  };

  // Components chosen on the exam that have no tile of their own below.
  const extraComponents = [
    showTestStrokes && { label: 'Total KeyStrokes (in Test)', value: testStrokeCount, icon: KeyboardIcon, color: '#0D6EFD' },
    showCorrectStrokes && correctStrokeCount !== null && { label: 'Right KeyStrokes', value: correctStrokeCount, icon: CheckCircle2Icon, color: '#198754' },
    showKdph && { label: 'Gross KDPH', value: score.grossKdph, icon: GaugeIcon, color: '#6F42C1' },
    showKdph && { label: 'Net KDPH', value: score.netKdph, icon: TrendingUpIcon, color: '#0EA5E9' },
    showBackspaceCount && backspaceCount !== null && { label: 'Backspace Count', value: backspaceCount, icon: ArrowLeftIcon, color: '#64748B' },
    showIgnorableMistakes && ignorableEnabled && { label: 'Ignorable Mistakes', value: Math.min(ignorableAllowance, totalMistakes), icon: MinusCircleIcon, color: '#64748B', sub: `${ignorablePercent}% allowed` },
    showMarks && { label: 'Marks', value: score.marks, icon: AwardIcon, color: '#F59E0B' },
  ].filter(Boolean);

  // Steno page: mistakes split for the tiles, same rules as the grader.
  const stenoMarked = isStenoResult ? stenoMarkup(typedText, referenceText) : null;
  const finishedAt = date_taken ? new Date(date_taken) : new Date();
  const timeOf = (d) => d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase();
  const openStenoAi = () => navigate('/ai-analysis', {
    state: stenoAiState({
      typed: typedText, reference: referenceText, metrics: stenoScore, exam: exam_name, mode, pattern, passageFontFamily,
      minutes: parseFloat(timeMinutes.toFixed(2)),
    }),
  });

  return (
    <div className="result-layout">
      {/* ── Print-only sheet (matches government exam format) ── */}
      <div className="print-only-wrapper" ref={printRef}>
        <PrintSheet
          examName={exam_name}
          chapterNo={chapter_no}
          patternName={patternName}
          examDate={formattedDate}
          candidateName={username}
          rollNo={rollNo}
          fathersName={fathersName}
          category={category}
          userId={userId}
          phone={phone}
          city={city}
          state={state}
          profileImage={profileImageUrl}
          mode={mode}
          testDurationMinutes={testDurationMinutes}
          timeTakenStr={timeTakenStr}
          fullErrors={score.fullErrors}
          halfErrors={score.halfErrors}
          totalMistakes={totalMistakes}
          halfMistakeEnabled={halfMistakeEnabled}
          ignorableEnabled={ignorableEnabled}
          ignorableAllowance={ignorableAllowance}
          excessMistakes={excessMistakes}
          deductionPerMistake={deductionPerMistake}
          ignorableMistakePercent={ignorableMistakePercent}
          penaltyWords={penaltyWords}
          penaltyFactor={penaltyFactor}
          penaltyType={penaltyType}
          unitLabel={unitLabel}
          grossAbbr={grossAbbr}
          netAbbr={netAbbr}
          speedUnit={speedUnit}
          penaltyDiv5={penaltyDiv5}
          totalStrokes={totalStrokes}
          totalWords={totalWords}
          grossSpeedCalculated={grossSpeedCalculated}
          netSpeedCalculated={netSpeedCalculated}
          accuracy={displayAccuracy}
          qualifyOn={qualifyOn}
          requiredSpeed={requiredSpeed}
          isQualified={isQualified}
          netWordsCalculated={netWordsCalculated}
          correctWordsCalculated={correctWordsCalculated}
          backspaceControl={backspaceControl}
          showHalfMistakes={showHalfMistakes}
          showFullMistakes={showFullMistakes}
          showTotalStrokes={showTotalStrokes}
          showTotalWords={showTotalWords}
          showTotalErrors={showTotalErrors}
          showCorrectWords={showCorrectWords}
          showGrossSpeed={showGrossSpeed}
          showNetSpeed={showNetSpeed}
          showAccuracy={showAccuracy}
          showPenaltyWords={showPenaltyWords}
          showIgnorableMistakes={showIgnorableMistakes}
          userInput={userInput}
          referenceWords={referenceWords}
          wordStatuses={wordStatuses}
          typedText={typedText}
          referenceText={referenceText}
          isStenoResult={isStenoResult}
          lineChangeCount={lineChangeCount}
          alignedTypedWords={effectiveAlignedTypedWords}
          extraTypedWords={extraTypedWords}
          extraTypedWordRefs={extraTypedWordRefs}
          countOmissions={countOmissions}
          repeatedRanges={repeatedRanges}
          passageFontFamily={passageFontFamily}
          totalMistakesFormula={totalMistakesFormula}
          penaltyFormula={penaltyFormula}
          requiredUnit={requiredUnit}
          extraRows={extraComponents.map((c) => [c.label, c.value])}
        />
      </div>

      {/* ══ On-screen result (new design). Every value below is computed above;
          this block only lays them out. The pattern's show_* toggles still
          decide which figures appear. ══ */}
      <div className="sheet-container result-v2">
      {isStenoResult ?
        <StenoResultView
          candidate={{
            name: username,
            userId: candidateUserId,
            course: `Stenography (${language})`,
            rollNo: !isStaffViewer && rollNo !== '—' ? rollNo : null,
            photo: !isStaffViewer ? profileImageUrl : null,
          }}
          dictation={{
            name: `${exam_name || 'Self Practice'}${chapter_no ? ` — Dictation No. ${chapter_no}` : ''}`,
            topic: passageTopic(referenceText),
            no: chapter_no,
            language,
          }}
          test={{
            type: testType || 'Practice Test',
            date: finishedAt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
            start: timeOf(new Date(finishedAt.getTime() - timeElapsed * 1000)),
            end: timeOf(finishedAt),
            total: timeElapsed % 60 === 0 ? `${timeElapsed / 60} Min` : `${timeTakenStr} Min`,
            pattern: patternName,
          }}
          verdict={{ qualified: isQualified, rank: showRank ? rankInfo : null, requiredAccuracy: requiredAcc }}
          tiles={{
            originalWords: originalWordCount,
            typedWords: actualTypedWordCount,
            full: score.fullErrors,
            half: Math.max(0, score.halfErrors - stenoMarked.counts.punctuation),
            punctuation: stenoMarked.counts.punctuation,
            transposition: pattern?.transpositions ?? stenoMarked.counts.transposition,
            transpositionRule: pattern?.transposition_mistake || 'none',
            mistakePercent: stenoScore.mistakePercent ?? 0,
            accuracy: displayAccuracy,
            strokes: totalStrokes,
            speed: grossSpeedCalculated,
            showWords: showTotalWords,
            showFull: showFullMistakes,
            showHalf: showHalfMistakes,
            showAccuracy,
            showStrokes: showTotalStrokes,
            showSpeed: showGrossSpeed,
            showTestWords,
            extra: extraComponents,
          }}
          markup={stenoMarked}
          typedText={typedText}
          plainText={plainText}
          setPlainText={setPlainText}
          passageFontFamily={passageFontFamily}
          listLabel="Steno"
          listTo={isStaffViewer ? location.state?.returnTo || '/admin/results' : `/test-analysis/${language === 'Hindi' ? 'hindi' : 'eng'}-steno`}
          onDownload={handlePrint}
          onPrint={handlePrint}
          onReattempt={reattemptTo ? () => navigate(reattemptTo) : null}
          actionArea={<>
            <Panel className="mb-4">
              <div className="flex flex-wrap gap-2.5">
                <ActionButton icon={ArrowLeftIcon} tone="border-emerald-300 text-emerald-700" onClick={handleBackToList}>Back to Result List</ActionButton>
                <ActionButton icon={SearchCheckIcon} tone="border-rose-300 text-rose-600" active={activeView === 'mistakes'} onClick={() => toggleView('mistakes')}>Click to Check Mistake</ActionButton>
                <ActionButton icon={GitCompareIcon} tone="border-primary text-primary" active={activeView === 'compare'} onClick={() => toggleView('compare')}>Click to Compare Passage</ActionButton>
                <ActionButton icon={SparklesIcon} tone="border-teal-300 text-teal-700" onClick={openStenoAi}>Deep Analysis</ActionButton>
                <ActionButton icon={TrophyIcon} tone="border-violet-300 text-violet-700" onClick={() => navigate(leaderboardTo)}>View Leaderboard</ActionButton>
                {reattemptTo &&
                  <ActionButton icon={RotateCcwIcon} tone="border-amber-300 text-amber-700" onClick={() => navigate(reattemptTo)}>Re-Attempt Test</ActionButton>
                }
                <ActionButton icon={DownloadIcon} tone="border-primary text-primary" onClick={handlePrint}>Download Result (PDF)</ActionButton>
                <ActionButton icon={PrinterIcon} tone="border-slate-300 text-slate-600" onClick={handlePrint}>Print Result</ActionButton>
                <ActionButton icon={Share2Icon} tone="border-slate-300 text-slate-600" onClick={handleShare}>Share Result</ActionButton>
              </div>
              <p className="mt-3 rounded bg-slate-50 px-3 py-2 text-[11.5px] text-slate-500">
                Note: Steno results are decided on the percentage: {`% of Mistakes = ${simpleWeights ? `(Full${weights.full === 1 ? '' : ` × ${weights.full}`} + Half × ${halfMistakeMultiplier})` : 'Counted Mistakes'} ÷ Original Words × 100`}, Accuracy = 100 − % of Mistakes.
              </p>
            </Panel>
            {activeView &&
              <section ref={viewPanelRef} className="scroll-mt-4 overflow-auto rounded-xl border border-slate-200 bg-white shadow-card">
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
                  <h3 className="font-display text-[14px] font-semibold text-navy-800">{activeView === 'mistakes' ? 'Mistake Analysis' : 'Compare Passage'}</h3>
                  <span className="ml-auto flex items-center gap-2">
                    <button type="button" onClick={handleFullScreen} className="flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-[11.5px] font-medium text-slate-600 hover:bg-slate-50">
                      <MaximizeIcon className="h-3.5 w-3.5" aria-hidden="true" /> Full Screen
                    </button>
                    <button type="button" onClick={() => setActiveView(null)} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
                      <XIcon className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </span>
                </div>
                <div className="pa-panel">
                  <StenoDiff typed={typedText} reference={referenceText} pattern={pattern} passageFontFamily={passageFontFamily} part={activeView === 'compare' ? 'compare' : 'summary'} />
                </div>
              </section>
            }
          </>} /> :
      <>

        {/* ── Page heading + actions ─────────────────────── */}
        <div className="nd no-print mb-4 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={isStaffViewer ? handleReturn : () => navigate('/dashboard')}
              className="mb-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-primary hover:underline">
              {isStaffViewer
                ? <><ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" /> Back</>
                : <><HomeIcon className="h-3.5 w-3.5" aria-hidden="true" /> Dashboard</>}
            </button>
            <div className="flex items-start gap-3">
              <TrophyIcon className="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <h2 className="font-display text-[22px] font-bold leading-tight text-navy-800 sm:text-[26px]">
                  {isStenoResult ? 'Steno Test Result' : 'Typing Test Result'}
                </h2>
                <p className="text-[12.5px] text-slate-500">View your detailed performance and analysis</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              title="Choose 'Save as PDF' in the print dialog"
              className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-[12px] font-medium text-navy-800 transition-colors duration-150 hover:bg-slate-50">
              <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" /> Download Result (PDF)
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-[12px] font-medium text-navy-800 transition-colors duration-150 hover:bg-slate-50">
              <PrinterIcon className="h-3.5 w-3.5" aria-hidden="true" /> Print Result
            </button>
            {reattemptTo &&
              <button
                type="button"
                onClick={() => navigate(reattemptTo)}
                className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-[12px] font-medium text-navy-800 transition-colors duration-150 hover:bg-slate-50">
                <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden="true" /> Re-Attempt Test
              </button>
            }
          </div>
        </div>

        <div className="nd grid gap-4 xl:grid-cols-[1fr_290px]">
          <div className="min-w-0 space-y-4">

            {/* ── Candidate / test information / verdict ───── */}
            <div className="grid gap-4 lg:grid-cols-3">
              <Panel
                title="Candidate Details"
                right={<UserIcon className="h-4 w-4 text-slate-400" aria-hidden="true" />}>
                <div className="flex gap-3">
                  <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 text-slate-400">
                    {!isStaffViewer && profileImageUrl
                      ? <img src={profileImageUrl} alt="" className="h-full w-full object-cover" />
                      : <UserIcon className="h-8 w-8" aria-hidden="true" />}
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-display text-[16px] font-bold text-navy-800">
                      <span className="break-words">{username}</span>
                      <span className={`rounded px-1.5 py-[1px] text-[10px] font-semibold ${isQualified ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                        {isQualified ? 'Qualified' : 'Not Qualified'}
                      </span>
                    </p>
                    <dl className="mt-1.5 space-y-0.5 text-[11.5px]">
                      <InfoRow label="User ID" w="w-[64px]">{candidateUserId}</InfoRow>
                      <InfoRow label="Course" w="w-[64px]">{mode || 'English'}</InfoRow>
                      {!isStaffViewer && <InfoRow label="Roll No." w="w-[64px]">{rollNo}</InfoRow>}
                      {!isStaffViewer && category !== '—' && <InfoRow label="Category" w="w-[64px]">{category}</InfoRow>}
                    </dl>
                  </div>
                </div>
              </Panel>

              <Panel title="Test Information">
                <dl className="space-y-1 text-[11.5px]">
                  <InfoRow label="Exam Name">{exam_name || 'Practice Test'}</InfoRow>
                  {chapter_no && <InfoRow label="Test No.">#{chapter_no}</InfoRow>}
                  <InfoRow label="Test Type">
                    <span className="rounded bg-primary-50 px-1.5 py-[1px] text-[10.5px] font-semibold text-primary-700">{testType || 'Practice Test'}</span>
                  </InfoRow>
                  <InfoRow label="Test Date">{formattedDate}</InfoRow>
                  <InfoRow label="Time Duration">{testDurationMinutes} Minutes</InfoRow>
                  <InfoRow label="Time Taken">{timeTakenStr}</InfoRow>
                  {patternName && <InfoRow label="Result Pattern">{patternName}</InfoRow>}
                  <InfoRow label="Language">{language}</InfoRow>
                  <InfoRow label="Result ID">
                    <span>{resultId}</span>
                    <button
                      type="button"
                      title="Copy"
                      aria-label="Copy Result ID"
                      className="no-print ml-1.5 align-middle text-primary hover:text-primary-700"
                      onClick={() => navigator.clipboard?.writeText(resultId).then(() => flash('Result ID copied')).catch(() => {})}>
                      <CopyIcon className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </InfoRow>
                </dl>
              </Panel>

              <section className="rounded-xl border border-slate-200 bg-white p-4 text-center shadow-card">
                {isQualified
                  ? <TrophyIcon className="mx-auto h-16 w-16 text-warn" aria-hidden="true" />
                  : <XCircleIcon className="mx-auto h-16 w-16 text-danger" aria-hidden="true" />}
                <p className={`mx-auto mt-2 w-fit rounded px-4 py-1.5 font-display text-[13px] font-bold text-white ${isQualified ? 'bg-success' : 'bg-danger'}`}>
                  {isQualified ? 'QUALIFIED' : 'NOT QUALIFIED'}
                </p>
                {showRank && rankInfo?.rank ?
                  <>
                    <p className="mt-3 text-[12.5px] font-semibold text-navy-800">Your Rank</p>
                    <p className="font-display text-[30px] font-extrabold leading-tight text-primary">{rankInfo.rank} / {rankInfo.total}</p>
                  </> :
                  showRank && rankInfo?.pending_until ?
                    <p className="mt-3 rounded bg-slate-50 px-2 py-1.5 text-[11.5px] text-slate-500">Rank will be shown after the live test session ends.</p> :
                    <p className="mt-3 text-[12px] text-slate-600">
                      {isQualified
                        ? `You met the required ${qualifyOn} and accuracy.`
                        : 'You did not meet the required speed and accuracy criteria.'}
                    </p>
                }
                <p className="mt-2 text-[11.5px] text-slate-500">Minimum Qualifying Speed : {requiredSpeed} {requiredUnit} ({requiredUnit === 'KDPH' ? (qualifyOn === 'GWPM' || qualifyOn === 'GROSS' ? 'Gross' : qualifyOn === 'RIGHT' ? 'Right words' : 'Net') : qualifyOn})</p>
                <p className="text-[11.5px] text-slate-500">Required Accuracy : {requiredAcc}%</p>
              </section>
            </div>

            {/* ── Result overview: headline metrics ────────── */}
            <Panel title="Result Overview">
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2">
                {[
                  showTestWords && { label: 'Original Words', value: originalWordCount, icon: FileTextIcon, color: '#0D6EFD' },
                  showTotalWords && { label: 'Typed Words', value: actualTypedWordCount, icon: FileTextIcon, color: '#6F42C1' },
                  showGrossSpeed && { label: `Gross Speed (${grossAbbr})`, value: `${grossSpeedCalculated} WPM`, icon: GaugeIcon, color: '#6F42C1' },
                  showNetSpeed && { label: `Net Speed (${netAbbr})`, value: `${netSpeedCalculated} WPM`, icon: TrendingUpIcon, color: '#0EA5E9' },
                  showAccuracy && { label: 'Accuracy', value: `${accuracyCalculated}%`, icon: TargetIcon, color: '#198754' },
                  showTotalStrokes && { label: 'Keystrokes', value: totalStrokes, icon: KeyboardIcon, color: '#64748B' },
                  showTotalErrors && { label: 'Total Mistakes', value: totalMistakes, icon: AlertTriangleIcon, color: '#DC3545' },
                  showPenaltyWords && { label: `Penalty ${unitLabel}`, value: penaltyWords, icon: AwardIcon, color: '#7C3AED' },
                  ...extraComponents,
                ].filter(Boolean).map((m) => <MetricTile key={m.label} {...m} big />)}
              </ul>
            </Panel>

            {/* ── Detailed result summary ──────────────────── */}
            <Panel title="Detailed Result Summary">
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2">
                {[
                  showCorrectWords && { label: 'Correct Words', value: actualCorrectWordCount, icon: CheckCircle2Icon, color: '#198754' },
                  showFullMistakes && { label: 'Full Mistakes', value: score.fullErrors, icon: XCircleIcon, color: '#DC3545' },
                  showHalfMistakes && { label: 'Half Mistakes', value: score.halfErrors, icon: MinusCircleIcon, color: '#F59E0B', sub: `counted as ${halfMistakeMultiplier} each${pattern?.formatting?.mistakes ? ` · ${pattern.formatting.mistakes} formatting (${Object.entries(pattern.formatting.by || {}).map(([k, v]) => `${k} ${v}`).join(', ')})` : ''}` },
                  ...(isStenoResult ? [] : [
                    { label: 'Spelling / Wrong Words', value: _sp, icon: AlertTriangleIcon, color: '#EC4899' },
                    { label: 'Omitted Words', value: _om, icon: MinusCircleIcon, color: '#F59E0B' },
                    { label: 'Extra Words', value: _addCount + repeatedWordCount, icon: PlusCircleIcon, color: '#0D6EFD', sub: repeatedWordCount > 0 ? `incl. ${repeatedWordCount} repeated` : null },
                    { label: 'Capitalisation', value: _cap, icon: CaseSensitiveIcon, color: '#0EA5E9' },
                    { label: 'Punctuation Error', value: _pct, icon: QuoteIcon, color: '#6F42C1' },
                    { label: 'Extra Space', value: extraSpaceCount, icon: SeparatorHorizontalIcon, color: '#64748B' },
                  ]),
                ].filter(Boolean).map((m) => <MetricTile key={m.label} {...m} />)}
              </ul>

              <p className="mb-1 mt-4 text-[12px] font-semibold text-slate-500">How your score was calculated</p>
              <div className="grid gap-x-8 lg:grid-cols-2">
                <ul className="divide-y divide-slate-100 text-[12.5px]">
                  {showTotalStrokes &&
                    <SummaryRow label="Total Strokes Typed" value={totalStrokes} formula="[character keystrokes, spaces/punct excluded]" />
                  }
                  {showTotalErrors &&
                    <SummaryRow
                      label="Total Mistakes"
                      value={totalMistakes}
                      formula={`[${totalMistakesFormula}]${ignorableEnabled ? `  ·  Allowance ${ignorablePercent}% of ${totalWords} = ${ignorableAllowance} ignored, ${excessMistakes} excess` : ''}`} />
                  }
                  {showPenaltyWords &&
                    <SummaryRow
                      label={`Penalty ${unitLabel}`}
                      value={penaltyWords}
                      formula={`[${score.penaltyFormula}]`} />
                  }
                  {showNetSpeed &&
                    <SummaryRow
                      label={`Net ${unitLabel} Typed`}
                      value={netWordsCalculated}
                      formula={`[${totalWords} - ${penaltyWords} penalty ${unitLabel.toLowerCase()}]`} />
                  }
                </ul>
                <ul className="divide-y divide-slate-100 text-[12.5px]">
                  {showTotalWords &&
                    <SummaryRow
                      label={`Total ${unitLabel} Typed`}
                      value={totalWords}
                      formula={pattern?.count_right_words_only ? `[only correctly typed words${isStrokeMode ? `, their keystrokes ÷ ${score.strokesPerWord}` : ''}]` : isStrokeMode ? `[${totalStrokes} keystrokes ÷ ${score.strokesPerWord}]` : `[${actualTypedWordCount} actual words typed]`} />
                  }
                  {showGrossSpeed &&
                    <SummaryRow
                      label={`Gross Speed (${grossAbbr})`}
                      value={`${grossSpeedCalculated} ${speedUnit}`}
                      highlight
                      formula={`[${totalWords} ${unitLabel.toLowerCase()} / ${timeMinutes.toFixed(2)} min]`} />
                  }
                  {showNetSpeed &&
                    <SummaryRow
                      label={`Net Speed (${netAbbr})`}
                      value={`${netSpeedCalculated} ${speedUnit}`}
                      highlight
                      formula={`[${netWordsCalculated} / ${timeMinutes.toFixed(2)} min${score.speedPenalty ? ` - ${score.speedPenalty} speed penalty` : ''}]`} />
                  }
                  {showAccuracy &&
                    <SummaryRow label="Accuracy" value={`${accuracyCalculated}%`} formula={`[${accuracyFormula}]`} />
                  }
                </ul>
              </div>
            </Panel>

            {/* ── Your typed text (mistakes marked in place) ── */}
            <Panel title="Your Typed Text">
              <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                {!isStenoResult && !plainText && <>
                  <LegendChip label="Correct"><span>word</span></LegendChip>
                  {showFullMistakes && <LegendChip label="Wrong Word (Full)"><span className="pa-res-wrong">word</span></LegendChip>}
                  {showHalfMistakes && <LegendChip label="Half Mistake"><span className="pa-res-half">word</span></LegendChip>}
                  <LegendChip label="Omission"><span className="pa-res-omit">word</span></LegendChip>
                  <LegendChip label="Addition / Repeated"><span className="pa-res-extra">+word</span></LegendChip>
                  <LegendChip label={`Extra Space (${weights.space === 0.5 ? '½' : weights.space})`}><span className="pa-res-space">␣</span></LegendChip>
                  {lineChangeCount > 0 && <span className="text-[10.5px] font-semibold text-violet-700">↕ Line/Para changed {lineChangeCount}×</span>}
                </>}
                <span className="ml-auto flex items-center gap-2 text-[11px] text-slate-500">
                  View Mode:
                  <button
                    type="button"
                    onClick={() => setPlainText(false)}
                    aria-pressed={!plainText}
                    className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 ${
                      !plainText ? 'bg-primary text-white' : 'border border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
                    Highlighted
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlainText(true)}
                    aria-pressed={plainText}
                    className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 ${
                      plainText ? 'bg-primary text-white' : 'border border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
                    Plain Text
                  </button>
                </span>
              </div>

              <div className="max-h-[480px] min-h-[160px] overflow-y-auto rounded-lg border border-slate-100 bg-slate-50/40 p-3 text-[15px] leading-[2.1] text-slate-700">
                {plainText ?
                  <p className="whitespace-pre-wrap" style={passageFontFamily ? { fontFamily: passageFontFamily } : undefined}>
                    {(isStenoResult ? typedText : userInput) || <em className="text-slate-400">Nothing typed.</em>}
                  </p> :
                  isStenoResult ?
                    <StenoDiff typed={typedText} reference={referenceText} pattern={pattern} testDurationMinutes={testDurationMinutes} passageFontFamily={passageFontFamily} part="tokens" /> :
                    <TypingPassageReview {...passageReviewProps} view="typed" />
                }
              </div>
            </Panel>

            {/* ── Action panel ─────────────────────────────── */}
            <Panel title="Action Panel" className="no-print">
              <div className="flex flex-wrap gap-2.5">
                <ActionButton icon={ArrowLeftIcon} tone="border-emerald-300 text-emerald-700" onClick={handleBackToList}>Back to Result List</ActionButton>
                <ActionButton icon={SearchCheckIcon} tone="border-rose-300 text-rose-600" active={activeView === 'mistakes'} onClick={() => toggleView('mistakes')}>Click to Check Mistake</ActionButton>
                <ActionButton icon={GitCompareIcon} tone="border-primary text-primary" active={activeView === 'compare'} onClick={() => toggleView('compare')}>Click to Compare Passage</ActionButton>
                {!isStenoResult &&
                  <ActionButton icon={BarChart3Icon} tone="border-sky-300 text-sky-700" active={activeView === 'analysis'} onClick={() => toggleView('analysis')}>Test Analysis</ActionButton>
                }
                <ActionButton icon={TrophyIcon} tone="border-violet-300 text-violet-700" onClick={() => navigate(leaderboardTo)}>View Leaderboard</ActionButton>
                {reattemptTo &&
                  <ActionButton icon={RotateCcwIcon} tone="border-amber-300 text-amber-700" onClick={() => navigate(reattemptTo)}>Re-Attempt Test</ActionButton>
                }
                <ActionButton icon={DownloadIcon} tone="border-primary text-primary" onClick={handlePrint}>Download Result (PDF)</ActionButton>
                <ActionButton icon={Share2Icon} tone="border-slate-300 text-slate-600" onClick={handleShare}>Share Result</ActionButton>
              </div>
              <p className="mt-3 rounded bg-slate-50 px-3 py-2 text-[11.5px] text-slate-500">
                Note: Results are calculated as per the selected result pattern and penalty settings.
              </p>
            </Panel>

            {/* ── Opened action view (mistakes / compare / analysis) ── */}
            {activeView &&
              <section ref={viewPanelRef} className="no-print scroll-mt-4 overflow-auto rounded-xl border border-slate-200 bg-white shadow-card">
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
                  <h3 className="font-display text-[14px] font-semibold text-navy-800">
                    {activeView === 'mistakes' ? 'Mistake Analysis' : activeView === 'compare' ? 'Compare Passage' : 'Test Analysis'}
                  </h3>
                  {activeView === 'compare' && !isStenoResult &&
                    <span className="flex flex-wrap gap-1.5">
                      <span className="pa-orig-omit text-[11px]">Missing / Omission</span>
                      <span className="pa-orig-wrong text-[11px]">Wrong Spelling</span>
                      <span className="pa-orig-half text-[11px]">Capitalisation / Punctuation</span>
                      <span className="pa-orig-repeat text-[11px]">Addition / Repeated here</span>
                    </span>
                  }
                  <span className="ml-auto flex items-center gap-2">
                    <button type="button" onClick={handleFullScreen} className="flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-[11.5px] font-medium text-slate-600 hover:bg-slate-50">
                      <MaximizeIcon className="h-3.5 w-3.5" aria-hidden="true" /> Full Screen
                    </button>
                    <button type="button" onClick={() => setActiveView(null)} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
                      <XIcon className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </span>
                </div>
                <div className="pa-panel">
                  {isStenoResult
                    ? <StenoDiff typed={typedText} reference={referenceText} pattern={pattern} testDurationMinutes={testDurationMinutes} passageFontFamily={passageFontFamily} part={activeView === 'compare' ? 'compare' : 'summary'} />
                    : <TypingPassageReview {...passageReviewProps} view={activeView} />}
                </div>
              </section>
            }

            {/* ── Repeated Lines Section ───────────────────── */}
            {repeatedRanges.length > 0 && (
              <div className="repeated-lines-section rounded-xl">
                <h3 className="repeated-lines-title">
                  ⚠ Repeated Lines Detected ({repeatedWordCount} word{repeatedWordCount !== 1 ? 's' : ''} counted as extra words / full errors)
                </h3>
                <p className="repeated-lines-note">
                  The following typed segments duplicate an earlier portion of the passage. Every repeated word — correct or not — is counted as an extra word and one full error.
                </p>
                <table className="repeated-lines-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Repeated Range</th>
                      <th>Original Range</th>
                      <th>Words</th>
                      <th>Repeated Text</th>
                    </tr>
                  </thead>
                  <tbody>
                    {repeatedRanges.map((r, idx) => {
                      const len = (r.end - r.start + 1);
                      return (
                        <tr key={idx}>
                          <td>{idx + 1}</td>
                          <td>Words {r.start + 1}–{r.end + 1}</td>
                          <td>Words {r.sourceStart + 1}–{r.sourceEnd + 1}</td>
                          <td>{len}</td>
                          <td className="repeated-lines-text">{r.text}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* ── Detailed analysis (typing): breakdown of the values computed above ── */}
            {!isStenoResult && referenceWords.length > 0 && (
              <DetailedAnalysis
                counts={mistakeCounts}
                referenceWords={referenceWords}
                wordStatuses={wordStatuses}
                wordAt={_wordAtFn}
                lastTypedIndex={_lastTyped}
                countOmissions={countOmissions}
                extraTypedWords={extraTypedWords}
                weights={weights}
                mode={mode}
                examName={exam_name}
                passageFontFamily={passageFontFamily} />
            )}
          </div>

          {/* ── Right rail ──────────────────────────────── */}
          <aside className="space-y-4">
            {aiInput &&
              <Panel className="no-print">
                <p className="flex items-center gap-1.5 font-display text-[12.5px] font-semibold text-navy-800">
                  <SparklesIcon className="h-3.5 w-3.5 text-violet-600" aria-hidden="true" /> AI Coach - Deep Analysis
                  <span className="rounded bg-violet-600 px-1.5 py-[1px] text-[8px] font-bold text-white">NEW</span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500">Get AI-powered insights to improve your performance.</p>
                <ul className="mt-2 space-y-1">
                  {['Strengths & Weaknesses', 'Speed & Accuracy Insights', 'Mistake Pattern Analysis', 'Personalized Improvement Tips'].map((b) => (
                    <li key={b} className="flex items-center gap-1.5 text-[11.5px] text-slate-600">
                      <CheckCircle2Icon className="h-3 w-3 text-emerald-500" aria-hidden="true" /> {b}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={openAiAnalysis}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md border border-violet-300 py-1.5 text-[11.5px] font-semibold text-violet-700 transition-colors duration-150 hover:bg-violet-50">
                  <SparklesIcon className="h-3.5 w-3.5" aria-hidden="true" /> Start AI Deep Analysis
                </button>
              </Panel>
            }

            <Panel title="Compare Your Performance">
              <ul className="space-y-2 text-[12px]">
                <li className="rounded-lg border border-primary-100 bg-primary-50 px-3 py-2">
                  <p className="font-semibold text-primary-700">Your Performance</p>
                  <p className="text-primary-700">{speedToCheck} WPM ({qualifyOn}) | {accuracyCalculated}% Accuracy</p>
                </li>
                <li className="rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2">
                  <p className="font-semibold text-emerald-700">Qualifying Target</p>
                  <p className="text-emerald-700">{requiredSpeed} WPM ({qualifyOn}) | {requiredAcc}% Accuracy</p>
                </li>
                {rankInfo?.best &&
                  <li className="rounded-lg border border-violet-100 bg-violet-50 px-3 py-2">
                    <p className="font-semibold text-violet-700">Your Best on this Test</p>
                    <p className="text-violet-700">{fmtNum(rankInfo.best.nwpm)} NWPM | {fmtNum(rankInfo.best.accuracy)}% Accuracy</p>
                  </li>
                }
              </ul>
              <p className={`mt-2 text-[11.5px] font-semibold ${speedGap >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                {speedGap >= 0 ? `${speedGap} WPM above the qualifying speed` : `${Math.abs(speedGap)} WPM short of the qualifying speed`}
              </p>
            </Panel>

            <Panel title="Mistake Penalty Breakdown">
              <table className="w-full text-left text-[12px]">
                <thead>
                  <tr className="text-slate-500">
                    <th scope="col" className="pb-2 font-normal">Mistake</th>
                    <th scope="col" className="pb-2 text-right font-normal">Count</th>
                    <th scope="col" className="pb-2 text-right font-normal">Counted As</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {penaltyRows.map((r) => (
                    <tr key={r.label}>
                      <td className="py-2 text-navy-800">{r.label}</td>
                      <td className="py-2 text-right text-primary">{r.count}</td>
                      <td className="py-2 text-right font-semibold text-navy-800">{fmtNum(r.count * r.weight)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-slate-200">
                  {showTotalErrors &&
                    <tr>
                      <td className="pt-2 font-semibold text-navy-800" colSpan={2}>Total Mistakes</td>
                      <td className="pt-2 text-right font-bold text-danger">{totalMistakes}</td>
                    </tr>
                  }
                  {showPenaltyWords &&
                    <tr>
                      <td className="pt-1 font-semibold text-navy-800" colSpan={2}>Penalty {unitLabel}</td>
                      <td className="pt-1 text-right font-bold text-navy-800">{penaltyWords}</td>
                    </tr>
                  }
                </tfoot>
              </table>
              <ul className="mt-3 space-y-1 rounded-md bg-slate-50 px-2.5 py-2 text-[11.5px] text-slate-600">
                <li className="flex justify-between gap-3"><span>Penalty per Mistake</span><strong className="text-navy-800">{ignorableEnabled ? `${deductionPerMistake} Words per excess mistake` : penaltyLabel(pattern)}</strong></li>
                <li className="flex justify-between gap-3"><span>Mistakes Multiply</span><strong className="text-navy-800">× {score.multiply}</strong></li>
                <li className="flex justify-between gap-3"><span>Half Mistakes</span><strong className="text-navy-800">Count as {halfMistakeMultiplier}</strong></li>
                {ignorableEnabled &&
                  <li className="pt-1">
                    Ignorable Allowance: <strong>{ignorablePercent}%</strong> ({ignorableAllowance} of {totalMistakes} mistakes) · Excess: <strong>{excessMistakes}</strong> × {deductionPerMistake} = <strong>{penaltyWords}</strong> words deducted
                  </li>
                }
              </ul>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                Spelling mistakes count as {weights.full}, capital/small letter {weights.half}, punctuation {weights.punctuation}, extra space {weights.space}, extra words {weights.extra} and missing words {weights.missing} each.
              </p>
            </Panel>
          </aside>
        </div>
      </>}

        {notice &&
          <div role="status" className="nd no-print fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-navy-800 px-4 py-2 text-[12.5px] font-medium text-white shadow-panel">
            {notice}
          </div>
        }
      </div>
    </div>
  );
};

export default ResultScreen;
