import React, { useEffect, useState } from 'react';
import { ItemIllustration } from './ItemIllustrations';
import { CARD_ITEMS } from '../data/cardData';
import type { Card } from '../data/cardData';
import { audio } from '../utils/audio';

const BUILTIN_IDS = new Set(CARD_ITEMS.map((item) => item.id));

interface MemoryCardProps {
  card: Card;
  onClick: () => void;
  onOpenImageModal?: (src: string, alt: string) => void;
  disabled: boolean;
  isAIPreview?: boolean;
}

export const MemoryCard: React.FC<MemoryCardProps> = ({
  card,
  onClick,
  onOpenImageModal,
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

  const visibleLabel =
    card.displayText !== undefined
      ? card.displayText
      : card.type === 'word'
      ? card.content
      : '';

  const hasCustomImage = Boolean(card.customImage);
  const hasBuiltinIllustration = !hasCustomImage && card.type === 'image' && BUILTIN_IDS.has(card.itemId);
  const hasImage = hasCustomImage || hasBuiltinIllustration;
  const hasText = Boolean(visibleLabel);
  const hasAudio = Boolean(card.audioUrl);

  const textLen = visibleLabel.length;
  const textLengthClass =
    textLen > 20
      ? 'card-word-label--long'
      : textLen > 10
      ? 'card-word-label--medium'
      : '';

  const contentLayoutClasses = [
    'card-unified-content',
    hasImage ? 'card-unified-content--has-image' : '',
    hasText ? 'card-unified-content--has-text' : '',
    hasAudio ? 'card-unified-content--has-audio' : '',
    hasImage && hasText && hasAudio ? 'card-unified-content--triple' : '',
    hasImage && !hasText ? 'card-unified-content--image-primary' : '',
    !hasImage && hasText ? 'card-unified-content--text-primary' : '',
    !hasImage && !hasText && hasAudio ? 'card-unified-content--audio-only' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const handleImageClick = (event: React.MouseEvent) => {
    if (!showFront || !card.customImage || !onOpenImageModal) return;
    event.preventDefault();
    event.stopPropagation();
    onOpenImageModal(card.customImage, visibleLabel || 'صورة البطاقة');
  };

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
          <div className={contentLayoutClasses}>
            {hasImage && (
              <div
                className={`card-image-frame ${hasCustomImage && showFront ? 'card-image-frame--clickable' : ''}`}
                onClick={hasCustomImage && showFront ? handleImageClick : undefined}
                role={hasCustomImage && showFront ? 'button' : undefined}
                aria-label={hasCustomImage && showFront ? 'تكبير الصورة' : undefined}
                title={hasCustomImage && showFront ? 'انقر لتكبير الصورة' : undefined}
              >
                {hasCustomImage ? (
                  <>
                    <img
                      src={card.customImage}
                      alt={visibleLabel || 'صورة البطاقة'}
                      className="card-image-img"
                      draggable={false}
                    />
                    {showFront && (
                      <span className="card-image-zoom-badge" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <polyline points="15 3 21 3 21 9" />
                          <polyline points="9 21 3 21 3 15" />
                          <line x1="21" y1="3" x2="14" y2="10" />
                          <line x1="3" y1="21" x2="10" y2="14" />
                        </svg>
                      </span>
                    )}
                  </>
                ) : (
                  <ItemIllustration id={card.itemId} className="" />
                )}
              </div>
            )}

            {(hasText || hasAudio) && (
              <div className={`card-meta-group ${hasImage && hasText && hasAudio ? 'card-meta-group--inline' : ''}`}>
                {hasText && (
                  <span className={`card-word-label ${textLengthClass}`}>
                    {visibleLabel}
                  </span>
                )}
                {hasAudio && (
                  <button
                    type="button"
                    className={`card-audio-button ${!hasImage && !hasText ? 'card-audio-button--solo' : ''} ${hasImage && hasText ? 'card-audio-button--compact' : ''} ${isPlayingAudio ? 'is-playing' : ''}`}
                    aria-label="تشغيل صوت البطاقة"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      playCardAudio();
                    }}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 10v4h3l4 3V7l-4 3H4Z" />
                      <path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" />
                    </svg>
                  </button>
                )}
              </div>
            )}
          </div>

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
