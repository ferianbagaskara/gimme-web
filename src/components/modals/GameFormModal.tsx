import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
} from 'react';
import { ChevronDown, ChevronUp, Info, Trash2, X } from 'lucide-react';
import type { GamePatch, NewGameInput } from '../../hooks/useGimerraStore';
import {
  computeCaretPosition,
  formatNumberForPriceInput,
  formatPriceInput,
  getCurrencySeparators,
  parsePriceInput,
} from '../../lib/currencyInput';
import { CURRENCY_META } from '../../lib/defaults';
import {
  getBacklogStatusLabel,
  getMyRatingLabel,
  getPlayPriorityLabel,
  getStrings,
} from '../../lib/i18n';
import type {
  BacklogStatus,
  CurrencyCode,
  GameEntry,
  GimerraVocabularies,
  Language,
  MyRating,
  PlayPriority,
} from '../../types/game';

export interface GameFormModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  initialGame: GameEntry | null;
  vocabularies: GimerraVocabularies;
  currency: CurrencyCode;
  lang: Language;
  onClose: () => void;
  onCreate: (input: NewGameInput) => void;
  onUpdate: (id: string, patch: GamePatch) => void;
  onDelete?: (id: string) => void;
}

const BACKLOG_STATUSES: BacklogStatus[] = [
  'Not Started',
  'Playing',
  'On Hold',
  'Completed',
  'Abandoned',
  'Replay Later',
  'N/A — Software',
];

const MY_RATINGS: MyRating[] = [
  'N/A — Not Started',
  'S — Best',
  'A — Great',
  'B — Good',
  'C — Bad',
  'D — Trash',
  'N/A — Software',
];

const PLAY_PRIORITIES: PlayPriority[] = [
  '',
  'P1 — Must Play',
  'P2 — High',
  'P3 — Medium',
  'P4 — Low',
  'P5 — Optional',
  'N/A — Software',
];

function mergeWithCurrent(base: string[], extras: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of [...base, ...extras]) {
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }

  return result;
}

export function GameFormModal({
  open,
  mode,
  initialGame,
  vocabularies,
  currency,
  lang,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: GameFormModalProps) {
  const t = getStrings(lang);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const priceInputRef = useRef<HTMLInputElement | null>(null);
  const pendingCaretRef = useRef<number | null>(null);

  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [backlogStatus, setBacklogStatus] = useState<BacklogStatus>('Not Started');
  const [myRating, setMyRating] = useState<MyRating>('N/A — Not Started');
  const [boughtPriceText, setBoughtPriceText] = useState('0');
  const [gameStore, setGameStore] = useState('N/A');
  const [playPriority, setPlayPriority] = useState<PlayPriority>('');
  const [gameplayExperience, setGameplayExperience] = useState('');
  const [category, setCategory] = useState<string[]>([]);
  const [aiExpanded, setAiExpanded] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (mode === 'edit' && initialGame) {
      setName(initialGame.name);
      setBacklogStatus(initialGame.backlogStatus);
      setMyRating(
        initialGame.backlogStatus === 'N/A — Software' ? 'N/A — Software' : initialGame.myRating
      );
      setBoughtPriceText(formatNumberForPriceInput(initialGame.boughtPrice, currency));
      setGameStore(initialGame.gameStore || 'N/A');
      setPlayPriority(
        initialGame.backlogStatus === 'N/A — Software'
          ? 'N/A — Software'
          : initialGame.playPriority
      );
      setGameplayExperience(
        initialGame.backlogStatus === 'N/A — Software' ? '' : initialGame.gameplayExperience
      );
      setCategory(initialGame.backlogStatus === 'N/A — Software' ? [] : [...initialGame.category]);

      const hasAiData =
        initialGame.playPriority !== '' ||
        initialGame.gameplayExperience !== '' ||
        initialGame.category.length > 0;
      setAiExpanded(hasAiData);
    } else {
      setName('');
      setBacklogStatus('Not Started');
      setMyRating('N/A — Not Started');
      setBoughtPriceText('');
      setGameStore('N/A');
      setPlayPriority('');
      setGameplayExperience('');
      setCategory([]);
      setAiExpanded(false);
    }

    setNameError(null);
    setConfirmingDelete(false);
    pendingCaretRef.current = null;
  }, [open, mode, initialGame, currency]);

  useLayoutEffect(() => {
    if (pendingCaretRef.current === null) return;
    const input = priceInputRef.current;
    const caret = pendingCaretRef.current;
    pendingCaretRef.current = null;
    if (!input || document.activeElement !== input) return;
    try {
      input.setSelectionRange(caret, caret);
    } catch {
      // Ignore selection errors on unsupported browsers/states.
    }
  }, [boughtPriceText]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const storeOptions = useMemo(() => {
    const extras: string[] = ['N/A'];
    if (mode === 'edit' && initialGame?.gameStore) {
      extras.push(initialGame.gameStore);
    }
    return mergeWithCurrent(vocabularies.stores, extras);
  }, [vocabularies.stores, mode, initialGame]);

  const experienceOptions = useMemo(() => {
    const extras: string[] = [];
    if (mode === 'edit' && initialGame?.gameplayExperience) {
      extras.push(initialGame.gameplayExperience);
    }
    return mergeWithCurrent(vocabularies.experiences, extras);
  }, [vocabularies.experiences, mode, initialGame]);

  const categoryOptions = useMemo(() => {
    const extras: string[] = [];
    if (mode === 'edit' && initialGame?.category.length) {
      extras.push(...initialGame.category);
    }
    return mergeWithCurrent(vocabularies.categories, extras);
  }, [vocabularies.categories, mode, initialGame]);

  if (!open) return null;

  const isSoftware = backlogStatus === 'N/A — Software';
  const currencySymbol = CURRENCY_META[currency].symbol;
  const priceDecimal = getCurrencySeparators(currency).decimal;

  const handlePriceChange = (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    const rawCaret = event.target.selectionStart ?? raw.length;
    const formatted = formatPriceInput(raw, currency);
    pendingCaretRef.current = computeCaretPosition(raw, rawCaret, formatted, currency);
    setBoughtPriceText(formatted);
  };

  const handlePricePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pasted = event.clipboardData.getData('text');
    const input = event.currentTarget;
    const start = input.selectionStart ?? boughtPriceText.length;
    const end = input.selectionEnd ?? boughtPriceText.length;
    const merged = boughtPriceText.slice(0, start) + pasted + boughtPriceText.slice(end);
    const rawCaret = start + pasted.length;
    const opts = { allowAlternateDecimal: true };
    const formatted = formatPriceInput(merged, currency, opts);
    pendingCaretRef.current = computeCaretPosition(merged, rawCaret, formatted, currency, opts);
    setBoughtPriceText(formatted);
  };

  const handlePriceBlur = () => {
    if (!boughtPriceText.trim()) {
      setBoughtPriceText('');
      return;
    }
    const parsed = parsePriceInput(boughtPriceText, currency);
    setBoughtPriceText(formatNumberForPriceInput(parsed, currency));
  };

  const handleStatusChange = (nextStatus: BacklogStatus) => {
    setBacklogStatus(nextStatus);

    if (nextStatus === 'N/A — Software') {
      setMyRating('N/A — Software');
      setPlayPriority('N/A — Software');
      setGameplayExperience('');
      setCategory([]);
      return;
    }

    if (myRating === 'N/A — Software') {
      setMyRating('N/A — Not Started');
    }
    if (playPriority === 'N/A — Software') {
      setPlayPriority('');
    }
  };

  const toggleCategory = (tag: string) => {
    if (isSoftware) return;
    setCategory((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError(t.nameRequired);
      nameInputRef.current?.focus();
      return;
    }

    const payload: NewGameInput = isSoftware
      ? {
          name: trimmedName,
          backlogStatus: 'N/A — Software',
          myRating: 'N/A — Software',
          boughtPrice: parsePriceInput(boughtPriceText, currency),
          gameStore: gameStore || 'N/A',
          playPriority: 'N/A — Software',
          gameplayExperience: '',
          category: [],
        }
      : {
          name: trimmedName,
          backlogStatus,
          myRating: myRating === 'N/A — Software' ? 'N/A — Not Started' : myRating,
          boughtPrice: parsePriceInput(boughtPriceText, currency),
          gameStore: gameStore || 'N/A',
          playPriority: playPriority === 'N/A — Software' ? '' : playPriority,
          gameplayExperience,
          category,
        };

    if (mode === 'edit' && initialGame) {
      onUpdate(initialGame.id, payload);
    } else {
      onCreate(payload);
    }
    onClose();
  };

  const handleDeleteClick = () => {
    if (!initialGame || !onDelete) return;
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    onDelete(initialGame.id);
    onClose();
  };

  const labelClassName = 'mb-1.5 block text-xs font-semibold text-ink';
  const inputClassName =
    'h-11 w-full rounded-xl border border-hairline bg-elevated px-3 text-sm text-ink placeholder:text-muted focus:border-coral disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted lg:h-10';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-form-modal-title"
        className="flex max-h-[92vh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-2xl border border-hairline bg-surface sm:rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4 sm:p-5">
          <h2 id="game-form-modal-title" className="text-base font-bold text-ink">
            {mode === 'edit' ? t.editGameTitle : t.addGameTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-hairline bg-elevated text-muted transition-colors hover:bg-subtle hover:text-ink lg:h-10 lg:w-10"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {/* Game Name (only required field) */}
            <div>
              <label htmlFor="game-form-name" className={labelClassName}>
                {t.gameName} <span className="text-coral">*</span>
              </label>
              <input
                ref={nameInputRef}
                id="game-form-name"
                type="text"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (nameError && event.target.value.trim()) {
                    setNameError(null);
                  }
                }}
                placeholder={t.gameNamePlaceholder}
                autoFocus
                className={`${inputClassName} ${
                  nameError ? 'border-coral focus:border-coral' : ''
                }`}
              />
              {nameError && <p className="mt-1.5 text-xs font-medium text-coral">{nameError}</p>}
            </div>

            {/* Status & Rating */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="game-form-status" className={labelClassName}>
                  {t.backlogStatus}
                </label>
                <select
                  id="game-form-status"
                  value={backlogStatus}
                  onChange={(event) => handleStatusChange(event.target.value as BacklogStatus)}
                  className={inputClassName}
                >
                  {BACKLOG_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {getBacklogStatusLabel(status, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="game-form-rating" className={labelClassName}>
                  {t.myRating}
                </label>
                <select
                  id="game-form-rating"
                  value={myRating}
                  disabled={isSoftware}
                  onChange={(event) => setMyRating(event.target.value as MyRating)}
                  className={inputClassName}
                >
                  {MY_RATINGS.map((rating) => (
                    <option
                      key={rating}
                      value={rating}
                      disabled={!isSoftware && rating === 'N/A — Software'}
                    >
                      {getMyRatingLabel(rating, lang)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isSoftware && (
              <div className="flex items-start gap-2 rounded-2xl border border-hairline bg-subtle px-3.5 py-2.5 text-xs text-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" strokeWidth={1.75} />
                <span>{t.softwareAutoSyncNote}</span>
              </div>
            )}

            {/* Price & Store */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="game-form-price" className={labelClassName}>
                  {t.boughtPrice}
                </label>
                <div className="flex h-11 w-full items-center rounded-xl border border-hairline bg-elevated px-3 focus-within:border-coral lg:h-10">
                  <span
                    aria-hidden="true"
                    className="mr-1.5 shrink-0 select-none text-sm font-medium text-muted"
                  >
                    {currencySymbol}
                  </span>
                  <input
                    ref={priceInputRef}
                    id="game-form-price"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={boughtPriceText}
                    onChange={handlePriceChange}
                    onPaste={handlePricePaste}
                    onBlur={handlePriceBlur}
                    placeholder={`0${priceDecimal}00`}
                    className="h-full w-full min-w-0 bg-transparent text-sm text-ink placeholder:text-muted focus-visible:outline-none tabular-nums-clean"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="game-form-store" className={labelClassName}>
                  {t.gameStore}
                </label>
                <select
                  id="game-form-store"
                  value={gameStore}
                  onChange={(event) => setGameStore(event.target.value)}
                  className={inputClassName}
                >
                  {storeOptions.map((store) => (
                    <option key={store} value={store}>
                      {store}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Expandable optional AI-curated fields */}
            <div className="rounded-2xl border border-hairline bg-canvas">
              <button
                type="button"
                onClick={() => setAiExpanded((prev) => !prev)}
                aria-expanded={aiExpanded}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
              >
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-ink">{t.optionalAiTags}</span>
                  <span className="mt-0.5 block text-xs text-muted">{t.optionalAiTagsHint}</span>
                </div>
                {aiExpanded ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
                )}
              </button>

              {aiExpanded && (
                <div className="space-y-4 border-t border-hairline px-4 py-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="game-form-priority" className={labelClassName}>
                        {t.playPriority}
                      </label>
                      <select
                        id="game-form-priority"
                        value={playPriority}
                        disabled={isSoftware}
                        onChange={(event) => setPlayPriority(event.target.value as PlayPriority)}
                        className={inputClassName}
                      >
                        {PLAY_PRIORITIES.map((priority) => (
                          <option
                            key={priority || '__blank__'}
                            value={priority}
                            disabled={!isSoftware && priority === 'N/A — Software'}
                          >
                            {priority === '' ? t.noneBlank : getPlayPriorityLabel(priority, lang)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="game-form-experience" className={labelClassName}>
                        {t.gameplayExperience}
                      </label>
                      <select
                        id="game-form-experience"
                        value={gameplayExperience}
                        disabled={isSoftware}
                        onChange={(event) => setGameplayExperience(event.target.value)}
                        className={inputClassName}
                      >
                        <option value="">{t.noneBlank}</option>
                        {experienceOptions.map((experience) => (
                          <option key={experience} value={experience}>
                            {experience}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <span className={labelClassName}>{t.selectCategories}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {categoryOptions.map((tag) => {
                        const selected = category.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            disabled={isSoftware}
                            aria-pressed={selected}
                            onClick={() => toggleCategory(tag)}
                            className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[32px] ${
                              selected
                                ? 'bg-active-pill text-active-ink'
                                : 'border border-hairline bg-elevated text-ink hover:bg-subtle'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-5 py-4 sm:p-5">
            <div>
              {mode === 'edit' && initialGame && onDelete && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteClick}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors lg:min-h-[40px] ${
                      confirmingDelete
                        ? 'bg-tier-d text-ink-fixed'
                        : 'border border-hairline bg-elevated text-ink hover:bg-subtle'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{confirmingDelete ? t.confirmDelete : t.deleteGame}</span>
                  </button>
                  {confirmingDelete && (
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      className="min-h-[44px] rounded-full px-3 text-xs font-medium text-muted transition-colors hover:bg-subtle hover:text-ink lg:min-h-[40px]"
                    >
                      {t.cancel}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-full border border-hairline bg-elevated px-4 text-xs font-semibold text-ink transition-colors hover:bg-subtle lg:min-h-[40px]"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-full bg-coral px-5 text-xs font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[40px]"
              >
                {mode === 'edit' ? t.saveChanges : t.addGameSubmit}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
