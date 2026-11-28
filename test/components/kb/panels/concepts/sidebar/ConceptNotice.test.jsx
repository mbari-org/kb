import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ThemeProvider } from '@mui/material/styles'

import ConceptNotice from '@/components/kb/panels/concepts/sidebar/ConceptNotice'

import kbTheme from '@/lib/theme'

const renderNotice = message =>
  render(
    <ThemeProvider theme={kbTheme}>
      <ConceptNotice message={message} />
    </ThemeProvider>
  )

describe('ConceptNotice', () => {
  it('renders the passed message', () => {
    renderNotice('Something changed')

    expect(screen.getByRole('status', { name: 'Something changed' })).toBeInTheDocument()
  })

  it('renders nothing when no message is passed', () => {
    const { container } = renderNotice(null)

    expect(container).toBeEmptyDOMElement()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
