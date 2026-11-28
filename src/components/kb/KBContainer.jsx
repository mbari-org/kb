import { use, useEffect } from 'react'
import Box from '@mui/material/Box'
import { useErrorBoundary } from 'react-error-boundary'

import AppModal from '@/components/modal/AppModal'
import KnowledgeBase from '@/components/kb/KnowledgeBase'

import AppModalProvider from '@/contexts/app/AppModalProvider'
import ConceptModalProvider from '@/contexts/panels/concepts/modal/ConceptModalProvider'
import ConceptProvider from '@/contexts/panels/concepts/ConceptProvider'
import PanelDataProvider from '@/contexts/panel/data/PanelDataProvider'
import PreferencesProvider from '@/contexts/preferences/PreferencesProvider'
import SelectedProvider from '@/contexts/selected/SelectedProvider'
import UsersProvider from '@/contexts/panels/users/UsersProvider'
import RefreshProvider from '@/contexts/refresh/RefreshProvider'
import ConfigContext from '@/contexts/config/ConfigContext'
import { createError } from '@/lib/errors'

const KBContainer = () => {
  const { showBoundary } = useErrorBoundary()
  const { initializeAppPreferences } = use(ConfigContext)

  useEffect(() => {
    initializeAppPreferences().catch(error => {
      showBoundary(
        createError(
          'Preferences Loading Error',
          'Failed to initialize app preferences',
          { scope: 'app' },
          error
        )
      )
    })
  }, [initializeAppPreferences, showBoundary])

  return (
    <Box sx={{ height: '100vh' }}>
      <AppModalProvider>
        <RefreshProvider>
          <PreferencesProvider>
            <SelectedProvider>
              <UsersProvider>
                <PanelDataProvider>
                  <ConceptModalProvider>
                    <ConceptProvider>
                      <KnowledgeBase />
                    </ConceptProvider>
                  </ConceptModalProvider>
                </PanelDataProvider>
              </UsersProvider>
            </SelectedProvider>
          </PreferencesProvider>
        </RefreshProvider>
        <AppModal />
      </AppModalProvider>
    </Box>
  )
}

export default KBContainer
