'use client';

import { useLayoutEffect, useRef, type FormEvent } from 'react';
import { isCommuteTime, type CommuteHours } from '@/lib/cycling';

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, '0')}:00`);

interface CommuteHoursDialogProps {
  hours: CommuteHours;
  onSave: (hours: CommuteHours) => void;
  onClose: () => void;
}

export function CommuteHoursDialog({ hours, onSave, onClose }: CommuteHoursDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    cancelButtonRef.current?.focus({ preventScroll: true });
    return () => dialog.close();
  }, []);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const departure = fields.get('departure');
    const returnTime = fields.get('return');
    if (isCommuteTime(departure) && isCommuteTime(returnTime)) {
      onSave({ departure, return: returnTime });
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="commute-hours-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-[360px] overflow-y-auto rounded-2xl border border-white/20 bg-zinc-950/95 p-4 text-white shadow-2xl backdrop:bg-black/70"
    >
      <form onSubmit={save} className="flex flex-col gap-4">
        <h2 id="commute-hours-title" className="text-base font-bold">Godziny dojazdów</h2>
        <div className="grid grid-cols-2 gap-3">
          {([
            ['departure', 'Godzina wyjazdu'],
            ['return', 'Godzina powrotu'],
          ] as const).map(([field, label]) => (
            <label key={field} className="flex min-w-0 flex-col gap-1.5 text-xs text-zinc-200">
              {label}
              <select
                name={field}
                defaultValue={hours[field]}
                required
                className="min-h-11 min-w-0 rounded-lg border border-white/20 bg-zinc-900 px-2.5 font-mono text-base text-white focus-visible:outline-2 focus-visible:outline-emerald-400 cursor-pointer [color-scheme:dark]"
              >
                {HOUR_OPTIONS.map(option => (
                  <option key={option} value={option} className="bg-zinc-900 text-white">
                    {option}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <button ref={cancelButtonRef} type="button" onClick={onClose} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-zinc-200 hover:bg-white/10 cursor-pointer">
            Anuluj
          </button>
          <button type="submit" className="min-h-11 rounded-lg bg-emerald-400 px-4 text-sm font-bold text-zinc-950 hover:bg-emerald-300 cursor-pointer">
            Zapisz
          </button>
        </div>
      </form>
    </dialog>
  );
}
