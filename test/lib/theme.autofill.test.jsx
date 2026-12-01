import { render } from '@testing-library/react'
import { TextField } from '@mui/material'
import { ThemeProvider, darken } from '@mui/material/styles'
import { describe, expect, it } from 'vitest'

import kbTheme from '@/lib/theme'
import color from '@/config/color.json'

const withoutWhitespace = text => text.replace(/\s/g, '')

describe('autofilled inputs', () => {
  it('paint the browser autofill background with the filled-input grey', () => {
    render(
      <ThemeProvider theme={kbTheme}>
        <TextField label='Name' />
      </ThemeProvider>
    )

    const css = withoutWhitespace(
      Array.from(document.querySelectorAll('style'))
        .map(style => style.textContent)
        .join('')
    )

    expect(css).toContain('-webkit-autofill')
    expect(css).toContain(withoutWhitespace(`1000px ${darken(color.COLOR.BACKGROUND, 0.06)} inset`))
  })
})
