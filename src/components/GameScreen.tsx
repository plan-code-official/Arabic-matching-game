import React, { useState, useEffect, useRef, useCallback } from 'react';
import ReactDOM from 'react-dom';

import { ScoreHUD } from './ScoreHUD';
import { EmojiModal } from './EmojiModal';
import { CelebrationWrapper } from './CelebrationWrapper';
import ResultsPanel from '../ResultsPanel/ResultsPanel';
import { MemoryCard } from './MemoryCard';
import { PreviewTimerHeader } from './PreviewTimerHeader';
import { DIFFICULTIES, generateDeckFromApi } from '../data/cardData';
import type { Card, MatchMode } from '../data/cardData';
import { GameAPI } from '../utils/api';
import type { ApiSubmitAnswer, ApiQuestion } from '../utils/api';
import { AIEngine } from '../utils/aiEngine';
import { MultiplayerService } from '../utils/multiplayer';
import { audio } from '../utils/audio';
import { CheckCircle2, XCircle } from 'lucide-react';
import type { UserProfile } from '../utils/api';
import { preloadCelebrationAndResultsAssets } from '../utils/preloadAssets';

interface GameScreenProps {
  onBackToWelcome: () => void;
  lessonId: string;
  token: string;
  initialQuestions: ApiQuestion[];
  initialSessionId: string;
  userProfile?: UserProfile | null;
}

export const GameScreen: React.FC<GameScreenProps> = ({
  onBackToWelcome,
  lessonId,
  token,
  initialQuestions,
  initialSessionId,
  userProfile
}) => {
  useEffect(() => {
    preloadCelebrationAndResultsAssets();
  }, []);

  // Configuration State
  const [isConfigured, setIsConfigured] = useState(false);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [matchMode, setMatchMode] = useState<MatchMode>('image-word');
  const [opponentType, setOpponentType] = useState<'ai' | 'local' | 'online'>('ai');
  const [category, setCategory] = useState<'all' | 'food' | 'transport' | 'animals' | 'study'>('all');

  const [opponentName] = useState('');

  // Game Play State
  const [deck, setDeck] = useState<Card[]>([]);
  const [isPreviewActive, setIsPreviewActive] = useState(false);
  const [previewTimeLeft, setPreviewTimeLeft] = useState(30);

  const [activeTurn, setActiveTurn] = useState<'player1' | 'player2'>('player1');
  const [player1Score, setPlayer1Score] = useState(0);
  const [player2Score, setPlayer2Score] = useState(0);
  const [streakCount, setStreakCount] = useState(0);

  // Game stats for accuracy calculation
  const [player1Flips, setPlayer1Flips] = useState(0);
  const [player1CorrectFlips, setPlayer1CorrectFlips] = useState(0);

  // flippedIndices: indices of currently flipped (revealed) but not yet matched cards
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [isWaitingForFlipBack, setIsWaitingForFlipBack] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [isAIThinking, setIsAIThinking] = useState(false);
  const [feedbackModal, setFeedbackModal] = useState<'right' | 'wrong' | null>(null);
  const [enlargedImage, setEnlargedImage] = useState<{ src: string; alt: string } | null>(null);

  useEffect(() => {
    if (!enlargedImage) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEnlargedImage(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enlargedImage]);

  const handleOpenImageModal = useCallback((src: string, alt: string) => {
    setEnlargedImage({ src, alt });
  }, []);

  // Emoji State
  const [p1Emoji, setP1Emoji] = useState('');
  const [p2Emoji, setP2Emoji] = useState('');
  const [isEmojiModalOpen, setIsEmojiModalOpen] = useState(false);

  const triggerAIEmoji = useCallback((situation: 'match' | 'fail' | 'userMatch' | 'userFail' | 'thinking') => {
    if (opponentTypeRef.current !== 'ai') return;

    // Probabilistic reactions
    let chance = 0.3;
    if (situation === 'thinking') chance = 0.25;
    else if (situation === 'match') chance = 0.5;
    else if (situation === 'fail') chance = 0.25;
    else if (situation === 'userMatch') chance = 0.4;
    else if (situation === 'userFail') chance = 0.3;

    if (Math.random() > chance) return;

    let emojisToPick: string[] = [];
    switch (situation) {
      case 'thinking': emojisToPick = ['🤔', '😲']; break;
      case 'match': emojisToPick = ['😎', '🎉', '👍']; break;
      case 'fail': emojisToPick = ['😂', '😲', '🤔']; break;
      case 'userMatch': emojisToPick = ['👏', '😲', '👍']; break;
      case 'userFail': emojisToPick = ['😂', '😎']; break;
    }

    const emoji = emojisToPick[Math.floor(Math.random() * emojisToPick.length)];
    // Random human-like delay
    setTimeout(() => {
      setP2Emoji(emoji);
      audio.playClick();
      setTimeout(() => setP2Emoji(''), 3000);
    }, Math.random() * 800 + 400);
  }, []);


  // API State
  const [apiSessionId, setApiSessionId] = useState<string | null>(null);
  const [apiLoading, setApiLoading] = useState(false);
  const [apiRewards, setApiRewards] = useState<any>(null);

  // Refs to hold latest values for use inside timeouts/async code
  const apiRef = useRef(new GameAPI(token));
  const answersRef = useRef<ApiSubmitAnswer[]>([]);
  const turnStartTimeRef = useRef<number>(Date.now());
  const aiEngineRef = useRef<AIEngine | null>(null);
  const mpServiceRef = useRef<MultiplayerService | null>(null);

  const deckRef = useRef<Card[]>([]);
  const flippedIndicesRef = useRef<number[]>([]);
  const activeTurnRef = useRef<'player1' | 'player2'>('player1');
  const opponentTypeRef = useRef<'ai' | 'local' | 'online'>('ai');
  const difficultyRef = useRef<'easy' | 'medium' | 'hard'>('easy');
  const isWaitingForFlipBackRef = useRef(false);
  const isGameOverRef = useRef(false);
  const streakCountRef = useRef(0);
  const player1ScoreRef = useRef(0);
  const player2ScoreRef = useRef(0);
  const player1FlipsRef = useRef(0);
  const player1CorrectFlipsRef = useRef(0);

  // Keep refs in sync with state
  useEffect(() => { deckRef.current = deck; }, [deck]);
  useEffect(() => { flippedIndicesRef.current = flippedIndices; }, [flippedIndices]);
  useEffect(() => { activeTurnRef.current = activeTurn; }, [activeTurn]);
  useEffect(() => { opponentTypeRef.current = opponentType; }, [opponentType]);
  useEffect(() => { difficultyRef.current = difficulty; }, [difficulty]);
  useEffect(() => { isWaitingForFlipBackRef.current = isWaitingForFlipBack; }, [isWaitingForFlipBack]);
  useEffect(() => { isGameOverRef.current = isGameOver; }, [isGameOver]);
  useEffect(() => { streakCountRef.current = streakCount; }, [streakCount]);
  useEffect(() => { player1ScoreRef.current = player1Score; }, [player1Score]);
  useEffect(() => { player2ScoreRef.current = player2Score; }, [player2Score]);
  useEffect(() => { player1FlipsRef.current = player1Flips; }, [player1Flips]);
  useEffect(() => { player1CorrectFlipsRef.current = player1CorrectFlips; }, [player1CorrectFlips]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      audio.stopCardAudio();
      if (mpServiceRef.current) mpServiceRef.current.leave();
    };
  }, []);

  // ─── CONFIG HANDLING ────────────────────────────────────────────────────
  const handleConfigSelected = async (config: {
    difficulty: 'easy' | 'medium' | 'hard';
    matchMode: MatchMode;
    opponent: 'ai' | 'local' | 'online';
    category: 'all' | 'food' | 'transport' | 'animals' | 'study';
  }) => {
    setDifficulty(config.difficulty);
    setMatchMode(config.matchMode);
    setOpponentType('ai'); // AI only mode
    setCategory(config.category);
    setIsConfigured(true);

    difficultyRef.current = config.difficulty;
    opponentTypeRef.current = 'ai';

    setApiLoading(true);
    try {
      if (!apiSessionId && initialSessionId) {
        setApiSessionId(initialSessionId);
        aiEngineRef.current = new AIEngine(config.difficulty);
        startNewGame(config.difficulty, config.matchMode, initialQuestions);
      } else {
        const api = apiRef.current;
        const [questionsRes, sessionRes] = await Promise.all([
          api.getQuestions(lessonId),
          api.startSession(lessonId)
        ]);

        setApiSessionId(sessionRes.data.id);

        aiEngineRef.current = new AIEngine(config.difficulty);
        startNewGame(config.difficulty, config.matchMode, questionsRes.data.questions);
      }
    } catch (error) {
      console.error(error);
      alert('فشل الاتصال بالخادم. يرجى المحاولة مرة أخرى.');
      onBackToWelcome();
    } finally {
      setApiLoading(false);
    }
  };

  // ─── AUTO START GAME ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!isConfigured) {
      handleConfigSelected({
        difficulty: 'easy',
        matchMode: 'image-word',
        opponent: 'ai',
        category: 'all'
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // ─── START NEW GAME ─────────────────────────────────────────────────────
  const startNewGame = useCallback((
    diff: 'easy' | 'medium' | 'hard',
    mode: MatchMode,
    questions: ApiQuestion[]
  ) => {
    audio.stopCardAudio();
    const newDeck = generateDeckFromApi(questions, diff, mode);
    audio.preloadCardAudio(newDeck.map((c) => c.audioUrl));
    setDeck(newDeck);
    deckRef.current = newDeck;
    setPlayer1Score(0);
    player1ScoreRef.current = 0;
    setPlayer2Score(0);
    player2ScoreRef.current = 0;
    setStreakCount(0);
    streakCountRef.current = 0;
    setPlayer1Flips(0);
    player1FlipsRef.current = 0;
    setPlayer1CorrectFlips(0);
    player1CorrectFlipsRef.current = 0;
    setFlippedIndices([]);
    flippedIndicesRef.current = [];
    setIsWaitingForFlipBack(false);
    isWaitingForFlipBackRef.current = false;
    setIsGameOver(false);
    isGameOverRef.current = false;
    setIsAIThinking(false);
    setActiveTurn('player1');
    activeTurnRef.current = 'player1';

    if (aiEngineRef.current) {
      aiEngineRef.current.clearMemory();
    }

    answersRef.current = [];
    turnStartTimeRef.current = Date.now();

    startPreviewPhase(diff);
  }, [matchMode, category]);

  // ─── PREVIEW PHASE ──────────────────────────────────────────────────────
  const startPreviewPhase = (diff: 'easy' | 'medium' | 'hard' = difficultyRef.current) => {
    const limit = DIFFICULTIES[diff].previewTime;
    setPreviewTimeLeft(limit);
    setIsPreviewActive(true);
  };

  const finishPreviewPhase = useCallback(() => {
    setIsPreviewActive(false);
    // AI memorizes what it saw during preview
    if (opponentTypeRef.current === 'ai' && aiEngineRef.current) {
      aiEngineRef.current.memorizeInitialPreview(deckRef.current);
    }
  }, []);

  // Preview countdown
  useEffect(() => {
    if (!isPreviewActive || isGameOver) return;
    const interval = setInterval(() => {
      setPreviewTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          finishPreviewPhase();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isPreviewActive, isGameOver, finishPreviewPhase]);

  // ─── AI TURN TRIGGER ────────────────────────────────────────────────────
  useEffect(() => {
    if (isPreviewActive || isGameOver || isWaitingForFlipBack || isAIThinking) return;
    if (activeTurn !== 'player2') return;

    if (opponentType === 'ai') {
      triggerAIMove();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTurn, isPreviewActive, isGameOver, isWaitingForFlipBack, isAIThinking]);

  // ─── CORE FLIP LOGIC (pure function, uses refs) ─────────────────────────
  const executeFlipCore = useCallback((clickedIdx: number) => {
    const currentDeck = [...deckRef.current];
    if (currentDeck[clickedIdx].isFlipped || currentDeck[clickedIdx].isMatched) return;

    // Flip the card
    currentDeck[clickedIdx] = { ...currentDeck[clickedIdx], isFlipped: true };
    setDeck([...currentDeck]);
    deckRef.current = [...currentDeck];
    audio.playCardFlip();

    // Auto-play card audio whenever a human player flips a card that has an audioUrl
    const isHumanFlip = activeTurnRef.current === 'player1' || opponentTypeRef.current === 'local';
    const flippedCard = currentDeck[clickedIdx];
    const cardAudioPromise = isHumanFlip && flippedCard.audioUrl
      ? audio.playCardAudio(flippedCard.audioUrl, flippedCard.uniqueId)
      : null;

    // AI observes the card
    if (opponentTypeRef.current === 'ai' && aiEngineRef.current) {
      aiEngineRef.current.remember(currentDeck[clickedIdx].uniqueId, currentDeck[clickedIdx].pairId);
    }

    const newFlipped = [...flippedIndicesRef.current, clickedIdx];
    setFlippedIndices(newFlipped);
    flippedIndicesRef.current = newFlipped;

    // Only evaluate when 2 cards are flipped
    if (newFlipped.length === 2) {
      const [firstIdx, secondIdx] = newFlipped;

      // Track player1's attempts
      if (activeTurnRef.current === 'player1') {
        const newFlips = player1FlipsRef.current + 1;
        setPlayer1Flips(newFlips);
        player1FlipsRef.current = newFlips;

        const qId = parseInt(currentDeck[firstIdx].pairId, 10);
        const selectedText = currentDeck[secondIdx].content;
        const timeTaken = Math.max(1, Math.round((Date.now() - turnStartTimeRef.current) / 1000));
        answersRef.current.push({
          questionId: qId,
          selectedAnswer: selectedText,
          timeTaken
        });
      }

      const isMatch = currentDeck[firstIdx].pairId === currentDeck[secondIdx].pairId;
      const isPlayerTurn = activeTurnRef.current === 'player1';

      const handleMatch = () => {
        const matchedDeck = [...deckRef.current];
        matchedDeck[firstIdx] = { ...matchedDeck[firstIdx], isMatched: true, isFlipped: false };
        matchedDeck[secondIdx] = { ...matchedDeck[secondIdx], isMatched: true, isFlipped: false };
        setDeck([...matchedDeck]);
        deckRef.current = [...matchedDeck];

        if (!isPlayerTurn) audio.playSuccess();

        if (activeTurnRef.current === 'player1') {
          const newScore = player1ScoreRef.current + 1;
          setPlayer1Score(newScore);
          player1ScoreRef.current = newScore;
          const newCorrect = player1CorrectFlipsRef.current + 1;
          setPlayer1CorrectFlips(newCorrect);
          player1CorrectFlipsRef.current = newCorrect;
          triggerAIEmoji('userMatch');
        } else {
          const newScore = player2ScoreRef.current + 1;
          setPlayer2Score(newScore);
          player2ScoreRef.current = newScore;
          triggerAIEmoji('match');
        }

        const newStreak = streakCountRef.current + 1;
        setStreakCount(newStreak);
        streakCountRef.current = newStreak;

        setFlippedIndices([]);
        flippedIndicesRef.current = [];

        if (opponentTypeRef.current === 'ai' && aiEngineRef.current) {
          aiEngineRef.current.forget(matchedDeck[firstIdx].uniqueId);
          aiEngineRef.current.forget(matchedDeck[secondIdx].uniqueId);
        }

        const allMatched = matchedDeck.every((c) => c.isMatched);
        if (allMatched) {
          setIsGameOver(true);
          isGameOverRef.current = true;
          // Only show celebration if player strictly won
          if (player1ScoreRef.current > player2ScoreRef.current) {
            setShowCelebration(true);
          } else {
            setShowResults(true);
          }
        } else {
          // Switch turn to the other player on every round (whether match or mismatch)
          setIsAIThinking(false);
          const nextTurn = activeTurnRef.current === 'player1' ? 'player2' : 'player1';
          setActiveTurn(nextTurn);
          activeTurnRef.current = nextTurn;
        }
        turnStartTimeRef.current = Date.now();
      };

      const handleMismatch = () => {
        audio.stopCardAudio();
        const resetDeck = [...deckRef.current];
        resetDeck[firstIdx] = { ...resetDeck[firstIdx], isFlipped: false };
        resetDeck[secondIdx] = { ...resetDeck[secondIdx], isFlipped: false };
        setDeck([...resetDeck]);
        deckRef.current = [...resetDeck];

        const newStreak = 0;
        setStreakCount(newStreak);
        streakCountRef.current = newStreak;
        setFlippedIndices([]);
        flippedIndicesRef.current = [];

        setIsAIThinking(false);

        // Switch turn
        const nextTurn = activeTurnRef.current === 'player1' ? 'player2' : 'player1';
        if (activeTurnRef.current === 'player1') {
          triggerAIEmoji('userFail');
        } else {
          triggerAIEmoji('fail');
        }

        setActiveTurn(nextTurn);
        activeTurnRef.current = nextTurn;
        turnStartTimeRef.current = Date.now();

        if (!isPlayerTurn) audio.playFailure();
      };

      if (isPlayerTurn) {
        setIsWaitingForFlipBack(true);
        isWaitingForFlipBackRef.current = true;

        const showResultFeedback = () => {
          setFeedbackModal(isMatch ? 'right' : 'wrong');
          if (isMatch) audio.playSuccess();
          else audio.playFailure();

          setTimeout(() => {
            setFeedbackModal(null);
            setTimeout(() => {
              if (isMatch) handleMatch();
              else handleMismatch();

              setIsWaitingForFlipBack(false);
              isWaitingForFlipBackRef.current = false;
            }, 500); // Delay after modal is removed
          }, 1000); // Modal duration
        };

        if (cardAudioPromise) {
          // Let the 2nd card's audio play before showing feedback (min 500ms, max 2500ms cap)
          const minDelay = new Promise<void>((resolve) => setTimeout(resolve, 500));
          const maxWait = new Promise<void>((resolve) => setTimeout(resolve, 2500));
          Promise.all([
            minDelay,
            Promise.race([cardAudioPromise, maxWait]),
          ]).then(showResultFeedback);
        } else {
          setTimeout(showResultFeedback, 500); // Delay before modal shows
        }

      } else {
        if (isMatch) {
          setTimeout(() => {
            handleMatch();
          }, 600);
        } else {
          setIsWaitingForFlipBack(true);
          isWaitingForFlipBackRef.current = true;
          setTimeout(() => {
            handleMismatch();
            setIsWaitingForFlipBack(false);
            isWaitingForFlipBackRef.current = false;
          }, 1200);
        }
      }
    }
  }, []);

  // ─── PLAYER CARD CLICK ──────────────────────────────────────────────────
  const handleCardClick = useCallback((clickedIdx: number) => {
    if (
      isGameOverRef.current ||
      isWaitingForFlipBackRef.current ||
      flippedIndicesRef.current.length >= 2
    ) return;

    const card = deckRef.current[clickedIdx];
    if (!card || card.isFlipped || card.isMatched) return;

    // In AI or Online mode, only player1 can click
    if (opponentTypeRef.current !== 'local' && activeTurnRef.current !== 'player1') return;

    executeFlipCore(clickedIdx);
  }, [executeFlipCore]);

  // ─── AI MOVE ─────────────────────────────────────────────────────────────
  const triggerAIMove = useCallback(async () => {
    if (!aiEngineRef.current) return;
    if (isGameOverRef.current) return;

    setIsAIThinking(true);
    triggerAIEmoji('thinking');

    const available = deckRef.current.filter((c) => !c.isMatched && !c.isFlipped);
    if (available.length < 2) {
      setIsAIThinking(false);
      return;
    }

    try {
      const [firstId, secondId] = await aiEngineRef.current.makeMove(deckRef.current);

      const firstIdx = deckRef.current.findIndex((c) => c.uniqueId === firstId && !c.isMatched && !c.isFlipped);
      if (firstIdx === -1) {
        setIsAIThinking(false);
        return;
      }
      executeFlipCore(firstIdx);

      setTimeout(() => {
        if (isGameOverRef.current) { setIsAIThinking(false); return; }
        const secondIdx = deckRef.current.findIndex((c) => c.uniqueId === secondId && !c.isMatched && !c.isFlipped);
        if (secondIdx !== -1) {
          executeFlipCore(secondIdx);
        } else {
          setIsAIThinking(false);
        }
      }, 900);
    } catch {
      setIsAIThinking(false);
    }
  }, [executeFlipCore]);







  // ─── LABELS ──────────────────────────────────────────────────────────────
  const p1Label = userProfile?.name || (opponentType === 'local' ? 'اللاعب 1' : 'أنت (البطل)');
  const p2Label =
    opponentType === 'ai'
      ? 'حكيم الروبوت 🤖'
      : opponentType === 'local'
        ? 'اللاعب 2'
        : opponentName || 'يبحث...';

  // Determine if player can click cards right now
  const playerCanClick = !isGameOver
    && !isPreviewActive
    && !isWaitingForFlipBack
    && !isAIThinking
    && flippedIndices.length < 2
    && (opponentType === 'local' || activeTurn === 'player1');

  // ─── API COMPLETION ──────────────────────────────────────────────────────
  useEffect(() => {
    if (isGameOver && apiSessionId) {
      const submitAndComplete = async () => {
        setIsSubmitting(true);
        try {
          let answersToSubmit = answersRef.current;
          // Fallback if player did literally nothing and AI solved the whole game
          if (answersToSubmit.length === 0) {
            const firstCard = deckRef.current[0];
            answersToSubmit = [{
              questionId: parseInt(firstCard.pairId, 10),
              selectedAnswer: "No Answer Provided",
              timeTaken: 1
            }];
          }
          await apiRef.current.submitAnswers(apiSessionId, answersToSubmit);
          const completeRes = await apiRef.current.completeSession(apiSessionId);
          console.log('Complete session response:', completeRes);
          setApiRewards(completeRes?.data || completeRes);
        } catch (e) {
          console.error('API Error ending session', e);
        } finally {
          setIsSubmitting(false);
        }
      };
      submitAndComplete();
    }
  }, [isGameOver, apiSessionId]);

  // ─── ENDGAME HANDLERS ────────────────────────────────────────────────────
  const handleCelebrationComplete = () => {
    setShowCelebration(false);
    setShowResults(true);
  };

  const handleRetry = () => {
    setShowResults(false);
    setIsGameOver(false);
    isGameOverRef.current = false;
    setIsConfigured(false);
    handleConfigSelected({ difficulty, matchMode, opponent: 'ai', category });
  };

  const handleExitSite = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.href = '/';
    }
  };

  // ─── EMOJI REACTIONS ─────────────────────────────────────────────────────
  const p1EmojiTimeoutRef = useRef<any>(null);
  const handleEmojiClick = (emoji: string) => {
    if (p1EmojiTimeoutRef.current) {
      clearTimeout(p1EmojiTimeoutRef.current);
    }
    setP1Emoji(emoji);
    audio.playClick();
    if (mpServiceRef.current) {
      mpServiceRef.current.sendEmoji(emoji);
    }
    p1EmojiTimeoutRef.current = setTimeout(() => {
      setP1Emoji('');
      p1EmojiTimeoutRef.current = null;
    }, 3000);
  };

  // ─── RENDER ──────────────────────────────────────────────────────────────
  if (apiLoading) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900 text-white font-bold text-xl gap-4">
        <div className="w-12 h-12 border-4 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
        تحميل
      </div>
    );
  }



  return (
    <div className="game-screen w-full h-full flex flex-col items-center relative bg-sky-gradient">
      {/* Animated background clouds */}
      {/* <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 0 }}>
        <div className="cloud-slow animate-cloud-move-slow" style={{ position: 'absolute', top: '15%', left: '-8%', width: '18rem', height: '4rem' }} />
        <div className="cloud-fast animate-cloud-move-fast" style={{ position: 'absolute', top: '60%', right: '-12%', width: '24rem', height: '5rem' }} />
      </div> */}

      {/* ─ 3. Game Board ─ */}
      {isConfigured && (
        <div className="game-layout">
          {/* ── Compact Top Header ── */}
          <div className="game-header">
            {!isPreviewActive && (
              <ScoreHUD
                player1Name={p1Label}
                player2Name={p2Label}
                player1Score={player1Score}
                player2Score={player2Score}
                currentTurn={activeTurn}
                pairsMatched={deck.filter((c) => c.isMatched).length / 2}
                totalPairs={deck.length / 2}
                streakCount={streakCount}
                onExit={handleExitSite}
                p1Emoji={p1Emoji}
                p2Emoji={p2Emoji}
                onOpenChat={() => setIsEmojiModalOpen(true)}
                player1Image={userProfile?.avatarUrl || null}
                player1Accessory={userProfile?.accessoryUrl || null}
              />
            )}

            {/* Preview Timer (compact inline) */}
            {isPreviewActive && (
              <PreviewTimerHeader
                duration={DIFFICULTIES[difficulty].previewTime}
                timeLeft={previewTimeLeft}
                onSkip={finishPreviewPhase}
                onExit={handleExitSite}
                playerImage={userProfile?.avatarUrl || null}
                playerAccessory={userProfile?.accessoryUrl || null}
              />
            )}

            {/* Turn Status - now handled by new header */}
          </div>

          <div className="game-cards-area">
            <div className={`cards-fit-grid ${difficulty === 'hard' ? 'hard-mode' : 'normal-mode'}`}>
              {deck.map((card, idx) => (
                <MemoryCard
                  key={card.uniqueId}
                  card={card}
                  onClick={() => handleCardClick(idx)}
                  onOpenImageModal={handleOpenImageModal}
                  disabled={!playerCanClick}
                  isAIPreview={isPreviewActive}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─ 4. Emoji Reaction Modal ─ */}
      <EmojiModal
        isOpen={isEmojiModalOpen}
        onClose={() => setIsEmojiModalOpen(false)}
        onSelectEmoji={handleEmojiClick}
      />

      {/* ─ 5. Feedback Modal ─ */}
      {feedbackModal && (
        <div className="answer-feedback-overlay feedback-modal-overlay">
          <div className={`answer-feedback-card ${feedbackModal === 'right' ? 'answer-feedback-card--success' : 'answer-feedback-card--wrong'}`} dir="rtl">
            {feedbackModal === 'right' ? <CheckCircle2 className="answer-feedback__icon" aria-hidden="true" /> : <XCircle className="answer-feedback__icon" aria-hidden="true" />}
            <span className="answer-feedback__text">{feedbackModal === 'right' ? 'أحسنت!' : 'خطأ'}</span>
          </div>
        </div>
      )}

      {/* ─ 6. Endgame Overlays ─ */}
      {isSubmitting && (
        <div className="submitting-overlay" aria-busy="true">
          <div className="submitting-spinner" />
        </div>
      )}

      {showCelebration && (
        <CelebrationWrapper
          isVisible={showCelebration}
          onComplete={handleCelebrationComplete}
        />
      )}

      {showResults && (
        <ResultsPanel
          score={player1Score}
          totalScore={deck.length / 2}
          correctAnswers={player1Score}
          wrongAnswers={Math.max(0, deck.length / 2 - player1Score)}
          coins={
            typeof apiRewards?.coins === 'number'
              ? apiRewards.coins
              : (typeof apiRewards?.data?.coins === 'number'
                ? apiRewards.data.coins
                : (apiRewards?.coins ?? apiRewards?.data?.coins ?? 0))
          }
          onRetry={handleRetry}
          onBack={handleExitSite}
        />
      )}

      {/* ─ 7. Enlarged Card Image Lightbox Modal ─ */}
      {enlargedImage && ReactDOM.createPortal(
        <div
          className="card-image-modal-overlay"
          onClick={() => setEnlargedImage(null)}
          role="dialog"
          aria-modal="true"
          aria-label="عرض الصورة مكبرة"
        >
          <div
            className="card-image-modal-content"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="card-image-modal-close"
              onClick={() => setEnlargedImage(null)}
              aria-label="إغلاق"
              title="إغلاق"
            >
              ✕
            </button>
            <img
              src={enlargedImage.src}
              alt={enlargedImage.alt}
              className="card-image-modal-img"
            />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
