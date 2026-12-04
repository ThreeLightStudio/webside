export type SwitchProps = {
  checked: boolean
  onChange: (checked: boolean) => void
  /** Accessible name; usually the row's visible label. */
  label: string
  disabled?: boolean
}

/** An on/off switch. Click handlers run synchronously so a permission prompt keeps its user gesture. */
export function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      className="ws-switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  )
}
