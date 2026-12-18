import '@fontsource/instrument-sans/400.css'
import '@fontsource/instrument-sans/500.css'
import '@fontsource/instrument-sans/600.css'
import '@fontsource/instrument-sans/700.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/600.css'

import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { Toaster } from 'sonner'
import { SessionGate } from '@/components/auth/SessionGate'
import { TooltipProvider } from '@/components/ui/tooltip'
import { followDevice } from '@/lib/mode'
import { makeQueryClient } from '@/lib/queries'
import App from './App'

const queryClient = makeQueryClient()
followDevice()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* No transitions: the search boxes take their value from the address, and a controlled input
          updated in a transition can lose keystrokes. */}
      <BrowserRouter useTransitions={false}>
        <TooltipProvider delayDuration={300}>
          <SessionGate>
            <App />
          </SessionGate>
          <Toaster
            position="bottom-right"
            offset={24}
            toastOptions={{
              className: 'accountable-toast',
              style: { fontFamily: 'var(--font-sans)', fontSize: '14px', borderRadius: '12px' },
            }}
          />
        </TooltipProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
