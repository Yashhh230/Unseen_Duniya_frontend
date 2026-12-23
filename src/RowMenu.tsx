import { useEffect, useRef, useState } from 'react'

/** The "⋯" menu for the less common actions on a row. Closes on outside click or Escape. */
export default function RowMenu({ title, items }: { title: string; items: { text: string; run: () => void }[] }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const click = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', click)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', click)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <div className="menu" ref={box}>
      <button className="btn sm" aria-label={`More actions for ${title}`} aria-expanded={open} onClick={() => setOpen(!open)}>⋯</button>
      {open && (
        <div className="menu-list">
          {items.map((i) => <button key={i.text} onClick={() => { setOpen(false); i.run() }}>{i.text}</button>)}
        </div>
      )}
    </div>
  )
}
