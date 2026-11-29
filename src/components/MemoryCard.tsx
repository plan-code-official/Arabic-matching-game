import React, { useEffect, useState } from 'react';
import { ItemIllustration } from './ItemIllustrations';
import type { Card } from '../data/cardData';
import { audio } from '../utils/audio';

interface MemoryCardProps {
  card: Card;
  onClick: () => void;
  disabled: boolean;
  isAIPreview?: boolean;
}

export const MemoryCard: React.FC<MemoryCardProps> = ({
  card,
  onClick,
  disabled,
  isAIPreview = false,
}) => {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  // Show front when: explicitly flipped by player/AI, matched, or during preview phase
  const showFront = card.isFlipped || card.isMatched || isAIPreview;

  useEffect(() => {
    if (!card.audioUrl) {
      setIsPlayingAudio(false);
      return;
    }
    return audio.subscribeCardAudio((playingCardKey) => {
      setIsPlayingAudio(Boolean(playingCardKey && playingCardKey === card.uniqueId));
    });
  }, [card.audioUrl, card.uniqueId]);

  const playCardAudio = () => {
    if (!card.audioUrl) return;
    void audio.playCardAudio(card.audioUrl, card.uniqueId);
  };

  const handleClick = () => {
    if ((card.isFlipped || card.isMatched) && card.audioUrl) {
      playCardAudio();
      return;
    }
    if (!disabled && !card.isFlipped && !card.isMatched) {
      onClick();
    }
  };

  const visibleLabel = card.displayText !== undefined ? card.displayText : card.content;

  return (
    <div
      className={`memory-card-slot ${disabled || card.isMatched ? 'disabled-card' : ''}`}
      onClick={handleClick}
      role="button"
      aria-label={showFront ? (visibleLabel || card.content || 'كرت') : 'كرت مغلق - اضغط للكشف'}
      tabIndex={disabled ? -1 : 0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleClick(); }}
    >
      <div className={`memory-card-inner ${showFront ? 'flipped' : ''}`}>
        {/* ── FRONT FACE (shown when flipped / matched / preview) ── */}
        <div
          className={`memory-card-front ${
            card.isMatched
              ? 'card-matched-front'
              : card.isFlipped
              ? 'card-flipped-front'
              : ''
          }`}
        >
          {card.type === 'image' ? (
            <div className="card-image-content">
              {card.customImage ? (
                <img src={card.customImage} alt={visibleLabel || card.itemId} className="w-full h-full object-contain p-2 drop-shadow-md" />
              ) : (
                <ItemIllustration id={card.itemId} className="" />
              )}
              {card.audioUrl && (
                <button
                  type="button"
                  className={`card-audio-button card-audio-button--overlay ${isPlayingAudio ? 'is-playing' : ''}`}
                  aria-label="تشغيل صوت البطاقة"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    playCardAudio();
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3l4 3V7l-4 3H4Z" /><path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" /></svg>
                </button>
              )}
            </div>
          ) : (
            <div className="card-word-content">
              {card.customImage && (
                <img src={card.customImage} alt={visibleLabel || card.content} className="card-word-thumb" />
              )}
              {visibleLabel && <span className="card-word-label">{visibleLabel}</span>}
              {card.audioUrl && (
                <button
                  type="button"
                  className={`card-audio-button ${!visibleLabel && !card.customImage ? 'card-audio-button--solo' : ''} ${isPlayingAudio ? 'is-playing' : ''}`}
                  aria-label="تشغيل صوت البطاقة"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    playCardAudio();
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3l4 3V7l-4 3H4Z" /><path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" /></svg>
                </button>
              )}
            </div>
          )}

          {/* Matched check mark */}
          {card.isMatched && (
            <div
              style={{
                position: 'absolute',
                top: '4px',
                right: '4px',
                width: '18px',
                height: '18px',
                background: '#10b981',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg viewBox="0 0 12 12" fill="none" style={{ width: '10px', height: '10px' }}>
                <path d="M2 6l3 3 5-5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          )}
        </div>

        {/* ── BACK FACE (shown when not flipped and not preview) ── */}
        <div className="memory-card-back">
          <span className="card-star-tl">★</span>
          <span className="card-question-mark">?</span>
          <span className="card-star-br">★</span>
        </div>
      </div>
    </div>
  );
};
