import { use, useMemo, useState } from 'react'
import { puid } from 'puid-js'
import { useErrorBoundary } from 'react-error-boundary'

import RefreshContext from './RefreshContext'
import TaxonomyProvider from '@/contexts/taxonomy/TaxonomyProvider'
import UserContext from '@/contexts/user/UserContext'

import { createError } from '@/lib/errors'

const RefreshProvider = ({ children }) => {
  const { showBoundary } = useErrorBoundary()
  const { savePreferencesRef } = use(UserContext)

  const [refreshKey, setRefreshKey] = useState(() => id24())

  const value = useMemo(
    () => ({
      refresh: async () => {
        if (savePreferencesRef.current) {
          try {
            await savePreferencesRef.current()
          } catch (error) {
            showBoundary(
              createError(
                'Preferences Save Error',
                'Failed to save preferences on refresh',
                { action: 'refresh' },
                error
              )
            )
            return
          }
        }
        setRefreshKey(id24())
      },
    }),
    [savePreferencesRef, showBoundary]
  )

  return (
    <RefreshContext value={value}>
      <TaxonomyProvider key={refreshKey}>{children}</TaxonomyProvider>
    </RefreshContext>
  )
}

const id24 = () => {
  const { generator, error } = puid({ bits: 24 })
  if (error) throw error
  return generator()
}

export default RefreshProvider
