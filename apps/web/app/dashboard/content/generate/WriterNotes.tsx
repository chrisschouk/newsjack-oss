import { NOTES_MAX_CHARS } from '@/lib/writer-notes'

/**
 * The one input only the writer can supply. Without it every post about a
 * story is built from the same headline and summary; with it the post has a
 * point nobody else's has.
 */
export function WriterNotes({
  value,
  onChange,
}: {
  value: string
  onChange: (notes: string) => void
}) {
  return (
    <div className="mb-5">
      <label htmlFor="writer-notes" className="block text-sm font-medium text-slate-400 mb-2">
        Your angle <span className="font-normal text-slate-500">(optional)</span>
      </label>
      <textarea
        id="writer-notes"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={NOTES_MAX_CHARS}
        rows={2}
        placeholder="Your view, a voice memo transcript or your own figures. The post is built around them."
        className="w-full rounded-xl bg-slate-900/60 border border-slate-700 p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-400"
      />
      {value.length > 0 && (
        <p className="mt-1 text-right text-xs text-slate-500">
          {value.length} / {NOTES_MAX_CHARS}
        </p>
      )}
    </div>
  )
}
