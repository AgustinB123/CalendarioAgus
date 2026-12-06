interface ChoiceChipsProps<T> {
  label: string
  options: [T, string][]
  isSelected: (value: T) => boolean
  onToggle: (value: T) => void
}

export function ChoiceChips<T extends string | number>({ label, options, isSelected, onToggle }: ChoiceChipsProps<T>) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1 text-sm text-zinc-300">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map(([value, text]) => (
          <button key={value} type="button" aria-pressed={isSelected(value)} onClick={() => onToggle(value)}
            className={`chip px-3 ${isSelected(value) ? 'chip-on' : 'border-white/15 text-zinc-300'}`}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}
