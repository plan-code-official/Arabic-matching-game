export interface CardItem {
  id: string; // e.g. 'apple'
  arabic: string; // e.g. 'تفاحة'
  english: string; // e.g. 'Apple'
  category: 'food' | 'transport' | 'animals' | 'study';
}

export const CARD_ITEMS: CardItem[] = [
  { id: 'apple', arabic: 'تفاحة', english: 'Apple', category: 'food' },
  { id: 'banana', arabic: 'موزة', english: 'Banana', category: 'food' },
  { id: 'cake', arabic: 'كعكة', english: 'Cake', category: 'food' },
  { id: 'car', arabic: 'سيارة', english: 'Car', category: 'transport' },
  { id: 'airplane', arabic: 'طائرة', english: 'Airplane', category: 'transport' },
  { id: 'train', arabic: 'قطار', english: 'Train', category: 'transport' },
  { id: 'cat', arabic: 'قطة', english: 'Cat', category: 'animals' },
  { id: 'dog', arabic: 'كلب', english: 'Dog', category: 'animals' },
  { id: 'rabbit', arabic: 'أرنب', english: 'Rabbit', category: 'animals' },
  { id: 'book', arabic: 'كتاب', english: 'Book', category: 'study' },
  { id: 'pencil', arabic: 'قلم', english: 'Pencil', category: 'study' },
  { id: 'clock', arabic: 'ساعة', english: 'Clock', category: 'study' }
];

export interface Card {
  uniqueId: string; // Unique identifier for DOM rendering
  pairId: string;  // Shared between matching cards (e.g. 'apple' or question id)
  type: 'image' | 'word';
  itemId: string;  // SVG case key or Question text
  content: string; // Answer/option text (also submitted as selectedAnswer)
  displayText?: string; // Optional card-specific visible label (e.g. when a question card has text instead of an image)
  isFlipped: boolean;
  isMatched: boolean;
  customImage?: string; // URL for API driven images
  audioUrl?: string | null;
}

const BUILTIN_ILLUSTRATION_IDS = new Set(CARD_ITEMS.map((item) => item.id));

function extractFirstOption(options: unknown): {
  text?: string | null;
  imageUrl?: string | null;
  audioUrl?: string | null;
} | undefined {
  let normalized = options;
  if (typeof normalized === 'string') {
    try {
      normalized = JSON.parse(normalized);
    } catch {
      return undefined;
    }
  }
  if (Array.isArray(normalized)) {
    const first = normalized[0];
    if (typeof first === 'string') return { text: first };
    return first && typeof first === 'object' ? first : undefined;
  }
  if (normalized && typeof normalized === 'object') {
    return normalized as { text?: string | null; imageUrl?: string | null; audioUrl?: string | null };
  }
  return undefined;
}

function normalizeText(value?: string | null): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed === '.' ? '' : trimmed;
}

function normalizeMediaUrl(value?: string | null): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed ? trimmed : null;
}

export interface DifficultyConfig {
  label: string;
  gridCols: number;
  pairCount: number;
  previewTime: number; // in seconds
  description: string;
}

export const DIFFICULTIES: Record<'easy' | 'medium' | 'hard', DifficultyConfig> = {
  easy: {
    label: 'سهل',
    gridCols: 4,
    pairCount: 6,
    previewTime: 30,
    description: '12 كارت (3×4) - وقت حفظ 30 ثانية'
  },
  medium: {
    label: 'وسط',
    gridCols: 4,
    pairCount: 8,
    previewTime: 15,
    description: '16 كارت (4×4) - وقت حفظ 15 ثانية'
  },
  hard: {
    label: 'صعب',
    gridCols: 6,
    pairCount: 12,
    previewTime: 8,
    description: '24 كارت (4×6) - وقت حفظ 8 ثوانٍ'
  }
};

export type MatchMode = 'image-word' | 'image-image';

/**
 * Generates and shuffles a deck of cards based on difficulty and match mode.
 */
export function generateDeck(
  difficulty: 'easy' | 'medium' | 'hard',
  matchMode: MatchMode,
  category: 'all' | 'food' | 'transport' | 'animals' | 'study' = 'all'
): Card[] {
  const config = DIFFICULTIES[difficulty];
  
  // Filter cards by category if selected
  let filteredItems = [...CARD_ITEMS];
  if (category !== 'all') {
    filteredItems = filteredItems.filter(item => item.category === category);
  }
  
  // If we don't have enough cards in that category, fall back to all items
  if (filteredItems.length < config.pairCount) {
    filteredItems = [...CARD_ITEMS];
  }
  
  // Shuffle items and pick the required number of pairs
  const shuffledItems = filteredItems.sort(() => Math.random() - 0.5);
  const selectedItems = shuffledItems.slice(0, config.pairCount);
  
  const deck: Card[] = [];
  
  selectedItems.forEach(item => {
    if (matchMode === 'image-word') {
      // 1 Image Card
      deck.push({
        uniqueId: `${item.id}-img`,
        pairId: item.id,
        type: 'image',
        itemId: item.id,
        content: item.arabic,
        isFlipped: false,
        isMatched: false
      });
      // 1 Word Card
      deck.push({
        uniqueId: `${item.id}-word`,
        pairId: item.id,
        type: 'word',
        itemId: item.id,
        content: item.arabic,
        isFlipped: false,
        isMatched: false
      });
    } else {
      // image-image
      deck.push({
        uniqueId: `${item.id}-img1`,
        pairId: item.id,
        type: 'image',
        itemId: item.id,
        content: item.arabic,
        isFlipped: false,
        isMatched: false
      });
      deck.push({
        uniqueId: `${item.id}-img2`,
        pairId: item.id,
        type: 'image',
        itemId: item.id,
        content: item.arabic,
        isFlipped: false,
        isMatched: false
      });
    }
  });
  
  // Final shuffle of the entire deck
  return deck.sort(() => Math.random() - 0.5);
}

/**
 * Generates and shuffles a deck of cards from the backend API.
 */
export function generateDeckFromApi(
  questions: any[],
  difficulty: 'easy' | 'medium' | 'hard',
  matchMode: MatchMode
): Card[] {
  const config = DIFFICULTIES[difficulty];
  
  // Shuffle questions and pick the required number of pairs
  const shuffledItems = [...questions].sort(() => Math.random() - 0.5);
  const selectedItems = shuffledItems.slice(0, config.pairCount);
  
  const deck: Card[] = [];
  
  selectedItems.forEach(item => {
    const qId = item.id.toString();
    const firstOption = extractFirstOption(item.options);
    const qText = normalizeText(item.question);
    const qImage = normalizeMediaUrl(item.imageUrl) || undefined;
    const qAudio = normalizeMediaUrl(item.audioUrl);

    const rawOptionText = normalizeText(firstOption?.text);
    const optionImage = normalizeMediaUrl(firstOption?.imageUrl) || undefined;
    const optionAudio = normalizeMediaUrl(firstOption?.audioUrl);
    const optionAnswerText = rawOptionText || normalizeText(item.correctAnswer) || qText;
    const optionDisplayText = rawOptionText || (!optionImage && !optionAudio ? optionAnswerText : '');

    if (matchMode === 'image-word') {
      // Card 1: Question card (supports any combination of image, text, and audioUrl)
      const card1IsImage = Boolean(qImage) || BUILTIN_ILLUSTRATION_IDS.has(qText);
      deck.push({
        uniqueId: `${qId}-img`,
        pairId: qId,
        type: card1IsImage ? 'image' : 'word',
        itemId: qText,
        content: optionAnswerText,
        displayText: BUILTIN_ILLUSTRATION_IDS.has(qText) && !qImage ? '' : qText,
        isFlipped: false,
        isMatched: false,
        customImage: qImage,
        audioUrl: qAudio
      });

      // Card 2: Option card (supports any combination of text, image, and audioUrl — never uses question hint)
      const card2IsImage = Boolean(optionImage) && !optionDisplayText;
      deck.push({
        uniqueId: `${qId}-word`,
        pairId: qId,
        type: card2IsImage ? 'image' : 'word',
        itemId: optionAnswerText,
        content: optionAnswerText,
        displayText: optionDisplayText,
        isFlipped: false,
        isMatched: false,
        customImage: optionImage,
        audioUrl: optionAudio
      });
    } else {
      // image-image
      const sharedImage = qImage || optionImage;
      deck.push({
        uniqueId: `${qId}-img1`,
        pairId: qId,
        type: 'image',
        itemId: qText,
        content: optionAnswerText,
        displayText: qText,
        isFlipped: false,
        isMatched: false,
        customImage: sharedImage,
        audioUrl: qAudio
      });
      deck.push({
        uniqueId: `${qId}-img2`,
        pairId: qId,
        type: 'image',
        itemId: optionAnswerText,
        content: optionAnswerText,
        displayText: optionDisplayText,
        isFlipped: false,
        isMatched: false,
        customImage: optionImage || sharedImage,
        audioUrl: optionAudio || qAudio
      });
    }
  });
  
  // Final shuffle of the entire deck
  return deck.sort(() => Math.random() - 0.5);
}
