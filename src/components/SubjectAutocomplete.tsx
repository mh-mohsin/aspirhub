import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { Book, Plus, Search, X } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';

const DEFAULT_SUBJECTS = [
  'Civil Procedure Code',
  'Criminal Law',
  'Constitutional Law',
  'English',
  'Mathematics',
  'General Knowledge',
  'Bangla',
];

const DEFAULT_CATEGORIES = [
  'BJS',
  'BCS',
  'BBC',
  'LAW',
  'ENGLISH',
  'MATH',
  'GK',
];

interface CommonProps {
  fieldType?: 'subject' | 'category';
  placeholder?: string;
  maxItems?: number;
  disabled?: boolean;
  id?: string;
  className?: string;
}

type SubjectAutocompleteProps =
  | (CommonProps & {
      multiple: true;
      value: string[];
      onChange: (next: string[]) => void;
    })
  | (CommonProps & {
      multiple: false;
      value: string;
      onChange: (next: string) => void;
    });

function addUniqueTag(map: Map<string, string>, raw: unknown, uppercase = false) {
  if (typeof raw !== 'string') return;
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned || cleaned.length > 80) return;
  const normalizedValue = uppercase ? cleaned.toUpperCase() : cleaned;
  const key = normalizedValue.toLowerCase();
  if (!map.has(key)) {
    map.set(key, normalizedValue);
  }
}

const SubjectAutocomplete: React.FC<SubjectAutocompleteProps> = (props) => {
  const {
    fieldType = 'subject',
    placeholder,
    maxItems = 15,
    disabled = false,
    id,
    className = '',
  } = props;
  const isCategory = fieldType === 'category';
  const nounSingular = isCategory ? 'category' : 'subject';
  const nounPlural = isCategory ? 'categories' : 'subjects';
  const nounPluralTitle = isCategory ? 'Categories' : 'Subjects';
  const defaults = isCategory ? DEFAULT_CATEGORIES : DEFAULT_SUBJECTS;

  const { user, isAdmin } = useAuth();

  const [suggestions, setSuggestions] = useState<string[]>(defaults);
  const [inputValue, setInputValue] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isMultiple = props.multiple === true;
  const multiValue: string[] = props.multiple === true ? props.value : [];
  const singleValue: string = props.multiple === false ? props.value : '';
  const setMultiValue: ((next: string[]) => void) | null =
    props.multiple === true ? props.onChange : null;
  const setSingleValue: ((next: string) => void) | null =
    props.multiple === false ? props.onChange : null;
  const currentQuery: string = isMultiple ? inputValue : singleValue;

  useEffect(() => {
    let active = true;

    const loadSuggestions = async () => {
      const unique = new Map<string, string>();
      if (isCategory) {
        DEFAULT_CATEGORIES.forEach((c) => addUniqueTag(unique, c, true));
        await Promise.allSettled([
          getDocs(query(collection(db, 'blogs'), limit(300))).then((snap) => {
            snap.docs.forEach((d) => {
              const data = d.data();
              if (Array.isArray(data.categories)) {
                data.categories.forEach((item) => addUniqueTag(unique, item, true));
              }
              addUniqueTag(unique, data.category, true);
            });
          }),
        ]);
      } else {
        DEFAULT_SUBJECTS.forEach((s) => addUniqueTag(unique, s, false));

        const tasks: Promise<void>[] = [
          getDocs(query(collection(db, 'blogs'), limit(200))).then((snap) => {
            snap.docs.forEach((d) => addUniqueTag(unique, d.data().subject, false));
          }),
          getDocs(query(collection(db, 'tests'), limit(200))).then((snap) => {
            snap.docs.forEach((d) => addUniqueTag(unique, d.data().subject, false));
          }),
          getDocs(query(collection(db, 'publicCreators'), limit(100))).then((snap) => {
            snap.docs.forEach((d) => {
              const list = d.data().expertiseSubjects;
              if (Array.isArray(list)) {
                list.forEach((item) => addUniqueTag(unique, item, false));
              }
            });
          }),
        ];

        // Respect Firestore security rules: only admins can list all users/applications
        if (isAdmin) {
          tasks.push(
            getDocs(query(collection(db, 'creatorApplications'), limit(100))).then((snap) => {
              snap.docs.forEach((d) => {
                const list = d.data().expertiseSubjects;
                if (Array.isArray(list)) {
                  list.forEach((item) => addUniqueTag(unique, item, false));
                }
              });
            })
          );
          tasks.push(
            getDocs(query(collection(db, 'users'), limit(100))).then((snap) => {
              snap.docs.forEach((d) => {
                const list = d.data().expertiseSubjects;
                if (Array.isArray(list)) {
                  list.forEach((item) => addUniqueTag(unique, item, false));
                }
              });
            })
          );
        } else if (user) {
          tasks.push(
            getDocs(
              query(
                collection(db, 'creatorApplications'),
                where('userId', '==', user.uid),
                limit(10)
              )
            ).then((snap) => {
              snap.docs.forEach((d) => {
                const list = d.data().expertiseSubjects;
                if (Array.isArray(list)) {
                  list.forEach((item) => addUniqueTag(unique, item, false));
                }
              });
            })
          );
        }

        await Promise.allSettled(tasks);
      }

      if (!active) return;

      const sorted = Array.from(unique.values()).sort((a, b) => a.localeCompare(b));
      setSuggestions(sorted);
    };

    void loadSuggestions();

    return () => {
      active = false;
    };
  }, [user, isAdmin, isCategory]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const selectedKeys = useMemo(() => {
    if (!isMultiple) return new Set<string>();
    return new Set(multiValue.map((s) => s.trim().toLowerCase()));
  }, [isMultiple, multiValue]);

  const trimmedQuery = currentQuery.trim().replace(/\s+/g, ' ');
  const normalizedQuery = trimmedQuery.toLowerCase();
  const displayAddLabel = isCategory ? trimmedQuery.toUpperCase() : trimmedQuery;

  const matchingSuggestions = useMemo(() => {
    return suggestions.filter((item) => {
      const key = item.toLowerCase();
      if (isMultiple && selectedKeys.has(key)) return false;
      if (!normalizedQuery) return true;
      return key.includes(normalizedQuery);
    });
  }, [suggestions, normalizedQuery, isMultiple, selectedKeys]);

  const hasExactMatch = useMemo(() => {
    if (!normalizedQuery) return true;
    const inPool = suggestions.some((s) => s.toLowerCase() === normalizedQuery);
    const alreadySelected = isMultiple && selectedKeys.has(normalizedQuery);
    return inPool || alreadySelected;
  }, [suggestions, normalizedQuery, isMultiple, selectedKeys]);

  const showAddOption = Boolean(
    trimmedQuery &&
      !hasExactMatch &&
      (!isMultiple || multiValue.length < maxItems)
  );

  const visibleSuggestions = matchingSuggestions.slice(0, 10);
  const totalOptions = visibleSuggestions.length + (showAddOption ? 1 : 0);

  const selectSubject = (rawValue: string) => {
    const rawClean = rawValue.trim().replace(/\s+/g, ' ');
    if (!rawClean) return;
    const cleaned = isCategory ? rawClean.toUpperCase() : rawClean;

    // Immediately keep newly entered tag available in the local pool
    setSuggestions((prev) => {
      if (prev.some((s) => s.toLowerCase() === cleaned.toLowerCase())) return prev;
      return [...prev, cleaned].sort((a, b) => a.localeCompare(b));
    });

    if (isMultiple && setMultiValue) {
      if (multiValue.length >= maxItems) return;
      const exists = multiValue.some((s) => s.toLowerCase() === cleaned.toLowerCase());
      if (!exists) {
        setMultiValue([...multiValue, cleaned]);
      }
      setInputValue('');
      setHighlightedIndex(-1);
      setIsOpen(true);
      inputRef.current?.focus();
    } else if (setSingleValue) {
      setSingleValue(cleaned);
      setHighlightedIndex(-1);
      setIsOpen(false);
    }
  };

  const removeChip = (subjectToRemove: string) => {
    if (!isMultiple || !setMultiValue) return;
    setMultiValue(multiValue.filter((s) => s !== subjectToRemove));
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(0);
        return;
      }
      if (totalOptions > 0) {
        setHighlightedIndex((prev) => (prev + 1) % totalOptions);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(Math.max(0, totalOptions - 1));
        return;
      }
      if (totalOptions > 0) {
        setHighlightedIndex((prev) => (prev - 1 + totalOptions) % totalOptions);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setHighlightedIndex(-1);
    } else if (e.key === 'Enter') {
      if (isMultiple) {
        e.preventDefault();
        if (highlightedIndex >= 0 && highlightedIndex < visibleSuggestions.length) {
          selectSubject(visibleSuggestions[highlightedIndex]);
        } else if (showAddOption && trimmedQuery) {
          selectSubject(trimmedQuery);
        } else if (visibleSuggestions.length === 1 && trimmedQuery) {
          selectSubject(visibleSuggestions[0]);
        } else if (trimmedQuery) {
          selectSubject(trimmedQuery);
        }
      } else if (isOpen && highlightedIndex >= 0) {
        e.preventDefault();
        if (highlightedIndex < visibleSuggestions.length) {
          selectSubject(visibleSuggestions[highlightedIndex]);
        } else if (showAddOption && trimmedQuery) {
          selectSubject(trimmedQuery);
        }
      }
    } else if (
      e.key === 'Backspace' &&
      isMultiple &&
      setMultiValue &&
      !inputValue &&
      multiValue.length > 0
    ) {
      setMultiValue(multiValue.slice(0, -1));
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {isMultiple ? (
        <div
          onClick={() => !disabled && inputRef.current?.focus()}
          className={`flex flex-wrap items-center gap-2 min-h-[46px] w-full px-3 py-2 border border-slate-200 rounded-xl bg-white transition-colors ${
            disabled
              ? 'opacity-60 cursor-not-allowed bg-slate-50'
              : 'focus-within:ring-2 focus-within:ring-[#0D9488] focus-within:border-[#0D9488] cursor-text'
          }`}
        >
          {multiValue.map((subject) => (
            <span
              key={subject}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1E3A8A]/10 text-[#1E3A8A] border border-[#1E3A8A]/20 text-xs font-semibold"
            >
              <span>{subject}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeChip(subject);
                  }}
                  className="text-[#1E3A8A]/70 hover:text-red-600 transition-colors cursor-pointer"
                  aria-label={`Remove ${subject}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </span>
          ))}
          <input
            ref={inputRef}
            id={id}
            type="text"
            disabled={disabled || multiValue.length >= maxItems}
            value={inputValue}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setInputValue(e.target.value);
              setIsOpen(true);
              setHighlightedIndex(-1);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              multiValue.length >= maxItems
                ? `Maximum ${maxItems} ${nounPlural} selected`
                : multiValue.length === 0
                ? placeholder || `Type a ${nounSingular} or pick from suggestions...`
                : `Add another ${nounSingular}...`
            }
            autoComplete="off"
            className="flex-1 min-w-[160px] py-0.5 text-sm text-[#0F172A] placeholder:text-slate-400 bg-transparent focus:outline-none"
          />
        </div>
      ) : (
        <div className="relative">
          <Book className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            ref={inputRef}
            id={id}
            type="text"
            disabled={disabled}
            value={singleValue}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setSingleValue?.(e.target.value);
              setIsOpen(true);
              setHighlightedIndex(-1);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder || (isCategory ? 'e.g. BAR COUNCIL' : 'e.g. Civil Procedure Code')}
            autoComplete="off"
            className="w-full pl-10 pr-9 py-2 border border-slate-200 rounded-lg text-sm text-[#0F172A] placeholder:text-slate-400 focus:ring-2 focus:ring-[#0D9488] focus:border-[#0D9488] outline-none bg-white"
          />
          {singleValue && !disabled && (
            <button
              type="button"
              onClick={() => {
                setSingleValue?.('');
                inputRef.current?.focus();
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label={`Clear ${nounSingular}`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {isOpen && !disabled && (totalOptions > 0 || trimmedQuery) && (
        <div className="absolute z-40 mt-1.5 w-full bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden max-h-64 overflow-y-auto">
          {visibleSuggestions.length > 0 && (
            <div className="py-1">
              <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Search className="w-3 h-3" />
                {normalizedQuery ? `Matching ${nounPluralTitle}` : `Suggested ${nounPluralTitle}`}
              </div>
              {visibleSuggestions.map((item, idx) => {
                const isHighlighted = highlightedIndex === idx;
                return (
                  <button
                    key={item}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectSubject(item)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`w-full text-left px-3.5 py-2 text-sm flex items-center justify-between transition-colors cursor-pointer ${
                      isHighlighted
                        ? 'bg-[#F0FDFA] text-[#0D9488] font-semibold'
                        : 'text-[#0F172A] hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{item}</span>
                    {!isMultiple && singleValue.trim().toLowerCase() === item.toLowerCase() && (
                      <span className="text-[10px] font-bold text-[#0D9488] uppercase">Selected</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {showAddOption && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => selectSubject(trimmedQuery)}
              onMouseEnter={() => setHighlightedIndex(visibleSuggestions.length)}
              className={`w-full text-left px-3.5 py-2.5 text-sm flex items-center gap-2 border-t border-slate-100 transition-colors cursor-pointer ${
                highlightedIndex === visibleSuggestions.length
                  ? 'bg-[#0D9488] text-white font-semibold'
                  : 'bg-slate-50 text-[#0D9488] hover:bg-[#F0FDFA] font-semibold'
              }`}
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="truncate">Add &lsquo;{displayAddLabel}&rsquo;</span>
            </button>
          )}
        </div>
      )}

      {isMultiple && (
        <p className="text-[11px] text-slate-400 mt-1.5">
          Type any {nounSingular} and press <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px] font-mono">Enter</kbd>, or pick from suggestions ({multiValue.length}/{maxItems}).
        </p>
      )}
    </div>
  );
};

export default SubjectAutocomplete;
