'use client';

import { useState, useEffect, useRef } from 'react';

export default function PasswordModal({
  onSuccess,
  onCancel,
}: {
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value.trim() === '1671') {
      onSuccess();
    } else {
      setError(true);
      setValue('');
      setTimeout(() => setError(false), 1500);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-ink/40 z-50 flex items-center justify-center px-5"
      onClick={onCancel}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="bg-cream border border-rule w-full max-w-sm"
      >
        <div className="border-b border-rule py-3 px-5">
          <p className="font-body text-[10px] text-muted tracking-[0.2em] uppercase text-center">
            Restricted
          </p>
        </div>
        <div className="px-5 py-6">
          <input
            ref={inputRef}
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Enter code"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            maxLength={8}
            className={`w-full font-body text-[18px] tracking-[0.3em] text-center text-ink bg-transparent border-b ${
              error ? 'border-red-600' : 'border-rule'
            } pb-2 px-0 outline-none focus:border-ink`}
          />
          {error && (
            <p className="font-body text-[11px] text-red-600 mt-2 text-center">
              Incorrect code.
            </p>
          )}
        </div>
        <div className="flex border-t border-rule">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-3 font-body text-[11px] tracking-[0.15em] uppercase text-muted border-r border-rule"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 py-3 font-body text-[11px] tracking-[0.15em] uppercase font-semibold text-ink"
          >
            Enter
          </button>
        </div>
      </form>
    </div>
  );
}
