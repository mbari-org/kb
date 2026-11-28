import { Typography } from '@mui/material'
import { useTheme } from '@mui/material/styles'

const ConceptNotice = ({ message }) => {
  const theme = useTheme()

  if (!message) return null

  return (
    <Typography
      aria-label={message}
      color='primary'
      role='status'
      sx={{ fontWeight: 'bold', position: 'absolute', top: theme.spacing(0.5), ml: 1.5 }}
      variant='body1'
    >
      {message}
    </Typography>
  )
}

export default ConceptNotice
