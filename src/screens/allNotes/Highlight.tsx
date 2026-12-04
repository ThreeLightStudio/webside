import { memo, useMemo } from 'react'
import { highlightSegments } from '../../allNotesModel'

/** Text with every occurrence of the search words marked. */
export const Highlight = memo(function Highlight({ text, query }: { text: string; query: string }) {
  const segments = useMemo(() => highlightSegments(text, query), [text, query])
  if (segments.length === 1 && !segments[0]!.match) return <>{text}</>
  return (
    <>
      {segments.map((segment, index) => (segment.match ? <mark key={index} className="ws-an__mark">{segment.text}</mark> : segment.text))}
    </>
  )
})
