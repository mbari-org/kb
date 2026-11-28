import { Typography } from '@mui/material'
import { useTheme } from '@mui/material/styles'

const ConceptNotice = ({ message }) => {
  const theme = useTheme()

  if (!message) return null

  return (
    <Typography aria-label={message} color={theme.concept.color.pending} role='status' variant='caption'>
      {message}
    </Typography>
  )
}

export default ConceptNotice
