/** Une étape par ligne, six au plus. */
export const toSteps = (rules: string) =>
  rules
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6)

export function RulesField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex flex-col gap-1 rounded-[20px] bg-soft px-4 py-2.5 text-sm text-sec">
      Comment on joue, une étape par ligne (facultatif)
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
        maxLength={800}
        className="resize-none border-0 bg-transparent p-0 text-[17px] font-medium text-ink outline-none"
      />
    </label>
  )
}
