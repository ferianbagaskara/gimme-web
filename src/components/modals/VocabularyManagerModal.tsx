import { useEffect, useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { getStrings } from '../../lib/i18n';
import type { GimerraVocabularies, Language, VocabularyKey } from '../../types/game';

interface VocabularyManagerModalProps {
  open: boolean;
  lang: Language;
  vocabularies: GimerraVocabularies;
  onClose: () => void;
  onAdd: (key: VocabularyKey, value: string) => void;
  onRename: (key: VocabularyKey, oldValue: string, newValue: string) => void;
  onRemove: (key: VocabularyKey, value: string) => void;
}

const TAB_KEYS: VocabularyKey[] = ['stores', 'experiences', 'categories'];

export function VocabularyManagerModal({
  open,
  lang,
  vocabularies,
  onClose,
  onAdd,
  onRename,
  onRemove,
}: VocabularyManagerModalProps) {
  const t = getStrings(lang);
  const [activeKey, setActiveKey] = useState<VocabularyKey>('stores');
  const [newItem, setNewItem] = useState('');
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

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

  useEffect(() => {
    if (!open) {
      setEditingItem(null);
      setEditValue('');
      setNewItem('');
    }
  }, [open]);

  if (!open) return null;

  const tabLabel = (key: VocabularyKey): string => {
    if (key === 'stores') return t.stores;
    if (key === 'experiences') return t.experiences;
    return t.categories;
  };

  const items = vocabularies[activeKey];

  const handleAddSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newItem.trim();
    if (!trimmed) return;
    onAdd(activeKey, trimmed);
    setNewItem('');
  };

  const startEdit = (value: string) => {
    setEditingItem(value);
    setEditValue(value);
  };

  const cancelEdit = () => {
    setEditingItem(null);
    setEditValue('');
  };

  const commitEdit = () => {
    if (!editingItem) return;
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== editingItem) {
      onRename(activeKey, editingItem, trimmed);
    }
    setEditingItem(null);
    setEditValue('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vocab-modal-title"
        className="flex max-h-[85vh] w-full max-w-[560px] flex-col rounded-2xl border border-hairline bg-surface md:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-hairline p-5">
          <div>
            <h2 id="vocab-modal-title" className="text-lg font-bold tracking-tight text-ink">
              {t.vocabTitle}
            </h2>
            <p className="mt-0.5 text-sm text-muted">{t.vocabSubtitle}</p>
          </div>
          <button
            type="button"
            aria-label={t.cancel}
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-hairline bg-elevated text-muted transition-colors hover:bg-subtle hover:text-ink lg:h-10 lg:w-10"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="px-5 pt-4">
          <div className="inline-flex flex-wrap rounded-full border border-hairline bg-subtle p-1">
            {TAB_KEYS.map((key) => {
              const active = activeKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setActiveKey(key);
                    cancelEdit();
                  }}
                  className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm lg:min-h-[34px] ${
                    active ? 'bg-active-pill text-active-ink' : 'text-muted-subtle hover:text-ink'
                  }`}
                >
                  {tabLabel(key)}
                  <span className="ml-1.5 tabular-nums-clean opacity-70">
                    {vocabularies[key].length}
                  </span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleAddSubmit} className="mt-4 flex gap-2">
            <input
              type="text"
              value={newItem}
              onChange={(event) => setNewItem(event.target.value)}
              placeholder={t.addPlaceholder}
              className="h-11 min-w-0 flex-1 rounded-xl border border-hairline bg-elevated px-3 text-sm text-ink placeholder:text-muted focus:border-coral lg:h-10"
            />
            <button
              type="submit"
              disabled={!newItem.trim()}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-coral px-4 text-sm font-semibold text-ink-fixed transition-colors hover:bg-coral-hover disabled:opacity-50 lg:h-10"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
              <span>{t.add}</span>
            </button>
          </form>
        </div>

        <div className="mt-4 flex-1 overflow-y-auto px-5 pb-5">
          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-hairline p-6 text-center text-sm text-muted">
              {t.emptyVocab}
            </div>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => {
                const isProtected = activeKey === 'stores' && item === 'N/A';
                const isEditing = editingItem === item;

                return (
                  <li
                    key={item}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-hairline bg-elevated px-3.5 py-2.5"
                  >
                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-2">
                        <input
                          type="text"
                          value={editValue}
                          autoFocus
                          onChange={(event) => setEditValue(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              commitEdit();
                            } else if (event.key === 'Escape') {
                              event.stopPropagation();
                              cancelEdit();
                            }
                          }}
                          className="h-11 min-w-0 flex-1 rounded-xl border border-hairline bg-surface px-3 text-sm text-ink focus:border-coral lg:h-10"
                        />
                        <button
                          type="button"
                          aria-label={t.save}
                          onClick={commitEdit}
                          className="flex h-11 w-11 items-center justify-center rounded-full bg-tier-a text-ink-fixed lg:h-9 lg:w-9"
                        >
                          <Check className="h-4 w-4" strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          aria-label={t.cancel}
                          onClick={cancelEdit}
                          className="flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-surface text-muted hover:text-ink lg:h-9 lg:w-9"
                        >
                          <X className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-medium text-ink">{item}</span>
                          {isProtected && (
                            <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle">
                              {t.defaultStoreProtected}
                            </span>
                          )}
                        </div>
                        {!isProtected && (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              aria-label={`${t.rename} ${item}`}
                              onClick={() => startEdit(item)}
                              className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink lg:h-9 lg:w-9"
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              aria-label={`${t.delete} ${item}`}
                              onClick={() => onRemove(activeKey, item)}
                              className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink lg:h-9 lg:w-9"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
