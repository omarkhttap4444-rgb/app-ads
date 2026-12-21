export type EthicalReminder = {
  emoji: string;
  ar: string;
  en: string;
};

export const ETHICAL_REMINDERS: readonly EthicalReminder[] = [
  {
    emoji: '🌸',
    ar: 'كن صادقًا في تجارتك تتيسر حياتك.',
    en: 'Be honest in your trade, and your life will be blessed.',
  },
  {
    emoji: '✨',
    ar: 'الصدق في وصف جهازك يبارك في رزقك ويجلب لك مشتريًا يثق بك.',
    en: 'Honesty in describing your device brings blessing and buyers who trust you.',
  },
  {
    emoji: '🔍',
    ar: 'وضوحك في ذكر أي عيب صغير يكبرك في عين المشتري ويريح ضميرك.',
    en: 'Being clear about any minor flaw earns respect and peace of mind.',
  },
  {
    emoji: '🤝',
    ar: 'بِع لغيرك كما تحب أن تشتري لنفسك.',
    en: 'Sell to others just as you would love to buy for yourself.',
  },
  {
    emoji: '📸',
    ar: 'الصورة الحقيقية والوصف الصادق هما أسرع طريق لبيع موفق ومبارك.',
    en: 'Real photos and an honest description are the fastest path to a blessed sale.',
  },
  {
    emoji: '🌿',
    ar: 'البركة في التجارة ليست في كثرة المال، بل في طِيب الكسب ورضا الطرفين.',
    en: 'True blessing in trade lies in honest earnings and mutual satisfaction.',
  },
  {
    emoji: '🏆',
    ar: 'أمانتك اليوم تصنع سمعتك غدًا؛ فالتاجر الصدوق لا يخسر أبدًا.',
    en: 'Your integrity today builds your reputation tomorrow; an honest seller never loses.',
  },
  {
    emoji: '🛡️',
    ar: 'لا تخفِ عيبًا في الجهاز؛ فالكلمة الصادقة تفتح أبواب الرزق وتمنع الخلاف.',
    en: 'Never hide a defect; truthful words open doors of blessing and prevent disputes.',
  },
  {
    emoji: '🤲',
    ar: 'دعوة طيبة من مشترٍ راضٍ خيرٌ من ربحٍ يأتي بغير أمانة.',
    en: 'A sincere prayer from a happy buyer is worth far more than dishonest profit.',
  },
  {
    emoji: '🪞',
    ar: 'اجعل إعلانك مرآة لحقيقة جهازك؛ فالثقة هي أغلى رأس مال في السوق.',
    en: 'Make your listing a true mirror of your device; trust is the highest capital.',
  },
  {
    emoji: '💫',
    ar: 'رزقٌ حلالٌ بصدقٍ وأمانة يبقى أثره وبركته في حياتك.',
    en: 'Lawful income earned with honesty leaves lasting blessing in your life.',
  },
  {
    emoji: '📋',
    ar: 'وضوحك في السعر وحالة البطارية والملحقات يوفّر وقتك ويكسبك احترام الجميع.',
    en: 'Clarity on price, battery health, and accessories saves time and wins respect.',
  },
] as const;

const STORAGE_DECK_KEY = 'souqphone_ethical_reminder_deck_v1';
const STORAGE_LAST_KEY = 'souqphone_ethical_reminder_last_v1';

let memoryDeck: number[] = [];
let lastIndex: number | null = null;

function buildShuffledDeck(length: number, avoidFirst: number | null, rng: () => number): number[] {
  const deck = Array.from({ length }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  if (avoidFirst !== null && deck.length > 1 && deck[0] === avoidFirst) {
    const swapIdx = 1 + Math.floor(rng() * (deck.length - 1));
    const tmp = deck[0];
    deck[0] = deck[swapIdx];
    deck[swapIdx] = tmp;
  }
  return deck;
}

export function pickNextEthicalReminder(rng: () => number = Math.random): EthicalReminder {
  if (typeof window !== 'undefined') {
    try {
      if (lastIndex === null) {
        const rawLast = window.localStorage.getItem(STORAGE_LAST_KEY);
        if (rawLast !== null) {
          const parsed = Number.parseInt(rawLast, 10);
          if (Number.isInteger(parsed) && parsed >= 0 && parsed < ETHICAL_REMINDERS.length) {
            lastIndex = parsed;
          }
        }
      }
      if (memoryDeck.length === 0) {
        const rawDeck = window.localStorage.getItem(STORAGE_DECK_KEY);
        if (rawDeck) {
          const parsedDeck = JSON.parse(rawDeck);
          if (Array.isArray(parsedDeck)) {
            memoryDeck = parsedDeck.filter(
              (n): n is number =>
                typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < ETHICAL_REMINDERS.length,
            );
          }
        }
      }
    } catch {
      // Ignore storage access errors (private browsing)
    }
  }

  if (memoryDeck.length === 0) {
    memoryDeck = buildShuffledDeck(ETHICAL_REMINDERS.length, lastIndex, rng);
  }

  const nextIndex = memoryDeck.shift()!;
  lastIndex = nextIndex;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_LAST_KEY, String(lastIndex));
      window.localStorage.setItem(STORAGE_DECK_KEY, JSON.stringify(memoryDeck));
    } catch {
      // Ignore storage write errors
    }
  }

  return ETHICAL_REMINDERS[nextIndex];
}

export function resetEthicalRemindersForTest(): void {
  memoryDeck = [];
  lastIndex = null;
}
